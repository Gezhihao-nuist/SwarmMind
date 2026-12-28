// Isolated Node processes report wall time and whole-process high-water RSS.
// Includes W04 world generation and all three trajectories, no map drawing or DOM.
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),os=require('node:os');
const cases=[['bamboo',10,60,120,7],['city',10,60,120,5],['plain',100,500,600,1]];
if(!process.argv[2]){
  const tests=cases.map(c=>{
    const p=spawnSync(process.execPath,[__filename,JSON.stringify(c)],{encoding:'utf8',timeout:600000});
    if(p.status!==0)throw Error(p.stderr||String(p.error));
    return JSON.parse(p.stdout);
  });
  console.log(JSON.stringify({node:process.version,arch:os.arch(),os:os.platform(),kernel:os.release(),
    physicalMemoryGiB:os.totalmem()/2**30,tests},null,2));
}else{
  for(const name of ['world','motion','radio','deploy'])require('../frontend/'+name);
  const [kind,drones,users,steps,repeats]=JSON.parse(process.argv[2]);
  const base=require('../examples/deploy.json');
  const spec={...base,steps,config:{...base.config,kind,drones,users,...({plain:{density:24,relief:2},city:{density:75,relief:2}}[kind]||{})}};
  (async()=>{
    const samples=[];let previous=null;
    for(let i=0;i<repeats;i++){
      const start=performance.now();
      const {report,frames}=await Swarm.deployment.experiment(spec);
      samples.push(+((performance.now()-start).toFixed(2)));
      for(const f of frames){
        assert.equal(f.length,steps+1);
        assert(f.every(x=>x.length===drones));
        assert(f.every(x=>x[1].join()===f[0][1].join()));
      }
      if(previous)assert.deepEqual(previous,report);
      previous=report;
    }
    const median=[...samples].sort((a,b)=>a-b)[repeats>>1];
    console.log(JSON.stringify({spec,samples_ms:samples,median_ms:median,
      peak_process_rss_mib:+(process.resourceUsage().maxRSS/1024).toFixed(2),
      states:3*(steps+1)*drones,end_served:previous.runs.map(x=>x.summary.end_served)}));
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
