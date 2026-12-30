// W12 controlled ablation. Only write metrics, never export a synthetic DEM as observed.
'use strict';
const assert=require('node:assert/strict');
for(const k of ['valley','city-kit','radio','dynamic','city','streets','mission','terrain'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm,{request}=require('../examples/wenchuan.json');
const records={};
for(const label of ['original','level','noImportedBuildings','levelNoImportedBuildings']){
 const cfg=JSON.parse(JSON.stringify(request)),g=cfg.city.geo;
 if(label.startsWith('level'))g.heights.fill(1500);
 if(/ImportedBuildings/.test(label))g.buildings=[];
 const {data,frames,kinds}=S.Mission.simulate(cfg);
 if(label==='original')assert.deepEqual(data,require('../evidence/W12/wenchuan.json'));
 const out=records[label]={};
 for(const key of ['hold','adaptive']){
   const {series,summary}=data.runs[key];
   const never=kinds.map((k,i)=>i).filter(i=>frames.slice(1).every(f=>!f[key].via[i]));
   out[key]={...summary,connectedAtStart:series[0].connected,servedAtStart:series[0].served,
     neverServed:never.map(i=>({id:i+1,kind:kinds[i],start:frames[0].people[i]}))};
 }
}
console.log(JSON.stringify(records,null,2));
