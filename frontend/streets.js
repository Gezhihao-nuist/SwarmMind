// Each saved segment ends at a real graph vertex, including all intersections.
(function(S){
'use strict';
const {floor,round,cos,sin,PI,abs}=Math;
const node=(x,y)=>1001*x+y,xy=n=>[floor(n/1001),n%1001];
const edge=([x,y,u,v])=>[node(x,y),node(u,v)];
const key=row=>edge(row).sort((a,b)=>a-b).join('/');
const dist=([x,y],[u,v])=>(x-u)**2+(y-v)**2;
const length=(a,b)=>round(100*Math.sqrt(dist(xy(a),xy(b))));
const bridge=(c,i)=>{if(c.terrain!=='valley'||!c.streets[i])return false;
 const [x,,u]=c.streets[i];return Math.min(x,u)<487&&Math.max(x,u)>413;};
function closure(c){
 if(c.closure!==null)return c.closure;
 let best=Infinity,id=null;
 c.streets.forEach(([x,y,u,v],i)=>{
   const z=(x+u-1000)**2+(y+v-1000)**2-(bridge(c,i)?3e6:0);
   if(z<best){best=z;id=i;}
 });
 return id;
}
function validate(c){
 const int=(x,n,m)=>Number.isInteger(x)&&x>=n&&x<=m;
 const s=c.streets,l=c.lots,seen=new Set();
 const fail=()=>{throw Error('街道或地块数据无效，限 1200 段道路、700 块用地');};
 if(Object.hasOwn(c,'geo')){
   S.Terrain.validate(c.geo);
   if(c.terrain!=='plain')fail();
 }
 if(Object.keys(c).filter(k=>k!=='geo').sort().join()!=='closure,gateway,lots,name,streets,terrain'||
    !Array.isArray(s)||s.length>1200||!Array.isArray(l)||l.length>700||
    !(c.closure===null||int(c.closure,0,s.length-1)))fail();
 S.City.validate({name:c.name,terrain:c.terrain,gateway:c.gateway,zones:'.'.repeat(100),roads:[],closure:null});
 for(const r of s){
   if(!Array.isArray(r)||r.length!==5||!r.slice(0,4).every(x=>int(x,0,1000))||
      !int(r[4],1,2)||!dist(r,r.slice(2))||seen.has(key(r)))fail();
   seen.add(key(r));
 }
 for(const r of l){
   if(!Array.isArray(r)||r.length!==4||!r.slice(0,2).every(x=>int(x,20,980))||
      !int(r[2],0,359)||!Array.from('rtbipshd').includes(r[3])||seen.has(node(...r))||
      c.terrain==='valley'&&abs(r[0]-450)<65)fail();
   seen.add(node(...r));
 }
}
const model=([x,y,a,k])=>k+(x+y)%3;
const height=k=>k==='b'?.95:k==='t'?.73:.55;
function blocks(c){
 const out=(c.geo?.buildings||[]).map(([a,b,x,y,h])=>[(a+x)/2,(b+y)/2,(x-a)/2,(y-b)/2,h]);
 if(c.geo?.context)return out;
 for(const r of c.lots){
   const [x,y,a,k]=r,u=cos(a*PI/180)*.42,v=sin(a*PI/180)*.42;
   for(const [dx,dy,w,d,h] of S.cityBoxes[model(r)])
     out.push([x+u*dx-v*dy,y+v*dx+u*dy,abs(u)*w+abs(v)*d,abs(v)*w+abs(u)*d,h*height(k)].map(z=>round(z*100)/100));
 }
 return out;
}
function projection([x,y],[a,b,u,v]){
 const dx=u-a,dy=v-b,d=dx*dx+dy*dy,r=(x-a)*dx+(y-b)*dy;
 if(r<=0)return [(x-a)**2+(y-b)**2,a,b];
 if(r>=d)return [(x-u)**2+(y-v)**2,u,v];
 return [((x-a)*dy-(y-b)*dx)**2/d,a+dx*r/d,b+dy*r/d];
}
function nearest(p,rows,limit=40){
 let best=limit**2,id=-1,at;
 rows.forEach((r,i)=>{const [d,x,y]=projection(p,r);if(d<best){best=d;id=i;at=[x,y];}});
 return {id,at,d:Math.sqrt(best)};
}
function graph(c,cut=null){
 const adj=new Map(),sources=[],shelters=[],cache=new Map(),access=[],links=c.streets.map(edge);
 let inactive=0;
 function join(a,b,i){
   if(!adj.has(a))adj.set(a,[]);
   if(i!==cut)adj.get(a).push([b,length(a,b),i]);
 }
 links.forEach(([a,b],i)=>{join(a,b,i);join(b,a,i);});
 const weights={r:3,t:7,b:5,i:2,d:5,h:3};
 for(const p of c.lots){
   const k=p[3],{id}=nearest(p,c.streets);
   access.push(id);
   if(id===-1||id===cut){if(k!=='p')inactive++;continue;}
   const [a,b]=links[id];
   if(k==='s')shelters.push(dist(p,xy(a))<=dist(p,xy(b))?a:b);
   for(let j=0;j<weights[k];j++)sources.push(id);
 }
 function route(target=-1){
   if(cache.has(target))return cache.get(target);
   const costs=new Map(),next=new Map(),q=[];
   for(const a of target<0?shelters:[target]){costs.set(a,0);next.set(a,a);q.push([0,a]);}
   while(q.length){
     q.sort(([d,a],[e,b])=>e-d||b-a);
     const [d,a]=q.pop();
     if(d!==costs.get(a))continue;
     for(const [b,w] of adj.get(a)){
       if(d+w<(costs.get(b)??Infinity)){costs.set(b,d+w);next.set(b,a);q.push([d+w,b]);}
     }
   }
   const tree={costs,next};cache.set(target,tree);return tree;
 }
 const disconnected=access.filter((e,i)=>weights[c.lots[i][3]]&&e!==-1&&(e===cut||!route().next.has(links[e][0]))).length;
 return {adj,links,route,access,inactive,disconnected,sources,shelters};
}
class Scene{
 constructor(c,base){
   validate(c);if(c.geo&&base.size_m!==c.geo.size)throw Error('地形尺度不匹配');
   this.c=base;this.size=base.size_m;this.normal=graph(c);this.cut=closure(c);this.closed=graph(c,this.cut);
   const err=S.City.problem(this.normal);if(err)throw Error(err);
   this.fixed=floor(base.users*base.fixed_pct/100);
   this.arrived=Array(base.users).fill(false);this.kinds=[];this.people=[];
   let seed=base.seed;
   const rand=n=>(seed=seed*48271%2147483647)%n,src=this.normal.sources;
   const cost=n=>this.normal.route().costs.get(n)??Infinity;
   for(let i=0;i<base.users;i++){
     this.kinds.push(i<this.fixed?0:(i-this.fixed)%5===4?2:1);
     let [a,b]=this.normal.links[src[rand(src.length)]];
     if(cost(a)<cost(b))[a,b]=[b,a];
     this.people.push([a,b,1+rand(length(a,b)-1),a,false,false]);
   }
 }
 position([a,b,t]){
   const d=length(a,b)||1,v=xy(b);
   return xy(a).map((x,i)=>floor(((x*d+(v[i]-x)*t)*this.size+500*d)/(1000*d)));
 }
 step(t){
   const w=S.Dynamic.weather(this.c,t),g=w.flood?this.closed:this.normal;
   const waiting=Array(this.people.length).fill(false);
   if(t)this.people.forEach((p,i)=>{
     const k=this.kinds[i];if(!k||this.arrived[i])return;
     let speed=k===2?8:2+i%3;
     if(S.Dynamic.wet(this.position(p),w.fronts,this.size))speed=Math.ceil(speed/2);
     let budget=speed*100000/this.size;
     if(w.flood&&!p[5]&&p[0]!==p[1]&&g.links[this.cut].every(n=>n===p[0]||n===p[1])){
       p[5]=true;p[2]=length(p[0],p[1])-p[2];[p[0],p[1]]=[p[1],p[0]];
     }
     while(budget){
       const rem=length(p[0],p[1])-p[2];
       if(rem>budget){p[2]+=budget;break;}
       budget-=rem;
       const n=p[0]=p[1];p[2]=0;p[5]=false;
       let next=g.route(p[4]?p[3]:-1).next.get(n);
       if(next===n){
         if(k===1){this.arrived[i]=true;break;}
         p[4]=!p[4];next=g.route(p[4]?p[3]:-1).next.get(n);
       }
       if(next===undefined||next===n){waiting[i]=true;break;}
       p[1]=next;
     }
   });
   return {t,w,waiting,people:this.people.map(p=>this.position(p)),arrived:this.arrived.slice()};
 }
}
S.Streets={Scene,validate,blocks,bridge,closure,graph,model,height,dist,edge,key,node,xy,projection,nearest};
})(globalThis.Swarm);
