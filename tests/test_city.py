import unittest
import json
from pathlib import Path
from algorithms import mission as M, city as C

BASE=json.loads((Path(__file__).resolve().parents[1]/'examples/mission.json').read_text('utf8'))
def sample():
    return dict(BASE,users=32,fixed_pct=0,events=[],access_dbm=14,city=dict(name='通行测试',
        terrain='plain',zones='r..s'+'.'*96,roads=[0,1,2,3],gateway=60,closure=1))

class CityTests(unittest.TestCase):
    def test_road_cut_and_recovery(self):
        c=sample()
        def arrivals(c):
            return [r['arrived'] for r in M.execute(c)['runs']['hold']['series']]
        self.assertEqual(arrivals(c)[-1],26)
        self.assertEqual(arrivals(dict(c,city=dict(c['city'],roads=[0,2,3],closure=None)))[-1],0)
        closed=arrivals(dict(c,events=[dict(kind='flood',at=0)]))
        self.assertEqual(closed[89],0)
        self.assertEqual(closed[-1],26)

    def test_gateway_and_skyline(self):
        c=dict(sample(),backhaul_dbm=19)  # ~129 m, between centre and corner distances
        def count(q):
            return M.execute(q)['runs']['hold']['series'][0]['connected']
        other=dict(c,city=dict(c['city'],gateway=0))
        self.assertGreater(count(c),count(other))
        high=dict(c['city'],zones='t'+c['city']['zones'][1:])
        self.assertNotEqual(C.blocks(high),C.blocks(c['city']))
        self.assertTrue(all(0<b[4]<104 for b in C.blocks(high)))

    def test_invalid(self):
        c=sample()
        for patch in [dict(roads=[]),dict(roads=[0,0,2]),dict(gateway=True),dict(closure=9),
                      dict(zones='.'*100),dict(name=''),dict(terrain='oops'),dict(roads=[0,1,True]),
                      dict(terrain='valley',zones='r..st'+'.'*95)]:
            with self.assertRaises(ValueError):
                M.execute(dict(c,city=dict(c['city'],**patch)))

    def test_saved_detour(self):
        folder=Path(__file__).resolve().parents[1]
        cases=[]
        for name in ('cut','detour'):
            c=json.loads((folder/('examples/'+name+'.json')).read_text('utf8'))['request']
            data=M.execute(c)
            self.assertEqual(data,json.loads((folder/('evidence/W10/'+name+'.json')).read_text('utf8')))
            cases.append(data['runs']['adaptive']['series'][90])
        self.assertEqual([r['waiting'] for r in cases],[102,0])
        self.assertEqual([r['served'] for r in cases],[240,240])
