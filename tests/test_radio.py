import copy
import json
import unittest
from pathlib import Path
from algorithms.radio import DEFAULT_RADIO, budget, evaluate, radio_snapshot
if __package__:
    from .test_api import request
else:
    from test_api import request
from backend.app import canonical

CASE = json.loads((Path(__file__).resolve().parents[1]/"examples/radio.json").read_text())
GW = ["GW", 0, 0, 2000]
U1 = ["U01", 4000, 0, 2000]
U2 = ["U02", 8000, 0, 2000]
P = ["P001", 8000, 0, 150]


def chain(*nodes, **edits):
    return evaluate([GW, *nodes], [], dict(DEFAULT_RADIO, **edits))


class RadioTests(unittest.TestCase):
    def test_hand_100_metres(self):
        end = ["P", 10000, 0, 2000]
        a = budget(GW, end, [], DEFAULT_RADIO, False)
        self.assertAlmostEqual(a["loss_db"], 80.052008, places=5)
        self.assertAlmostEqual(a["noise_dbm"], -96.975187, places=5)
        self.assertAlmostEqual(a["snr_db"], 16.923179, places=5)
        self.assertEqual(a["snr_db"], a["sinr_db"])
        b = budget(GW, end, [], DEFAULT_RADIO, True)
        self.assertAlmostEqual(b["capacity_mbps"], 108.629462, places=5)
        noisy = budget(GW, end, [], dict(DEFAULT_RADIO, interference_dbm=-97), False)
        self.assertAlmostEqual(noisy["snr_db"]-noisy["sinr_db"], 2.998, places=2)

    def test_cut_relay_is_not_service(self):
        ok = chain(U1, U2, P)
        self.assertEqual(ok["routes"]["U02"], ["U02","U01","GW"])
        self.assertEqual(ok["critical"], {"id":"U01","lost":1})
        self.assertEqual(ok["stats"]["coverage_pct"], 100)
        self.assertAlmostEqual(ok["stats"]["share_mbps"], 160.939421/2, places=5)
        lost = chain(U1, U2, P, failed="U01")
        self.assertEqual(lost["stats"]["access_pct"], 100)
        self.assertEqual(lost["stats"]["coverage_pct"], 0)
        self.assertEqual(lost["stats"]["sum_mbps"], 0)
        self.assertEqual(lost["users"][0]["status"], "isolated")
        self.assertEqual(lost["reference"], ok["stats"])

    def test_reroute_and_reassociate(self):
        third = ["U03",4000,500,2000]
        self.assertEqual(chain(U1,U2,third,P,failed="U01")["routes"]["U02"],["U02","U03","GW"])
        # U02 is closer but is 50 m from U01, leaving only U01 online.
        r = chain(U1,["U02",9000,0,2000],["P001",7500,0,150])
        self.assertEqual(r["users"][0]["via"],"U01")
        self.assertEqual(r["stats"]["served"],1)

    def test_zero_and_no_radios(self):
        self.assertIsNone(chain(U1)["stats"]["coverage_pct"])
        self.assertIsNone(chain(U1)["stats"]["access_pct"])
        r = chain(U1,P,failed="U01")
        self.assertIsNone(r["users"][0]["via"])
        self.assertEqual(r["stats"]["outage"],1)
        self.assertEqual(chain(U1,U2,P,min_access_db=50)["stats"]["access"],0)

    def test_tdma_does_not_double_capacity(self):
        s = chain(U1,U2,P,["P002",*P[1:]])["stats"]
        self.assertAlmostEqual(s["sum_mbps"],chain(U1,U2,P)["stats"]["sum_mbps"],places=5)
        self.assertEqual(s["bottleneck"],"backhaul")

    def test_building_geometry(self):
        block = ["block",2000,0,0,300,2100,1]
        b = budget(GW,U1,[block,block],DEFAULT_RADIO,True)
        self.assertTrue(b["blocked"])
        self.assertAlmostEqual(b["loss_db"],79.757543+12,places=5)
        self.assertFalse(budget(GW,U1,[["block",2000,0,0,300,1900,1]],DEFAULT_RADIO,True)["blocked"])
        self.assertFalse(budget(GW,U1,[["block",2000,400,0,300,2100,1]],DEFAULT_RADIO,True)["blocked"])

    def test_reference_and_grid(self):
        original = copy.deepcopy(CASE)
        r = radio_snapshot(CASE)
        self.assertEqual(CASE,original)
        self.assertEqual(r["stats"]["served"],0)
        self.assertGreater(r["stats"]["isolated"],0)
        self.assertGreater(r["reference"]["served"],0)
        self.assertEqual(len(r["grid"]),40)
        self.assertTrue(all(len(row)==40 and max(row)<0 for row in r["grid"]))
        self.assertEqual(r["critical"]["id"],"U02")

    def test_http_and_invalid(self):
        def send(body):
            return request("/api/v1/radio","POST",canonical(body))
        self.assertEqual(json.loads(send(CASE)[1]), radio_snapshot(CASE))
        for key,value in [("failed","GW"),("failed","U11"),("access_dbm",True),
                          ("building_db",-1),("interference_dbm",-45),("extra",10)]:
            self.assertEqual(send(dict(CASE,radio=dict(CASE["radio"],**{key:value})))[0],400)
        for spec in [None,[],dict(CASE,radio=None),dict(CASE,steps=601),
                     dict(CASE,config={}),dict(CASE,frames=[]),dict(CASE,mode="fly")]:
            self.assertEqual(send(spec)[0],400)

    def test_verify_exported_snapshot(self):
        from backend.app import same_snapshot
        snap = radio_snapshot(CASE)
        other = json.loads(canonical(snap))
        self.assertTrue(same_snapshot(snap,other))
        other["stats"]["served"] = False
        self.assertFalse(same_snapshot(snap,other))
        other["stats"]["served"] = 1
        self.assertFalse(same_snapshot(snap,other))

    def test_blocked_alternate_and_threshold(self):
        wall = ["block",2000,0,0,300,2100,1]
        ok = evaluate([GW,U1,P],[wall],dict(DEFAULT_RADIO,building_db=0))
        blocked = evaluate([GW,U1,P],[wall],DEFAULT_RADIO)
        self.assertEqual(ok["stats"]["online"],1)
        self.assertEqual(blocked["stats"]["online"],0)
        self.assertEqual(blocked["stats"]["isolated"],1)
        self.assertEqual(chain(U1,U2,P,min_backhaul_db=25)["stats"]["online"],0)

    def test_audit_examples(self):
        from ops.audit_radio import audit
        from backend.app import same_snapshot
        path = Path(__file__).resolve().parents[1]/"evidence"/"W03"/"audit.json"
        self.assertTrue(same_snapshot(audit(),json.loads(path.read_text("utf-8"))))
