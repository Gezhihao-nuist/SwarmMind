'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
for(const k of ['valley','city-kit','radio','dynamic','city','streets','planning','mission','terrain','geodata','geo-samples','relief'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm,G=S.Geo;
async function main(){
 for(const [x,y] of [[87.62,43.82],[110.34,20.03],[119.2,45.1],[72,55],[136,3]]){
   const [a,b]=G.inverse(...G.project(x,y,13),13);
   assert(Math.abs(x-a)+Math.abs(y-b)<1e-8);
   const h=await G.elevations(x,y,5000,async()=>new Float32Array(65536).fill(120));
   assert(h.length===16641&&h.every(z=>z===120));
 }
 assert.deepEqual(G.clip([-10,100],[1300,100],2),[0,100,1000,100,2]);
 assert.equal(G.clip([-100,0],[-200,0],1),undefined);
 await assert.rejects(G.elevations(110,30,500,async()=>{throw Error('offline');}),/offline/);
 const preset=['测试',110,30,500],flat=Array(289).fill(0);
 const practice=G.create(preset,flat,null);
 assert.equal(practice.geo.layout,'model');
 assert.equal(S.City.problem(S.City.graph(practice)),'');
 assert.equal(G.create(preset,flat,null,'empty').streets.length,0);
 const ridge=flat.map((z,i)=>i%17===8?180:0);
 const a=[150,250],b=[350,250];
 const surface=new S.Terrain.Surface({...practice.geo,heights:ridge});
 assert(surface.blocked(a,b,1.5,112));
 assert(!surface.relay(a,b,1,211278));
 assert.throws(()=>S.Terrain.validate({...practice.geo,heights:[0]}));
 const config=city=>({city,size_m:city.geo.size,users:24,seed:2026,access_dbm:20,backhaul_dbm:30,
    fixed_pct:30,events:[{at:60,kind:'storm'},{at:120,kind:'flood'},{at:180,kind:'outage',uav:7}]});
 assert.throws(()=>S.Mission.simulate({...config(practice),size_m:1000}));
 for(const city of S.samples){
   const cfg=config(city),mesh=S.Relief.mesh(city);
   assert(mesh.length>0&&mesh.length%18===0&&mesh.every(Number.isFinite));
   assert(S.Terrain.view(city.geo).high>S.Terrain.view(city.geo).low);
   assert.equal(city.geo.layout,'osm');
   for(const [x,y,a,b] of S.Streets.blocks({lots:city.lots})){
     assert(!city.streets.some(r=>S.Streets.projection([x,y],r)[0]<=a*a+b*b),'simulation lot overlaps a road');
   }
   const sim=S.Mission.simulate(cfg);
   const result=spawnSync(process.env.PYTHON||'python3',['-B','-c',
     'from algorithms.mission import execute;import json,sys;print(json.dumps(execute(json.load(sys.stdin))["runs"]))'],
     {encoding:'utf8',input:JSON.stringify(cfg),maxBuffer:4e6});
   assert.equal(result.status,0,result.stderr);
   const expected=JSON.parse(result.stdout);
   for(const k of ['hold','adaptive']){
     const data=sim.data.runs[k];
     assert.equal(data.series.length,301);
     for(const [i,row] of data.series.entries())assert.deepEqual(row,expected[k].series[i],city.name+' '+k+' '+i);
     assert.deepEqual(data.summary,expected[k].summary);
   }
   console.log(city.name,city.geo.size,'602 rows matched',sim.data.runs.adaptive.summary);
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
