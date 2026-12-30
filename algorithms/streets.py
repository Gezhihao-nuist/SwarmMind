"""Canonical, already noded streets. One unit is 1/1000 of the map side."""
from heapq import heappush, heappop
from math import floor, sin, cos, radians, sqrt
from . import dynamic as D, terrain


def integer(x,lo,hi):
    return type(x) is int and lo<=x<=hi


def validate(c):
    if 'geo' in c:
        terrain.validate(c['geo'])
        if c.get('terrain')!='plain':
            raise ValueError('terrain preset')
    if set(c)-{'geo'}!={'name','terrain','gateway','closure','streets','lots'}:
        raise ValueError('street fields')
    s,l,cid=c['streets'],c['lots'],c['closure']
    if not (isinstance(s,list) and len(s)<=1200 and isinstance(l,list) and len(l)<=700
            and (cid is None or integer(cid,0,len(s)-1))):
        raise ValueError('street counts')
    seen=set()
    for row in s:
        if not (isinstance(row,list) and len(row)==5 and all(integer(i,0,1000) for i in row[:4])
                and integer(row[4],1,2) and row[:2]!=row[2:4]):
            raise ValueError('street segment')
        key=tuple(sorted((tuple(row[:2]),tuple(row[2:4]))))
        if key in seen:
            raise ValueError('duplicate segment')
        seen.add(key)
    seen.clear()
    for row in l:
        if not (isinstance(row,list) and len(row)==4 and all(integer(i,20,980) for i in row[:2])
                and integer(row[2],0,359) and row[3] in tuple('rtbipshd')
                and not (c['terrain']=='valley' and 385<row[0]<515)):
            raise ValueError('lot')
        key=tuple(row[:2])
        if key in seen:
            raise ValueError('duplicate lot')
        seen.add(key)


def blocks(c,kit):
    # Axis-aligned bounding envelopes of the rotated Blender solids.
    out=[[(a+x)/2,(b+y)/2,(x-a)/2,(y-b)/2,h] for a,b,x,y,h,_ in c.get("geo",{}).get("buildings",[])]
    if 'context' in c.get('geo',{}):
        return out
    for x,y,a,k in c['lots']:
        u,v=cos(radians(a))*.42,sin(radians(a))*.42
        for dx,dy,w,d,h in kit[k+str((x+y)%3)]:
            out.append([floor(z*100+.5)/100 for z in
                        (x+u*dx-v*dy,y+v*dx+u*dy,abs(u)*w+abs(v)*d,
                         abs(v)*w+abs(u)*d,h*(.95 if k=='b' else .73 if k=='t' else .55))])
    return out


def closure(c):
    if c['closure'] is not None:
        return c['closure']
    def key(i):
        x,y,u,v,_=c['streets'][i]
        bridge=c['terrain']=='valley' and min(x,u)<487 and max(x,u)>413
        return (x+u-1000)**2+(y+v-1000)**2-3000000*bridge
    return min(range(len(c['streets'])),key=key,default=None)


def nearest(x,y,edges):
    best,idx=40**2,-1
    for i,(a,b,u,v,_) in enumerate(edges):
        dx,dy=u-a,v-b
        r=(x-a)*dx+(y-b)*dy
        d=dx*dx+dy*dy
        if r<=0:
            z=(x-a)**2+(y-b)**2
        elif r>=d:
            z=(x-u)**2+(y-v)**2
        else:
            z=((x-a)*dy-(y-b)*dx)**2/d
        if z<best:
            best,idx=z,i
    return idx


def node(x,y):
    return x*1001+y


def xy(n):
    return divmod(n,1001)


def length(a,b):
    x,y=xy(a)
    u,v=xy(b)
    return floor(sqrt((u-x)**2+(v-y)**2)*100+.5)


