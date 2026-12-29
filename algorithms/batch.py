"""Deterministic W05 paired trials. The case, not the strategy row, is the unit."""
from statistics import median
from .world import DEFAULT, generate
from .radio import DEFAULT_RADIO, q
from .deploy import run, POLICIES, STEP_MS

SCHEMA = "swarmmind.batch/1"
MODEL = "W05.1"
PRESETS = dict(bamboo=(12,64), plain=(2,24), city=(2,75), hills=(29,53))
FAULTS = tuple(f"U{i:02d}" for i in range(1,11))
ARMS = (*POLICIES, "pilot0", "pilot3", "unguarded", "delay1", "loss20")


def check(plan):
    if type(plan) is not dict or set(plan) != {"kinds","seeds","faults","fault_step","steps"}:
        raise ValueError("批次字段不符")
    count = 1
    for key, valid in (("kinds", lambda v:type(v) is str and v in PRESETS),
                       ("seeds", lambda v:type(v) is int and 0 <= v <= 4294967295),
                       ("faults", lambda v:type(v) is str and v in FAULTS)):
        values = plan[key]
        if (type(values) is not list or not 1 <= len(values) <= 96
                or not all(map(valid,values)) or len(set(values)) != len(values)):
            raise ValueError("无效或重复的批次参数 "+key)
        count *= len(values)
    k,n = plan["fault_step"],plan["steps"]
    if type(k) is not int or type(n) is not int or not 1 <= k <= n <= 600:
        raise ValueError("事件步和总步数无效")
    if count > 96 or count*n > 11520:
        raise ValueError("请缩小批量实验规模")


def specs(plan):
    check(plan)
    for kind in plan["kinds"]:
        relief,density = PRESETS[kind]
        for seed in plan["seeds"]:
            config = dict(DEFAULT, kind=kind, seed=seed, relief=relief, density=density)
            for fault in plan["faults"]:
                yield dict(config=config,radio=dict(DEFAULT_RADIO,failed=fault),
                           steps=plan["steps"], fault_step=plan["fault_step"])


def stats(rows):
    times = [r["recovery_s"] for r in rows if r["state"]=="recovered"]
    def mean(field):
        return q(sum(round(r[field]*1e6) for r in rows)/(len(rows)*1e6))
    def count(state):
        return sum(r["state"]==state for r in rows)
    return dict(n=len(rows),eligible=len(times)+count("not_recovered"),
                recovered=len(times),stable_end=sum(r["state"]=="recovered" and r["end_ok"] is True for r in rows),
                no_drop=count("no_drop"), no_baseline=count("no_baseline"),
                median_s=median(times) if times else None,
                average_pct=mean("average_pct"),early_pct=mean("early_pct"),
                distance_m=mean("distance_m"),holds=sum(r["holds"] for r in rows))


def aggregate(rows):
    goals = {}
    for arm in ARMS:
        groups = [r for r in rows if r["policy"]==arm]
        goals[arm] = stats(groups)
        delta = [round(x["average_pct"]*1e6)-round(y["average_pct"]*1e6)
                 for x,y in zip(groups,rows[1::len(ARMS)])]
        goals[arm].update(delta_pp=q(sum(delta)/(len(delta)*1e6)),
                          wins=sum(x>0 for x in delta),losses=sum(x<0 for x in delta))
    return goals


def case(spec):
    w = generate(spec["config"])
    rows = []
    k = spec["fault_step"]
    for arm in ARMS:
        policy = arm if arm in POLICIES else "cooperative"
        pilot = {"pilot0":0,"pilot3":3}.get(arm,6)
        result,_ = run(w,spec,policy,pilot,variant=arm)
        early = result["series"][k:k+21]
        rows.append(dict(kind=w["config"]["kind"],seed=w["config"]["seed"],
                         fault=spec["radio"]["failed"],policy=arm,**result["summary"],
                         early_pct=q(100*sum(v["served"] for v in early)/(len(early)*w["config"]["users"]))))
    return rows


def execute(plan):
    rows = [r for spec in specs(plan) for r in case(spec)]
    return dict(schema=SCHEMA, model=MODEL, step_ms=STEP_MS, request=plan,
                rows=rows,summary=aggregate(rows))


def verify(report):
    result = execute(report.get("request") if isinstance(report,dict) else None)
    # JSON may round-trip 2.0 as 2. Compare values but never coerce true to 1.
    def same(a,b):
        if type(a) in (float,int) and type(b) in (float,int):
            return a==b
        if type(a) is not type(b):
            return False
        if isinstance(a,dict):
            return a.keys()==b.keys() and all(same(a[k],b[k]) for k in a)
        if isinstance(a,list):
            return len(a)==len(b) and all(same(x,y) for x,y in zip(a,b))
        return a==b
    if not same(result,report):
        raise ValueError("批量结果与复算不一致")
    return result
