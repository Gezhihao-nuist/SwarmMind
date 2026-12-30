const fs=require('fs'),path=require('path'),assert=require('assert').strict;
for(const k of ['valley','city-kit','radio','dynamic','city','streets','planning','mission','terrain','geodata','vector-lib','region','regions'])require(process.cwd()+'/frontend/'+k+'.js');
for(const [i,n,users,fixed_pct] of [[0,1,1,0],[1,1,1,100],[2,144,480,30],[0,144,480,100]]){
 const city=Swarm.regions[i],c={city,size_m:city.geo.size,users,uavs:n,fixed_pct,seed:2026,access_dbm:20,backhaul_dbm:30,events:[{at:180,kind:'outage',uav:n}]},t=Date.now();
 const f=Swarm.Mission.simulate(c),out=JSON.stringify(f.data);
 assert(f.frames.every(x=>x.people.length===users && x.adaptive.drones.length===n));
 assert.deepEqual(Swarm.Mission.simulate(JSON.parse(out).request).data,f.data);
 console.log(city.name,n,users,fixed_pct+'%',f.frames.length,Buffer.byteLength(out),'bytes',Date.now()-t,'ms incl replay');
}
