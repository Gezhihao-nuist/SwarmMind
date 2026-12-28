"""Paired, deterministic post-event deployment trials. Pure simulation, cm per tick."""
from dataclasses import dataclass
from math import floor, sqrt
from .motion import STEP_MS, MAX_STEPS, ZERO, sense, advance
from .radio import Band, distance2, obstructed, graph, paths, service, q, validate_radio
from .world import validate, generate

SCHEMA = "swarmmind.deployment/1"
POLICIES = ("fixed", "greedy", "cooperative")
OFFSETS = tuple((x,y) for x in (0,-60,60) for y in (0,-60,60))


@dataclass(frozen=True)
class Beacon:
    sender: str
    dx: int
    dy: int
    margin: int  # data threshold margin in micro-dB
    rank: object  # None if this sender has no data route
    parent: str


def check(spec):
    if type(spec) is not dict or set(spec) != {"config","radio","steps","fault_step"}:
        raise ValueError("部署请求字段不匹配")
    validate(spec["config"])
    k,n=spec["fault_step"],spec["steps"]
    if type(k) is not int or type(n) is not int or not 1<=k<=n<=MAX_STEPS:
        raise ValueError("故障步与总步数应为 1 到 600 的整数，故障步不能超过总步数")
    validate_radio(spec["radio"],[f"U{i:02}" for i in range(1,spec["config"]["drones"]+1)])


def initial(w):
    return [[*p,*ZERO,""] for p in w["nodes"][1:w["config"]["drones"]+1]]


def frame_metrics(w,frame,r):
    # W03 evaluation only. The controller does not receive these results.
    active=[s for s in frame if s[0]!=r["failed"]]
    blocks=[o for o in w["objects"] if o[0]=="block"]
    adj,_,caps=graph([w["nodes"][0],*active],blocks,r)
    routes=paths(adj,"")
    stats,users=service(w["nodes"][1+len(frame):],routes,active,blocks,Band(r,False),
                        r["min_access_db"],caps)
    return dict(stats=stats,ids={u["id"] for u in users if u["status"]=="served"})


def received(w,frame,r,pilot_db=6):
    """Model one-hop broadcasts. Only reachable pilot senders appear in each inbox."""
    band=Band(r,True)
    blocks=[o for o in w["objects"] if o[0]=="block"]
    nodes=[w["nodes"][0],*frame]
    peers=[[] for _ in nodes]
    for i,a in enumerate(nodes):
        if a[0]==r["failed"]:
            continue
        for j in range(i+1,len(nodes)):
            b=nodes[j]
            if b[0]==r["failed"]:
                continue
            db=band.link(distance2(a,b),obstructed(a,b,blocks))["sinr_db"]
            m=floor(db*1e6+.5)-r["min_backhaul_db"]*1000000
            if m>=-pilot_db*1000000:
                peers[i].append((j,m))
                peers[j].append((i,m))
    # Synchronous graph announcements, one strong hop per round, restarted each tick.
    ranks=[0]+[None]*len(frame)
    parents=[""]*len(nodes)
    front=[0]
    while front:
        next_hops={}
        for i in front:
            for j,m in peers[i]:
                if m>=0 and ranks[j] is None:
                    next_hops[j]=max(next_hops.get(j,(-1,0)),(m,-i))
        for j,(_,neg) in next_hops.items():
            ranks[j]=ranks[-neg]+1
            parents[j]=nodes[-neg][0]
        front=list(next_hops)
    return [tuple(Beacon(nodes[j][0],nodes[j][1]-a[1],nodes[j][2]-a[2],m,ranks[j],parents[j])
                  for j,m in peers[i]) for i,a in enumerate(nodes) if i]


