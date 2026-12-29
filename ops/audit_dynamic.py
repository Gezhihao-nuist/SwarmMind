"""Audit each user's service independently from positions and routing of the large demo."""
import csv
import json
from math import sqrt
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from algorithms import dynamic as D


def audit(c, write):
    write(['policy','person','kind','initial_x_m','initial_y_m','online_at_0',
           'served_s','longest_gap_s','gap_end_s','handoffs','nearest_online_m'])
    for policy in ('hold','adaptive'):
        scene = D.Scene(c)
        f = D.Fleet(scene, policy)
        states = [[0,0,0,0,0,D.INF] for _ in scene.people]
        for t in range(0,602,2):
            pos, w = scene.step(t)
            old = f.via.copy()
            f.step(scene,t,pos,w)
            if t == 0:
                initial = pos
                initial_via = f.via.copy()
            active = []
            for j, parent in enumerate(f.parent):
                if parent < 0:
                    continue
                active.append(f.drones[j])
                path = set()
                v = j+1
                while v:
                    assert v > 0 and v not in path and v not in w['off']
                    path.add(v)
                    u = f.parent[v-1]
                    prev = f.drones[u-1] if u else [scene.size//2]*2
                    assert D.dist2(f.drones[v-1],prev) <= D.RELAY
                    v = u
            for i, (p,v) in enumerate(zip(pos,f.via)):
                s = states[i]
                best = min((D.dist2(p,q) for q in active),default=D.INF)
                s[5] = min(s[5],best)
                assert bool(v) == (best <= D.ACCESS)
                if v:
                    assert f.parent[v-1] >= 0 and D.dist2(p,f.drones[v-1]) <= D.ACCESS
                    s[0] += 2 if t else 0
                    s[1] = 0
                    s[4] += int(bool(old[i] and old[i] != v))
                elif t:
                    s[1] += 2
                    if s[1] > s[2]:
                        s[2],s[3] = s[1],t
        assert sum(s[0] for s in states) == f.summary['served_s']
        assert sum(s[4] for s in states) == f.summary['handoffs']
        assert max(s[2] for s in states) == f.summary['max_gap_s']
        for i, (served,_,gap,end,changes,r) in enumerate(states):
            write([policy,'P%03d'%(i+1),['fixed','evacuee','responder'][scene.kinds[i]],
                   *initial[i],int(bool(initial_via[i])),served,gap,end,changes,
                   round(sqrt(r),3) if r < D.INF else ''])


if __name__ == '__main__':
    request = json.loads((ROOT/'examples/dynamic.json').read_text('utf8'))
    request.update(size_m=2000,users=480)
    request['events'][-1]['uav'] = 32
    audit(request,csv.writer(sys.stdout,lineterminator='\n').writerow)
