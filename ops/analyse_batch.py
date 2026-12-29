"""Create portable companion files from a W05 CLI report. No network, no third-party packages."""
import argparse
import csv
import json
from pathlib import Path
from statistics import stdev
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.batch import aggregate, ARMS, check, MODEL, SCHEMA

def main():
    a=argparse.ArgumentParser()
    a.add_argument("report",type=Path)
    a.add_argument("output",type=Path)
    args=a.parse_args()
    obj=json.loads(args.report.read_text(encoding="utf-8-sig"))
    p=obj["request"]
    check(p)
    rows=obj["rows"]
    order=[(k,s,f,arm) for k in p["kinds"] for s in p["seeds"] for f in p["faults"] for arm in ARMS]
    if (obj["model"]!=MODEL or obj["schema"]!=SCHEMA or
            [(r["kind"],r["seed"],r["fault"],r["policy"]) for r in rows]!=order or obj["summary"]!=aggregate(rows)):
        raise ValueError("批次结构、顺序或汇总不符")
    d=args.output
    d.mkdir(parents=True,exist_ok=True)
    fields="kind seed fault policy baseline target at_fault end_served end_retained minimum average_pct early_pct distance_m holds state recovery_s end_ok".split()
    with (d/"samples.csv").open("w",encoding="utf8",newline="") as f:
        w=csv.writer(f,lineterminator="\n")
        w.writerow(fields)
        for r in rows:
            w.writerow([str(r[k]).lower() if type(r[k]) is bool else r[k] for k in fields])
    data={}
    for key in ("kind","seed","fault"):
        data[key]={str(v):aggregate([r for r in rows if r[key]==v]) for v in p[key+"s"]}
    delta=[v["cooperative"]["delta_pp"] for v in data["seed"].values()]
    data["paired_pp"]=dict(minimum=min(delta),maximum=max(delta),sample_sd=round(stdev(delta),6) if len(delta)>1 else None)
    (d/"groups.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    # Compact offline copy. Only compiled as a script when the maintainer explicitly includes it.
    payload={**obj,"rows":[[r[k] for k in fields] for r in rows]}
    text=json.dumps(payload,separators=(",",":"),ensure_ascii=True)
    source="// Generated from validation.json by ops/analyse_batch.py\n(function(S){\n"
    source+="  const keys="+json.dumps(fields)+",data="+text+";\n"
    source+="  data.rows=data.rows.map(row=>Object.fromEntries(keys.map((key,i)=>[key,row[i]])));\n"
    source+="  S.archive=data;\n})(globalThis.Swarm);\n"
    (d/"archive.js").write_text(source,encoding="utf8")
    print(len(rows),"rows",data["paired_pp"])

if __name__=="__main__":
    main()
