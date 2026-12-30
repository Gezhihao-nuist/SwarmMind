import unittest
from algorithms import dynamic as D


class RegionTests(unittest.TestCase):
    def test_nonsquare_and_outages(self):
        for n in [1,2,3,7,13,28,97,143,144]:
            c=dict(users=9,uavs=n,size_m=1000,seed=99,fixed_pct=30,events=[dict(kind='outage',uav=n,at=2)])
            scene=D.Scene(c)
            fleet=D.Fleet(scene,'hold')
            self.assertEqual(len(fleet.drones),n)
            self.assertEqual(len(set(map(tuple,fleet.drones))),n)
            for t in [0,2]:
                p,w=scene.step(t)
                fleet.step(scene,t,p,w)
            self.assertEqual(fleet.parent[n-1],-1)
            c['events'][0]['uav']=n+1
            with self.assertRaises(ValueError):
                D.validate(c)

    def test_limits(self):
        for uavs in [0,145,False,1.2,None]:
            with self.assertRaises(ValueError):
                D.validate(dict(size_m=500,users=8,fixed_pct=40,events=[],seed=1,uavs=uavs))
