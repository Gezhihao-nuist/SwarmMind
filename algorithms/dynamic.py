"""Integer-grid dynamic rescue experiment. Positions in metres, time in seconds."""
from collections import deque
from functools import lru_cache
from math import isqrt

SCHEMA = 'swarmmind.dynamic/1'
GRID = {500: 3, 1000: 5, 2000: 8, 5000: 12}
DURATION = {'storm': 180, 'flood': 180, 'outage': 90}
ACCESS = 115**2
RELAY = 305**2
INF = 10**8


def count(c):
    return c.get('uavs',GRID[c['size_m']]**2)


@lru_cache(maxsize=600)
def formation(size,n):
    # Variable number of columns per row. Sparse fleets start near the central gateway.
    rows=isqrt(n)
    if n>rows*(rows+1):
        rows+=1
    def axis(i,m):
        span=size if n==GRID[size]**2 else min(380*m,size)
        centre=((size-span)*m+(2*i+1)*span)//(2*m)
        edge=lambda j:(size-span)//2+j*span//m
        return centre,edge(i)+10 if i else 10,edge(i+1)-10 if i<m-1 else size-10
    out=[]
    for j in range(rows):
        cols=n//rows+int(j<n%rows)
        y,top,bottom=axis(j,rows)
        for i in range(cols):
            x,left,right=axis(i,cols)
            out.append((x,y,left,top,right,bottom))
    return tuple(out)


def validate(c):
    def integer(v, lo, hi):
        return type(v) is int and lo <= v <= hi
    if (not isinstance(c, dict) or set(c)-{'uavs'} != {'size_m','users','fixed_pct','seed','events'}
            or not integer(c['size_m'], 500, 5000) or c['size_m'] not in GRID
            or not integer(c.get('uavs',1),1,144)
            or not integer(c['users'], 1, 480) or not integer(c['fixed_pct'], 0, 100)
            or not integer(c['seed'], 1, 999999) or not isinstance(c['events'], list)
            or len(c['events']) > 24):
        raise ValueError('invalid dynamic request')
    for e in c['events']:
        if (not isinstance(e, dict) or e.get('kind') not in tuple(DURATION)
                or not integer(e.get('at'), 0, 598) or e['at'] % 2):
            raise ValueError('invalid event')
        if e['kind'] == 'outage':
            if set(e) != {'at','kind','uav'} or not integer(e['uav'], 1, count(c)):
                raise ValueError('invalid UAV')
        elif set(e) != {'at','kind'}:
            raise ValueError('invalid fields')


def neighbours(n, flood):
    x, y = n % 11, n // 11
    bridge = y in (2, 8) or (y == 5 and not flood)
    if x < 10 and (x != 4 or bridge):
        yield n+1
    if x > 0 and (x != 5 or bridge):
        yield n-1
    if y > 0:
        yield n-11
    if y < 10:
        yield n+11


@lru_cache(maxsize=32)
def distances(goal, flood):
    d = [999]*121
    d[goal] = 0
    todo = deque([goal])
    while todo:
        a = todo.popleft()
        for b in neighbours(a, flood):
            if d[b] == 999:
                d[b] = d[a]+1
                todo.append(b)
    return d


def next_node(n, goal, flood):
    return min(neighbours(n, flood), key=distances(goal, flood).__getitem__)


