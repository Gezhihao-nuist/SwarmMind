const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
require('../frontend/world');require('../frontend/motion');
const S=globalThis.Swarm, specs=[];
for(const kind of Object.keys(S.names))for(const mode of ['patrol','hover']){
  specs.push({config:{...S.defaults,kind},mode,steps:120});
  specs.push({config:{...S.defaults,kind,size:180,seed:42,relief:30,density:100,drones:100,users:500},mode,steps:18});
  specs.push({config:{...S.defaults,kind,size:240,seed:4294967295,relief:0,drones:1,users:0},mode,steps:600});
}
specs.push(require('../examples/patrol.json'));
const child=spawnSync(process.env.PYTHON||'python3',['-c',
  'import json,sys;from algorithms.motion import simulate;print(json.dumps([simulate(c) for c in json.load(sys.stdin)]))'],
  {input:JSON.stringify(specs),encoding:'utf8',maxBuffer:16*1024*1024});
if(child.status!==0)throw Error(child.stderr||String(child.error));
const refs=JSON.parse(child.stdout);
let states=0;
for(const [i,{config,mode,steps}] of specs.entries()){
  const w=S.generate(config),original=JSON.stringify(w),sim=new S.Simulation(w,mode);
  for(let k=0;k<steps;k++)sim.step();
  assert.deepEqual(sim.trace(),refs[i]);states+=config.drones*(steps+1);
  assert.equal(JSON.stringify(w),original);
  if(steps===600)assert.throws(()=>sim.step());
  sim.reset();assert.deepEqual(sim.frames,[refs[i].frames[0]]);
}
console.log('PASS:',specs.length,'Python/JS trajectories,',states,'agent states, 0..600 ticks');
const sim=new S.Simulation(S.generate(S.defaults));
assert.throws(()=>sim.step(()=>[false,1,2]));
sim.step(obs=>{
  assert(Object.isFrozen(obs)&&Object.isFrozen(obs.own)&&Object.isFrozen(obs.contacts));
  assert(!('world' in obs));return [0,0,0];
});
