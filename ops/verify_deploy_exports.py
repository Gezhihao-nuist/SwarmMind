"""Compare a browser report and its two CSV files with a fresh Python execution."""
import argparse
import csv
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from algorithms.deploy import POLICIES, SCHEMA, check, run
from algorithms.motion import STEP_MS
from algorithms.world import generate
from backend.app import same_snapshot

METRICS = "policy,step,time_s,failed,served,retained,access,online,sum_mbps,distance_m,holds"
TRACE = "policy,step,time_s,failed,id,x_cm,y_cm,z_cm,vx_cm_step,vy_cm_step,vz_cm_step,hold"


def verify(path, header, expected):
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = csv.reader(f)
        if next(rows, []) != header.split(","):
            raise ValueError(f"{path.name} 列名错误")
        count = 0
        for count, target in enumerate(expected, 1):
            row = next(rows, [])
            if len(row) != len(target):
                raise ValueError(f"{path.name} 第 {count} 条缺失或列数错误")
            for key, cell, ref in zip(header.split(","), row, target):
                value = float(cell) if isinstance(ref, float) else int(cell) if isinstance(ref, int) else cell
                if value != ref:
                    raise ValueError(f"{path.name} 第 {count} 条 {key} 不一致")
        if next(rows, None) is not None:
            raise ValueError(f"{path.name} 存在额外行")
    print(path.name, count, "rows PASS")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("report", type=Path, nargs="?", default=ROOT/"evidence/W04/browser.json")
    path = parser.parse_args().report
    report = json.loads(path.read_text("utf-8"))
    spec = report["request"]
    check(spec)
    world = generate(spec["config"])
    trials = [run(world, spec, label) for label in POLICIES]
    if not same_snapshot(report, dict(schema=SCHEMA, request=spec, step_ms=STEP_MS,
                                      runs=[r for r, _ in trials])):
        raise ValueError("部署 JSON 与复算不一致")
    print(path.name, "report PASS")

    def rows(trace):
        for data, frames in trials:
            for row, frame in zip(data["series"], frames):
                step = row["step"]
                failed = spec["radio"]["failed"] if step >= spec["fault_step"] else ""
                start = [data["policy"], step, step*STEP_MS/1000, failed]
                if trace:
                    for node in frame:
                        yield start + node
                else:
                    yield start + [row[k] for k in METRICS.split(",")[4:]]

    verify(path.with_name(path.stem+"-metrics.csv"), METRICS, rows(False))
    verify(path.with_name(path.stem+"-trace.csv"), TRACE, rows(True))


if __name__ == "__main__":
    main()
