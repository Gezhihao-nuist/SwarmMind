"""Two deterministic training stages. Resume B from checkpoint A or run both phases."""
import argparse
import json
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.rescue import Model, DEFAULTS, execute

STAGES={'A':['plain','bamboo','hills'],'B':['city']}


def train(model,phase,output):
    if model.episodes != (0 if phase=='A' else 60):
        raise ValueError('训练阶段与检查点不一致')
    for i in range(60):
        kinds=STAGES[phase]
        r=dict(DEFAULTS,seed=11001+(i%20)+(20 if phase=='B' else 0),kind=kinds[i%len(kinds)],
               policy='learned',fault=('U02','U01','U05')[(i//4)%3])
        execute(r,model,train=True,details=False)
    data=model.dump()
    print(phase,'episodes',data['episodes'],'states',len(data['table']),
          'updates',sum(map(sum,data['visits'].values())),flush=True)
    target=output/('stage-'+phase+'.json')
    target.write_bytes((json.dumps(data,sort_keys=True,indent=2)+'\n').encode())
    return Model(json.loads(target.read_text('utf8')))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('output',type=Path)
    p.add_argument('--resume',type=Path,help='stage-A.json')
    args=p.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    a=Model(json.loads(args.resume.read_text('utf8'))) if args.resume else train(Model(),'A',args.output)
    train(a,'B',args.output)
