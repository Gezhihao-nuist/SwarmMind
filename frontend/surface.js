// Texture, selection and WebGL share north-up normalized coordinates.
// Cache only the current scale per geo object. Imagery is display-only.
(function(S){
'use strict';
const images=new WeakMap();
function texture(g,pixels=2048){
 const photo=S.Imagery?.current(g)||null,existing=images.get(g);
 if(existing?.photo===photo&&existing.cv.width>=pixels)return existing.cv;
 const cv=document.createElement('canvas'),p=cv.getContext('2d'),T=S.Terrain.view(g),a=g.context;
 cv.width=cv.height=pixels;p.scale(pixels/1000,pixels/1000);
 if(photo){
   p.drawImage(photo,0,0,1000,1000);
   p.fillStyle='rgba(222,232,213,.11)';p.fillRect(0,0,1000,1000);
 }else{
   const base=document.createElement('canvas');base.width=base.height=T.n+1;
   const b=base.getContext('2d'),im=b.createImageData(T.n+1,T.n+1);
   for(let i=0;i<g.heights.length;i++){
     const z=g.heights[i],u=(z-T.low)/Math.max(60,T.high-T.low);
     const rgb=[213-34*u,217-32*u,196-20*u];
     const w=T.n+1,x=i%w,y=Math.floor(i/w),h=g.heights;
     const dx=h[i+(x<T.n?1:0)]-h[i-(x?1:0)],dy=h[i+(y<T.n?w:0)]-h[i-(y?w:0)];
     const light=Math.max(.7,Math.min(1.19,1+.23*(dx+dy)*T.n/g.size));
     im.data.set([...rgb.map(c=>c*light),255],4*i);
   }
   b.putImageData(im,0,0);p.drawImage(base,.5,.5,T.n,T.n,0,0,1000,1000);
 }
 function ring(r){
   p.moveTo(r[0],r[1]);for(let i=2;i<r.length;i+=2)p.lineTo(r[i],r[i+1]);p.closePath();
 }
 function areas(list,fill){
   p.fillStyle=fill;p.beginPath();for(const r of list)ring(r);p.fill('evenodd');
 }
 areas(a.green,photo?'#49835425':'#88b189');areas(a.lakes,photo?'#29789675':'#5096ad');
 p.lineJoin='round';p.lineCap='round';
 function strokes(rows,color,width,filter){
   p.strokeStyle=color;p.lineWidth=width;p.beginPath();
   for(const [x,y,u,v,w] of rows){if(filter&&w!==filter)continue;p.moveTo(x,y);p.lineTo(u,v);}
   p.stroke();
 }
 const k=1000/g.size;
 // A waterway line is a centerline, not a surveyed river width.
 if(!photo){
   strokes(g.water,'#519cb6',4*k,5);strokes(g.water,'#519cb6',17*k,22);
 }
 strokes(a.roads,photo?'#26313788':'#354247ca',5.2*k+.9,1);
 strokes(a.roads,photo?'#d3d4cbba':'#fffcf4',4*k+.45,1);
 strokes(a.roads,photo?'#e2d7b8de':'#544c3fde',11*k+.8,2);
 strokes(a.roads,photo?'#747978ee':'#f4d59e',9.5*k+.4,2);
 strokes(a.roads,photo?'#eed9aaaa':'#fff6d6ce',.8*k,2);
 p.fillStyle=photo?'#a49985b5':'#b8b2a4';
 for(const [i,r] of a.outlines.entries()){
   const [low,...holes]=a.detail?.[i]||[0];
   if(low)continue;
   p.beginPath();ring(r);for(const h of holes)ring(h);
   p.strokeStyle='#232b3021';p.lineWidth=5*k;p.stroke();
   p.strokeStyle='#24283240';p.lineWidth=1.7*k;p.stroke();p.fill('evenodd');
 }
 images.set(g,{photo,cv});return cv;
}
function buildings(g,T,tri,quad){
 g.context.outlines.forEach((outer,k)=>{
   const [x,y,u,v,h]=g.buildings[k],z=T.z((x+u)/2,(y+v)/2,h);
   const [low,...holes]=g.context.detail?.[k]||[0];
   const wall=h>160?[.35,-.54,.63]:h>60?[.53,-.64,.69]:h>28?[.69,-.72,.72]:[.8,-.77,.7];
   const roof=[],base=[],flat=[],cuts=[];
   for(const ring of [outer,...holes]){
     const start=roof.length;
     if(start)cuts.push(start);
     for(let i=0;i<ring.length;i+=2){
       const a=ring[i],b=ring[i+1];flat.push(a,b);
       roof.push([a,b,z]);base.push([a,b,low?z-(h-low)*T.scale:Math.min(z-.1,T.z(a,b)-.35)]);
     }
     for(let i=start;i<roof.length;i++){
       const j=i+1===roof.length?start:i+1;
       // Negative green marks facade material. RGB is decoded in the shader.
       quad(roof[i],roof[j],base[j],base[i],wall);
     }
   }
   const idx=S.VectorLib.earcut(flat,cuts),rgb=h>28?[.63,.7,.72]:[.81,.79,.73];
   for(let i=0;i<idx.length;i+=3){
     const a=idx[i],b=idx[i+1],c=idx[i+2];tri(roof[a],roof[b],roof[c],rgb);
     if(low)tri(base[c],base[b],base[a],[.54,.55,.52]);
   }
 });
}
S.SurfaceMap={texture,buildings};
})(globalThis.Swarm);
