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
from backend.app import VERSION,STATIC

def main():
    subprocess.run([sys.executable,"-B",str(ROOT/"ops/check_files.py")],check=True)
    print("SwarmMind",VERSION,platform.system(),platform.machine(),platform.python_version())
    for url in ("/","/lab.html","/demo.html"):
        if not STATIC[url].is_file():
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
    print("PASS: W04 default and W05 aggregate plus 4 cases / 32 records. No browser or other OS checked.")

if __name__=="__main__":
    main()
