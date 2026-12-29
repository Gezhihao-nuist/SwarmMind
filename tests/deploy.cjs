const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
for(const f of ['world','motion','radio','deploy'])require('../frontend/'+f);
const S=globalThis.Swarm,D=S.deployment,base=require('../examples/deploy.json');
const specs=[];
for(const {config} of require('../evidence/W04/audit.json').items)specs.push({...base,config});
for(const config of [
  {...base.config,drones:1,users:0,seed:0},
  {...base.config,drones:6,kind:'city',relief:30,seed:42},
  {...base.config,drones:100,users:500,kind:'plain',seed:4294967295}
]){
  const steps=config.drones===1?600:config.drones===100?5:25;
  specs.push({...base,config,steps,fault_step:1,radio:{...base.radio,failed:'U01'}});
}
specs.push({...base,fault_step:1,steps:1,radio:{...base.radio,failed:''}});
specs.push({...base,steps:12,radio:{...base.radio,backhaul_dbm:-20}});
specs.push({...base,fault_step:4,steps:39,radio:{...base.radio,interference_dbm:-98,building_db:7,failed:''}});
const py=spawnSync(process.env.PYTHON||'python3',['-c',[
  'import json,sys',
  'from algorithms.deploy import run,generate,POLICIES',
  'for spec in json.load(sys.stdin):',
  ' w=generate(spec["config"])',
  ' print(json.dumps([run(w,spec,p) for p in POLICIES]))'
].join('\n')],{encoding:'utf8',input:JSON.stringify(specs),maxBuffer:32*1024*1024});
if(py.status!==0)throw Error(py.stderr||String(py.error));
const refs=py.stdout.trim().split('\n').map(s=>JSON.parse(s));
(async()=>{
  let states=0,rows=0;
  for(const [i,spec] of specs.entries()){
    const copy=JSON.stringify(spec);
    const data=await D.experiment(spec);
    assert.equal(JSON.stringify(spec),copy);
    if(i<16){
      const archived=require('../evidence/W04/audit.json').items[i];
      for(const run of data.report.runs)assert.deepEqual(run.summary,archived.results[run.policy]);
      const g=D.trial(data.world,spec,'cooperative',0);
      let iter;do{iter=g.next();}while(!iter.done);
      assert.deepEqual(iter.value.run.summary,archived.results.no_extra_pilot);
    }
    for(const [j,[run,frames]] of refs[i].entries()){
      assert.deepEqual(data.frames[j],frames);
      assert.deepEqual(data.report.runs[j],run);
      for(const t of [spec.fault_step,spec.steps]){
        const w=D.scene(data.world,data.frames[j][t]);
        const {stats}=S.radioFrame(w,'hover',t,spec.radio);
        assert.equal(stats.served,run.series[t].served);
        assert.equal(stats.sum_mbps,run.series[t].sum_mbps);
      }
      rows+=frames.length;states+=frames.length*spec.config.drones;
    }
  }
  const w=S.generate(base.config),f=new S.Simulation(w).frames[0];
  const msgs=D.received(w,f,base.radio);
  assert(Object.isFrozen(msgs[0])&&Object.isFrozen(msgs[0][0]));
  assert(!('routes' in msgs[0][0])&&!('stats' in msgs[0][0]));
  assert.throws(()=>D.check({...base,fault_step:0}));
  assert.throws(()=>D.check({...base,steps:601}));
  assert.throws(()=>D.check({...base,radio:{...base.radio,failed:'U99'}}));
  assert.equal(await D.experiment(base,()=>{},()=>false),null);
  console.log('PASS:',specs.length,'paired scenarios,',rows,'total policy-frame samples,',states,'agent states. Python/JS exact match.');
})().catch(e=>{console.error(e);process.exitCode=1;});
