// Geographic layers use the same WGS84 extent as the height grid, never the camera bounds.
(function(S){
'use strict';
const G=S.Geo,{Pbf,VectorTile}=S.VectorLib,{min,max,round,floor,hypot}=Math;
const cap=x=>min(1000,max(0,round(x)));
function extent(lon,lat,L,z=14){
 const [s,w,n,e]=G.bounds(lon,lat,L),[x,y]=G.project(w,n,z),[u,v]=G.project(e,s,z);
 const keys=[];
 for(let j=floor(y/256);j<=floor(v/256);j++)for(let i=floor(x/256);i<=floor(u/256);i++)keys.push([z,i,j]);
 return {s,w,n,e,x,y,u,v,keys};
}
function local(b,px,py,z){
 const [lon,lat]=G.inverse(px,py,z);
 return [(lon-b.w)*1000/(b.e-b.w),(b.n-lat)*1000/(b.n-b.s)];
}
function read(bytes){
 if(!bytes.length)return {};
 return new VectorTile(new Pbf(bytes)).layers;
}
function each(layers,key,consume){
 const layer=layers[key];if(!layer)return;
 for(let i=0;i<layer.length;i++){
   const f=layer.feature(i);
   consume(f.properties,f.loadGeometry(),f.extent,f.type);
 }
}
function clipRing(points,bounds){
 for(const [idx,t,dir] of bounds){
   if(!points.length)break;
   const out=[];let a=points.at(-1);
   for(const b of points){
     const p=(a[idx]-t)*dir>=0,q=(b[idx]-t)*dir>=0;
     if(p!==q){
       const u=(t-a[idx])/(b[idx]-a[idx]);
       out.push([a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])]);
     }
     if(q)out.push(b);
     a=b;
   }
   points=out;
 }
 const flat=[];
 for(const p of points){
   const x=cap(p[0]),y=cap(p[1]);
   if(flat.at(-2)!==x||flat.at(-1)!==y)flat.push(x,y);
 }
 if(flat[0]===flat.at(-2)&&flat[1]===flat.at(-1))flat.splice(-2);
 return flat;
}
function vector(b,tiles,version){
 const context={roads:[],lakes:[],green:[],outlines:[],version},buildings=[],water=[];
 const pending=[],lines=new Map();let used=0;
 for(const [z,x,y,layers] of tiles){
   const left=x*256,top=y*256;
   const [a,d]=local(b,left,top,z),[u,v]=local(b,left+256,top+256,z);
   const clip=[[0,max(a,0),1],[0,min(u,1000),-1],[1,max(d,0),1],[1,min(v,1000),-1]];
   for(const k of ['water','landcover','park','building','transportation','waterway']){
     each(layers,k,(t,paths,ext,type)=>{
       if(k==='landcover'&&!['wood','grass','farmland','forest','scrub'].includes(t.class))return;
       if(k==='transportation'&&(!['motorway','trunk','primary','secondary','tertiary','minor','service','track','path','pedestrian','residential','living_street','unclassified'].includes(t.class)||t.brunnel==='tunnel'))return;
       if(k==='building'&&(t.hide_3d||Number(t.render_min_height)>2))return;
       for(const path of paths){
         if(path.length<2)continue;
         const pts=path.map(p=>local(b,left+p.x*256/ext,top+p.y*256/ext,z));
         if(type===2){
           const road=k==='transportation',w=road?(['primary','secondary','tertiary','motorway','trunk'].includes(t.class)?2:1):(t.class==='river'?22:5);
           for(let i=1;i<pts.length;i++){
             const p=pts[i-1],q=pts[i];
             // Clip tile buffer before clipping the region to prevent duplicate seams.
             const r=G.clip([(p[0]-a)*1000/(u-a),(p[1]-d)*1000/(v-d)],[(q[0]-a)*1000/(u-a),(q[1]-d)*1000/(v-d)],w);
             if(!r)continue;
             const row=G.clip([a+r[0]*(u-a)/1000,d+r[1]*(v-d)/1000],[a+r[2]*(u-a)/1000,d+r[3]*(v-d)/1000],w);
             if(!row)continue;
             if(road&&lines.size<12000)lines.set(S.Streets.key(row),row);
             else if(!road&&water.length<1000)water.push(row);
           }
         }else if(type===3){
           const ring=clipRing(pts,clip);
           if(ring.length<6||ring.length>6000)continue;
           if(k==='building'){
             const X=ring.filter((_,i)=>i%2===0),Y=ring.filter((_,i)=>i%2);
             const x=min(...X),y=min(...Y),u=max(...X),v=max(...Y);
             if(x<u&&y<v&&ring.length<=256)pending.push({box:[x,y,u,v,min(600,max(2,round(+t.render_height||9))),0],ring,area:(u-x)*(v-y)});
           }else{
             const list=k==='water'?context.lakes:context.green;
             if(used+ring.length<80000&&list.length<1600){list.push(ring);used+=ring.length;}
           }
         }
       }
     });
   }
 }
 for(const {box,ring} of pending.sort((a,b)=>b.area-a.area)){
   if(buildings.length>=3200||used+ring.length>170000)break;
   buildings.push(box);context.outlines.push(ring);used+=ring.length;
 }
 context.roads=[...lines.values()];
 return {context,water,buildings};
}
function network(roads){
 // Use a connected movement graph, independent of the full set of visible streets.
 const length=S.Planning.size;
 const ordered=roads.slice().sort((a,b)=>b[4]-a[4]||length(b)-length(a));
 const rows=ordered.slice(0,980);
 const graph=S.Geo.component(S.Planning.split(rows).slice(0,1200));
 return graph.filter(r=>length(r)>0);
}
function walking(geo){
 // Only a synthetic mobility path. Never sent to the road renderer.
 const T=S.Terrain.view(geo),out=[];
 let last;
 for(let x=80;x<=920;x+=60){
   let best=Infinity,p;
   for(let y=220;y<=780;y+=20){
     const h=T.sample(x*geo.size/1000,y*geo.size/1000);
     const score=last?Math.abs(h-last[2])+Math.abs(y-last[1])*.3+Math.abs(y-500)*.03:Math.abs(y-500);
     if(score<best){best=score;p=[x,y,h];}
   }
   if(last)out.push([last[0],last[1],p[0],p[1],1]);last=p;
 }
 return out;
}
function anchors(rows){
 const candidates=[];
 for(const [x,y,u,v] of rows){
   const n=max(1,Math.ceil(hypot(x-u,y-v)/90));
   for(let i=0;i<n;i++){
     const t=(i+.5)/n;
     candidates.push([max(20,min(980,round(x+(u-x)*t))),max(20,min(980,round(y+(v-y)*t)))]);
   }
 }
 const lots=[];
 for(const goal of [[500,500],[260,260],[720,780],[780,250],[280,760],[480,160],[900,460],[130,480],[460,860],[540,300],[440,720],[750,510],[300,540]]){
   let p=null,d=Infinity;
   for(const r of candidates){
     const z=S.Streets.dist(r,goal);
     if(z<d&&lots.every(q=>S.Streets.dist(r,q)>35**2)){d=z;p=r;}
   }
   if(p)lots.push([...p,0,lots.length?'r':'s']);
 }
 return lots;
}
function create([name,x,y,size],heights,tiles,version,stamp=new Date().toISOString().slice(0,10)){
 if(!G.within(x,y))throw Error('中心点超出地图范围');
 const b=extent(x,y,size);
 if(tiles.length&&(!version||!b.keys.every(([z,x,y])=>tiles.some(t=>t[0]===z&&t[1]===x&&t[2]===y))))throw Error('选区图层不完整');
 const geo={lonE6:round(x*1e6),latE6:round(y*1e6),size,source:'terrarium-13',layout:'osm',stamp,heights,...vector(b,tiles,version)};
 let streets=network(geo.context.roads),lots=anchors(streets);
 if(lots.length<2){geo.layout='field';streets=walking(geo);lots=anchors(streets);}
 const c={name,geo,terrain:'plain',gateway:60,streets,lots,closure:null};
 S.City.validate(c);const err=S.City.problem(S.City.graph(c));if(err)throw Error(err);
 return c;
}
S.Region={extent,local,read,each,create,vector,network,anchors};
})(globalThis.Swarm);
