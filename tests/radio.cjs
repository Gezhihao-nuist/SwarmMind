const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
require('../frontend/world');require('../frontend/motion');require('../frontend/radio');
const S=globalThis.Swarm, specs=[require('../examples/radio.json')];
for(const kind of Object.keys(S.names)){
  for(const [seed,drones,users,size,mode,steps,edits] of [
    [2026,10,60,120,'patrol',0,{}],
    [42,25,80,180,'patrol',23,{failed:'U03',building_db:23,interference_dbm:-98}],
    [0,1,0,240,'hover',600,{failed:'U01'}],
    [4294967295,100,500,120,'patrol',2,{failed:'U100',min_access_db:14}],
    [2026,4,12,180,'hover',1,{backhaul_dbm:-20,min_backhaul_db:50,interference_dbm:-50}]
  ])specs.push({config:{...S.defaults,kind,seed,drones,users,size},mode,steps,radio:{...S.radioDefaults,...edits}});
}
const child=spawnSync(process.env.PYTHON||'python3',['-c',
  'import json,sys;from algorithms.radio import radio_snapshot;print(json.dumps([radio_snapshot(c) for c in json.load(sys.stdin)]))'],
  {input:JSON.stringify(specs),encoding:'utf8',maxBuffer:32*1024*1024});
if(child.status!==0)throw Error(child.stderr||String(child.error));
const refs=JSON.parse(child.stdout);
let count=0,maxError=0;
function check(a,b,where){
  if(typeof a==='number'){
    assert(Math.abs(a-b)<=1.000001e-6,where+' '+a+' != '+b);
    maxError=Math.max(maxError,Math.abs(a-b));count++;return;
  }
  if(!a||typeof a!=='object'){assert.equal(a,b,where);return;}
  assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),where);
  for(const k of Object.keys(a))check(a[k],b[k],where+'.'+k);
}
for(const [i,{config,mode,steps,radio}] of specs.entries()){
  const w=S.generate(config),sim=new S.Simulation(w,mode);
  for(let k=0;k<steps;k++)sim.step();
  const scene={...w,nodes:[w.nodes[0],...sim.frames[steps],...w.nodes.slice(1+config.drones)]};
  const before=JSON.stringify(scene),res=S.radioFrame(scene,mode,steps,radio);
  check(res,refs[i],String(i));assert(S.sameRadio(res,refs[i]));
  assert.equal(JSON.stringify(scene),before);
  assert.equal(res.stats.access+res.stats.outage,config.users);
  assert.equal(res.stats.served+res.stats.isolated,res.stats.access);
  for(const path of Object.values(res.routes))if(path){
    assert.equal(path[path.length-1],'GW');assert(!path.includes(radio.failed));
    assert.equal(new Set(path).size,path.length);
  }
}
assert.throws(()=>S.checkRadio({...S.radioDefaults,failed:'GW'},[]));
assert.throws(()=>S.checkRadio({...S.radioDefaults,min_access_db:NaN},[]));
console.log('PASS:',specs.length,'Python/JS radio snapshots,',count,'numbers, max absolute difference',maxError);