def action(policy,obs,inbox,guard=True):
    """Local controller. Neither global positions of users nor evaluation metrics enter here."""
    if policy=="fixed":
        return ZERO
    users=[p for p in obs.contacts if p[0][0]=="P"]
    n=len(users)
    sx=sum(p[1] for p in users)
    sy=sum(p[2] for p in users)
    guards=[]
    if policy=="cooperative":
        audible=[b for b in inbox if b.rank is not None]
        strong=[b for b in audible if b.margin>=0]
        if not strong:
            if not audible:
                return ZERO
            anchor=max(audible,key=lambda b:(b.margin,-b.rank))
            sx,sy,n=anchor.dx,anchor.dy,1
        else:
            parent=min(strong,key=lambda b:(b.rank,-b.margin))
            guards=[b for b in strong if guard and b.margin<1200000 and (b==parent or b.parent==obs.own[0])]
    # Discrete greedy descent on local sum of squared horizontal distances.
    nearby=[(x,y) for uid,x,y,z in obs.contacts if uid[0]=="U" and x*x+y*y+z*z<500**2]
    best=0
    vx=vy=0
    for x,y in OFFSETS:
        d=x*x+y*y
        score=2*(x*sx+y*sy)-n*d
        if score<=best or any(2*(x*b.dx+y*b.dy)<d for b in guards):
            continue
        # Leave room to brake before the hard 2 m swept check, even near an offline drone.
        if any(2*(x*u+y*v)>d for u,v in nearby):
            continue
        vx,vy,best=x,y,score
    # Common local obstacle/edge response, followed by the W02 platform checks.
    if (vx or vy) and (obs.own[7] in ("object","terrain") or
                      any(x*x+y*y+z*z<250**2 and z>-100 and x*vx+y*vy>0
                          for x,y,z in obs.obstacles)):
        return 0,0,40
    west,east,south,north=(max(0,(v-100)//4) for v in obs.edges)
    return max(-west,min(east,vx)),max(-south,min(north,vy)),0


def recovery(values,baseline,has_fault):
    if not has_fault:
        return "no_fault",None
    if not baseline:
        return "no_baseline",None
    target=(9*baseline+9)//10
    if values[0]>=target:
        return "no_drop",None
    streak=0
    for offset,v in enumerate(values):
        streak=streak+1 if v>=target else 0
        if streak==3:
            return "recovered",offset*STEP_MS/1000
    return "not_recovered",None


def summarize(series,k,total,has_fault):
    after=series[k:]
    base=series[k-1]["served"]
    target=(9*base+9)//10
    state,seconds=recovery([v["retained"] for v in after],base,has_fault)
    avg=q(100*sum(v["served"] for v in after)/(len(after)*total)) if total else None
    last=after[-1]
    return dict(baseline=base,target=target,at_fault=after[0]["served"],end_served=last["served"],
                end_retained=last["retained"],minimum=min(v["served"] for v in after),
                average_pct=avg,distance_m=last["distance_m"],holds=last["holds"],
                state=state,recovery_s=seconds,end_ok=last["retained"]>=target if base else None)


def run(w,spec,policy,pilot_db=6,*,variant=""):
    delayed=[()]*w["config"]["drones"]
    loss_state=spec["config"]["seed"] ^ 0x51A7
    def heard():
        nonlocal loss_state
        loss_state=(1664525*loss_state+1013904223)&0xffffffff
        return loss_state >= 858993459
    if policy not in POLICIES:
        raise ValueError("未知部署策略")
    k,n=spec["fault_step"],spec["steps"]
    r=spec["radio"]
    frames=[initial(w)]
    before=frame_metrics(w,frames[0],dict(r,failed=""))
    cohort=before["ids"]
    distance=holds=0
    series=[]
    metrics=before
    for t in range(n+1):
        frame=frames[-1]
        if t==k or (t>k and policy!="fixed" and frame!=frames[-2]):
            metrics=frame_metrics(w,frame,r)
        s=metrics["stats"]
        series.append(dict(step=t,served=s["served"],retained=len(metrics["ids"]&cohort),
                           access=s["access"],online=s["online"],sum_mbps=s["sum_mbps"],
                           distance_m=distance/1e6,holds=holds))
        if t==n:
            break
        if t<k or policy=="fixed":
            frames.append(frame)
            continue
        inbox=received(w,frame,r,pilot_db) if policy=="cooperative" else [()]*len(frame)
        if variant=="delay1":
            inbox,delayed=delayed,inbox
        elif variant=="loss20":
            inbox=[tuple(b for b in messages if heard()) for messages in inbox]
        actions=[ZERO if a[0]==r["failed"] else action(policy,sense(w,frame,i,t),inbox[i],variant!="unguarded")
                 for i,a in enumerate(frame)]
        new=advance(w,frame,actions)
        for a,b in zip(frame,new):
            distance+=floor(sqrt(distance2(a,b)*100000000)+.5)
            holds+=bool(b[7])
        frames.append(new)
    return dict(policy=policy,series=series,summary=summarize(series,k,w["config"]["users"],
                                                            bool(r["failed"]))),frames


def compare(spec):
    check(spec)
    w=generate(spec["config"])
    return dict(schema=SCHEMA,request=spec,step_ms=STEP_MS,
                runs=[run(w,spec,policy)[0] for policy in POLICIES])
