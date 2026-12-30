"""The city graph is regenerated from the same road IDs and kit as the renderer."""
import json
from pathlib import Path
from . import dynamic as D, streets

BOXES = json.loads((Path(__file__).resolve().parents[1]/'models/city/blocks.json').read_text('utf8'))
WEIGHTS = dict(r=3,t=7,b=5,i=2,d=5,h=3)


def edge(i):
    n = i+i//10 if i < 110 else i-110
    return n, n+(1 if i < 110 else 11)


def xy(n, d=100):
    return [n%11*d, n//11*d]


def blocks(c):
    if 'streets' in c:
        return streets.blocks(c,BOXES)
    return [[50+i%10*100+x,50+i//10*100+y,u,v,h] for i,k in enumerate(c['zones'])
            for x,y,u,v,h in BOXES.get(k+str(i%3), [])]


def validate(c):
    if isinstance(c,dict) and 'streets' in c:
        streets.validate(c)
        return validate(dict(name=c['name'],terrain=c['terrain'],gateway=c['gateway'],closure=None,
                             zones='.'*100,roads=[]))
    if not isinstance(c,dict) or set(c) != {'name','terrain','zones','roads','gateway','closure'}:
        raise ValueError('city')
    n, r, z = c['name'], c['roads'], c['zones']
    if (not isinstance(n,str) or not n.strip() or len(n)>24 or any(ord(ch)<32 or 0xD800<=ord(ch)<=0xDFFF for ch in n)
            or c['terrain'] not in ('valley','harbor','plain')
            or not isinstance(z,str) or len(z)!=100 or set(z)-set('.rtbipshd')
            or (c['terrain']=='valley' and z[4::10]!='.'*10)
            or not isinstance(r,list) or len(r)>220 or any(type(v)!=int or not 0<=v<220 for v in r)
            or sorted(set(r))!=r or type(c['gateway'])!=int or not 0<=c['gateway']<=120
            or (c['closure'] is not None and (type(c['closure'])!=int or c['closure'] not in r))):
        raise ValueError('invalid city geometry')


def closure(c):
    def priority(i):
        (x,y),(u,v)=[xy(n) for n in edge(i)]
        bridge=c['terrain']=='valley' and i<110 and i%10==4
        return (x+u-1000)**2+(y+v-1000)**2-3000000*bridge
    return c['closure'] if c['closure'] is not None else min(c['roads'],key=priority,default=None)


class Graph:
    def __init__(self,c,cut=None):
        self.adj=[[] for _ in range(121)]
        active=set(c['roads'])-{cut}
        for i in sorted(active):
            a,b=edge(i)
            self.adj[a].append(b)
            self.adj[b].append(a)
        self.sources=[]
        self.shelters=[]
        self.cache={}
        for i,k in enumerate(c['zones']):
            j=110+i//10*11+i%10
            roads=[r for r in (i,i+10,j,j+1) if r in active]
            if not roads:
                continue
            if k=='s':
                self.shelters.append(edge(roads[0])[0])
            else:
                self.sources.extend([roads]*WEIGHTS.get(k,0))

    def route(self,dest=-1):
        if dest not in self.cache:
            q=self.shelters.copy() if dest<0 else [dest]
            dist,nxt=[999]*121,[-1]*121
            for n in q:
                dist[n],nxt[n]=0,n
            for n in q:
                for v in self.adj[n]:
                    if dist[v]==999:
                        dist[v],nxt[v]=dist[n]+1,n
                        q.append(v)
            self.cache[dest]=(dist,nxt)
        return self.cache[dest]


class Scene:
    def __new__(cls,c,base):
        if isinstance(c,dict) and 'streets' in c:
            validate(c)
            D.validate(base)
            if 'geo' in c and c['geo']['size']!=base['size_m']:
                raise ValueError('terrain scale')
            return streets.Scene(c,base,WEIGHTS)
        return super().__new__(cls)

    def __init__(self,c,base):
        validate(c)
        D.validate(base)
        self.c=base
        self.size=base['size_m']
        self.cell=d=self.size//10
        self.normal=Graph(c)
        self.closed=Graph(c,closure(c))
        src=self.normal.sources
        if not src or not self.normal.shelters:
            raise ValueError('urban mission requires street access to both population and shelter')
        self.fixed=base['users']*base['fixed_pct']//100
        self.arrived=[False]*base['users']
        self.people=[]
        self.kinds=[]
        seed=base['seed']

        def rand(n):
            nonlocal seed
            seed=seed*48271%2147483647
            return seed%n

        dist=self.normal.route()[0]
        for i in range(base['users']):
            self.kinds.append(0 if i<self.fixed else 2 if (i-self.fixed)%5==4 else 1)
            roads=src[rand(len(src))]
            a,b=edge(roads[rand(len(roads))])
            if dist[a]<dist[b]:
                a,b=b,a
            (x,y),(u,v)=xy(a,d),xy(b,d)
            step=1+rand(d-1)
            self.people.append([x+(u-x)//d*step,y+(v-y)//d*step,a,b,a,False])

    def step(self,t):
        w=D.weather(self.c,t)
        g=self.closed if w['flood'] else self.normal
        self.waiting=[False]*len(self.people)
        if t:
            for i,p in enumerate(self.people):
                k=self.kinds[i]
                if not k or self.arrived[i]:
                    continue
                remain=D.speed(i,k,D.wet(p,w['fronts'],self.size))
                if p[2]!=p[3] and p[3] not in g.adj[p[2]]:
                    p[3]=p[2]
                while remain:
                    x,y=xy(p[3],self.cell)
                    dx,dy=x-p[0],y-p[1]
                    dist=abs(dx)+abs(dy)
                    step=min(dist,remain)
                    p[0]+=step*((dx>0)-(dx<0))
                    p[1]+=step*((dy>0)-(dy<0))
                    remain-=step
                    if step<dist:
                        break
                    n=p[2]=p[3]
                    nxt=g.route(p[4] if p[5] else -1)[1][n]
                    if nxt==n:
                        if k==1:
                            self.arrived[i]=True
                            break
                        p[5]=not p[5]
                        nxt=g.route(p[4] if p[5] else -1)[1][n]
                    if nxt<0 or nxt==n:
                        self.waiting[i]=True
                        break
                    p[3]=nxt
        return [p[:2] for p in self.people],w
