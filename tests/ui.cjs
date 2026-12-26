// Exercise actual app.js handlers with a tiny event/DOM harness and the real CPU renderer.
// This does not check browser layout, WebGL or native download permissions.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
const html=fs.readFileSync('启动.html','utf8'),els=[],byId={};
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
for(const key of ['world','mesh','renderer','overlay','app'])require('../frontend/'+key);
const el=byId;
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
  console.log('PASS (simulated DOM):',actions.join('; '));
})().catch(e=>{console.error(e);process.exitCode=1;});
