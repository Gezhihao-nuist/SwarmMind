"""Archive reproducible W02 traces by digest and independently audit separation."""
import collections
import hashlib
from itertools import combinations
import json
from math import sqrt
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from algorithms.motion import simulate
from algorithms.world import DEFAULT
from backend.app import canonical


def audit(spec):
    trace = simulate(spec)
    stops = collections.Counter()
    closest = float("inf")
    pair = None
    for tick, current in enumerate(trace["frames"][1:], 1):
        stops.update(s[7] for s in current if s[7])
        for a, b in combinations(current, 2):
            # Reverse time from the two END positions, independent floating point oracle.
            x, y, z = a[1]-b[1], a[2]-b[2], a[3]-b[3]
            u, v, w = a[4]-b[4], a[5]-b[5], a[6]-b[6]
            d = u*u+v*v+w*w
            t = min(1, max(0, (x*u+y*v+z*w)/d)) if d else 0
            distance = sqrt((x-t*u)**2 + (y-t*v)**2 + (z-t*w)**2)
            if distance < closest:
                closest = distance
                pair = [a[0],b[0],tick]
    if closest < 200-1e-8:
        raise AssertionError((spec, pair, closest))
    return dict(spec=spec, holds=dict(stops), min_cm=round(closest,6) if pair else None,
                nearest_pair_and_end_tick=pair, trace_sha256=hashlib.sha256(canonical(trace)).hexdigest())


if __name__ == "__main__":
    city = json.loads((ROOT/"examples/patrol.json").read_text("utf-8"))
    specs = [city, dict(city,mode="hover")]
    for kind in ["bamboo", "city", "plain", "hills"]:
        config = dict(DEFAULT, kind=kind, drones=100, users=500, density=100, relief=30, seed=42)
        specs.append(dict(config=config, steps=120, mode="patrol"))
    print(json.dumps([audit(spec) for spec in specs], indent=2, allow_nan=False))
