// Geographic layers use the same WGS84 extent as the height grid, never the camera bounds.
(function(S){
'use strict';
const G=S.Geo,{Pbf,VectorTile}=S.VectorLib,{min,max,round,floor,hypot}=Math;
const cap=x=>min(1000,max(0,round(x*100)/100));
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
// MVT uses clockwise exteriors in screen coordinates, followed by their holes.
// Classify before clipping. A clipped courtyard must not become a second tower.
function area(path){
 let sum=0;
 for(let i=0,j=path.length-1;i<path.length;j=i++){
   const a=path[j],b=path[i];sum+=a.x*b.y-b.x*a.y;
 }
 return sum/2;
}
function footprint(ring,height,bottom=0){
 if(ring.length<6||ring.length>256)return;
 const X=ring.filter((_,i)=>i%2===0),Y=ring.filter((_,i)=>i%2);
 const x=floor(min(...X)),y=floor(min(...Y)),u=Math.ceil(max(...X)),v=Math.ceil(max(...Y));
 if(x>=u||y>=v)return;
 const h=min(600,max(2,round(height||9)));
 return {box:[x,y,u,v,h,0],ring,holes:[],bottom:max(0,min(h-1,round(bottom))),area:(u-x)*(v-y)};
}
function pack(context,buildings,pending,used,strict=false){
 const detail={};
 for(const {box,ring,holes,bottom} of pending.sort((a,b)=>b.area-a.area)){
   const cost=ring.length+holes.reduce((sum,r)=>sum+r.length,0);
   if(buildings.length>=3200||used+cost>170000){
     if(strict)throw Error('建筑过多，请缩小选区或精简轮廓');
     context.capped=true;break;
   }
   if(bottom||holes.length)detail[buildings.length]=[bottom,...holes];
   buildings.push(box);context.outlines.push(ring);used+=cost;
 }
 if(Object.keys(detail).length)context.detail=detail;
}
function importBuildings(city,data){
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>50000)
   throw Error('请使用 WGS84 GeoJSON FeatureCollection');
 const g=city.geo,[s,w,n,e]=G.bounds(g.lonE6/1e6,g.latE6/1e6,g.size);
 const pending=[],clip=[[0,0,1],[0,1000,-1],[1,0,1],[1,1000,-1]];
 function readRing(r){
   if(!Array.isArray(r)||r.length<4||r.length>20000)throw Error('建筑轮廓无效');
   const p=r.map(pt=>{
     if(!Array.isArray(pt)||!Number.isFinite(pt[0])||!Number.isFinite(pt[1])||Math.abs(pt[0])>180||Math.abs(pt[1])>90)
       throw Error('请使用 WGS84 经度、纬度');
     return [(pt[0]-w)*1000/(e-w),(n-pt[1])*1000/(n-s)];
   });
   if(p[0][0]!==p.at(-1)[0]||p[0][1]!==p.at(-1)[1])throw Error('轮廓未闭合');
   const ring=clipRing(p,clip);
   if(ring.length>256)throw Error('单环超过 128 点，请先简化');
   return ring;
 }
 for(const f of data.features){
   const t=f?.properties||{},geo=f?.geometry;
   if(!['Polygon','MultiPolygon'].includes(geo?.type)||!Array.isArray(geo.coordinates))throw Error('仅接受建筑 Polygon 或 MultiPolygon');
   const h=Number(t.height??t.render_height??(t['building:levels']!=null?Number(t['building:levels'])*3:9));
   const bottom=Number(t.min_height??t.render_min_height??0);
   if(!(h>=2&&h<=600&&bottom>=0&&bottom<h))throw Error('请以米提供建筑高度，范围 2–600');
   for(const poly of geo.type==='MultiPolygon'?geo.coordinates:[geo.coordinates]){
     if(!Array.isArray(poly)||!poly.length)throw Error('建筑轮廓为空');
     const entry=footprint(readRing(poly[0]),h,bottom);
     if(!entry)continue;
     entry.holes=poly.slice(1).map(readRing).filter(r=>r.length>=6);
     pending.push(entry);
   }
 }
 if(!pending.length)throw Error('选区内未找到建筑，请核对范围和坐标系');
 const {roads,green,lakes,version}=g.context,context={roads,green,lakes,version,outlines:[],custom:true},buildings=[];
 pack(context,buildings,pending,[...green,...lakes].reduce((sum,r)=>sum+r.length,0),true);
 const copy={...city,geo:{...g,context,buildings}};
 S.City.validate(copy);return copy;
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
       if(k==='building'&&t.hide_3d)return;
       let exterior;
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
           if(k==='building'){
             if(area(path)>0){
               exterior=footprint(ring,Number(t.render_height),Number(t.render_min_height)||0);
               if(exterior)pending.push(exterior);
             }else if(exterior&&ring.length>=6&&ring.length<=256)exterior.holes.push(ring);
           }else{
             if(ring.length<6||ring.length>6000)continue;
             const list=k==='water'?context.lakes:context.green;
             if(used+ring.length<80000&&list.length<1600){list.push(ring);used+=ring.length;}
           }
         }
       }
     });
   }
 }
 pack(context,buildings,pending,used);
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
S.Region={importBuildings,extent,local,read,each,create,vector,network,anchors};
})(globalThis.Swarm);
