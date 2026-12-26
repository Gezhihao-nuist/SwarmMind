import json
from dataclasses import FrozenInstanceError
from pathlib import Path
import unittest

from algorithms.world import DEFAULT, N, elevation, generate
from algorithms.observation import observe
from backend.app import verify, canonical

ROOT = Path(__file__).resolve().parents[1]


class WorldTests(unittest.TestCase):
    def test_golden_scene(self):
        self.assertEqual(generate(DEFAULT), json.loads((ROOT/'examples/bamboo-2026.json').read_text('utf8')))

    def test_reproducible(self):
        self.assertEqual(canonical(generate(DEFAULT)), canonical(generate(dict(DEFAULT))))
        self.assertNotEqual(generate(DEFAULT)["heights"], generate(dict(DEFAULT, seed=0))["heights"])

    def test_no_accidental_resampling(self):
        baseline = generate(DEFAULT)
        more = generate(dict(DEFAULT, drones=30))
        self.assertEqual(baseline['nodes'][11:], more['nodes'][31:])
        self.assertEqual(baseline['objects'], more['objects'])
        self.assertEqual(baseline['heights'], generate(dict(DEFAULT, density=0))['heights'])

    def test_cm_surface(self):
        h = [0]*((N+1)**2)
        h[1], h[N+1], h[N+2], h[-1] = 100, 200, 400, 17
        self.assertEqual(elevation(h,12000,25,50),50)
        self.assertEqual(elevation(h,12000,125,125),150)
        self.assertEqual(elevation(h,12000,200,200),300)
        self.assertEqual(elevation(h,12000,12000,12000),17)

    def test_parameter_limits(self):
        for c in [None, [], {}, dict(DEFAULT, extra=0),dict(DEFAULT,seed=True),
                  dict(DEFAULT,density=-1),dict(DEFAULT,relief=31),dict(DEFAULT,users=501),
                  dict(DEFAULT,drones=0),dict(DEFAULT,size=121),dict(DEFAULT,kind='test')]:
            with self.subTest(c=c), self.assertRaises(ValueError):
                generate(c)

    def test_flat_empty(self):
        w = generate(dict(DEFAULT,users=0,drones=1,relief=0,density=0))
        self.assertEqual(set(w['heights']),{0})
        self.assertEqual(len(w['nodes']),2)
        self.assertFalse(w['objects'])

    def test_bounds_and_clearance(self):
        for kind in ('bamboo','city','plain','hills'):
            for size in (120,180,240):
                c = dict(DEFAULT,kind=kind,size=size,users=500,drones=100,density=100,relief=30,seed=4294967295)
                w = generate(c)
                self.assertEqual(len(w['heights']),2401)
                self.assertTrue(0 <= min(w['heights']) <= max(w['heights']) <= 3000)
                self.assertEqual(len({p[0] for p in w['nodes']}),601)
                for mark,x,y,z in w['nodes']:
                    self.assertTrue(0 <= x <= size*100 and 0 <= y <= size*100)
                    self.assertTrue(all(max(abs(x-a),abs(y-b))>r+55 for _,a,b,_,r,_,_ in w['objects']))
                    agl=z-elevation(w['heights'],size*100,x,y)
                    if mark[0]=='U':
                        self.assertTrue(1800 <= agl <= 2300)
                    else:
                        self.assertEqual(agl,150 if mark[0]=='P' else 300)

    def test_initial_clearance_issue_001(self):
        for seed in [0, 1, 2, 42, 2026, 4294967295]:
            w=generate(dict(DEFAULT,kind="city",seed=seed,density=100,drones=100))
            nodes=w["nodes"][1:101]
            closest=min(((a[1]-b[1])**2+(a[2]-b[2])**2,a[0],b[0])
                        for i,a in enumerate(nodes) for b in nodes[i+1:])
            with self.subTest(seed=seed):
                self.assertGreaterEqual(closest[0],200**2,closest)

    def test_local_observation(self):
        w={'nodes':[['U01',1,2,3],['U02',4,6,3],['GW',1,2,9]]}
        sample=observe(w,'U01',5)
        self.assertEqual(sample.contacts,(('U02',3,4,0),))
        self.assertFalse(hasattr(sample,'world'))
        self.assertFalse(observe(w,'U01',4).contacts)
        w['nodes'][1][2]=900
        self.assertEqual(sample.contacts[0][2],4)
        with self.assertRaises(FrozenInstanceError):
            sample.own=None
        for uid,r in [('GW',100),('U01',-1),('U99',1)]:
            with self.assertRaises(ValueError):
                observe(w,uid,r)

    def test_corrupt_scene_rejected(self):
        w = generate(DEFAULT)
        self.assertTrue(verify(w)['valid'])
        w['nodes'][1][1] += 1
        with self.assertRaises(ValueError):
            verify(w)
