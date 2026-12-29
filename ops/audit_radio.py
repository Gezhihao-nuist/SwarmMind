"""Rebuild selected examples and measures without changing any release file."""
from pathlib import Path
import sys
import json

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.radio import DEFAULT_RADIO, budget, evaluate, radio_snapshot
from algorithms.world import DEFAULT


def audit():
    r = DEFAULT_RADIO
    gw, end = ["GW",0,0,2000],["P",10000,0,2000]
    curve = []
    for metres in (1,10,40,80,100,200):
        end[1] = 100*metres
        for backhaul in (False,True):
            link = budget(gw,end,[],r,backhaul)
            curve.append([metres,int(backhaul),*(link[k] for k in
                         ("loss_db","rx_dbm","noise_dbm","snr_db","capacity_mbps"))])
    chain = [gw,["U01",4000,0,2000],["U02",8000,0,2000],["P001",8000,0,150]]
    cases = [evaluate(chain,[],dict(r,failed=v)) for v in ("","U01")]
    assert cases[0]["stats"]["served"] == 1 and cases[1]["stats"]["isolated"] == 1
    scenes = []
    for kind,relief,density in (("bamboo",12,64),("plain",2,24),("city",2,75),("hills",29,53)):
        config = dict(DEFAULT,kind=kind,relief=relief,density=density)
        for steps in (0,12,60,120):
            spec = dict(config=config,mode="patrol",steps=steps,radio=r)
            normal = radio_snapshot(spec)
            cut = normal["critical"]
            result = dict(config=config,steps=steps,normal=normal["stats"],critical=cut)
            if cut:
                failure = radio_snapshot(dict(spec,radio=dict(r,failed=cut["id"])))
                assert failure["reference"] == normal["stats"]
                result["failure"] = failure["stats"]
            scenes.append(result)
    trials = []
    for loss in (0,12,24):
        for i in (None,-105,-95,-85):
            spec = dict(config=dict(DEFAULT,kind="city",relief=2,density=75),steps=0,
                        mode="patrol",radio=dict(r,building_db=loss,interference_dbm=i))
            result = radio_snapshot(spec)
            trials.append(dict(loss_db=loss,interference_dbm=i,stats=result["stats"]))
    return dict(schema="swarmmind.radio.audit/1",parameters=r,curve=curve,
                chain=cases,scenes=scenes,city_sweep=trials)


if __name__=="__main__":
    print(json.dumps(audit(),ensure_ascii=True,allow_nan=False,indent=2))
