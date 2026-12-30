import json
import unittest
from pathlib import Path
from algorithms import city, mission

Q=json.loads((Path(__file__).resolve().parents[1]/'examples/streets.json').read_text())['request']
C=Q['city']


class StreetsTests(unittest.TestCase):
    def test_walk_and_cut(self):
        def run(events):
            c=dict(Q,users=32,fixed_pct=0,events=events)
            s,_=mission.prepare(c)
            for t in range(0,180,2):
                p,_=s.step(t)
                self.assertTrue(all(x==y for x,y in p))
            return sum(s.arrived),sum(s.waiting)
        self.assertGreater(run([])[0],0)
        self.assertEqual(run([dict(kind='flood',at=0)])[0],0)
        self.assertGreater(run([dict(kind='flood',at=0)])[1],0)

    def test_boxes(self):
        self.assertEqual(len(city.blocks(C)),4)
        self.assertNotEqual(city.blocks(C),city.blocks(dict(C,lots=[[130,170,45,'b']])))

    def test_bad_inputs(self):
        for patch in [dict(streets=[[0,0,0,0,2]]),dict(closure=3),dict(lots=[[30,50,90,'x']]),
                      dict(lots=[[50,50,0,'']]),dict(roads=[]),dict(streets=[[True,100,0,0,1]]),
                      dict(lots=[[450,70,0,'s']],terrain='valley')]:
            with self.assertRaises(ValueError):
                city.validate(dict(C,**patch))
