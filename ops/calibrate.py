"""Fit constant RX offset and link shadow spread to separate surveyed links (CSV)."""
import argparse
import csv
import json
import math
from statistics import mean, stdev

FIELDS={'link_id','split','reference_dbm','measured_dbm'}


def fit(rows):
    groups={'fit':[],'check':[]}
    seen=set()
    for r in rows:
        if set(r)!=FIELDS or r['split'] not in groups or not r['link_id'] or r['link_id'] in seen:
            raise ValueError('需要互斥的链路编号与 fit/check 划分')
        seen.add(r['link_id'])
        a,b=float(r['reference_dbm']),float(r['measured_dbm'])
        if not (-200<=a<=50 and -200<=b<=50):
            raise ValueError('接收功率异常')
        groups[r['split']].append(b-a)
    train,test=groups['fit'],groups['check']
    if min(len(train),len(test))<3:
        raise ValueError('fit、check 至少分别提供三条独立链路')
    offset,spread=mean(train),stdev(train)
    if abs(offset)>20 or spread>12:
        raise ValueError('超出本模型参数范围，请检查链路和单位')
    def rmse(bias):
        return math.sqrt(mean((x-bias)**2 for x in test))
    return dict(fit=len(train),check=len(test),offset_db=round(offset,6),shadow_db=round(spread,6),
                before_rmse_db=round(rmse(0),6),after_rmse_db=round(rmse(offset),6))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('csv')
    with open(parser.parse_args().csv,encoding='utf-8-sig',newline='') as f:
        print(json.dumps(fit(csv.DictReader(f)),indent=2))
