"""Build searchable name aliases from GeoNames CN.zip. Usage: python3 ops/names.py <path to CN.zip>."""
import sys,re,json,zipfile
from pathlib import Path
out=[]
with zipfile.ZipFile(sys.argv[1]).open('CN.txt') as f:
    for b in f:
        r=b.decode().split('\t')
        if r[7] not in ('ADM1','ADM2','ADM3','ADM4','PPLA4','PPLA3','PPLA2','PPLA','PPLC'):
            continue
        names=[n for n in r[3].split(',') if re.fullmatch('[一-龥]{2,15}',n)]
        if not names or not (72<=float(r[5])<=136 and 3<=float(r[4])<=55):
            continue
        out.append(['|'.join(names[:5]),float(r[5]),float(r[4]),r[2]])
Path('frontend/names.js').write_text('// GeoNames CC BY 4.0, China subset. See docs/REGION.md\nglobalThis.Swarm.regionalNames='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
print(len(out),'indexed names')
