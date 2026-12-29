"""W07. Slow paired link draws, per-tick fading, gateway routes and FIFO traffic."""
from collections import deque
from math import atan2, degrees, exp, floor, log, log10, log2, sqrt
from random import Random
from .radio import Band, DEFAULT_RADIO, distance2, obstructed, paths, q
from .deploy import Beacon


def los_probability(angle):
    return 1 / (1 + 9.61 * exp(-.16 * (angle - 9.61)))


def mix(seed, tick, i, j, stream):
    """Counter based draw. Unaffected by call order, policy or a node disappearing."""
    x = (seed*0x9E3779B1 + tick*0x85EBCA77 + i*0xC2B2AE3D + j*0x27D4EB2F + stream) & 0xffffffff
    x = ((x ^ (x >> 16)) * 0x7FEB352D) & 0xffffffff
    x = ((x ^ (x >> 15)) * 0x846CA68B) & 0xffffffff
    return ((x ^ (x >> 16)) + .5) / 4294967296


class Channel:
    def __init__(self, world, request):
        self.req = request
        self.enhanced = request['profile'] == 'fading'
        self.city = request['kind'] == 'city'
        self.blocks = [o for o in world['objects'] if o[0]=='block']
        self.gw, self.users = world['nodes'][0], world['nodes'][11:]
        self.bands = [Band(DEFAULT_RADIO, b) for b in (False, True)]
        self.noise = [10**(b.noise/10) for b in self.bands]
        self.seed = request['seed']
        self.leakage = 10**(request['leakage_db']/10) if self.enhanced else 0
        rng = Random(self.seed ^ 0x762155)
        self.slow = {(i,j):(rng.random(), rng.gauss(0,request['shadow_db']))
                     for i in range(11) for j in range(i+1,71)}
        self.cache = {}

    def power(self, a, b, i, j, t):
        # Indices 0=GW, 1..10=UAV, 11..70=user. Endpoints are in ascending order.
        back = j <= 10
        band = self.bands[back]
        key = (i,j)
        xyz = (*a[1:4], *b[1:4])
        prev = self.cache.get(key)
        if prev and prev[0]==xyz:
            static, nlos = prev[1:]
        else:
            d2 = distance2(a,b)
            nlos = bool(self.blocks) and obstructed(a,b,self.blocks)
            excess = 12 if nlos else 0
            if self.enhanced:
                uniform, shadow = self.slow[key]
                if self.city and (i==0 or not back):
                    angle = degrees(atan2(abs(a[3]-b[3]),sqrt((a[1]-b[1])**2+(a[2]-b[2])**2)))
                    nlos = nlos or uniform >= los_probability(angle)
                    excess = 20 if nlos else 1
                excess += shadow - self.req['offset_db']
            loss = band.loss1 + 10*log10(max(1,d2/10000)) + excess
            static = 10**((band.tx-loss)/10)
            self.cache[key] = (xyz,static,nlos)
        if not self.enhanced:
            return static, nlos
        # Rayleigh power with selection-free average over four independent diversity branches on LoS.
        gain = -log(mix(self.seed,t,i,j,107))
        if not nlos:
            gain = (gain-sum(log(mix(self.seed,t,i,j,s)) for s in (211,311,419)))/4
        return static*gain, nlos

    def network(self, frame, failed, t):
        nodes = [self.gw,*frame]
        valid = [i for i,a in enumerate(nodes) if a[0]!=failed]
        pairs, incoming = [], [0.]*11
        for ix,i in enumerate(valid):
            for j in valid[ix+1:]:
                p, nlos = self.power(nodes[i],nodes[j],i,j,t)
                pairs.append((i,j,p,nlos))
                incoming[i] += p
                incoming[j] += p
        adj = {nodes[i][0]:[] for i in valid}
        peers = [[] for _ in nodes]
        caps, edges = {}, []
        for i,j,p,nlos in pairs:
            # We require the weaker of the two directions to meet the data threshold.
            interference = self.leakage*max(0,max(incoming[i],incoming[j])-p)
            ratio = p/(self.noise[1]+interference)
            m = floor(10*log10(ratio)*1e6+.5) - 23000000
            if m >= -self.req['pilot_db']*1000000:
                peers[i].append((j,m))
                peers[j].append((i,m))
            if m >= 0:
                x,y = nodes[i][0],nodes[j][0]
                adj[x].append(y)
                adj[y].append(x)
                caps[x,y] = caps[y,x] = q(20*log2(1+ratio))
                edges.append([i,j,m/1e6,int(nlos)])
        routes = paths(adj,'')
        ranks = [0]+[len(routes[a[0]])-1 if a[0] in routes else None for a in frame]
        parents = [-1]*11
        for i in valid[1:]:
            if ranks[i] is not None:
                parents[i] = min(((-m,j) for j,m in peers[i] if m>=0 and ranks[j]==ranks[i]-1))[1]
        inbox = [tuple(Beacon(nodes[j][0], nodes[j][1]-nodes[i][1],nodes[j][2]-nodes[i][2],
                              m,ranks[j],nodes[parents[j]][0] if parents[j]>=0 else '')
                       for j,m in peers[i]) for i in range(1,11)]
        return dict(inbox=inbox,parents=parents[1:],edges=edges,routes=routes,
                    active=valid[1:],caps=caps,online=len(routes))

    def access(self,frame,net,t):
        routes,caps = net['routes'],net['caps']
        route_time = {a:sum(1/caps[u,v] for u,v in zip(path,path[1:])) for a,path in routes.items()}
        via, hops, margin, ids = [],[],[],set()
        airtime = backtime = 0.
        access = nlos_count = 0
        interference = 0.
        for j,b in enumerate(self.users):
            values = []
            total = 0.
            for i in net['active']:
                p,blocked = self.power(frame[i-1],b,i,j+11,t)
                values.append((i,p,blocked))
                total += p
            best = best_any = -200.
            station = -1
            length = 0
            for i,p,blocked in values:
                other = max(0,total-p)*self.leakage
                ratio = p/(self.noise[0]+other)
                db = 10*log10(ratio)
                best_any = max(best_any,db)
                name = frame[i-1][0]
                if name in routes and db > best:
                    best = db
                    best_link = (i,name,ratio,blocked,other)
            heard = q(best_any)>=24
            access += heard
            if q(best)>=24:
                i,name,ratio,blocked,other = best_link
                ids.add(j)
                station = i-1
                length = len(routes[name])
                nlos_count += int(blocked)
                interference += other
                airtime += 1/q(10*log2(1+ratio))
                backtime += route_time[name]
            elif heard:
                station = -2
            via.append(station)
            hops.append(length)
            margin.append(round(best-24,2) if best>-200 else None)
        share = 1/max(airtime,backtime) if ids else 0.
        return dict(ids=ids,served=len(ids),access=access,via=via,hops=hops,margin=margin,
                    nlos_served=nlos_count,interference_mw=interference,share=share,
                    sum_mbps=q(len(ids)*share))


