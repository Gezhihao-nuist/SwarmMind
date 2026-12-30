'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
for(const k of ['valley','city-kit','radio','dynamic','city','streets','mission'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm;
function check(cfg){
 const sim=S.Mission.simulate(cfg);
 const result=spawnSync(process.env.PYTHON||'python3',['-B','-c',`
import json,sys
from algorithms import mission as m,city
c=json.load(sys.stdin)
s,r=m.prepare(c)
checks=[]
for t in range(0,601,2):
    p,w=s.step(t)
    checks.append([p,s.arrived.copy(),s.waiting])
print(json.dumps([city.blocks(c['city']),m.execute(c),checks]))
`],{encoding:'utf8',input:JSON.stringify(cfg),maxBuffer:24*1024*1024});
 assert.equal(result.status,0,result.stderr);
 const [boxes,data,checks]=JSON.parse(result.stdout);
 assert.deepEqual(S.City.blocks(cfg.city),boxes);
 sim.frames.forEach((f,i)=>assert.deepEqual([f.people,f.arrived,f.waiting],checks[i]));
 assert.deepEqual(sim.data,data);
 console.log(cfg.city.name,cfg.size_m,'matched 301 frames, both policies, boxes and paths');
}
check(require('../examples/streets.json').request);
require('../frontend/planning.js');
const P=S.Planning,F=S.Streets;
const cross=P.split([[0,100,200,100,1],[100,0,100,200,2]]);
assert.equal(cross.length,4);
assert.equal(F.graph({...P.template('blank'),streets:cross}).adj.get(F.node(100,100)).length,4);
assert.equal(P.split([...cross,...cross]).length,4);
const circle=P.stroke([500,500],[650,500],'circle',2);
assert.deepEqual(circle[0].slice(0,2),circle.at(-1).slice(2,4));
const blank=P.template('blank'),curve=P.stroke([30,400],[960,400],'curve');
const arc=P.stamp(blank,'road',{rows:curve});
const lots=P.parcels(arc);
assert(lots.length>15);
const homes=P.stamp(arc,'t',{selected:lots.slice(0,4)});
const ready=P.stamp(homes,'s',{selected:[lots.at(-1)]});
assert.throws(()=>P.stamp(ready,'road',{rows:[[...lots[0].slice(0,2),900,800,1]]}));
assert.equal(S.City.graph(ready).disconnected,0);
const cfg=require('../examples/bay.json').request;
assert.deepEqual(P.template('harbor'),cfg.city);
check(cfg);
check({...cfg,city:ready,users:36,size_m:500,events:cfg.events.slice(0,2)});
for(const kind of ['valley','plain']){
 const city=P.template(kind);
 assert.equal(S.City.graph(city).disconnected,0);
 check({...cfg,city,users:46,size_m:kind==='valley'?2000:1000});
}
