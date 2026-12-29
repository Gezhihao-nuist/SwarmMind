'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const fs=require('node:fs');
for(const k of ['valley','radio','dynamic','mission'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm,base=require('../examples/mission.json');
assert.deepEqual(S.buildings,require('../models/valley/blocks.json'));
for(const buf of Object.values(S.landscape)){
  const mesh=require('node:zlib').gunzipSync(Buffer.from(buf,'base64'));
  assert.equal(mesh.length,8+mesh.readUInt32LE(0)*12+mesh.readUInt32LE(4)*15);
}
for(const cfg of [base,{...base,users:20,size_m:500,access_dbm:5,backhaul_dbm:15,fixed_pct:100,events:[]},
    {...base,seed:7331,size_m:2000,users:120,access_dbm:20,backhaul_dbm:30,fixed_pct:0},
    {...base,seed:1245,size_m:500,users:15,events:Array.from({length:9},(_,i)=>({kind:'outage',at:0,uav:i+1}))}]){
 const sim=S.Mission.simulate(cfg);
 const result=spawnSync(process.env.PYTHON||'python3',['-c',`
import json,sys
from algorithms import mission as m
from algorithms import dynamic as d
c=json.load(sys.stdin)
s,r=m.prepare(c)
fleet=d.Fleet(s,'adaptive')
checks=[]
for t in range(0,601,2):
    p,w=s.step(t)
    fleet.step(s,t,p,w,r)
    checks.append([fleet.drones.copy(),fleet.parent,fleet.via.copy(),fleet.gap.copy()])
print(json.dumps([m.execute(c),checks]))
`],{encoding:'utf8',input:JSON.stringify(cfg),maxBuffer:24*1024*1024});
 assert.equal(result.status,0,result.stderr);
 const [data,checks]=JSON.parse(result.stdout);
 assert.deepEqual(sim.data,data);
 sim.frames.forEach((f,i)=>{
   const a=f.adaptive;
   assert.deepEqual([a.drones,a.parent,a.via,a.gap],checks[i]);
   for(const v of a.margins)assert.ok(v===null||v>=0);
 });
 if(cfg===base)assert.deepEqual(data,JSON.parse(fs.readFileSync('evidence/W09/default.json','utf8')));
 console.log('3D mission matched',cfg.size_m,cfg.seed,sim.frames.length);
}
