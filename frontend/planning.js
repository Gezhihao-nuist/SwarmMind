// Road tools operate directly on the serialized graph. Junctions are split at commit time.
(function(S){
'use strict';
const F=S.Streets,{cos,sin,PI,round,hypot,abs}=Math;
const clamp=n=>Math.min(1000,Math.max(0,round(n)));
const endpoints=r=>[r.slice(0,2),r.slice(2,4)];
const size=([a,b,x,y])=>hypot(a-x,b-y);
function snap(p,streets){
 let best=14**2,hit;
 for(const r of streets)for(const a of endpoints(r)){
   const d=F.dist(p,a);if(d<best){hit=a;best=d;}
 }
 return hit||(F.nearest(p,streets,12).at||p).map(clamp);
}
function stroke(a,b,mode='straight',width=1){
 const [x,y]=a,dx=b[0]-x,dy=b[1]-y,d=hypot(dx,dy);
 if(d<10)return [];
 const ring=mode==='circle',bend=mode==='curve'?-1:mode==='reverse'?1:0;
 const radius=Math.min(x,y,1000-x,1000-y,d);
 if(ring&&radius<18)return [];
 const count=ring?Math.max(16,8*round(radius*PI/112)):Math.max(bend?6:1,round(d/(bend?26:85)));
 const points=[];
 for(let j=0;j<=count;j++){
   const t=j/count,k=bend*.89*t*(1-t);
   points.push((ring?[x+radius*cos(2*PI*t),y+radius*sin(2*PI*t)]:[x+t*dx-k*dy,y+t*dy+k*dx]).map(clamp));
 }
 return points.slice(1).map((p,i)=>[...points[i],...p,width]).filter(size);
}
function split(rows,old=0){
 const marks=rows.map(endpoints);
 for(let i=old;i<rows.length;i++){
   const [x,y,u,v]=rows[i],dx=u-x,dy=v-y;
   for(let j=0;j<i;j++){
     const [a,b,h,k]=rows[j],du=h-a,dv=k-b;
     if(Math.min(x,u)>Math.max(a,h)+1||Math.min(a,h)>Math.max(x,u)+1||
        Math.min(y,v)>Math.max(b,k)+1||Math.min(b,k)>Math.max(y,v)+1)continue;
     const det=dx*dv-dy*du;
     let near=false;
     for(const [m,n] of [[i,j],[j,i]])for(const p of endpoints(rows[m])){
       if(F.projection(p,rows[n])[0]<.6){marks[n].push(p);near=true;}
     }
     if(!det||near)continue;
     const t=((a-x)*dv-(b-y)*du)/det,s=((a-x)*dy-(b-y)*dx)/det;
     if(t>0&&t<1&&s>0&&s<1){
       const p=[round(x+dx*t),round(y+dy*t)];
       marks[i].push(p);marks[j].push(p);
     }
   }
 }
 const map=new Map();
 rows.forEach((r,i)=>{
   const ordered=marks[i].sort((a,b)=>F.dist(r,a)-F.dist(r,b));
   for(let j=1;j<ordered.length;j++){
     const part=[...ordered[j-1],...ordered[j],r[4]];
     if(size(part))map.set(F.key(part),part);
   }
 });
 return [...map.values()];
}
function safe(p,roads){
 const a=p[2]*PI/180,co=cos(a),si=sin(a);
 return !roads.some(r=>{
   const [d,x,y]=F.projection(p,r);
   if(d>36**2)return false;
   if(!d)return true;
   const dx=p[0]-x,dy=p[1]-y,s=Math.sqrt(d);
   return s<(r[4]===2?11.7:8)+17.6*(abs(co*dx+si*dy)+abs(co*dy-si*dx))/s;
 });
}
function parcels(c){
 const plots=c.lots.slice();
 const clear=p=>plots.every(q=>{
   const d=F.dist(p,q);if(d>=51**2)return true;
   if(d<36**2)return false;
   const dx=p[0]-q[0],dy=p[1]-q[1],a=p[2]*PI/180,b=q[2]*PI/180;
   const radius=17.7*(1+abs(cos(a-b))+abs(sin(a-b)));
   return [a,b].some(t=>Math.max(abs(dx*cos(t)+dy*sin(t)),abs(dy*cos(t)-dx*sin(t)))>=radius);
 });
 for(const r of c.streets){
   const [x,y,u,v,w]=r,d=size(r),a=Math.atan2(v-y,u-x);
   const n=Math.max(1,Math.floor(d/37));
   const candidates=Array.from({length:n},(_,j)=>(j+.5)/n);
   for(let j=0;j<d;j+=5)candidates.push(j/d);
   for(const l of candidates)for(const sign of [1,-1]){
     const offset=(w===2?31:28)*sign;
     const p=[round(x+(u-x)*l-offset*sin(a)),round(y+(v-y)*l+offset*cos(a)),(round(a*180/PI)+360)%360];
     if(p[0]<25||p[1]<25||p[0]>975||p[1]>975||c.terrain==='valley'&&abs(p[0]-450)<65)continue;
     if(c.geo&&c.geo.buildings.some(([a,b,u,v])=>p[0]>a-25&&p[0]<u+25&&p[1]>b-25&&p[1]<v+25))continue;
     if(clear(p)&&safe(p,c.streets))plots.push(p);
   }
 }
 return plots;
}
function select(c,tool,start,end,opt,plots){
 if(!end||tool==='view')return null;
 if(end.some(x=>x< -15||x>1015))return null;
 const a=start||end;
 if(tool==='gateway')return {node:round(clamp(end[0])/100)+11*round(clamp(end[1])/100)};
 const {id}=F.nearest(a,c.streets,tool==='cut'?24:13);
 if(tool==='road'){
   const s=snap(a,c.streets),t=snap(end,c.streets);
   return {s,t,rows:stroke(s,t,opt.mode,opt.width)};
 }
 if(tool==='cut'||tool==='bulldoze'&&id>=0)return {id};
 const [x,y]=a,[u,v]=end;
 const area=F.dist(a,end)>18**2;
 let selected;
 if(area)selected=plots.filter(([i,j])=>i>=Math.min(x,u)-9&&i<=Math.max(x,u)+9&&j>=Math.min(y,v)-9&&j<=Math.max(y,v)+9);
 else{
   const hit=plots.filter(p=>F.dist(p,end)<35**2).sort((a,b)=>F.dist(a,end)-F.dist(b,end))[0];
   selected=hit?[hit]:[];
 }
 return {selected,rect:area?[x,y,u,v]:null};
}
function stamp(c,tool,b){
 if(!b)return c;
 if(b.node!==undefined)return {...c,gateway:b.node};
 if(b.id!==undefined){
   if(b.id<0)throw Error('请点击一段已建道路');
   if(tool==='cut')return {...c,closure:b.id};
   const streets=c.streets.filter((_,i)=>i!==b.id);
   return {...c,streets,closure:c.closure===null||c.closure===b.id?null:c.closure-Number(b.id<c.closure)};
 }
 if(b.rows){
   if(!b.rows.length)throw Error('按住鼠标拖动一段距离来铺路');
   if(c.lots.some(p=>!safe(p,b.rows)))throw Error('道路与已有建筑相交，请先拆除占地街区');
   const streets=split(c.streets.concat(b.rows),c.streets.length);
   const cut=c.streets[c.closure];
   const closure=cut?F.nearest([(cut[0]+cut[2])/2,(cut[1]+cut[3])/2],streets,2).id:null;
   return {...c,streets,closure:closure===-1?null:closure};
 }
 if(!b.selected.length)throw Error('请先铺路，再在路旁的亮框里划分用地');
 const lots=c.lots.filter(p=>!b.selected.includes(p));
 if(tool!=='bulldoze')for(const p of b.selected)lots.push([...p.slice(0,3),tool]);
 return {...c,lots};
}
function template(kind,seed=412){
 const rand=n=>(seed=seed*48271%2147483647)%n;
 const name={harbor:'晴湾新城',valley:'双桥河谷',plain:'林间小镇',blank:'我的城市',random:'新城 '+seed}[kind];
 const terrain=kind==='random'?['harbor','valley','plain'][rand(3)]:kind==='blank'?'plain':kind;
 const c={name,terrain,gateway:60,closure:null,streets:[],lots:[]};
 if(kind==='blank')return c;
 const rows=[],line=(x,y,u,v,w=1,type='straight')=>rows.push(...stroke([x,y],[u,v],type,w));
 if(terrain==='harbor'){
   const radius=kind==='random'?162+rand(50):183;
   line(500,500,500+radius,500,2,'circle');
   line(500,500,585,500,1,'circle');
   for(let i=0;i<8;i++){
     const a=i*PI/4,r=i%2?Math.sqrt(2)*230:450;
     line(round(500+85*cos(a)),round(500+85*sin(a)),round(500+r*cos(a)),round(500+r*sin(a)),i%2?1:2);
   }
   for(const sign of [-1,1]){
     for(const offset of [230,340,450]){
       const z=500+offset*sign;
       line(50,z,950,z,offset===230?2:1);
       line(z,50,z,950,offset===230?2:1);
     }
     for(const v of [50,950]){
       line(500+sign*115,v,500+sign*115,v===50?367:633);
       line(v,500+sign*115,v===50?367:633,500+sign*115);
     }
   }
 }else if(terrain==='valley'){
   for(const x of [66,182,310,400,500,608,743,906]){
     line(x,64,x,936,x===310||x===608?2:1);
   }
   for(const y of [97,220,356,480,614,762,900]){
     if(y===220||y===762)line(66,y,906,y,2);
     else {line(66,y,400,y);line(500,y,906,y);}
   }
 }else{
   line(62,500,943,500,2);line(500,120,500,925,2);
   line(256,295,424,295,1,'circle');line(740,702,920,702,1,'circle');
   for(const x of [135,260,375,620,740,855])line(x,x>500?313:120,x,x>500?910:680);
   for(const y of [295,390,595,702])line(94,y,912,y);
   line(500,120,943,500,1,'curve');line(62,500,500,925,1,'reverse');
 }
 c.streets=split(rows);
 const all=parcels(c);
 for(const p of all){
   const [x,y]=p,d=hypot(x-500,y-500),r=rand(100);
   let k=d<215?(r<72?'b':'t'):d<345?(r<70?'t':'r'):(y>775&&x<430?'i':'r');
   if(terrain==='plain')k=r<78?'r':'t';
   if(r<12||terrain==='plain'&&r>82)k='p';
   if(r===43)k='d';
   c.lots.push([...p,k]);
 }
 for(const [a,b,k] of [[152,140,'s'],[785,818,'s'],[745,236,'h'],[333,670,'h'],[180,810,'s'],[585,345,'d']]){
   const p=c.lots.slice().sort((p,q)=>F.dist(p,[a,b])-F.dist(q,[a,b]))[0];
   if(p)p[3]=k;
 }
 return c;
}
S.Planning={snap,stroke,split,parcels,select,stamp,template,size};
})(globalThis.Swarm);
