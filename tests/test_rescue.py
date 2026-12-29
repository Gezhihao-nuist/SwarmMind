import json
import unittest
from pathlib import Path
from algorithms import rescue as R
from algorithms.deploy import compare
from algorithms.batch import specs
from algorithms.world import generate
from algorithms.motion import ZERO

BASE=json.loads((Path(__file__).resolve().parents[1]/'examples/rescue.json').read_text())
class RescueTests(unittest.TestCase):
    def test_invalid(self):
        for k,x in [('fault','GW'),('seed',True),('pilot_db',2),('load_kbps',0),('shadow_db',float('nan')),
                    ('offset_db',float('inf')),('profile','bad'),('policy',[]),('kind',None),('xyz',0)]:
            with self.assertRaises(ValueError):
                R.validate({**BASE,k:x})

    def test_memory_loss(self):
        data=R.execute(BASE)
        self.assertEqual(len(data['frames']),121)
        self.assertEqual(data['frames'][10]['served'],0)
        self.assertTrue(any('recall' in f['actions'] for f in data['frames']))
        self.assertGreater(data['summary']['distance_m'],0)
        self.assertTrue(all(f['positions'][1]==data['frames'][0]['positions'][1] for f in data['frames']))
        self.assertTrue(all(1 not in f['via'] for f in data['frames'][10:]))

    def test_reference(self):
        for seed in (701,601):
            spec=next(specs(dict(kinds=['city'],seeds=[seed],faults=['U02'],fault_step=10,steps=120)))
            for run in compare(spec)['runs']:
                r=R.execute(dict(BASE,seed=seed,policy=run['policy']))
                for key,val in run['summary'].items():
                    self.assertEqual(r['summary'][key],val)
                self.assertEqual([f['served'] for f in r['frames']],[f['served'] for f in run['series']])

    def test_model(self):
        a=R.Model()
        self.assertEqual(a.pick('cold',0),0)
        a.update('cold',1,5,None)
        self.assertEqual(a.pick('cold',0),1)
        b=R.Model(a.dump())
        b.update('cold',0,8,None)
        self.assertNotEqual(a.dump(),b.dump())
        x=a.dump()
        R.execute(dict(BASE,policy='learned'),a)
        self.assertEqual(x,a.dump())

    def test_channel(self):
        from algorithms.channel import los_probability, Traffic
        self.assertGreater(los_probability(88),los_probability(5))
        self.assertTrue(0<los_probability(0)<1)
        r=R.execute(dict(BASE,profile='fading',load_kbps=1024))
        s=r['summary']
        self.assertEqual(s['offered'],s['delivered']+s['expired']+s['errors']+s['pending'])
        self.assertGreater(s['expired'],0)
        self.assertEqual(r,R.execute(dict(BASE,profile='fading',load_kbps=1024)))

    def test_calibration_math_only(self):
        from ops.calibrate import fit
        # Unit-test fixture, not receiver measurements.
        rows=[dict(split='fit' if i<3 else 'check',link_id=str(i),reference_dbm=-80,
                   measured_dbm=v) for i,v in enumerate((-79,-78,-77,-78,-78,-78))]
        stats=fit(rows)
        self.assertEqual([stats[k] for k in ('offset_db','shadow_db','after_rmse_db')],[2,1,0])
        with self.assertRaises(ValueError):
            fit(rows+rows)

    def test_new_service(self):
        if __package__:
            from .test_api import request
        else:
            from test_api import request
        from backend.app import canonical
        self.assertEqual(request('/api/v1/rescue','POST',b'{}')[0],400)
        code,raw=request('/api/v1/rescue','POST',canonical(BASE))
        self.assertEqual(code,200)
        self.assertEqual(json.loads(raw),R.execute(BASE))

    def test_queue_and_link(self):
        from algorithms.channel import Traffic,Channel
        w=generate(next(specs(dict(kinds=['city'],seeds=[701],faults=['U02'],
                                  fault_step=10,steps=120)))['config'])
        a=Channel(w,dict(BASE,profile='fading'))
        b=Channel(w,dict(BASE,profile='fading',offset_db=10))
        u,v=w['nodes'][1],w['nodes'][11]
        self.assertAlmostEqual(b.power(u,v,1,11,8)[0]/a.power(u,v,1,11,8)[0],10)
        z=Traffic(BASE)
        for i in range(5):
            z.step(i,0,[0]*60)
        s=z.summary()
        self.assertEqual((s['delivered'],s['pending'],s['expired'],s['mean_delay_ms']),(0,3840,960,None))

    def test_experiment_reports_and_pairing(self):
        self.check_experiment(False,544,'')
        self.check_experiment(True,432,'confirm')

    def check_experiment(self,confirm,size,subdir):
        import csv
        from ops.evaluate_rescue import plans, report
        folder=Path(__file__).resolve().parents[1]/'evidence/W07'/subdir
        with (folder/'trials.csv').open(encoding='utf8',newline='') as f:
            rows=list(csv.DictReader(f))
        def number(x):
            if not x:
                return None
            if x in ('True','False'):
                return x=='True'
            try:
                return int(x)
            except ValueError:
                try:
                    return float(x)
                except ValueError:
                    return x
        results=[{k:number(v) for k,v in row.items()} for row in rows]
        self.assertEqual(len(results),size)
        self.assertEqual(len(list(plans(confirm))),size)
        for (suite,phase,req),r in zip(plans(confirm),results):
            self.assertEqual(suite,r['suite'])
            self.assertEqual(phase if req['policy']=='learned' else '-',r['phase'])
            self.assertEqual(req,{k:r[k] for k in req})
            self.assertEqual(r['offered'],sum(r[k] for k in ('delivered','expired','pending','errors')))
        self.assertEqual(report(results),json.loads((folder/'results.json').read_text('utf8')))

    def test_staged_retention(self):
        for seed,n in ((601,28),(701,6)):
            f=R.execute(dict(BASE,seed=seed,policy='staged'))
            self.assertEqual(f['summary']['end_retained'],n)
            self.assertTrue(f['summary']['end_ok'])
            self.assertEqual(f['summary']['state'],'recovered')
            self.assertFalse(any(a in ('sweep','recall') for r in f['frames'][10:21] for a in r['actions']))
        from types import SimpleNamespace
        obs=SimpleNamespace()
        self.assertEqual(R.decide(obs,R.Memory(age=12),'lost',[],'staged'),(ZERO,'wait'))
        self.assertEqual(R.decide(obs,R.Memory(age=65),'lost',[],'staged'),(ZERO,'timeout'))