class Traffic:
    """Saturated downlink cohorts, 1000-byte packets, 500 ms scheduling slots."""
    def __init__(self,req):
        self.seed,self.rate=req['seed'],req['load_kbps']
        self.queues=[deque() for _ in range(60)]
        self.generated=self.delivered=self.errors=self.expired=self.elapsed=0
        self.ages=[0]*4

    def step(self,t,share,hops):
        # Empty queue at the fault. No look-ahead or credit banking across disconnected slots.
        n=self.elapsed
        new=((n+1)*self.rate)//16-(n*self.rate)//16
        self.elapsed+=1
        self.generated+=60*new
        cap=floor(.60*share*1e6*.5/8000)
        sent=0
        for u,(buf,h) in enumerate(zip(self.queues,hops)):
            if buf and t-buf[0][0]>=4:
                self.expired+=buf.popleft()[1]
            buf.append([t,new])
            credit=cap if h else 0
            serial=0
            while credit and buf:
                tick,count=buf[0]
                take=min(credit,count)
                fails=sum(mix(self.seed,t,u,j,9961) >= .98**h for j in range(serial,serial+take))
                self.ages[t-tick]+=take-fails
                self.errors+=fails
                sent+=take-fails
                serial+=take
                credit-=take
                if take==count:
                    buf.popleft()
                else:
                    buf[0][1]-=take
        self.delivered+=sent
        return dict(goodput_mbps=q(sent*.016),pending=self.pending())

    def pending(self):
        return sum(n for buf in self.queues for _,n in buf)

    def summary(self):
        p=self.pending()
        assert self.generated==self.delivered+self.expired+self.errors+p
        delay=sum((i+1)*500*v for i,v in enumerate(self.ages))
        return dict(offered=self.generated, delivered=self.delivered, pending=p, expired=self.expired,
                    errors=self.errors,delivery_pct=q(100*self.delivered/self.generated),
                    mean_delay_ms=q(delay/self.delivered) if self.delivered else None,
                    goodput_mbps=q(self.delivered*.016/self.elapsed))