class Graph:
    def __init__(self,c,weights):
        self.cut=closure(c)
        self.adj={}
        self.edges=[]
        self.src=[]
        self.goals=[]
        for i,(x,y,u,v,_) in enumerate(c['streets']):
            a,b=node(x,y),node(u,v)
            self.edges.append((a,b))
            d=length(a,b)
            self.adj.setdefault(a,[]).append((b,d,i))
            self.adj.setdefault(b,[]).append((a,d,i))
        for x,y,_,k in c['lots']:
            e=nearest(x,y,c['streets'])
            if e<0:
                continue
            a,b=self.edges[e]
            if k=='s':
                def dist(n):
                    u,v=xy(n)
                    return (x-u)**2+(y-v)**2
                self.goals.append((a if dist(a)<=dist(b) else b,e))
            self.src.extend([e]*weights.get(k,0))
        self.cache={}

    def route(self,closed,target=-1):
        if (closed,target) in self.cache:
            return self.cache[closed,target]
        goals=[a for a,e in self.goals if not closed or e!=self.cut] if target<0 else [target]
        dist,nxt,q={},{},[]
        for a in goals:
            dist[a]=0
            nxt[a]=a
            heappush(q,(0,a))
        while q:
            d,a=heappop(q)
            if d!=dist[a]:
                continue
            for b,w,e in self.adj[a]:
                if closed and e==self.cut:
                    continue
                if d+w<dist.get(b,10**12):
                    dist[b],nxt[b]=d+w,a
                    heappush(q,(d+w,b))
        self.cache[closed,target]=(dist,nxt)
        return dist,nxt


class Scene:
    def __init__(self,c,base,weights):
        self.c=base
        self.size=base['size_m']
        self.g=g=Graph(c,weights)
        if not g.src or not g.goals:
            raise ValueError('streets require population and shelter')
        self.fixed=base['users']*base['fixed_pct']//100
        self.arrived=[False]*base['users']
        self.kinds=[]
        self.people=[]
        seed=base['seed']
        def rand(n):
            nonlocal seed
            seed=seed*48271%2147483647
            return seed%n
        dist=g.route(False)[0]
        for i in range(base['users']):
            self.kinds.append(0 if i<self.fixed else 2 if (i-self.fixed)%5==4 else 1)
            a,b=g.edges[g.src[rand(len(g.src))]]
            if dist.get(a,10**12)<dist.get(b,10**12):
                a,b=b,a
            self.people.append([a,b,1+rand(length(a,b)-1),a,False,False])

    def position(self,p):
        a,b,t=p[:3]
        d=length(a,b) or 1
        return [((x*d+(u-x)*t)*self.size+500*d)//(1000*d) for x,u in zip(xy(a),xy(b))]

    def step(self,t):
        w=D.weather(self.c,t)
        closed=w['flood']
        self.waiting=[False]*len(self.people)
        for i,p in enumerate(self.people):
            k=self.kinds[i]
            if not t or not k or self.arrived[i]:
                continue
            budget=D.speed(i,k,D.wet(self.position(p),w['fronts'],self.size))*100000//self.size
            if closed and not p[5] and p[0]!=p[1] and {p[0],p[1]}==set(self.g.edges[self.g.cut]):
                p[5]=True
                p[2]=length(*p[:2])-p[2]
                p[0],p[1]=p[1],p[0]
            while budget:
                rem=length(*p[:2])-p[2]
                if rem>budget:
                    p[2]+=budget
                    break
                budget-=rem
                n=p[1]
                p[:3]=[n,n,0]
                p[5]=False
                nxt=self.g.route(closed,p[3] if p[4] else -1)[1].get(n)
                if nxt==n:
                    if k==1:
                        self.arrived[i]=True
                        break
                    p[4]=not p[4]
                    nxt=self.g.route(closed,p[3] if p[4] else -1)[1].get(n)
                if nxt is None or nxt==n:
                    self.waiting[i]=True
                    break
                p[1]=nxt
        return [self.position(p) for p in self.people],w
