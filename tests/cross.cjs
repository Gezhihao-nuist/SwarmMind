// One Python child, 64 configurations. No browser, no network, no dependency installation.
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
for(const f of ['world','mesh','renderer'])require('../frontend/'+f);
const S=globalThis.Swarm, configs=[];
for(const kind of Object.keys(S.names))for(const size of [120,180,240])for(const seed of [0,2026,42,4294967295,32768]){
  configs.push({...S.defaults,kind,size,seed,relief:seed%31,density:seed%101,drones:seed%100+1,users:seed%501});
}
for(const kind of Object.keys(S.names))configs.push({...S.defaults,kind,seed:0,density:100,drones:100,users:500,relief:30});
const child=spawnSync(process.env.PYTHON||'python3',['-c',
  'import json,sys;from algorithms.world import generate;print(json.dumps([generate(c) for c in json.load(sys.stdin)]))'],
  {input:JSON.stringify(configs),encoding:'utf8',maxBuffer:32*1024*1024});
if(child.status!==0)throw Error(child.stderr||String(child.error));
const refs=JSON.parse(child.stdout);
assert.equal(refs.length,64);
for(const [i,c] of configs.entries()){
  const w=S.generate(c);assert.deepEqual(w,refs[i]);assert.deepEqual(S.decode(JSON.stringify(refs[i])),w);
}
const w=S.generate(S.defaults);
for(const c of [null,{}, {...S.defaults,kind:'__proto__'},{...S.defaults,users:-1},{...S.defaults,drones:101}])assert.throws(()=>S.generate(c));
assert.throws(()=>S.decode(JSON.stringify({...w,schema:'fake'})));
assert.throws(()=>S.decode(JSON.stringify({...w,heights:[]})));
assert.throws(()=>S.decode(JSON.stringify({...w,extra:1})));
const cam=S.camera(w,512,360,{...S.defaultView(),top:true});
assert.equal(cam.project(0,0,0)[0],cam.project(0,0,30)[0]);
assert(cam.project(0,0,0)[1]>cam.project(0,120,0)[1]);
for(const kind of Object.keys(S.names)){
  const world=S.generate({...S.defaults,kind}),mesh=S.mesh(world),c=S.camera(world,320,240,S.defaultView());
  assert.equal(mesh.length%18,0);assert(mesh.every(Number.isFinite));
  const img=S.raster(mesh,c);
  let pixels=0;for(let p=3;p<img.length;p+=4)if(img[p])pixels++;
  assert(pixels>16000&&pixels<75000);
  const alternate=S.raster(mesh,S.camera(world,320,240,{...S.defaultView(),yaw:1.4}));
  assert(!Buffer.from(img).equals(Buffer.from(alternate)));
  console.log(kind,mesh.length/18,'triangles;',pixels,'visible pixels at 320x240');
}
console.log('PASS: 64 Python/JS pairs, validation, camera, geometry and depth rendering');
