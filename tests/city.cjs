'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
for(const k of ['valley','city-kit','radio','dynamic','city','mission'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm,C=S.City,base=require('../examples/city.json');
assert.deepEqual(S.cityBoxes,require('../models/city/blocks.json'));
assert.deepEqual(C.template('harbor'),base.city);
assert.throws(()=>S.Mission.simulate({...base,city:C.template('blank')}));
for(const key of ['harbor','valley','plain','random']){
 const city=C.template(key),cfg={...base,city};
 if(key!=='harbor'){
   cfg.users=40;
   if(key==='valley'){cfg.size_m=2000;city.closure=24;}
   if(key==='plain'){cfg.size_m=500;cfg.events=[{kind:'flood',at:0}];}
   if(key==='random'){cfg.fixed_pct=100;city.gateway=0;cfg.backhaul_dbm=19;}
 }
 const sim=S.Mission.simulate(cfg);
 const result=spawnSync(process.env.PYTHON||'python3',['-c',`
import json,sys
from algorithms import mission as m
c=json.load(sys.stdin)
s,r=m.prepare(c)
checks=[]
for t in range(0,601,2):
    p,w=s.step(t)
    checks.append([p,s.arrived.copy(),s.waiting])
print(json.dumps([m.execute(c),checks]))
`],{encoding:'utf8',input:JSON.stringify(cfg),maxBuffer:24*1024*1024});
 assert.equal(result.status,0,result.stderr);
 const [data,checks]=JSON.parse(result.stdout);
 assert.deepEqual(sim.data,data);
 sim.frames.forEach((f,i)=>assert.deepEqual([f.people,f.arrived,f.waiting],checks[i]));
 if(key==='harbor')assert.deepEqual(data,require('../evidence/W10/harbor.json'));
 console.log(key,'301 frames matched, including routes, people and both policies');
}

require('../frontend/builder.js');
const B=S.Builder;
const blank=C.template('blank');
const r=B.stamp(blank,'road',B.selection(blank,'road',[100,400],[900,400]));
assert.deepEqual(r.roads,[41,42,43,44,45,46,47,48]);
const t=B.stamp(r,'t',B.selection(r,'t',[150,350],[350,350]));
const s=B.stamp(t,'s',B.selection(t,'s',null,[850,450]));
const c=B.stamp(s,'cut',B.selection(s,'cut',null,[550,400]));
const cut=require('../examples/cut.json').request;
assert.deepEqual(c,cut.city);
assert.equal(C.graph(c,45).disconnected,3);
const alt=require('../examples/detour.json').request;
assert.equal(C.graph(alt.city,45).disconnected,0);
assert.throws(()=>B.stamp(c,'cut',{roads:[2]}));
assert.equal(B.stamp(c,'bulldoze',{roads:[45]}).closure,null);
assert.equal(B.stamp(c,'gateway',{node:83}).gateway,83);
assert.equal(B.stamp(c,'bulldoze',{cells:[31]}).zones[31],'.');
assert.equal(blank.roads.length,0);
assert.equal(C.bridge(C.template('valley'),24),true);
assert.throws(()=>B.stamp(C.template('valley'),'t',{cells:[]}));
for(const [req,file] of [[cut,'cut'],[alt,'detour']]){
 const a=S.Mission.simulate(req);
 assert.deepEqual(a.data,require('../evidence/W10/'+file+'.json'));
 console.log(file,'waiting at 180 s:',a.frames[90].adaptive.row.waiting);
}
