"""Post hoc frame audit for ADR-07b. Only aggregate rows marked as affected at the fault."""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import csv
import json
import sys
from collections import Counter
from statistics import mean, median

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.rescue import K, T, POLICIES, DEFAULTS, execute


def audit(row):
    req={key:type(value)(row[key]) for key,value in DEFAULTS.items()}
    data=execute(req)
    s=data['summary']
    for key,value in s.items():
        if row[key]!=('' if value is None else str(value)):
            raise ValueError((key,req))
    f=data['frames']
    target=(9*f[K-1]['served']+9)//10
    assert target>f[K]['retained']
    good=[r['retained']>=target for r in f]
    t0=next((t for t in range(K+2,T+1) if all(good[t-2:t+1])),None)
    assert (None if t0 is None else (t0-K)/2)==s['recovery_s']
    misses=good[t0+1:].count(False) if t0 is not None else None
    return dict(kind=req['kind'],seed=req['seed'],fault=req['fault'],policy=req['policy'],
                target=target,confirmed_step=t0,post_samples=None if misses is None else T-t0,
                post_misses=misses,end_retained=f[T]['retained'],
                retained_user_fraction=round(mean(r['retained']/s['baseline'] for r in f[K:]),6))


def run(output):
    with (ROOT/'evidence/W07/confirm/trials.csv').open(encoding='utf8',newline='') as f:
        rows=[r for r in csv.DictReader(f) if r['state'] in ('recovered','not_recovered')]
    assert Counter(r['policy'] for r in rows)=={p:20 for p in POLICIES}
    with ProcessPoolExecutor(max_workers=3) as pool:
        trials=list(pool.map(audit,rows))
    output.mkdir(exist_ok=True,parents=True)
    with (output/'retention.csv').open('w',encoding='utf8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(trials[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(trials)
    report={}
    for policy in POLICIES:
        group=[r for r in trials if r['policy']==policy]
        recovered=[r for r in group if r['confirmed_step'] is not None]
        report[policy]=dict(affected=len(group),confirmed=len(recovered),
            zero_later_misses=sum(r['post_misses']==0 and r['post_samples']>0 for r in recovered),
            no_later_samples=sum(r['post_samples']==0 for r in recovered),
            median_s=median((r['confirmed_step']-K)/2 for r in recovered) if recovered else None,
            mean_retained_pct=round(100*mean(r['retained_user_fraction'] for r in group),4))
        print(policy,report[policy])
    (output/'retention.json').write_bytes((json.dumps(report,indent=2,sort_keys=True)+'\n').encode())


if __name__=='__main__':
    run(Path(sys.argv[1]))
