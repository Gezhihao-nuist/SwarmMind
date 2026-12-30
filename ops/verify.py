"""Local/CI checks. Writes a new timestamped evidence directory under runs/."""
import argparse
import datetime as dt
import hashlib
import json
import os
import platform
from pathlib import Path
import shutil
import statistics
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from algorithms.world import DEFAULT, generate


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--ui', action='store_true', help='requires @napi-rs/canvas')
    parser.add_argument('--require-node', action='store_true')
    args = parser.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    out = ROOT/'runs'/now.strftime('%Y%m%dT%H%M%S%fZ')
    out.mkdir(parents=True)
    status = {'utc':now.isoformat(),'python':platform.python_version(),
              'platform':platform.platform(), 'checks':{}, 'timing_ms':{}}
    def run(key, command):
        p = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           env={**os.environ, 'PYTHON':sys.executable, 'PYTHONUTF8':'1',
                                'PYTHONDONTWRITEBYTECODE':'1'})
        log = p.stdout.decode('utf-8','replace').replace(str(ROOT),'.')
        (out/(key+'.txt')).write_text(log, encoding='utf8')
        status['checks'][key] = 'PASS' if p.returncode == 0 else 'FAIL'
        print(key, status['checks'][key])
        if p.returncode:
            print(log)
    if (ROOT/'.git').exists() and shutil.which('git'):
        status['commit']=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
        status['dirty']=bool(subprocess.check_output(['git','status','--porcelain'],cwd=ROOT))
    run('python',[sys.executable,'-m','unittest','discover','-s','tests','-v'])
    run('golden',[sys.executable,'-m','backend.app','--verify','examples/bamboo-2026.json'])
    if shutil.which('node'):
        status['node']=subprocess.check_output(['node','-v'],text=True).strip()
        run('cross',['node','tests/cross.cjs'])
        run('motion',['node','tests/motion.cjs'])
        run('radio',['node','tests/radio.cjs'])
        run('deploy',['node','tests/deploy.cjs'])
        run('batch',['node','tests/batch.cjs'])
        run('rescue',['node','tests/rescue.cjs'])
        run('dynamic',['node','tests/dynamic.cjs'])
        run('mission',['node','tests/mission.cjs'])
        run('city',['node','tests/city.cjs'])
        run('streets',['node','tests/streets.cjs'])
        run('region',['node','tests/region.cjs'])
        run('terrain',['node','tests/terrain.cjs'])
        if args.ui:
            run('ui',['node','tests/ui.cjs'])
    else:
        status['checks']['cross']='FAIL' if args.require_node else 'SKIP'
    if 'ui' not in status['checks']:
        status['checks']['ui']='FAIL' if args.ui else 'SKIP'
    for kind in ('bamboo','plain','hills','city'):
        config=dict(DEFAULT,kind=kind)
        generate(config)
        elapsed=[]
        for _ in range(21):
            t=time.perf_counter()
            w=generate(config)
            elapsed.append(round(1000*(time.perf_counter()-t),4))
        status['timing_ms'][kind]=dict(objects=len(w['objects']),samples=elapsed,
                median=statistics.median(elapsed),p95=sorted(elapsed)[19])
    status['golden_sha256']=hashlib.sha256((ROOT/'examples/bamboo-2026.json').read_bytes()).hexdigest()
    (out/'report.json').write_text(json.dumps(status,indent=2)+'\n',encoding='utf8')
    print('Report:',out.relative_to(ROOT))
    if 'FAIL' in status['checks'].values():
        sys.exit(1)


if __name__=='__main__':
    main()
