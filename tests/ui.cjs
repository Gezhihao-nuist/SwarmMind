// Exercise actual app.js handlers with a tiny event/DOM harness and the real CPU renderer.
// This does not check browser layout, WebGL or native download permissions.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
const html=fs.readFileSync('tests/fixtures/w08/启动.html','utf8'),els=[],byId={};
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'duplicate DOM id');
const queue=new Map(),downloads=[],actions=[];
let tick=0;
function element(tag,id){
  const style={setProperty(){}};
  const el=tag==='canvas'?createCanvas(1,1):{};
  Object.assign(el,{tag,id,style,clientWidth:600,clientHeight:430,dataset:{},
    classList:{toggle(){},add(){}},setAttribute(k,v){this[k]=String(v);},
    replaceWith(x){byId[this.id]=x;},focus(){},setPointerCapture(){},
    getBoundingClientRect(){return {left:0,top:0};},
    addEventListener(k,fn){this['on'+k]=fn;},append(){},remove(){},showModal(){},
    click(){if(tag==='a')downloads.push(this.download);else this.onclick?.();}});
  if(id)byId[id]=el;els.push(el);return el;
}
for(const [,tag,attrs] of html.matchAll(/<(\w+)([^>]*?)>/g)){
  const el=element(tag,attrs.match(/\bid="([^"]+)"/)?.[1]);
  for(const [,k,v] of attrs.matchAll(/data-(\w+)="([^"]+)"/g))el.dataset[k]=v;
  el.max=attrs.match(/max="(\d+)"/)?.[1];
  el.type=attrs.match(/type="(\w+)"/)?.[1];
}
global.document={getElementById:k=>byId[k],createElement:element,createTextNode:x=>x,body:element('body'),
 querySelector:q=>els.find(x=>x.tag===q),querySelectorAll:q=>els.filter(x=>q.slice(6,-1) in x.dataset)};
