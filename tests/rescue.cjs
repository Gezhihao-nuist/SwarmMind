// Offline W07 evidence, telemetry indices, topology and renderable geometry.
const assert=require('node:assert/strict');
for(const f of ['world','mesh','disaster','recordings'])require('../frontend/'+f+'.js');
const S=globalThis.Swarm,D=S.disaster;
const presets={city:[2,75],plain:[2,24],bamboo:[12,64],hills:[29,53]};
const scenes=new Set(),seen=new Set();
assert.equal(S.recordings.length,72);
for(const {request:r,frames,summary:s,episodes} of S.recordings){
  assert.equal(frames.length,121);
  assert.equal(episodes,r.policy==='learned'?120:0);
  assert.equal(s.offered,s.delivered+s.errors+s.expired+s.pending);
  const key=[r.kind,r.seed,r.profile,r.policy].join('/');
  assert(!seen.has(key));seen.add(key);
  for(const [t,f] of frames.entries()){
    assert.equal(f.step,t);assert.equal(f.positions.length,10);
    assert.equal(f.via.length,60);assert.equal(f.margin.length,60);
    assert.equal(f.via.filter(v=>v>=0).length,f.served);
    assert.equal(f.parents.filter(v=>v>=0).length,f.online);
    for(let j=1;j<=10;j++){
      let n=j,count=0;
      while(n>0){
        const parent=f.parents[n-1];
        if(parent<0){assert.equal(n,j);break;}
        assert(f.edges.some(([a,b])=>a===Math.min(parent,n)&&b===Math.max(parent,n)));
        assert(++count<=10,'loop');n=parent;
      }
    }
  }
  if(key==='city/701/reference/search'){
    assert.deepEqual([frames[10].served,frames[38].served,frames[38].retained,s.recovery_s,s.end_retained],[0,44,6,14,6]);
  }
  if(key==='city/601/reference/search')assert.deepEqual([s.end_retained,s.target,s.recovery_s],[24,27,null]);
  if(key==='city/601/reference/staged')assert.deepEqual([s.end_retained,s.target,s.recovery_s],[28,27,8]);
  if(scenes.has(r.kind))continue;
  scenes.add(r.kind);
  const [relief,density]=presets[r.kind],world=S.generate({...S.defaults,kind:r.kind,relief,density,seed:r.seed});
  const f=frames[38],pts=[world.nodes[0].slice(1),...f.positions].map(p=>p.map(x=>x/100));
  for(const mesh of [D.terrain(world),D.fleet(pts,pts.slice(1).map(()=>[0,0,0]),f,0,19,-1,true)]){
    assert(mesh.length>1000&&mesh.length%18===0&&mesh.every(Number.isFinite));
  }
  for(const mode of ['fpv','top','follow','orbit']){
    const c=D.camera(820,560,mode,{look:.1,lookPitch:.42,yaw:.41,pitch:.66,zoom:1},pts,0);
    assert(c.focal>0);assert(c.eye.every(Number.isFinite));
    if(mode==='fpv')assert.equal(c.project(pts[1]),null);
    else assert(c.project(pts[1]).every(Number.isFinite));
  }
}
assert.equal(scenes.size,4);
console.log('PASS 72 replays, 8712 frames, packet balance, routes, 4 terrains and camera modes');
