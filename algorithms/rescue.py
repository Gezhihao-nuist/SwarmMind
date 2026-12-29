"""W07. Local failure response. Execution never receives the global score or target users."""
from dataclasses import dataclass
from math import sqrt, floor, isfinite
from pathlib import Path
from random import Random
import json
from .batch import PRESETS, FAULTS
from .motion import ZERO, sense, advance
from .world import DEFAULT, generate
from .channel import Channel, Traffic
from .deploy import action, initial, summarize
from .radio import distance2, q

SCHEMA='swarmmind.rescue/1'
MODEL='local-q/1'
FILE=Path(__file__).resolve().parents[1]/'models/local-q.json'
ORIGINAL=('fixed','greedy','cooperative','search','learned')
POLICIES=ORIGINAL+('staged',)
DEFAULTS=dict(kind='city',seed=701,fault='U02',policy='search',profile='reference',
              pilot_db=6,load_kbps=256,leakage_db=-40,shadow_db=3,offset_db=0)
K,T=10,120
PERIOD=5


def validate(r):
    if type(r) is not dict or r.keys()!=DEFAULTS.keys():
        raise ValueError('请求字段不匹配')
    for name,options in [('kind',PRESETS),('fault',FAULTS),('policy',POLICIES),('profile',('reference','fading'))]:
        if type(r[name]) is not str or r[name] not in options:
            raise ValueError(name)
    for key,a,b in [('seed',0,4294967295),('load_kbps',16,1024),('leakage_db',-80,-15),('pilot_db',0,6)]:
        if type(r[key]) is not int or not a<=r[key]<=b:
            raise ValueError(key)
    if r['pilot_db'] not in (0,3,6):
        raise ValueError('pilot_db')
    for key,a,b in [('shadow_db',0,12),('offset_db',-20,20)]:
        if type(r[key]) not in (int,float) or not a<=r[key]<=b or not isfinite(r[key]):
            raise ValueError(key)


class Model:
    """Shared tabular Q. No state insertion during evaluation."""
    def __init__(self,data=None):
        if data is not None and data.get('schema')!=MODEL:
            raise ValueError('模型不匹配')
        self.rng=Random(713)
        self.table={k:list(v) for k,v in (data or {}).get('table',{}).items()}
        self.visits={k:list(v) for k,v in (data or {}).get('visits',{}).items()}
        self.episodes=(data or {}).get('episodes',0)
        if self.table.keys()!=self.visits.keys():
            raise ValueError('状态表不完整')
        for k,row in self.table.items():
            if len(row)!=3 or not all(isfinite(x) for x in row) or len(self.visits[k])!=3:
                raise ValueError('动作表不完整')

    def dump(self):
        return dict(schema=MODEL,episodes=self.episodes,table={k:list(v) for k,v in self.table.items()},
                    visits={k:list(v) for k,v in self.visits.items()})

    def pick(self,state,epsilon):
        if epsilon and self.rng.random()<epsilon:
            return self.rng.randrange(3)
        row=self.table.get(state,[0.]*3)
        return max(range(3),key=row.__getitem__)

    def update(self,state,index,reward,nxt):
        row=self.table.setdefault(state,[0.]*3)
        counts=self.visits.setdefault(state,[0]*3)
        counts[index]+=1
        target=reward+(.86*max(self.table.get(nxt,[0.])) if nxt else 0.)
        alpha=max(.035,.55/sqrt(1+counts[index]/6))
        row[index]=round(row[index]+alpha*(target-row[index]),8)


@dataclass
class Memory:
    anchor: tuple=()
    age: int=0
    connected: int=0
    choice: int=0
    prev: str=''
    reward: float=0

    def observe(self,obs,box):
        good=[b for b in box if b.rank is not None]
        strong=[b for b in good if b.margin>=0]
        clients=sum(n[0].startswith('P') for n in obs.contacts)
        children=sum(b.parent==obs.own[0] for b in strong)
        if good:
            b=min(strong,key=lambda z:(z.rank,-z.margin)) if strong else max(good,key=lambda z:(z.margin,-z.rank))
            self.anchor=(obs.own[1]+b.dx,obs.own[2]+b.dy)
            self.age=0
            mode=('fragile' if b.margin<1800000 else 'linked') if strong else 'weak'
        else:
            self.age+=1
            mode='lost' if self.anchor else 'cold'
        self.connected=self.connected+1 if strong else 0
        state='/'.join((mode,str(int(bool(children))),str(int(clients>=3)),str(int(bool(obs.obstacles)))))
        reward=(1+.2*min(children,3)+.05*min(clients,6) if strong else -.15 if good else -.55)
        reward-=.12*int(bool(obs.own[7]))+.00085*sum(abs(x) for x in obs.own[4:7])
        return state,reward,mode


