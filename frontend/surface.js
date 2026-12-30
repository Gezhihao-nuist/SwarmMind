// Ground texture in map coordinates. One canvas is shared by selection preview and rendering.
(function(S){
'use strict';
const images=new WeakMap();
function texture(g){
 if(images.has(g))return images.get(g);
 const cv=document.createElement('canvas'),p=cv.getContext('2d'),T=S.Terrain.view(g),a=g.context;
 cv.width=cv.height=1536;
 const base=document.createElement('canvas');base.width=base.height=T.n+1;
 const b=base.getContext('2d'),im=b.createImageData(T.n+1,T.n+1);
 for(let i=0;i<g.heights.length;i++){
   const z=g.heights[i],u=(z-T.low)/Math.max(60,T.high-T.low);
   const rgb0=g.buildings.length>300?[190-55*u,205-37*u,178-37*u]:[148-58*u+98*u*u,186-52*u+63*u*u,138-52*u+76*u*u];
   const w=T.n+1,x=i%w,y=Math.floor(i/w),h=g.heights;
   const dx=h[i+(x<T.n?1:0)]-h[i-(x?1:0)],dy=h[i+(y<T.n?w:0)]-h[i-(y?w:0)];
   const light=Math.max(.72,Math.min(1.2,1+.21*(dx+dy)*T.n/g.size));
   im.data.set([...rgb0.map(c=>c*light),255],4*i);
 }
 b.putImageData(im,0,0);
 p.scale(1.536,1.536);p.drawImage(base,.5,.5,T.n,T.n,0,0,1000,1000);
 function areas(list,fill){
   p.fillStyle=fill;p.beginPath();
   for(const ring of list){p.moveTo(ring[0],ring[1]);for(let i=2;i<ring.length;i+=2)p.lineTo(ring[i],ring[i+1]);p.closePath();}
   p.fill('evenodd');
 }
 areas(a.green,'#669a64bc');areas(a.lakes,'#4c9fc0');
 p.lineJoin='round';p.lineCap='round';
 function strokes(rows,color,width,filter){
   p.strokeStyle=color;p.lineWidth=width;p.beginPath();
   for(const [x,y,u,v,w] of rows){if(filter&&w!==filter)continue;p.moveTo(x,y);p.lineTo(u,v);}
   p.stroke();
 }
 const k=Math.max(.24,Math.min(1,1000/g.size));
 strokes(g.water,'#4898b6',3*k+1,5);strokes(g.water,'#4898b6',14*k+1,22);
 strokes(a.roads,'#9a9e92',6*k+1.3,1);strokes(a.roads,'#fbf8ef',5*k+.6,1);
 strokes(a.roads,'#a38663',10*k+1.6,2);strokes(a.roads,'#fbd897',9*k+1,2);
 areas(a.outlines,'#a59f96');
 images.set(g,cv);return cv;
}
function buildings(g,T,tri,quad){
 const rings=g.context.outlines;
 rings.forEach((ring,k)=>{
   const [x,y,u,v,h]=g.buildings[k],z=T.z((x+u)/2,(y+v)/2,h);
   const roof=[],base=[];
   for(let i=0;i<ring.length;i+=2){
     const a=ring[i],b=ring[i+1];roof.push([a,b,z]);base.push([a,b,Math.min(z-1,T.z(a,b)-.7)]);
   }
   for(let i=0;i<roof.length;i++){
     const j=(i+1)%roof.length;
     quad(roof[i],roof[j],base[j],base[i],h>22?[.58,.69,.72]:[.78,.75,.68]);
   }
   const idx=S.VectorLib.earcut(ring),rgb=h>22?[.76,.84,.86]:(x+y)%4?[.93,.89,.78]:[.82,.53,.39];
   for(let i=0;i<idx.length;i+=3)tri(roof[idx[i]],roof[idx[i+1]],roof[idx[i+2]],rgb);
 });
}
S.SurfaceMap={texture,buildings};
})(globalThis.Swarm);
