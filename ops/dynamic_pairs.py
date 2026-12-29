"""Emit all 24 registered exploratory pairs. Run from root, redirect stdout to CSV."""
import csv
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from algorithms.dynamic import GRID, execute


def main():
    base = json.loads((ROOT/'examples/dynamic.json').read_text('utf8'))
    out = csv.writer(sys.stdout, lineterminator='\n')
    out.writerow(['size_m','users','fixed','seed','events','policy','served_s','fixed_s',
                  'max_gap_s','handoffs','distance_dm','arrived','end_served'])
    for size, count in [(500,120),(1000,240),(2000,480)]:
        for seed in range(51001,51005):
            for case in ('clear','compound'):
                c = dict(base, size_m=size, seed=seed, users=count, events=[])
                if case == 'compound':
                    c['events'] = [dict(e, uav=(GRID[size]**2+1)//2) if e['kind']=='outage'
                                   else e for e in base['events']]
                for policy, run in execute(c)['runs'].items():
                    z, end = run['summary'], run['series'][-1]
                    out.writerow([size,count,count*30//100,seed,case,policy,z['served_s'],
                                  z['fixed_s'],z['max_gap_s'],z['handoffs'],z['distance_dm'],
                                  end['arrived'],end['served']])
                sys.stdout.flush()


if __name__ == '__main__':
    main()
