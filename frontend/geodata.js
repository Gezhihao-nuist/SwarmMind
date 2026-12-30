// Shared by the network importer and the reproducible offline sample builder.
(function(S){
'use strict';
const {cos,sin,PI,round,min,max,hypot,floor}=Math,rad=PI/180;
const sizes=[500,1000,2000,5000];
const presets=[['汶川 · 岷江河谷',103.5904,31.477,5000],['南京 · 紫金山',118.848,32.072,2000],['重庆 · 渝中',106.575,29.56,2000]];
const within=(x,y)=>x>=72&&x<=136&&y>=3&&y<=55;
function project(x,y,z){
 const w=256*2**z;
 return [(x+180)*w/360,(1-Math.asinh(Math.tan(y*rad))/PI)*w/2];
}
function inverse(u,v,z){
 const w=256*2**z;
 return [u*360/w-180,Math.atan(Math.sinh(PI*(1-2*v/w)))/rad];
}
function bounds(lon,lat,size){
 const d=size/222638.982,e=d/cos(lat*rad);
 return [lat-d,lon-e,lat+d,lon+e];
}
function decode(data){
 if(data.length!==256*256*4)throw Error('瓦片尺寸异常');
 const h=new Float32Array(65536);
 for(let i=0;i<h.length;i++){
   const j=i*4;
   if(data[j+3]!==255)throw Error('高程瓦片有缺口');
   h[i]=data[j]*256+data[j+1]+data[j+2]/256-32768;
 }
 return h;
}
async function elevations(lon,lat,size,tile){
 if(!within(lon,lat)||!sizes.includes(size))throw Error('请检查中心经纬度和边长');
 const [s,w,n,e]=bounds(lon,lat,size),m=S.Terrain.intervals[size];
 const [x0,y0]=project(w,n,13),[x1,y1]=project(e,s,13);
 const tiles=new Map(),jobs=[];
 for(let y=floor((y0-.5)/256);y<=floor((y1+.5)/256);y++)
   for(let x=floor((x0-.5)/256);x<=floor((x1+.5)/256);x++)
     jobs.push(async()=>tiles.set(y*8192+x,await tile(13,x,y)));
 async function read(){while(jobs.length)await jobs.shift()();}
 await Promise.all([read(),read(),read()]);
 const get=(u,v)=>tiles.get(floor(v/256)*8192+floor(u/256))[(v%256)*256+u%256];
 const heights=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=m;i++){
   const [x,y]=project(w+(e-w)*i/m,n+(s-n)*j/m,13);
   const a=floor(x-.5),b=floor(y-.5),dx=x-a-.5,dy=y-b-.5;
   heights.push(round((get(a,b)*(1-dx)+get(a+1,b)*dx)*(1-dy)+(get(a,b+1)*(1-dx)+get(a+1,b+1)*dx)*dy));
 }
 return heights;
}
function query(lon,lat,size){
 const bbox='('+bounds(lon,lat,size).map(x=>x.toFixed(6)).join()+');';
 return '[out:json][timeout:24][maxsize:40000000];('+
   ['["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|trunk|service|track|path|footway)$"]',
    '["waterway"~"^(river|stream|canal)$"]','["natural"="water"]','["building"]'].map(k=>'way'+k+bbox).join('')+');out geom 3800;';
}
const clamp=x=>max(0,min(1000,round(x)));
// Clip segments without generating spurious roads along the selection boundary.
function clip([x,y],[u,v],width){
 const dx=u-x,dy=v-y;
 let a=0,b=1;
 for(const [p,q] of [[-dx,x],[dx,1000-x],[-dy,y],[dy,1000-y]]){
   if(!p&&q<0)return;
   if(p<0)a=max(a,q/p);
   if(p>0)b=min(b,q/p);
 }
 if(a>=b)return;
 const row=[clamp(x+a*dx),clamp(y+a*dy),clamp(x+b*dx),clamp(y+b*dy),width];
 if(S.Planning.size(row)>0)return row;
}
function component(rows){
 const adj=new Map(),seen=new Set();let best=[],longest=0;
 for(const r of rows)for(const n of S.Streets.edge(r)){
   if(!adj.has(n))adj.set(n,[]);
   adj.get(n).push(r);
 }
 for(const root of adj.keys()){
   if(seen.has(root))continue;
   const group=new Set(),queue=[root];seen.add(root);let d=0;
   for(const n of queue)for(const r of adj.get(n)){
     if(group.has(r))continue;
     group.add(r);d+=S.Planning.size(r);
     for(const k of S.Streets.edge(r))if(!seen.has(k)){seen.add(k);queue.push(k);}
   }
   if(d>longest){best=[...group];longest=d;}
 }
 return best;
}
function features(lon,lat,size,data){
 const [s,w,n,e]=bounds(lon,lat,size),roads=[],water=[],buildings=[];
 for(const row of (data?.elements||[]).slice(0,3800)){
   if(!row.tags||!Array.isArray(row.geometry)||row.geometry.length>10000)continue;
   const t=row.tags,p=row.geometry.map(a=>[(a?.lon-w)*1000/(e-w),(n-a?.lat)*1000/(n-s)]);
   if(p.length<2||p.some(([x,y])=>!Number.isFinite(x+y)))continue;
   if(t.building&&t.building!=='no'){
     const x=p.map(a=>a[0]),y=p.map(a=>a[1]),a=clamp(min(...x)),b=clamp(min(...y)),c=clamp(max(...x)),d=clamp(max(...y));
     const tag=/^\d+(\.\d+)?\s*m?$/.test(t.height)?parseFloat(t.height):0;
     const h=tag||Number(t['building:levels'])*3||12;
     if(buildings.length<900&&c>a&&d>b&&(c-a)*(d-b)<40000)buildings.push([a,b,c,d,max(1,min(600,round(h))),+!!tag]);
   }else if(t.highway||t.waterway||t.natural==='water'){
     const width=t.highway?(/^(primary|secondary|tertiary|trunk)$/.test(t.highway)?2:1):
         (t.waterway==='river'?56:t.waterway?9:4);
     const list=t.highway?roads:water;
     for(let i=1;i<p.length;i++){
       if(list.length>=(t.highway?18000:1000))break;
       const r=clip(p[i-1],p[i],width);
       if(r)list.push(r);
     }
   }
 }
 roads.sort((a,b)=>b[4]-a[4]||S.Planning.size(b)-S.Planning.size(a));
 const streets=component(S.Planning.split(roads.slice(0,980)).slice(0,1120));
 return {streets,water,buildings};
}
function practice(){
 const lines=[[[80,300],[340,420],[620,400],[920,590]],[[380,80],[340,420],[470,690],[440,900]],[[100,730],[470,690],[820,840]],[[780,170],[620,400],[470,690]]];
 return S.Planning.split(lines.flatMap((pts,j)=>pts.slice(1).flatMap((p,i)=>S.Planning.stroke(pts[i],p,'straight',j?1:2))));
}
function populate(c){
 // A synthetic population source must not trap people under its own roof.
 const options=S.Planning.parcels(c).filter(p=>{
   const boxes=S.Streets.blocks({lots:[[...p,'r']]});
   return boxes.every(([x,y,u,v])=>!c.streets.some(r=>S.Streets.projection([x,y],r)[0]<=u*u+v*v));
 });
 for(const target of [[260,240],[760,760],[740,220],[230,780],[500,500],[480,100],[860,480],[120,470],[450,890]]){
   const p=options.filter(a=>c.lots.every(b=>S.Streets.dist(a,b)>56**2))
     .sort((a,b)=>S.Streets.dist(a,target)-S.Streets.dist(b,target))[0];
   if(p)c.lots.push([...p,c.lots.length===1?'s':'r']);
 }
 return c.lots.length>=2&&!S.City.problem(S.City.graph(c));
}
function create([name,lon,lat,size],heights,data,mode='osm',stamp=new Date().toISOString().slice(0,10)){
 const {streets,buildings,water}=features(lon,lat,size,mode==='osm'?data:null);
 const geo={lonE6:round(lon*1e6),latE6:round(lat*1e6),size,source:'terrarium-13',stamp,layout:mode,heights,buildings,water};
 const c={name,terrain:'plain',gateway:60,closure:null,streets,lots:[],geo};
 if(mode!=='empty'&&!populate(c)){
   geo.layout='model';c.streets=practice();c.lots=[];
   if(!populate(c)){
     geo.buildings=[];c.lots=[];
     if(!populate(c))throw Error('缺少可用的演练地块');
   }
 }
 S.City.validate(c);
 return c;
}
S.Geo={sizes,presets,within,project,inverse,bounds,decode,elevations,query,clip,component,create,features};
})(globalThis.Swarm);
