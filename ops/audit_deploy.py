"""Replay preregistered W04 design. Results go to stdout only."""
import json
from pathlib import Path
import sys
from collections import Counter
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.deploy import run,POLICIES
from algorithms.world import generate

PRESETS=dict(bamboo=(12,64),plain=(2,24),city=(2,75),hills=(29,53))


def audit():
    source=json.loads((ROOT/"examples/deploy.json").read_text(encoding="utf-8"))
    rows=[]
    for kind,(relief,density) in PRESETS.items():
        for seed in (2026,42,7,314):
            c=dict(source["config"],kind=kind,relief=relief,density=density,seed=seed)
            w=generate(c)
            spec=dict(source,config=c)
            results={}
            for policy in (*POLICIES,"no_extra_pilot"):
                label=policy if policy in POLICIES else "cooperative"
                data,frames=run(w,spec,label,0 if policy=="no_extra_pilot" else 6)
                results[policy]=data["summary"]
                assert frames[spec["fault_step"]]==frames[0]
                assert all(f[1]==frames[0][1] for f in frames)
            assert len({(s["baseline"],s["at_fault"]) for s in results.values()})==1
            rows.append(dict(config=c,results=results))
    summary={}
    for policy in rows[0]["results"]:
        values=[row["results"][policy] for row in rows]
        summary[policy]=dict(
            counts=dict(Counter(s["state"] for s in values)),
            recovered_but_below_at_end=sum(s["state"]=="recovered" and not s["end_ok"] for s in values),
            mean_pct=round(sum(s["average_pct"] for s in values)/len(rows),6),
            mean_distance_m=round(sum(s["distance_m"] for s in values)/len(rows),6),
            total_holds=sum(s["holds"] for s in values))
    return dict(schema="swarmmind.deployment.audit/1",template=source,summary=summary,items=rows)


if __name__=="__main__":
    print(json.dumps(audit(),indent=2,allow_nan=False))
