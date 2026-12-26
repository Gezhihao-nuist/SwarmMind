// Optional headless preview. Run from repository root with @napi-rs/canvas available.
const fs=require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
for(const f of ['world','mesh','renderer','overlay'])require('../frontend/'+f);
const S=globalThis.Swarm;
const target=process.argv[2]||'runs';
fs.mkdirSync(target,{recursive:true});
for(const [kind,relief,density] of [['bamboo',12,64],['city',2,75],['hills',29,53],['plain',2,24]]){
  const W=1080,H=760,dpr=2,world=S.generate({...S.defaults,kind,relief,density});
  const mesh=S.mesh(world),view=S.defaultView();
  const buf=createCanvas(W*dpr,H*dpr),base=buf.getContext('2d');
  S.software(base,mesh,S.camera(world,W*dpr,H*dpr,view));
  const layer=createCanvas(W*dpr,H*dpr),ctx=layer.getContext('2d');
  ctx.scale(dpr,dpr);
  S.overlay(ctx,world,S.camera(world,W,H,view),{U:true,G:true,P:true,labels:true,grid:true},'');
  const screen=createCanvas(W,H),g=screen.getContext('2d');
  const color=g.createRadialGradient(W*.5,H*.45,10,W*.5,H*.5,W*.68);
  color.addColorStop(0,'#1a3942');color.addColorStop(1,'#07121d');
  g.fillStyle=color;g.fillRect(0,0,W,H);
  g.imageSmoothingQuality='high';
  g.drawImage(buf,0,0,W,H);g.drawImage(layer,0,0,W,H);
  fs.writeFileSync(target+'/'+kind+'.png',screen.toBuffer('image/png'));
  console.log(kind,mesh.length/18,'triangles');
}
