import json
import unittest
from pathlib import Path
from algorithms import batch
from algorithms.deploy import compare
from backend.app import canonical
if __package__:
    from .test_api import request
else:
    from test_api import request

PLAN=json.loads((Path(__file__).resolve().parents[1]/'examples/batch.json').read_text())
ONE=dict(PLAN,kinds=['plain'],seeds=[0],faults=['U01'],fault_step=2,steps=4)


class BatchTests(unittest.TestCase):
    def test_plan_bounds(self):
        batch.check(PLAN)
        self.assertFalse(set(PLAN['seeds']) & {2026,42,7,314})
        for bad in [None, [], dict(ONE,a=1), dict(PLAN,steps=121),
                    dict(ONE,kinds=['__proto__']), dict(ONE,seeds=[1,1]),
                    dict(ONE,faults=['U00']),dict(ONE,faults=[{}]),dict(ONE,seeds=[]),
                    dict(ONE,seeds=[True]),dict(ONE,steps=1),dict(ONE,fault_step=0)]:
            with self.assertRaises(ValueError):
                batch.check(bad)
            self.assertEqual(request('/api/v1/batch','POST',canonical(bad))[0],400)

    def test_compatible(self):
        plan=dict(ONE,faults=['U02','U10'])
        report=batch.execute(plan)
        self.assertEqual(len(report['rows']),16)
        self.assertEqual(json.loads(request('/api/v1/batch','POST',canonical(plan))[1]),report)
        for i,q in enumerate(batch.specs(plan)):
            results=compare(q)
            for j,r in enumerate(results['runs']):
                row=report['rows'][8*i+j]
                for key,v in r['summary'].items():
                    self.assertEqual(row[key],v)
                self.assertEqual(row['early_pct'],row['average_pct'])
        self.assertEqual(report,batch.verify(report))
        report['rows'][4]['end_served']+=1
        with self.assertRaises(ValueError):
            batch.verify(report)

    def test_denominator(self):
        base=dict(policy='greedy',average_pct=30,early_pct=20,holds=2,distance_m=2,
                  recovery_s=None,end_ok=False)
        rows=[]
        for j,state in enumerate(['no_baseline','no_drop','not_recovered','recovered','recovered']):
            rows.append(dict(base,state=state,recovery_s=[None,None,None,1.0,2.0][j],end_ok=j==4))
        s=batch.stats(rows)
        self.assertEqual((s['eligible'],s['recovered'],s['stable_end'],s['median_s']),(3,2,1,1.5))
        self.assertIsNone(batch.stats(rows[:2])['median_s'])
        self.assertEqual(batch.stats(rows[:2])['eligible'],0)

    def test_event_only(self):
        report=batch.execute(dict(ONE,steps=2))
        self.assertEqual(len({r['average_pct'] for r in report['rows']}),1)
        self.assertTrue(all(r['distance_m']==0 for r in report['rows']))
