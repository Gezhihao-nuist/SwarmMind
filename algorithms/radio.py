"""W03. Downlink snapshots. Geometry in cm, powers in dBm, capacities in Mbit/s."""
from collections import deque
from math import floor, log10, log2, pi, sqrt
from .motion import simulate
from .world import elevation, generate, validate

DEFAULT_RADIO = dict(access_dbm=0, backhaul_dbm=10, min_access_db=24, min_backhaul_db=23,
                     interference_dbm=None, building_db=12, failed="")
LIMITS = {"access_dbm":(-20,30), "backhaul_dbm":(-20,30), "min_access_db":(-10,50),
          "min_backhaul_db":(-10,50), "building_db":(0,40), "interference_dbm":(-120,-50)}
GRID = 40


def validate_radio(r, ids):
    if type(r) is not dict or set(r) != set(DEFAULT_RADIO):
        raise ValueError("通信字段不完整或多余")
    for key, (lo, hi) in LIMITS.items():
        v = r[key]
        if key == "interference_dbm" and v is None:
            continue
        if type(v) is not int or not lo <= v <= hi:
            raise ValueError(f"{key} 无效")
    if type(r["failed"]) is not str or (r["failed"] and r["failed"] not in ids):
        raise ValueError("故障机编号不在当前场景中")


def q(x):
    return floor(x*1e6+0.5)/1e6


def distance2(a, b):
    return (a[1]-b[1])**2 + (a[2]-b[2])**2 + (a[3]-b[3])**2


def obstructed(a, b, blocks):
    # Closed segment-box test. Only building solids, no collision safety padding.
    for _, x, y, z, r, h, _ in blocks:
        lo, hi = 0., 1.
        for j, left, right in ((1,x-r,x+r),(2,y-r,y+r),(3,z,z+h)):
            v = b[j]-a[j]
            if not v:
                if not left <= a[j] <= right:
                    break
                continue
            t, u = (left-a[j])/v, (right-a[j])/v
            lo, hi = max(lo,min(t,u)), min(hi,max(t,u))
            if lo > hi:
                break
        else:
            return True
    return False


class Band:
    def __init__(self, r, backhaul):
        f, self.bw, self.tx = (5800,20,r["backhaul_dbm"]) if backhaul else (2400,10,r["access_dbm"])
        self.loss1 = 20*log10(4*pi*f*1e6/299792458)
        noise_mw = 1.380649e-23 * 290 * self.bw * 1e9 * 10**0.7
        interference = r["interference_dbm"]
        self.noise = 10*log10(noise_mw)
        self.floor = 10*log10(noise_mw+(0 if interference is None else 10**(interference/10)))
        self.penalty = r["building_db"]
        self.factor = 10**(self.penalty/10)

    def link(self, d2, blocked):
        loss = self.loss1 + 10*log10(max(1,d2/10000)) + (self.penalty if blocked else 0)
        rx = self.tx-loss
        sinr = rx-self.floor
        return dict(distance_m=q(sqrt(d2)/100), blocked=blocked, loss_db=q(loss), rx_dbm=q(rx),
                    noise_dbm=q(self.noise), snr_db=q(rx-self.noise), sinr_db=q(sinr),
                    capacity_mbps=q(self.bw*log2(1+10**(sinr/10))))


def budget(a, b, blocks, r, backhaul):
    return Band(r,backhaul).link(distance2(a,b), obstructed(a,b,blocks))


def graph(radios, blocks, r):
    adj = {n[0]:[] for n in radios}
    links = []
    capacities = {}
    band = Band(r,True)
    for i,a in enumerate(radios):
        for b in radios[i+1:]:
            result = band.link(distance2(a,b), obstructed(a,b,blocks))
            if result["sinr_db"] >= r["min_backhaul_db"]:
                x,y = a[0],b[0]
                adj[x].append(y)
                adj[y].append(x)
                links.append(dict(a=x,b=y,**result))
                capacities[x,y] = capacities[y,x] = result["capacity_mbps"]
    return adj,links,capacities


def paths(adj, failed):
    seen = {"GW":["GW"]}
    todo = deque(["GW"])
    while todo:
        v = todo.popleft()
        for w in adj[v]:
            if w != failed and w not in seen:
                seen[w] = [w]+seen[v]
                todo.append(w)
    del seen["GW"]
    return seen


def critical_relay(adj, reachable):
    best = None
    for v in adj:
        if v not in reachable or len(adj[v]) < 2:
            continue
        lost = len(reachable)-1-len(paths(adj,v))
        if lost > (best["lost"] if best else 0):
            best = dict(id=v,lost=lost)
    return best