def wet(pos, fronts, size):
    return any((pos[0]-x)**2+(pos[1]-size//2)**2 <= (size*3//10)**2 for x in fronts)


def speed(i, kind, rain):
    if kind == 0:
        return 0
    v = 8 if kind == 2 else 2+i % 3
    return (v+1)//2 if rain else v


def weather(c, t):
    w = dict(fronts=[], off=[], flood=False)
    for e in c['events']:
        age = t-e['at']
        if 0 <= age < DURATION[e['kind']]:
            if e['kind'] == 'storm':
                w['fronts'].append(c['size_m']*age//180)
            elif e['kind'] == 'flood':
                w['flood'] = True
            elif e['uav'] not in w['off']:
                w['off'].append(e['uav'])
    return w


class Scene:
    """Road state: coordinate, origin node, destination node of edge, ultimate goal."""
    def __init__(self, c):
        validate(c)
        self.c = c
        self.size = c['size_m']
        self.cell = d = self.size//10
        self.fixed = c['users']*c['fixed_pct']//100
        self.kinds, self.people = [], []
        self.arrived = [False]*c['users']
        seed = c['seed']

        def rand(n):
            nonlocal seed
            seed = seed*48271 % 2147483647
            return seed % n

        for i in range(c['users']):
            k = 0 if i < self.fixed else 2 if (i-self.fixed) % 5 == 4 else 1
            self.kinds.append(k)
            if k == 0:
                # Skip the river even if the sampled road is a bridge.
                x = rand(9*d)
                x += d if x >= 4*d else 0
                self.people.append([x, rand(11)*d, -1, -1, -1])
            else:
                y, x = rand(11), rand(4)
                target = 2 if y <= 3 else 8 if y >= 7 else 5
                n = y*11+x
                self.people.append([x*d+rand(d), y*d, n, n+1, target*11+9])

    def step(self, t):
        w = weather(self.c, t)
        d = self.cell
        if t:
            for i, p in enumerate(self.people):
                k = self.kinds[i]
                if not k or self.arrived[i]:
                    continue
                remain = speed(i, k, wet(p, w['fronts'], self.size))
                if w['flood'] and {p[2], p[3]} == {59, 60}:
                    p[3] = p[2]  # walk back to the bank of departure
                while remain:
                    dx, dy = p[3] % 11*d-p[0], p[3]//11*d-p[1]
                    dist = abs(dx)+abs(dy)
                    step = min(dist, remain)
                    p[0] += step*((dx > 0)-(dx < 0))
                    p[1] += step*((dy > 0)-(dy < 0))
                    remain -= step
                    if step < dist:
                        break
                    p[2] = p[3]
                    if p[2] == p[4]:
                        if k == 1:
                            self.arrived[i] = True
                            break
                        p[4] += -8 if p[4] % 11 == 9 else 8
                    p[3] = next_node(p[2], p[4], w['flood'])
        return [p[:2] for p in self.people], w


def dist2(a, b):
    return (a[0]-b[0])**2+(a[1]-b[1])**2


def routes(drones, off, size, radio=None):
    """BFS rooted at the central gateway. Parent 0 = gateway, -1 = unreachable."""
    parent = [-1]*len(drones)
    queue = [(0, getattr(radio,'gateway',(size//2, size//2)))]
    for node, a in queue:
        limit = RELAY if radio is None else radio.relay[bool(node)]
        surface=getattr(radio,'surface',None)
        if surface:
            limit=radio.relay[1]
        for j, b in enumerate(drones):
            if (parent[j] < 0 and j+1 not in off and dist2(a,b)<=limit
                    and (not surface or surface.relay(a,b,node,limit))):
                parent[j] = node
                queue.append((j+1, b))
    return parent


def attach(old, pending, best, d, previous):
    if d > ACCESS:
        return 0, 0
    if previous > ACCESS:
        return best, 0
    if old != best and d+1600 <= previous:
        return (best, 0) if pending == best else (old, best)
    return old, 0


def nearest(people, drones, parent):
    active = [(j+1, a[0], a[1]) for j, a in enumerate(drones) if parent[j] >= 0]
    for x, y in people:
        best, r = 0, INF
        for j, a, b in active:
            d = (x-a)**2+(y-b)**2
            if d < r:
                best, r = j, d
        yield best, r


def penalty(d, limit=ACCESS):
    return max(0, d-75**2) + (50000 if d > limit else 0)


def move(drones, people, fixed, parent, w, size, radio=None):
    """Local descent within grid sectors with fixed-user and backhaul guards."""
    cells = formation(size,len(drones))
    limit = radio.radius if radio else ACCESS
    owners = [[] for _ in drones]
    for i, (j, r) in enumerate(nearest(people, drones, parent)):
        if j:
            if radio:
                r = radio.cost(people[i],drones[j-1],r)
            owners[j-1].append((people[i], i < fixed, r))
    candidate = drones.copy()
    for j, group in enumerate(owners):
        if not group or all(r <= 75**2 for _, _, r in group):
            continue
        x, y = drones[j]
        a, b = (5, 3) if wet((x, y), w['fronts'], size) else (12, 8)
        _,_,left,top,right,bottom=cells[j]
        score = sum(penalty(r, limit)*(4 if f else 1) for _, f, r in group)
        for dx, dy in [(a,0), (-a,0), (0,a), (0,-a), (b,b), (b,-b), (-b,b), (-b,-b)]:
            q = [x+dx, y+dy]
            if not (left<=q[0]<=right and top<=q[1]<=bottom):
                continue
            value = 0
            for p, f, r in group:
                z = dist2(q, p)
                if radio:
                    z = radio.cost(p,q,z)
                if f and r <= limit < z:
                    break
                value += penalty(z, limit)*(4 if f else 1)
            else:
                if value < score:
                    candidate[j], score = q, value
    if candidate == drones:
        return parent, 0
    after = routes(candidate, w['off'], size, radio)
    if any(a >= 0 > b for a, b in zip(parent, after)):
        # Check sequentially when the simultaneous proposal breaks a route.
        trial = drones.copy()
        after = parent
        for j, q in enumerate(candidate):
            if q == drones[j]:
                continue
            trial[j] = q
            if getattr(radio,'surface',None):
                def keep(i):
                    node=parent[i]
                    return radio.surface.relay(trial[node-1] if node else radio.gateway,trial[i],node,radio.relay[1])
                if not keep(j) or any(not keep(i) for i,v in enumerate(parent) if v==j+1):
                    trial[j]=drones[j]
                continue
            check = routes(trial, w['off'], size, radio)
            if any(a >= 0 > b for a, b in zip(after, check)):
                trial[j] = drones[j]
            else:
                after = check
        if getattr(radio,'surface',None):
            after=routes(trial,w['off'],size,radio)
        candidate = trial
    delta = sum(isqrt(100*dist2(a,b)) for a, b in zip(candidate, drones))
    drones[:] = candidate
    return after, delta


class Fleet:
    def __init__(self, s, policy):
        self.drones = [list(p[:2]) for p in formation(s.size,count(s.c))]
        self.policy = policy
        self.via, self.pending, self.gap = [[0]*len(s.kinds) for _ in range(3)]
        self.series = []
        self.summary = dict(served_s=0, fixed_s=0, max_gap_s=0, handoffs=0, distance_dm=0)

    def step(self, s, t, people, w, radio=None):
        parent = routes(self.drones, w['off'], s.size, radio)
        delta = 0
        if self.policy == 'adaptive' and t:
            parent, delta = move(self.drones, people, s.fixed, parent, w, s.size, radio)
        self.parent = parent
        served = fixed = changes = 0
        if radio:
            radio.blocked = 0
        self.links = []
        for i, (j, r) in enumerate(nearest(people, self.drones, parent)):
            old = self.via[i]
            prev = dist2(people[i], self.drones[old-1]) if old and parent[old-1]>=0 else INF
            if radio:
                v, self.pending[i], margin = radio.associate(people[i],self.drones,parent,old,self.pending[i],j,r,prev)
                self.links.append(margin)
            else:
                v, self.pending[i] = attach(old, self.pending[i], j, r, prev)
            self.via[i] = v
            changes += int(bool(v and old and v != old))
            served += int(bool(v))
            fixed += int(bool(v and i < s.fixed))
            self.gap[i] = 0 if v else self.gap[i] + (2 if t else 0)
        z = self.summary
        z['served_s'] += 2*served if t else 0
        z['fixed_s'] += 2*fixed if t else 0
        z['max_gap_s'] = max(z['max_gap_s'], max(self.gap))
        z['distance_dm'] += delta
        z['handoffs'] += changes
        self.series.append(dict(t=t, served=served, fixed=fixed, arrived=sum(s.arrived),
                                connected=sum(x >= 0 for x in parent), handoffs=changes,
                                max_gap_s=max(self.gap), distance_dm=delta))
        if radio:
            self.series[-1]["blocked"] = radio.blocked
            if hasattr(s,'waiting'):
                self.series[-1]['waiting']=sum(s.waiting)


def execute(c):
    s = Scene(c)
    fleets = {k: Fleet(s, k) for k in ('hold','adaptive')}
    for t in range(0, 602, 2):
        people, w = s.step(t)
        for fleet in fleets.values():
            fleet.step(s, t, people, w)
    return dict(schema=SCHEMA, request=c, runs={
        k: dict(series=v.series, summary=v.summary) for k, v in fleets.items()})
