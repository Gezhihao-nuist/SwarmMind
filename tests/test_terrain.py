import unittest
from algorithms.mission import prepare
from algorithms.terrain import Surface


def request(ridge=0):
    geo=dict(lonE6=103590400,latE6=31477000,size=500,source='terrarium-13',
             layout='model',stamp='2026-12-30',heights=([0]*8+[ridge]+[0]*8)*17,
             buildings=[],water=[])
    city=dict(name='对照',terrain='plain',geo=geo,gateway=60,closure=None,
              streets=[[50,100,950,100,1]],lots=[[60,120,0,'r'],[940,120,0,'s']])
    return dict(size_m=500,users=6,fixed_pct=50,seed=42,events=[],access_dbm=20,backhaul_dbm=30,city=city)


class Terrain(unittest.TestCase):
    def test_same_endpoints(self):
        a,b=[150,250],[350,250]
        _,flat=prepare(request())
        _,hill=prepare(request(180))
        self.assertEqual(flat.cost(a,b,40000),40000)
        self.assertGreater(hill.cost(a,b,40000),hill.radius)
        self.assertTrue(flat.surface.relay(a,b,1,flat.relay[1]))
        self.assertFalse(hill.surface.relay(a,b,1,hill.relay[1]))
        self.assertEqual(Surface(request(180)['city']['geo']).at(250,250),180)

    def test_bad_snapshot(self):
        for k,v in [('size',1000),('heights',[0]),('heights',[False]*289),
                    ('water',[[1,2,3,4,-2]]),('lonE6',0),('extra',1)]:
            c=request()
            c['city']['geo'][k]=v
            with self.assertRaises(ValueError):
                prepare(c)
        with self.assertRaises(ValueError):
            prepare(dict(request(),size_m=1000))
