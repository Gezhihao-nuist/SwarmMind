import json
from pathlib import Path
import unittest
from algorithms import mission as M
if __package__:
    from .test_api import request
else:
    from test_api import request

ROOT = Path(__file__).resolve().parents[1]
CASE = json.loads((ROOT/'examples/mission.json').read_text('utf8'))


class MissionTests(unittest.TestCase):
    def test_one_entry(self):
        main = request('/')
        self.assertEqual(main[0], 200)
        self.assertEqual(main[1], (ROOT/'启动.html').read_bytes())
        for url in ['/rescue.html','/dynamic.html','/demo.html','/lab.html']:
            self.assertEqual(request(url), main)
        self.assertEqual([p.name for p in ROOT.glob('*.html')], ['启动.html'])

    def test_single_scene(self):
        c = dict(CASE, users=36)
        data = M.execute(c)
        self.assertEqual(data['schema'], 'swarmmind.mission/1')
        a,b = [data['runs'][p]['series'] for p in ('hold','adaptive')]
        self.assertEqual(a[0], b[0])
        self.assertEqual(len(a), 301)
        self.assertEqual([r['arrived'] for r in a], [r['arrived'] for r in b])
        self.assertTrue(all(r['connected']<25 for r in b[90:135]))
        self.assertTrue(any(r['blocked'] for r in b))
        self.assertEqual(json.loads(request('/api/v1/mission','POST',json.dumps(c).encode())[1]), data)

    def test_propagation(self):
        c = dict(CASE, users=12)
        for key, value in [('access_dbm',True),('backhaul_dbm',31),('size_m',250)]:
            with self.assertRaises(ValueError):
                M.execute({**c,key:value})
        low = M.execute(dict(c, backhaul_dbm=15))['runs']['hold']
        self.assertLess(low['series'][0]['connected'],25)
        poor,good = [M.execute(dict(c,access_dbm=v))['runs']['hold'] for v in [5,20]]
        self.assertGreater(good['summary']['served_s'], poor['summary']['served_s'])

    def test_buildings(self):
        self.assertGreater(len(M.BLOCKS), 100)
        for x,y,dx,dy,h in M.BLOCKS:
            self.assertTrue(0<h<52)
            self.assertTrue(min(x%100,100-x%100)>dx)
            self.assertTrue(min(y%100,100-y%100)>dy)