def search(obs,mem,option=0):
    """Bounded reacquisition. Use only last known relative anchor, then alternating sweeps."""
    if mem.age>64:
        return ZERO,'timeout'
    x,y=obs.own[1:3]
    number=int(obs.own[0][1:])
    if mem.anchor and mem.age<=38:
        dx,dy=mem.anchor[0]-x,mem.anchor[1]-y
    else:
        dx=dy=0
    if dx*dx+dy*dy > 300**2:
        label='recall'
    else:
        heading=(number+(mem.age-1)//12)%4
        dx,dy=((1,0),(0,1),(-1,0),(0,-1))[heading]
        label='sweep'
    if option==2 and mem.age%20<9 and obs.altitude<3100:
        return (0,0,40),'climb'
    if obs.own[7]=='peer':
        dx,dy=-dy,dx
        label='detour'
    lim=max(abs(dx),abs(dy))
    vx,vy=round(75*dx/lim),round(75*dy/lim)
    if obs.own[7] in ('object','terrain') or any(u*u+v*v+z*z<250**2 and z>-100 and u*vx+v*vy>0 for u,v,z in obs.obstacles):
        return (0,0,40),'climb'
    west,east,south,north=(max(0,(v-100)//4) for v in obs.edges)
    return (max(-west,min(vx,east)),max(-south,min(vy,north)),0),label


def decide(obs,mem,mode,box,policy):
    if policy in ('fixed','greedy','cooperative'):
        return action(policy,obs,box),policy
    opt=mem.choice if policy=='learned' else 0
    if mode in ('lost','cold'):
        if policy=='staged' and mem.age<=12:
            return ZERO,'wait'
        if opt==1:
            return ZERO,'hold'
        return search(obs,mem,opt)
    if mode=='weak':
        if opt==2 and obs.altitude<3000:
            return (0,0,40),'climb'
        if opt==1:
            return ZERO,'hold'
        return action('cooperative',obs,box),'beacon'
    if policy=='staged' or (policy=='search' and mem.connected>8):
        return ZERO,'secure'
    if opt==1:
        return ZERO,'hold'
    if opt==2:
        # Extra protection for links with less than 3 dB of margin.
        if any(b.rank is not None and 0<=b.margin<3000000 for b in box):
            return ZERO,'protect'
    return action('cooperative',obs,box),'guard'


def execute(r,model=None,*,train=False,details=True):
    validate(r)
    pol=r['policy']
    if pol=='learned' and model is None:
        if train:
            raise ValueError('缺少可训练模型')
        model=Model(json.loads(FILE.read_text('utf8')))
    if train and pol!='learned':
        raise ValueError('只训练 Q 策略')
    if train:
        model.rng.seed(713+model.episodes)
    relief,density=PRESETS[r['kind']]
    w=generate(dict(DEFAULT,kind=r['kind'],seed=r['seed'],relief=relief,density=density))
    rf=Channel(w,r)
    queue=Traffic(r)
    frame=initial(w)
    memories=[Memory() for _ in frame]
    out=[]
    distance=holds=blind=0
    retained=set()
    nlos=0
    online_frames=0
    changed=False
    for t in range(T+1):
        failed=r['fault'] if t>=K else ''
        if t==0 or t==K or rf.enhanced or (t>K and changed):
            net=rf.network(frame,failed,t)
            if not train:
                access=rf.access(frame,net,t)
        if not train:
            if t==K-1:
                retained=access['ids']
            traffic=queue.step(t,access['share'],access['hops']) if t>=K else dict(goodput_mbps=None,pending=0)
            row=dict(step=t,served=access['served'],retained=len(retained&access['ids']) if t>=K else access['served'],
                     access=access['access'],online=net['online'],distance_m=distance/1e6,holds=holds)
            if t>=K:
                nlos+=access['nlos_served']
                online_frames+=bool(net['online'])
            if details:
                row.update(positions=[s[1:4] for s in frame],parents=net['parents'],edges=net['edges'],
                           via=access['via'],margin=access['margin'],sum_mbps=access['sum_mbps'],
                           nlos_served=access['nlos_served'],interference_mw=access['interference_mw'],**traffic)
            out.append(row)
        if t<K-1:
            if details and not train:
                row['actions']=['hold']*10
            continue
        commands,labels,learning=[],[],[]
        for i,(s,mem,box) in enumerate(zip(frame,memories,net['inbox'])):
            if s[0]==failed:
                commands.append(ZERO)
                labels.append('offline')
                continue
            obs=sense(w,frame,i,t)
            state,reward,mode=mem.observe(obs,box)
            if t>=K and pol=='learned':
                if mem.prev:
                    mem.reward+=reward
                if (t-K)%PERIOD==0:
                    if mem.prev and train:
                        learning.append((mem.prev,mem.choice,mem.reward/PERIOD,state if t<T else None))
                    mem.choice=model.pick(state,.22 if train else 0)
                    mem.prev,mem.reward=state,0.
            if t<K or t==T:
                delta,label=ZERO,'hold' if t<K else 'end'
            else:
                delta,label=decide(obs,mem,mode,box,pol)
                blind+=int(label in ('recall','sweep','detour'))
            commands.append(delta)
            labels.append(label)
        for u in learning:
            model.update(*u)
        if details and not train:
            row['actions']=labels
        if t<K or t==T:
            continue
        new=advance(w,frame,commands)
        changed=any(a[1:4]!=b[1:4] for a,b in zip(frame,new))
        for a,b in zip(frame,new):
            distance+=floor(sqrt(distance2(a,b)*100000000)+.5)
            holds+=bool(b[7])
        frame=new
    if train:
        model.episodes+=1
        return
    summary=summarize(out,K,60,True)
    summary.update(**queue.summary(),search_steps=blind,nlos_user_steps=nlos,online_frames=online_frames)
    return dict(schema=SCHEMA,request=r,step_ms=500,summary=summary,frames=out if details else [],
                model=MODEL if pol=='learned' else pol,episodes=model.episodes if pol=='learned' else 0)