def associate(point, active, routes, blocks, band, threshold):
    # At common TX power, minimise d² times the linear excess-loss factor.
    best = [None,None]
    scores = [float("inf")]*2
    for a in active:
        k = int(a[0] in routes)
        d2 = distance2(a,point)
        score = max(10000,d2)
        if score >= scores[k]:
            continue
        blocked = obstructed(a,point,blocks)
        if blocked:
            score *= band.factor
        if score < scores[k]:
            scores[k] = score
            best[k] = (a[0],d2,blocked)
    if best[1]:
        via,d2,blocked = best[1]
        link = band.link(d2,blocked)
        if link["sinr_db"] >= threshold:
            return "served",via,link
    if not active:
        return "outage",None,None
    k = int(scores[1] < scores[0] or (scores[1] == scores[0] and best[1][0] < best[0][0]))
    via,d2,blocked = best[k]
    link = band.link(d2,blocked)
    return ("isolated" if link["sinr_db"] >= threshold else "outage"),via,link


def service(nodes, routes, active, blocks, band, threshold, capacities):
    users = []
    served = isolated = 0
    access_time = relay_time = 0.
    for p in nodes:
        status,via,link = associate(p,active,routes,blocks,band,threshold)
        users.append(dict(id=p[0],status=status,via=via,budget=link))
        if status == "served":
            served += 1
            access_time += 1/link["capacity_mbps"]
            path = routes[via]
            for a,b in zip(path,path[1:]):
                relay_time += 1/capacities[a,b]
        elif status == "isolated":
            isolated += 1
    total = len(users)
    share = 1/max(access_time,relay_time) if served else 0
    bottleneck = ("access" if access_time >= relay_time else "backhaul") if served else "none"
    stats = dict(total=total, online=len(routes), served=served, isolated=isolated,
                 access=served+isolated, outage=total-served-isolated,
                 access_pct=q(100*(served+isolated)/total) if total else None,
                 coverage_pct=q(100*served/total) if total else None, share_mbps=q(share),
                 sum_mbps=q(share*served), bottleneck=bottleneck)
    return stats, users


def heatmap(world, active, routes, blocks, band, threshold):
    side = world["config"]["size"]*100
    centers = [(2*i+1)*side//(2*GRID) for i in range(GRID)]
    rows = []
    for y in centers:
        row = []
        for x in centers:
            if any(abs(x-b[1]) <= b[4] and abs(y-b[2]) <= b[4] for b in blocks):
                row.append(None)
                continue
            point = ["", x,y,elevation(world["heights"],side,x,y)+150]
            status,_,link = associate(point,active,routes,blocks,band,threshold)
            row.append(floor((link["sinr_db"]-threshold)*100+0.5) if status=="served"
                       else -2 if status=="isolated" else -1)
        rows.append(row)
    return rows


def evaluate(nodes, objects, r, world=None):
    drones = [n for n in nodes if n[0].startswith("U")]
    points = [n for n in nodes if n[0].startswith("P")]
    validate_radio(r, [n[0] for n in drones])
    blocks = [o for o in objects if o[0]=="block"]
    failed = r["failed"]
    adj,links,capacities = graph([nodes[0],*drones],blocks,r)
    base = paths(adj,"")
    routes = paths(adj,failed) if failed else base
    active = [n for n in drones if n[0]!=failed]
    band,threshold = Band(r,False),r["min_access_db"]
    stats,users = service(points,routes,active,blocks,band,threshold,capacities)
    ref = service(points,base,drones,blocks,band,threshold,capacities)[0] if failed else stats
    result = dict(stats=stats,reference=ref,critical=critical_relay(adj,base),
                  routes={u[0]:routes.get(u[0]) for u in drones}, users=users,
                  links=[e for e in links if failed not in (e["a"],e["b"])])
    if world:
        result["grid"] = heatmap(world,active,routes,blocks,band,threshold)
    return result


def radio_snapshot(spec):
    if type(spec) is not dict or set(spec) != {"config","mode","steps","radio"}:
        raise ValueError("通信请求不完整或多余")
    validate(spec["config"])
    n = spec["config"]["drones"]
    validate_radio(spec["radio"],[f"U{i+1:02}" for i in range(n)])
    trace = simulate({k:spec[k] for k in ("config","mode","steps")})
    world = generate(spec["config"])
    nodes = [world["nodes"][0],*trace["frames"][-1],*world["nodes"][1+n:]]
    return dict(schema="swarmmind.radio/1",request=spec,
                **evaluate(nodes,world["objects"],spec["radio"],world))