global.location={protocol:'file:'};
global.innerWidth=1320;global.devicePixelRatio=1;
global.ResizeObserver=class{observe(){}};
global.requestAnimationFrame=f=>{queue.set(++tick,f);return tick;};global.cancelAnimationFrame=t=>queue.delete(t);
function frame(){for(const [n,f] of queue){queue.delete(n);f();}}
for(const key of ['world','mesh','renderer','overlay','motion','playback','radio','network','deploy','batch','trials','app'])require('../frontend/'+key);
const el=byId;
const blobs=new Map();
URL.createObjectURL=blob=>{const key=String(blobs.size);blobs.set(key,blob);return key;};
URL.revokeObjectURL=()=>{};
frame();
assert.equal(el.name.textContent,'竹林山谷');
assert.match(el.mode.textContent,/软件渲染/);
assert.equal(el.status.textContent,'离线模式');
assert(el.scene.toBuffer('image/png').length>5000);
actions.push('offline boot, CPU frame');
for(const kind of ['plain','city','hills','bamboo']){
  els.find(x=>x.dataset.kind===kind).click();frame();assert.equal(el.name.textContent,Swarm.names[kind]);
}
el.seed.value='0';el.seed.onchange();frame();assert.equal(Number(el.seed.value),0);
el.undo.click();frame();assert.equal(Number(el.seed.value),2026);
el.redo.click();frame();assert.equal(Number(el.seed.value),0);
el.drones.value='101';el.drones.onchange();frame();assert.equal(Number(el.drones.value),10);
actions.push('4 presets, seed 0, undo/redo, invalid input rollback');
el.top.click();frame();assert.equal(el.top['aria-pressed'],'true');
el.plus.click();frame();assert.equal(el.zoomVal.textContent,'120%');
el.home.click();frame();
const w=Swarm.generate({...Swarm.defaults,seed:0}),p=w.nodes[1],cam=Swarm.camera(w,600,430,Swarm.defaultView());
const [clientX,clientY]=cam.project(...p.slice(1).map(a=>a/100));
const event={pointerId:1,clientX,clientY,target:el.view,button:0};
el.view.onpointerdown(event);el.view.onpointerup(event);frame();
assert.match(el.nodeId.textContent,/U01/);assert(!el.inspector.hidden);
els.find(x=>x.dataset.layer==='U').click();frame();assert(el.inspector.hidden);
actions.push('camera, zoom, picking, layer visibility');
(async()=>{
  el.export.click();el.journal.click();el.exportLog.click();
  assert.deepEqual(downloads,['bamboo-0.json','bamboo-0-log.json']);
  const load=async data=>el.file.onchange({target:{files:[{size:data.length,text:async()=>data}]}});
  await load('{}');frame();assert.equal(Number(el.seed.value),0);
  await load(fs.readFileSync('examples/bamboo-2026.json','utf8'));frame();assert.equal(Number(el.seed.value),2026);
  actions.push('export handlers, import rejection and restore');
  els.find(x=>x.dataset.layer==='U').click();frame();
  for(let i=0;i<12;i++)el.single.click();
  frame();assert.equal(el.time.textContent,'6.0 s');
  el.timeline.value=4;el.timeline.oninput();frame();
  assert.equal(el.time.textContent,'2.0 s');
  el.single.click();frame();assert.equal(el.time.textContent,'2.5 s');
  el.trace.click();el.csv.click();
  assert.deepEqual(downloads.slice(-2),['bamboo-2026-patrol-12-trace.json','bamboo-2026-patrol-12-trace.csv']);
  const sim=new Swarm.Simulation(Swarm.generate({...Swarm.defaults,seed:15}));
  for(let i=0;i<10;i++)sim.step();
  await load(JSON.stringify(sim.trace()));frame();
  assert.equal(Number(el.seed.value),15);assert.equal(el.timeline.max,10);
  sim.frames[4][0][2]++;await load(JSON.stringify(sim.trace()));frame();
  assert.match(el.toast.textContent,/第 4 步与复算不符/);
  el.policy.value='hover';el.policy.onchange();frame();
  assert.equal(el.time.textContent,'0.0 s');assert(el.trace.disabled);
  let callback,delay;global.setInterval=(f,ms)=>{callback=f;delay=ms;return 42;};
  global.clearInterval=id=>{assert.equal(id,42);callback=null;};
  el.rate.value='4';el.run.click();assert.equal(delay,125);
  callback();callback();el.run.click();frame();
  assert.equal(callback,null);assert.equal(el.time.textContent,'1.0 s');
  el.restart.click();frame();assert(el.timeline.disabled);
  actions.push('playback, seek, pause, reset, CSV, trace replay, tamper rejection');
  el.reset.click();frame();
  el.balance.children=[{style:{}},{style:{}},{style:{}}];
  el.network.click();frame();
  assert.equal(el.coverage.textContent,'100.0%');
  assert.equal(el.probe.value,'P001');assert.match(el.route.textContent,/GW → U02 → U01 → P001/);
  el.cut.click();frame();assert.equal(el.coverage.textContent,'0.0%');
  assert.equal(el.accessPct.textContent,'98.3%');assert.equal(el.failed.value,'U02');
  assert.match(el.distribution.textContent,/孤岛 59/);
  el.radioJson.click();el.radioCsv.click();
  assert.deepEqual(downloads.slice(-2),['bamboo-2026-hover-0-U02-radio.json','bamboo-2026-hover-0-U02-radio.csv']);
  el.single.click();frame();el.restoreRadio.click();frame();
  assert.equal(el.coverage.textContent,'100.0%');assert.equal(el.time.textContent,'0.5 s');
  el.access_dbm.value=45;el.access_dbm.onchange();frame();assert.equal(el.access_dbm.value,0);
  el.interference_dbm.value='-75';el.interference_dbm.onchange();frame();
  assert.equal(el.coverage.textContent,'0.0%');el.resetRadio.click();frame();
  el.orbit.click();frame();assert(el.networkPane.hidden);
  el.users.value='0';el.users.onchange();el.network.click();frame();assert.equal(el.coverage.textContent,'—');
  assert.equal(el.probe.value,'U01');assert.match(el.route.textContent,/跳回传/);
  const scene=Swarm.generate(Swarm.defaults),snap=Swarm.radioFrame(scene,'hover',7,{...Swarm.radioDefaults,failed:'U02'});
  await load(JSON.stringify(snap));frame();
  assert.equal(el.failed.value,'U02');assert.equal(el.time.textContent,'3.5 s');assert.equal(el.coverage.textContent,'0.0%');
  snap.stats.served=1;await load(JSON.stringify(snap));frame();assert.match(el.toast.textContent,/通信快照与复算不一致/);
  assert.equal(el.time.textContent,'3.5 s');assert.equal(el.failed.value,'U02');
  actions.push('offline heatmap, relay cut, restoration, CSV/JSON handlers, input limits, empty set, snapshot load and tamper rejection');
  for(let i=0;i<3;i++)el['dPolicy'+i].children=Array.from({length:5},()=>({classList:{toggle(){}}}));
  await el.deployTab.onclick();
  assert.equal(el.dLive.textContent,'59 / 60');
  assert.equal(el.dPolicy2.children[2].textContent,'4.0 s');
  assert.equal(el.dPolicy1.children[3].textContent,'15 / 60');
  el.dPolicy1.click();assert.match(el.dInterpret.textContent,/末帧低于门槛/);
  el.dJump.click();assert.equal(el.dLive.textContent,'0 / 60');
  el.dPrev.click();assert.equal(el.dLive.textContent,'60 / 60');
  el.dNext.click();el.dPolicy0.click();assert.equal(el.dTime.textContent,'5.0 s');
  el.dPlay.click();assert.equal(delay,125);callback();el.dPlay.click();
  assert.equal(el.dTime.textContent,'5.5 s');assert.equal(callback,null);
  el.dPlot.onclick({offsetX:37});assert.equal(el.dTime.textContent,'0.0 s');
  el.dJson.click();el.dCsv.click();el.dTrace.click();
  assert.deepEqual(downloads.slice(-3),['.json','-metrics.csv','-trace.csv'].map(f=>'bamboo-2026-U02-10-120-deploy'+f));
  const [reportFile,metricsFile,traceFile]=[...blobs.values()].slice(-3);
  const exported=JSON.parse(await reportFile.text());
  assert.deepEqual(exported,require('../evidence/W04/default.json'));
  const lines=async file=>(await file.text()).trimEnd().split('\r\n').map(l=>l.split(','));
  const metrics=await lines(metricsFile),trace=await lines(traceFile);
  assert.equal(metrics.length,364);assert.equal(trace.length,3631);
  assert(metrics.every(r=>r.length===11));assert(trace.every(r=>r.length===12));
  assert.equal(metrics[10][3],'');assert.equal(metrics[11][3],'U02');
  assert.equal(metrics.at(-1)[4],'59');assert.equal(trace.at(-1)[4],'U10');
  assert.equal(trace.at(-1)[0],'cooperative');
  el.dSteps.value='6';el.dSteps.oninput();await el.dRun.onclick();
  assert.match(el.dStatus.textContent,/不能超过/);assert.equal(el.dJson.disabled,true);
  el.dFault.value='2';el.dFailed.value='';await el.dRun.onclick();
  assert.equal(el.dPolicy0.children[2].textContent,'无故障');
  const report=exported;
  await load(JSON.stringify(report));assert.match(el.dStatus.textContent,/已核对并导入/);
  report.runs[2].series[120].served=0;
  await load(JSON.stringify(report));assert.match(el.dStatus.textContent,/拒绝导入/);
  assert.equal(el.dLive.textContent,'59 / 60');
  const cancelled=el.dRun.onclick();el.dCancel.click();await cancelled;
  assert.equal(el.dStatus.textContent,'已取消');el.dExit.click();frame();
  assert.equal(el.time.textContent,'3.5 s');assert.equal(el.failed.value,'U02');
  actions.push('paired deployment, time seek, fixed/greedy/cooperative, no fault, JSON and 363+3630 CSV data rows, restore, rejection, cancel, original timeline preserved');
  console.log('PASS (simulated DOM):',actions.join('; '));
})().catch(e=>{console.error(e);process.exitCode=1;});
