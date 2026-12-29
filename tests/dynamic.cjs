'use strict';
const assert=require('node:assert/strict'), {spawnSync}=require('node:child_process');
require('../frontend/dynamic.js');
const D=global.Swarm.Dynamic, base=require('../examples/dynamic.json');
const cases=[base,{...base,size_m:500,users:64,seed:78,fixed_pct:0,events:[
  {at:0,kind:'flood'},{at:100,kind:'storm'},{at:120,kind:'storm'},
  {at:300,kind:'outage',uav:8},{at:330,kind:'outage',uav:8}]},
  {...base,size_m:2000,users:96,seed:999999,fixed_pct:100,events:[{at:598,kind:'outage',uav:64}]}];
for (const cfg of cases) {
  const run=D.simulate(cfg);
  const proc=spawnSync(process.env.PYTHON||'python3',['-c',`
import json, sys
from algorithms.dynamic import *
c=json.load(sys.stdin)
s=Scene(c)
f=Fleet(s,'adaptive')
history=[]
for t in range(0,602,2):
    p,w=s.step(t)
    f.step(s,t,p,w)
    history.append([p,w,f.drones.copy(),f.parent,f.via.copy(),f.gap.copy()])
print(json.dumps([execute(c),history]))
`],{input:JSON.stringify(cfg),encoding:'utf8',maxBuffer:16*1024*1024});
  assert.equal(proc.status,0,proc.stderr);
  const [data,history]=JSON.parse(proc.stdout);
  assert.deepEqual(run.data,data);
  run.frames.forEach(({people,w,adaptive:a},k)=>{
    assert.deepEqual([people,w,a.drones,a.parent,a.via,a.gap],history[k]);
    a.drones.forEach((p,i)=>{
      if (!k) return;
      const q=run.frames[k-1].adaptive.drones[i];
      const speed=w.off.includes(i+1)?0:D.wet(q,w.fronts,cfg.size_m)?5:12;
      assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<=speed);
    });
    a.via.forEach((v,i)=>{
      if (v) {
        assert.ok(a.parent[v-1]>=0 && !w.off.includes(v));
        const [x,y]=a.drones[v-1];
        assert.ok((x-people[i][0])**2+(y-people[i][1])**2<=D.ACCESS);
      }
      if (k && i<run.fixed && !w.off.length && run.frames[k-1].adaptive.via[i]) assert.ok(v);
    });
  });
  console.log('Matched',cfg.size_m,'m',cfg.users,'users',history.length,'frames');
}
for (const bad of [null,[],{...base,events:[{at:1,kind:'storm'}]},{...base,seed:'42'}])
  assert.throws(()=>D.simulate(bad));
