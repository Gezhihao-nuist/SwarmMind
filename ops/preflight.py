"""Read-only validation of a complete unpacked distribution, including without Git or Node."""
from pathlib import Path
import sys
import json
import subprocess
import platform
ROOT=Path(__file__).resolve().parents[1]
sys.dont_write_bytecode=True
sys.path.insert(0,str(ROOT))
from algorithms.batch import case,aggregate,specs
from algorithms.deploy import compare
from algorithms.rescue import execute, Model
from algorithms import dynamic, mission
from backend.app import VERSION, STATIC, same_snapshot

def main():
    subprocess.run([sys.executable,"-B",str(ROOT/"ops/check_files.py")],check=True)
    print("SwarmMind",VERSION,platform.system(),platform.machine(),platform.python_version())
    for url in ("/","/index.html","/lab.html","/demo.html","/rescue.html","/dynamic.html"):
        if not STATIC[url].is_file() or STATIC[url] != ROOT/"启动.html":
            raise ValueError("Missing "+url)
    def read(name):
        return json.loads((ROOT/name).read_text(encoding="utf8"))
    if compare(read("examples/deploy.json"))!=read("evidence/W04/default.json"):
        raise ValueError("W04 default mismatch")
    batch=read("evidence/W05/validation.json")
    if aggregate(batch["rows"])!=batch["summary"]:
        raise ValueError("W05 aggregation mismatch")
    for i,request in enumerate(specs(batch["request"])):
        if i in (0,24,48,72) and case(request)!=batch["rows"][8*i:8*i+8]:
            raise ValueError("W05 sample mismatch "+str(i))
    model=Model(read('models/local-q.json'))
    if model.episodes!=120 or sum(map(sum,model.visits.values()))!=23760:
        raise ValueError('W07 training mismatch')
    raw=(ROOT/'frontend/recordings.js').read_text('utf8').split('globalThis.Swarm.recordings=',1)[1]
    rec=json.loads(raw.strip().removesuffix(';'))
    if len(rec)!=72:
        raise ValueError('W07 recording count mismatch')
    for seed,policy,profile in [(701,'search','reference'),(701,'learned','fading'),(601,'staged','reference')]:
        req=dict(read('examples/rescue.json'),seed=seed,policy=policy,profile=profile)
        (saved,)=(r for r in rec if r['request']==req)
        if not same_snapshot(saved,execute(req)):
            raise ValueError('W07 recording mismatch '+policy)
    replay=dynamic.execute(read('examples/dynamic.json'))
    if replay!=read('evidence/W08/default.json'):
        raise ValueError('W08 default mismatch')
    if mission.execute(read('examples/mission.json'))!=read('evidence/W09/default.json'):
        raise ValueError('W09 mission mismatch')
    if mission.execute(read('examples/city.json'))!=read('evidence/W10/harbor.json'):
        raise ValueError('W10 city mismatch')
    if mission.execute(read('examples/bay.json')['request'])!=read('evidence/W11/bay.json'):
        raise ValueError("W11 free streets mismatch")
    req=read('examples/wenchuan.json')['request']
    if mission.execute(req)!=read('evidence/W12/wenchuan.json'):
        raise ValueError("W12 terrain mismatch")
    if mission.execute(read('examples/region.json')['request'])!=read('evidence/W13/region.json'):
        raise ValueError("W13 region mismatch")
    print("PASS: W13 selected region, W12 terrain, W11 free streets, W10 city, W09 unified entry and paired mission, W08 dynamic pair, W04 default, W05 aggregate + 32 records, W07 model + 3 replays. No browser or other OS checked.")

if __name__=="__main__":
    main()
