"""Frozen paired tests. Recreate files outside the repository in a new output directory."""
import argparse
import csv
from concurrent.futures import ProcessPoolExecutor
from itertools import product
import json
from pathlib import Path
from statistics import mean
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.rescue import DEFAULTS, execute, Model, FILE, ORIGINAL, POLICIES
from algorithms.batch import PRESETS


def stages():
    return {'A':Model(json.loads((ROOT/'evidence/W07/stage-A.json').read_text('utf8'))),
            'B':Model(json.loads(FILE.read_text('utf8')))}


def plans(confirm=False):
    if confirm:
        for kind,seed,fault,policy in product(PRESETS,range(41001,41007),('U01','U02','U05'),POLICIES):
            yield 'confirm','B',dict(DEFAULTS,kind=kind,seed=seed,fault=fault,policy=policy)
        return
    for kind,seed,phase in product(PRESETS, (21001,21002), ('A','B')):
        yield 'retention',phase,dict(DEFAULTS,kind=kind,seed=seed,policy='learned')
    old=json.loads((ROOT/'evidence/W05/validation.json').read_text('utf8'))
    for row in old['rows']:
        if row['policy']=='cooperative' and row['state'] in ('recovered','not_recovered'):
            for policy in ('cooperative','search','learned'):
                yield 'regression','B',dict(DEFAULTS,kind=row['kind'],seed=row['seed'],fault=row['fault'],policy=policy)
    for kind,seed,fault,policy in product(PRESETS,range(31001,31007),('U01','U02','U05'),ORIGINAL):
        yield 'fresh','B',dict(DEFAULTS,kind=kind,seed=seed,fault=fault,policy=policy)
    for kind,seed,pilot,policy in product(PRESETS,range(31001,31004),(0,3,6),('cooperative','search','learned')):
        yield 'fading','B',dict(DEFAULTS,kind=kind,seed=seed,pilot_db=pilot,policy=policy,profile='fading')


def run(job):
    suite,phase,r=job
    global MODELS
    if not MODELS:
        MODELS=stages()
    return dict(suite=suite,phase=phase if r['policy']=='learned' else '-',**r,
                **execute(r,MODELS[phase],details=False)['summary'])


MODELS={}


def aggregate(rows):
    damaged=[r for r in rows if r['state'] in ('recovered','not_recovered')]
    recovered=[r for r in damaged if r['state']=='recovered']
    def avg(key,group=rows):
        return round(mean(r[key] for r in group),4) if group else None
    return dict(n=len(rows),eligible=len(damaged),recovered=len(recovered),
                end=sum(r['end_ok'] for r in recovered),coverage=avg('average_pct'),
                damaged_coverage=avg('average_pct',damaged),delivery=avg('delivery_pct'),
                distance=avg('distance_m'),holds=sum(r['holds'] for r in rows))


def report(rows):
    groups={}
    for r in rows:
        name='/'.join([r['suite'],r['phase'],r['policy'],str(r['pilot_db'])])
        for key in (name,name+'/'+r['kind']):
            groups.setdefault(key,[]).append(r)
    # Identical initial conditions for every matched comparison.
    initial={}
    for r in rows:
        key=tuple(r[k] for k in ('suite','kind','seed','fault'))
        state=(r['baseline'],r['at_fault'],r['target'])
        assert initial.setdefault(key,state)==state
    return {k:aggregate(g) for k,g in groups.items()}


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--jobs',type=int,default=3)
    parser.add_argument('--confirm',action='store_true',help='ADR-07b additional untouched cohort')
    a=parser.parse_args()
    a.output.mkdir(parents=True,exist_ok=True)
    jobs=list(plans(a.confirm))
    print('plans',len(jobs),flush=True)
    with ProcessPoolExecutor(max_workers=a.jobs) as pool:
        results=[]
        with (a.output/'trials.csv').open('w',encoding='utf8',newline='') as file:
            for i,row in enumerate(pool.map(run,jobs)):
                if not i:
                    writer=csv.DictWriter(file,fieldnames=list(row),lineterminator='\n')
                    writer.writeheader()
                writer.writerow(row)
                results.append(row)
                if i%25==0:
                    file.flush()
                    print(i,row['suite'],flush=True)
    stats=report(results)
    (a.output/'results.json').write_bytes((json.dumps(stats,sort_keys=True,indent=2)+'\n').encode())
    for k,v in stats.items():
        if k.count('/')==3:
            print(k,v)
