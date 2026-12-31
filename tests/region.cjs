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

// W14. Verify the actual query string, not just intermediate coordinates.
require('../frontend/imagery.js');
const I=S.Imagery;
for(const [lonE6,latE6] of [[116682920,30120430],[121500940,31239950],[87620000,43820000]]){
 for(const size of S.Geo.sizes){
   const g={lonE6,latE6,size};
   for(const margin of [false,true]){
     const {url,pixels}=I.request(g,margin),u=new URL(url),q=u.searchParams;
     assert.equal(u.origin,'https://tiles.maps.eox.at');
     assert.equal(q.get('VERSION'),'1.1.1');assert.equal(q.get('SRS'),'EPSG:4326');
     const [west,south,east,north]=q.get('BBOX').split(',').map(Number);
     const metres=size*(margin?3:1);
     assert(Math.abs((west+east)/2-lonE6/1e6)<1e-8);
     assert(Math.abs((south+north)/2-latE6/1e6)<1e-8);
     assert(Math.abs((north-south)*111319.491-metres)<.001);
     assert(Math.abs((east-west)*111319.491*Math.cos(Math.PI*latE6/18e7)-metres)<.001);
     assert.equal(+q.get('WIDTH'),pixels);assert.equal(+q.get('HEIGHT'),pixels);
     if(!margin)assert.equal(pixels,size/10);
   }
 }
}
const rect=(x,y,r)=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r],[x-r,y-r]];
const regionData={type:'FeatureCollection',features:[{type:'Feature',properties:{height:28,min_height:4},
 geometry:{type:'Polygon',coordinates:[rect(110,30,.0008),rect(110,30,.0004)]}}]};
const local=R.importBuildings(field,regionData),g=local.geo;
assert.equal(g.buildings.length,1);assert.equal(field.geo.buildings.length,0);
assert.deepEqual(g.buildings[0].slice(4),[28,0]);
assert.equal(g.context.detail[0].length,2);assert.equal(g.context.detail[0][0],4);
assert(g.context.outlines[0].some(n=>!Number.isInteger(n)));
assert(S.Relief.mesh(local).every(Number.isFinite));
let area=0,wallCount=0;
S.SurfaceMap.buildings(g,S.Terrain.view(g),(a,b,c)=>{
 if(a[2]>10)area+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
},()=>wallCount++);
const boxArea=r=>Math.abs((r[0]-r[2])*(r[1]-r[5]));
assert.equal(wallCount,8);
assert(Math.abs(area-boxArea(g.context.outlines[0])+boxArea(g.context.detail[0][1]))<1e-5);
const invalid=JSON.parse(JSON.stringify(g));invalid.context.detail[0][0]=28;
assert.throws(()=>S.Terrain.validate(invalid));
assert.throws(()=>R.importBuildings(field,{type:'FeatureCollection',features:[]}));
assert.throws(()=>R.importBuildings(field,{...regionData,features:[{geometry:{type:'Polygon',coordinates:[rect(111,30,.001)]}}]}));
assert.equal(I.current(g),null);
I.state(g).active=true;I.state(g).image={};I.share(g,local);
assert.equal(I.current(local),I.current(g));assert.equal(I.current(field.geo),null);
assert(!JSON.stringify(g).includes('image'));
parity(local,3);
console.log('W14 WMS extents, image isolation, GeoJSON, raised parts, courtyard area and parity OK');
const [south,west,north,east]=S.Geo.bounds(110,30,500);
const dx=(east-west)/500,dy=(south-north)/500;
const world=[dx,0,0,dy,west+dx*.5,north+dy*.5];
const extent=I.orthoCrop(g,world.join('\n'),500,500);
assert(extent.every((v,i)=>Math.abs(v-[0,0,500,500][i])<1e-5));
assert.throws(()=>I.orthoCrop(g,world.join('\n'),490,500));
assert.throws(()=>I.orthoCrop(g,[dx,.1,0,...world.slice(3)].join('\n'),500,500));
const ortho={kind:'test'};
I.setLocal(g,ortho);assert.equal(I.current(g),ortho);
I.setLocal(g,null);assert.notEqual(I.current(g),ortho);
console.log('W14 orthophoto pixel centres, partial and rotated extents OK');
