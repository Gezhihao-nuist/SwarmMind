// Continuous cutaway terrain. Normalized plan coordinates, absolute heights scaled for display.
(function(S){
'use strict';
const {min,max,hypot,floor}=Math;
const palette=[[.42,.63,.47],[.28,.53,.38],[.23,.45,.36],[.46,.58,.43],[.67,.67,.55],[.86,.83,.72]];
function tone(t){
 const v=max(0,min(.999,t))*5,i=floor(v);
 return palette[i].map((c,j)=>c+(palette[i+1][j]-c)*(v-i));
}
function mesh(c){
 const g=c.geo,T=S.Terrain.view(g),n=T.n,d=1000/n,low=(T.low-T.base)*T.scale-29;
 const out=[],tri=(a,b,c,rgb)=>out.push(...a,...rgb,...b,...rgb,...c,...rgb);
 function quad(a,b,c,d,rgb){tri(a,b,c,rgb);tri(a,c,d,rgb);}
 const grid=Array.from({length:n+1},(_,y)=>Array.from({length:n+1},(_,x)=>[x*d,y*d,T.z(x*d,y*d)]));
 function edge(a,b){
   const down=(v,z)=>[v[0],v[1],z],A=down(a,a[2]-4),B=down(b,b[2]-4);
   quad(a,b,B,A,[.27,.41,.31]);quad(A,B,down(b,low),down(a,low),[.36,.32,.26]);
   quad(down(a,low),down(b,low),down(b,low-8),down(a,low-8),[.16,.22,.22]);
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const a=grid[y][x],b=grid[y][x+1],k=grid[y+1][x+1],v=grid[y+1][x];
   const t=.5+(a[2]+b[2]+k[2]+v[2])/(4*max(10,(T.high-T.low)*T.scale));
   quad(a,b,k,v,g.context?[-1,0,0]:tone(t));
   if(!y)edge(a,b);if(!x)edge(v,a);if(y===n-1)edge(k,v);if(x===n-1)edge(b,k);
 }
 if(g.context){
   S.SurfaceMap.buildings(g,T,tri,quad);
   return new Float32Array(out);
 }
 // Subdivide stripes at half a sample interval to follow slopes.
 function ribbon([x,y,u,v],width,rise,col){
   const length=hypot(u-x,v-y);
   if(!length)return;
   const a=(y-v)*width/length/2,b=(u-x)*width/length/2,m=min(120,Math.ceil(length/min(9,d/2)));
   let l,r;
   for(let i=0;i<=m;i++){
     const X=x+(u-x)*i/m,Y=y+(v-y)*i/m;
     const pt=k=>[X+k*a,Y+k*b,T.z(X+k*a,Y+k*b)+rise];
     const L=pt(1),R=pt(-1);
     if(i)quad(l,r,R,L,col);
     l=L;r=R;
   }
 }
 for(const r of g.water)ribbon(r,min(32,max(3,r[4]*1000/g.size)),1.2,[.17,.61,.73]);
 for(const r of c.streets){
   const w=max(2.3,min(12,6*1000/g.size))*(r[4]===2?1.65:1);
   ribbon(r,w+1.1,1.65,[.89,.83,.67]);ribbon(r,w,2,[.32,.37,.39]);
   if(r[4]===2)ribbon(r,.74,2.35,[1,.79,.39]);
 }
 for(const [x,y,u,v,h] of g.buildings){
   const z=T.z((x+u)/2,(y+v)/2,h);
   const corners=[[x,y],[u,y],[u,v],[x,v]],roof=corners.map(p=>[...p,z]);
   const bottom=corners.map(p=>[...p,min(z-1,T.z(...p)-1)]);
   for(let i=0;i<4;i++)quad(roof[i],roof[(i+1)%4],bottom[(i+1)%4],bottom[i],[.72,.72,.65]);
   quad(...roof,h>=25?[.57,.69,.74]:(x+y)%3?[.91,.86,.75]:[.79,.52,.37]);
 }
 return new Float32Array(out);
}
const plans=new WeakMap();
function fallback(ctx,cam,c){
 const g=c.geo,T=S.Terrain.view(g);
 if(g.context){
   const [x,y]=cam.point([0,0]);
   ctx.drawImage(S.SurfaceMap.texture(g),x,y,1000*cam.s,1000*cam.s);
   ctx.fillStyle='#173d34';ctx.fillRect(...cam.point(S.City.xy(c.gateway)),8,8);
   return;
 }
 if(!plans.has(c)){
   const cv=document.createElement('canvas');cv.width=cv.height=1000;
   const p=cv.getContext('2d'),d=1000/T.n;
   for(let y=0;y<T.n;y++)for(let x=0;x<T.n;x++){
     const h=g.heights[y*(T.n+1)+x],shade=tone((h-T.low)/max(1,T.high-T.low));
     p.fillStyle='rgb('+shade.map(k=>floor(k*255)).join()+')';p.fillRect(x*d,y*d,d+1,d+1);
   }
   p.fillStyle='#e9e1ce';
   for(const [x,y,u,v] of g.buildings)p.fillRect(x,y,u-x,v-y);
   for(const rows of [g.water,c.streets])for(const [x,y,u,v,w] of rows){
     const river=rows===g.water;
     p.strokeStyle=river?'#309aba':'#eee5c8';p.lineWidth=river?max(3,w*1000/g.size):3*w;
     p.beginPath();p.moveTo(x,y);p.lineTo(u,v);p.stroke();
   }
   plans.set(c,cv);
 }
 const [x,y]=cam.point([0,0]);
 ctx.drawImage(plans.get(c),x,y,1000*cam.s,1000*cam.s);
 for(const [u,v,,k] of c.lots){
   ctx.fillStyle=k==='s'?'#62edd3':'#fff3e1';ctx.fillRect(x+u*cam.s-3,y+v*cam.s-3,6,6);
 }
 ctx.fillStyle='#153446';ctx.fillRect(...cam.point(S.City.xy(c.gateway)),9,9);
}
S.Relief={mesh,fallback};
})(globalThis.Swarm);
