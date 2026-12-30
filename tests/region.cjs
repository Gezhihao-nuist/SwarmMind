'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
for(const name of ['valley','city-kit','radio','dynamic','city','streets','planning','mission','terrain','geodata','vector-lib','region','regions','surface','relief'])require('../frontend/'+name+'.js');
const S=globalThis.Swarm,R=S.Region,D=S.Dynamic;
for(const size of [500,1000,2000,5000])for(let n=1;n<=144;n++){
 const a=D.formation(size,n);
 assert.equal(a.length,n);
 assert.equal(new Set(a.map(row=>row[0]+':'+row[1])).size,n);
 for(const [x,y,l,t,r,b] of a)assert(x>=l&&x<=r&&y>=t&&y<=b);
}
const config=(city,uavs,users=26)=>({city,size_m:city.geo.size,users,uavs,access_dbm:20,backhaul_dbm:30,fixed_pct:37,seed:2026,events:[{at:60,kind:'storm'},{at:120,kind:'flood'},{at:180,kind:'outage',uav:uavs}]});
function parity(city,n){
 const cfg=config(city,n),sim=S.Mission.simulate(cfg);
 const {status,stdout,stderr}=spawnSync(process.env.PYTHON||'python3',['-B','-c',
  'import json,sys;from algorithms.mission import execute;print(json.dumps(execute(json.load(sys.stdin))["runs"]))'],
  {encoding:'utf8',input:JSON.stringify(cfg),maxBuffer:1e7});
 assert.equal(status,0,stderr);
 const expected=JSON.parse(stdout);
 assert.equal(sim.frames.length,301);
 assert.equal(sim.frames[90].adaptive.parent[n-1],-1);
 for(const policy of ['hold','adaptive']){
   for(const [i,f] of sim.frames.entries()){
     assert.equal(f.people.length,cfg.users);assert.equal(f[policy].drones.length,n);
     assert.deepEqual(f[policy].row,expected[policy].series[i],city.name+' frame '+i);
   }
   assert.deepEqual(sim.data.runs[policy].summary,expected[policy].summary);
 }
 console.log(city.name,n,'UAVs',cfg.users,'people, 602 matched rows');
}
for(const [i,c] of S.regions.entries()){
 const g=c.geo,ctx=g.context;
 const b=R.extent(g.lonE6/1e6,g.latE6/1e6,g.size);
 for(const [u,v,d] of [[b.x,b.y,0],[b.u,b.v,1000]]){
    const p=R.local(b,u,v,14);assert(p.every(x=>Math.abs(x-d)<1e-5));
 }
 assert(ctx.roads.length>=c.streets.length&&ctx.outlines.length===g.buildings.length);
 assert.equal(S.Streets.blocks(c).length,g.buildings.length);
 assert(S.Relief.mesh(c).every(Number.isFinite));
 parity(c,[17,7,13][i]);
}
const field=R.create(['离线剖面对照',110,30,500],Array(289).fill(34),[],'unavailable');
assert.equal(field.geo.layout,'field');assert.equal(field.geo.context.roads.length,0);
assert.equal(S.Streets.blocks(field).length,0);parity(field,3);
const cfg=config(field,3);
for(const uavs of [0,1.1,145,null,true,2])assert.throws(()=>S.Mission.simulate({...cfg,uavs}));
console.log('576 fleet layouts, source bounds, missing roads, invalid counts OK');
