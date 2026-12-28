import copy
import json
from pathlib import Path
import unittest
from dataclasses import FrozenInstanceError
from algorithms.deploy import (compare, run, summarize, recovery, received,
                               action, initial, frame_metrics)
from algorithms.world import generate
from algorithms.motion import sense
from algorithms.radio import DEFAULT_RADIO
from backend.app import canonical
if __package__:
    from .test_api import request
else:
    from test_api import request

CASE = json.loads((Path(__file__).resolve().parents[1]/"examples/deploy.json").read_text())
SHORT = dict(CASE,steps=18,fault_step=3)


class DeployTests(unittest.TestCase):
    def test_recovery_requires_consecutive_and_original_cohort(self):
        # A replacement subscriber is not evidence of restored service.
        self.assertEqual(recovery([0,9,8,10,9,9],10,True),("recovered",2.5))
        self.assertEqual(recovery([0,9,9],10,True),("not_recovered",None))
        self.assertEqual(recovery([9,10,10],10,True),("no_drop",None))
        self.assertEqual(recovery([0,0],0,True),("no_baseline",None))
        self.assertEqual(recovery([10],10,False),("no_fault",None))
        self.assertEqual(recovery([0,9,9,9],11,True),("not_recovered",None))
        rows=[dict(step=i,served=10,retained=v,distance_m=0,holds=0)
              for i,v in enumerate([10,0,5,9,9,9,0])]
        summary=summarize(rows,1,10,True)
        self.assertEqual(summary["state"],"recovered")
        self.assertFalse(summary["end_ok"])
        self.assertEqual(summary["recovery_s"],2.0)

    def test_same_event_no_future_move(self):
        w=generate(CASE["config"])
        before=copy.deepcopy(w)
        traces=[]
        for policy in ("fixed","greedy","cooperative"):
            result,frames=run(w,SHORT,policy)
            traces.append(frames)
            self.assertEqual(len(frames),19)
            for i in range(4):
                self.assertEqual(frames[i],frames[0])
            self.assertEqual(result["series"][2]["served"],60)
            self.assertEqual(result["series"][3]["served"],0)
            self.assertTrue(all(f[1]==frames[0][1] for f in frames))
        self.assertTrue(all(f==traces[0][0] for f in traces[0]))
        self.assertNotEqual(traces[1][-1],traces[2][-1])
        self.assertEqual(w,before)

    def test_beacon_is_weaker_than_data_and_conveys_no_global_graph(self):
        # Ground relay at x=0 and one aircraft at 50 m, above pilot but below data threshold.
        w=generate(dict(CASE["config"],drones=1,users=0,relief=0,density=0))
        w["nodes"]=[["GW",0,3000,2000],["U01",5000,3000,2000]]
        f=initial(w)
        stats=frame_metrics(w,f,DEFAULT_RADIO)
        self.assertEqual(stats["stats"]["online"],0)
        msgs=received(w,f,DEFAULT_RADIO)
        self.assertEqual(msgs[0][0].sender,"GW")
        self.assertLess(msgs[0][0].margin,0)
        self.assertEqual(received(w,f,DEFAULT_RADIO,0)[0],())
        self.assertEqual(received(w,f,dict(DEFAULT_RADIO,failed="U01"))[0],())
        self.assertLess(action("cooperative",sense(w,f,0,0),msgs[0])[0],0)
        with self.assertRaises(FrozenInstanceError):
            msgs[0][0].rank=42
        self.assertEqual(set(vars(msgs[0][0])),{"sender","dx","dy","margin","rank","parent"})
        w["nodes"][0][1]=11900
        f[0][1]=500
        self.assertEqual(received(w,f,DEFAULT_RADIO)[0],())

    def test_neighbor_broadcast_and_failure(self):
        w=generate(dict(CASE["config"],drones=3,users=0,relief=0,density=0))
        w["nodes"]=[["GW",0,0,2000],["U01",4000,0,2000],["U02",8000,0,2000],["U03",11900,0,2000]]
        msgs=received(w,initial(w),DEFAULT_RADIO)
        self.assertEqual([(b.sender,b.rank,b.parent) for b in msgs[2] if b.margin>=0],[("U02",2,"U01")])
        self.assertEqual([(b.sender,b.rank) for b in msgs[2] if b.margin<0],[("U01",1)])
        off=received(w,initial(w),dict(DEFAULT_RADIO,failed="U01"))
        self.assertEqual(off[0],())
        self.assertTrue(all(b.rank is None for b in off[2]))
        self.assertTrue(all(b.sender!="U01" for packet in off for b in packet))

    def test_nearby_stationary_peer_blocks_closing_candidate(self):
        w=generate(dict(CASE["config"],drones=2,users=1,relief=0,density=0))
        w["nodes"]=[["GW",0,0,0],["U01",3000,3000,2000],["U02",3450,3000,2000],["P001",4000,3000,150]]
        f=initial(w)
        self.assertEqual(action("greedy",sense(w,f,0,0),()),(0,0,0))
        f[1][1]=4000
        self.assertEqual(action("greedy",sense(w,f,0,0),()),(60,0,0))

    def test_single_failed_and_empty(self):
        c=dict(SHORT,config=dict(CASE["config"],drones=1,users=0),radio=dict(CASE["radio"],failed="U01"))
        for x in compare(c)["runs"]:
            self.assertEqual(x["summary"]["state"],"no_baseline")
            for k in ("average_pct","end_ok","recovery_s"):
                self.assertIsNone(x["summary"][k])
            self.assertEqual(x["summary"]["distance_m"],0)
        for x in compare(dict(SHORT,radio=dict(DEFAULT_RADIO)))["runs"]:
            self.assertEqual(x["summary"]["state"],"no_fault")

    def test_api_and_input_limits(self):
        def post(o):
            return request("/api/v1/deploy","POST",canonical(o))
        result=compare(SHORT)
        self.assertEqual(json.loads(post(SHORT)[1]),result)
        self.assertEqual([x["policy"] for x in result["runs"]],["fixed","greedy","cooperative"])
        self.assertEqual(result["runs"][0]["summary"]["state"],"not_recovered")
        for invalid in [None,{},dict(SHORT,steps=True),dict(SHORT,steps=601),dict(SHORT,fault_step=0),
                        dict(SHORT,fault_step=19),dict(SHORT,radio=dict(DEFAULT_RADIO,failed="GW")),
                        dict(SHORT,actions=[]),dict(SHORT,config=None)]:
            self.assertEqual(post(invalid)[0],400)
