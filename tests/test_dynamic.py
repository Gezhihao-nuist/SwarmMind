"""Dynamic scenario acceptance: physical constraints, radio accounting and paired replay."""
import json
from pathlib import Path
import tempfile
import subprocess
import sys
import unittest

from algorithms import dynamic as D
from backend.app import canonical
if __package__:
    from .test_api import request, Assets
else:
    from test_api import request, Assets

BASE = json.loads((Path(__file__).resolve().parents[1]/'examples/dynamic.json').read_text('utf8'))
TINY = dict(BASE, size_m=500, users=20, events=[])


class DynamicTests(unittest.TestCase):
    def test_validation(self):
        for field, bad in [('users', 481), ('seed', True), ('size_m', 1500), ('fixed_pct', -1),
                           ('x', 9), ('events', [None]), ('events', [{'at': 3, 'kind': 'storm'}]),
                           ('events', [{'at': 0, 'kind': 'outage', 'uav': 10}]),
                           ('events', [{'at': 0, 'kind': 'storm', 'uav': 1}]),
                           ('events', [{'at': 0, 'kind': 'flood'}]*25)]:
            with self.assertRaises(ValueError):
                D.execute({**TINY, field: bad})

    def test_motion(self):
        sim = D.Scene(BASE)
        old = None
        for t in range(0, 602, 2):
            people, weather = sim.step(t)
            self.assertEqual(len(people), 240)
            self.assertEqual(weather['flood'], 120 <= t < 300)
            self.assertEqual(13 in weather['off'], 180 <= t < 270)
            self.assertEqual(bool(weather['fronts']), 60 <= t < 240)
            for i, (x, y) in enumerate(people):
                self.assertTrue(0 <= x <= 1000 and 0 <= y <= 1000)
                self.assertTrue(x % 100 == 0 or y % 100 == 0)
                if 400 < x < 500:
                    self.assertIn(y, [200, 500, 800])
                if old:
                    a, b = old[i]
                    self.assertLessEqual(abs(x-a)+abs(y-b), [0, 4, 8][sim.kinds[i]])
                    if 400 < x < 500 and y == 500 and weather['flood']:
                        self.assertTrue(400 < a < 500 and b == 500)
            old = people
        self.assertEqual(sim.kinds.count(0), 72)
        self.assertGreater(sum(sim.arrived), 0)

    def test_detour_and_wind(self):
        self.assertEqual(D.next_node(59, 64, False), 60)
        self.assertNotEqual(D.next_node(59, 64, True), 60)
        self.assertTrue(D.wet([500, 500], [500], 1000))
        self.assertFalse(D.wet([100, 500], [500], 1000))
        self.assertGreater(D.speed(1, 1, False), D.speed(1, 1, True))
        self.assertEqual(D.speed(1, 0, True), 0)

    def test_routing_and_handover(self):
        self.assertEqual(D.routes([[500, 500], [800, 500], [1000, 500]], [2], 1000), [0, -1, -1])
        self.assertEqual(D.routes([[500, 500], [800, 500], [1000, 500]], [], 1000), [0, 0, 2])
        self.assertEqual(D.attach(1, 0, 2, 100, 5000), (1, 2))
        self.assertEqual(D.attach(1, 2, 2, 100, 5000), (2, 0))
        self.assertEqual(D.attach(1, 2, 2, 100, 110), (1, 0))
        self.assertEqual(D.attach(1, 0, 2, 100, 99999), (2, 0))
        self.assertEqual(D.attach(1, 0, 2, 99998, 99999), (0, 0))

    def test_failure_and_totals(self):
        fault = [dict(at=0, kind='outage', uav=i) for i in range(1, 10)]
        data = D.execute(dict(TINY, fixed_pct=100, events=fault))
        for run in data['runs'].values():
            s = run['series']
            self.assertEqual(len(s), 301)
            self.assertTrue(all(r['served']==0 for r in s[:45]))
            self.assertGreater(s[45]['served'], 0)
            self.assertEqual(run['summary']['served_s'], 2*sum(r['served'] for r in s[1:]))
            self.assertEqual(run['summary']['fixed_s'], run['summary']['served_s'])
            self.assertGreaterEqual(run['summary']['max_gap_s'], 88)

    def test_paired(self):
        cfg = dict(BASE, users=75, fixed_pct=0)
        d = D.execute(cfg)
        self.assertEqual(d, D.execute(cfg))
        a, b = [d['runs'][k] for k in ['hold', 'adaptive']]
        self.assertEqual(a['series'][0], b['series'][0])
        self.assertEqual(a['summary']['distance_dm'], 0)
        self.assertGreater(b['summary']['distance_dm'], 0)
        self.assertEqual(b['summary']['fixed_s'], 0)
        self.assertGreater(b['summary']['handoffs'], 0)
        self.assertEqual([r['arrived'] for r in a['series']], [r['arrived'] for r in b['series']])

    def test_overlapping_events_and_causality(self):
        changed = dict(TINY, events=[
            dict(at=100, kind='storm'), dict(at=120, kind='outage', uav=5),
            dict(at=180, kind='outage', uav=5)])
        self.assertEqual(D.weather(changed, 200)['off'], [5])
        self.assertEqual(D.weather(changed, 210)['off'], [5])
        self.assertEqual(D.weather(changed, 270)['off'], [])
        plain, ev = D.execute(TINY), D.execute(changed)
        for policy in plain['runs']:
            a = plain['runs'][policy]['series']
            b = ev['runs'][policy]['series']
            self.assertEqual(a[:50], b[:50])
            self.assertEqual(b[60]['connected'], 8)
            self.assertEqual(b[135]['connected'], 9)

    def test_on_bridge_retreat(self):
        s = D.Scene(dict(TINY, users=1, fixed_pct=0, events=[dict(at=2,kind='flood')]))
        s.people[0] = [225,250,59,60,64]
        for t in range(2,60,2):
            s.step(t)
            self.assertLess(s.people[0][0], 225)
        self.assertNotEqual(s.people[0][1], 250)

    def test_storm_slows_craft_and_people(self):
        s = D.Scene(dict(TINY, users=1, fixed_pct=0, events=[dict(at=0,kind='storm')]))
        s.people[0] = [10,250,55,56,64]
        self.assertEqual(s.step(2)[0][0], [11,250])
        for w, cap in [(dict(fronts=[250],off=[]),5), (dict(fronts=[],off=[]),12)]:
            f = D.Fleet(s, 'adaptive')
            parent = D.routes(f.drones, [], 500)
            D.move(f.drones, [[330,250]], 0, parent, w, 500)
            self.assertEqual(f.drones[4], [250+cap,250])

    def test_cli_tampering(self):
        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder)/'pair.json'
            data = D.execute(dict(TINY, users=1, fixed_pct=100))
            for corrupt in (False, True):
                if corrupt:
                    data['runs']['adaptive']['series'][135]['served'] += 1
                p.write_bytes(canonical(data))
                out = subprocess.run([sys.executable,'-m','backend.app','--dynamic',str(p)],
                                     cwd=Path(__file__).resolve().parents[1],capture_output=True)
                self.assertEqual(out.returncode == 0, not corrupt)
                if not corrupt:
                    self.assertEqual(json.loads(out.stdout), data)

    def test_http(self):
        code, html = request('/dynamic.html')
        self.assertEqual(code, 200)
        asset = Assets()
        asset.feed(html.decode())
        self.assertEqual(len(asset.ids), len(set(asset.ids)))
        self.assertIn('frontend/dynamic.js', asset.paths)
        for path in asset.paths:
            self.assertEqual(request('/'+path)[0], 200)
        code, data = request('/api/v1/dynamic', 'POST', canonical(TINY))
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(data), D.execute(TINY))
        self.assertEqual(request('/api/v1/dynamic', 'POST', b'{}')[0], 400)
