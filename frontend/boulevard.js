// A single mesh for road furniture and pocket woodland, plus vehicles following street connections.
(function(S){
'use strict';
const {cos,sin,PI}=Math,F=S.Streets;
function scenery(c){
 const data=[];
 function tri(a,b,c,color){
   for(const p of [a,b,c])data.push(...p,...color);
 }
 let seed=1543;
 const rnd=()=> (seed=seed*48271%2147483647)/2147483647;
 function cone(x,y,z,r,h,col,top=0){
   const n=6;
   const point=(a,t)=>[x+(t?top:r)*cos(a),y+(t?top:r)*sin(a),z+(t?h:0)];
   for(let j=0;j<n;j++){
     const a=j*2*PI/n,b=(j+1)*2*PI/n;
     tri(point(a,0),point(b,0),point(a,1),col);
     if(top){
       tri(point(a,1),point(b,0),point(b,1),col);
       tri(point(a,1),point(b,1),[x,y,z+h],col);
     }
   }
 }
 function tree(x,y){
   const h=5+rnd()*8,color=[[.18,.42,.28],[.35,.55,.28],[.45,.59,.29],[.26,.5,.35],[.6,.67,.32]][Math.floor(rnd()*5)];
   cone(x,y,-.25,.6,h*.51,[.39,.31,.23],.42);
   cone(x,y,h*.23,h*.32,h*.72,color,h*.11);
 }
 if(c.streets.length){
   for(let i=0;i<1470;i++){
     const x=rnd()*1000,y=rnd()*1000;
     if(c.terrain==='valley'&&Math.abs(x-450)<47)continue;
     if(c.lots.some(p=>F.dist(p,[x,y])<25**2)||F.nearest([x,y],c.streets,15).id>=0)continue;
     if(rnd()<.48)tree(x,y);
   }
 }
 const nodes=new Map();
 for(const [a,b,u,v,w] of c.streets){
   const angle=Math.atan2(v-b,u-a),dx=cos(angle),dy=sin(angle),d=Math.hypot(v-b,u-a),r=w===2?1.52:1;
   for(const p of [[a,b],[u,v]]){
     const key=F.node(...p);
     nodes.set(key,Math.max(nodes.get(key)||0,r));
   }
   if(c.terrain==='valley'&&Math.min(a,u)<488&&Math.max(a,u)>412)continue;
   for(let s=17;s<d-7;s+=30){
     const x=a+dx*s,y=b+dy*s;
     cone(x-7*r*dy,y+7*r*dx,.24,.31,4.7,[.22,.29,.32],.21);
     cone(x-7*r*dy,y+7*r*dx,4.9,.73,.52,[1,.85,.47],.63);
     if(w===2)tree(x+10.5*dy,y-10.5*dx);
   }
 }
 for(const [n,r] of nodes)cone(...F.xy(n),.29,6.24*r,.19,[.38,.44,.49],6.24*r);
 return new Float32Array(data);
}
function traffic(c,g){
 const cars=[];
 const count=Math.min(78,Math.ceil(c.streets.length*.4));
 for(let j=0;j<count;j++){
   const id=(Math.floor(j*c.streets.length/count)+7)%c.streets.length;
   const [a,b]=g.links[id];
   cars.push({a:j%2?a:b,b:j%2?b:a,id,d:0,n:j+3});
 }
 return function advance(dt){
   return cars.map(v=>{
     const step=()=>Math.sqrt(F.dist(F.xy(v.a),F.xy(v.b)));
     v.d+=dt*(c.streets[v.id][4]===2?17:10)*(1+(v.n%4)*.1);
     while(v.d>=step()){
       v.d-=step();
       let options=g.adj.get(v.b).filter(e=>e[0]!==v.a);
       if(!options.length)options=g.adj.get(v.b);
       const next=options[(v.n=v.n*48271%2147483647)%options.length];
       v.a=v.b;v.b=next[0];v.id=next[2];
     }
     const [x,y]=F.xy(v.a),[u,w]=F.xy(v.b),a=Math.atan2(w-y,u-x);
     const shift=c.streets[v.id][4]===2?5:2.9;
     return [x+v.d*cos(a)-shift*sin(a),y+v.d*sin(a)+shift*cos(a),a];
   });
 };
}
S.Boulevard={scenery,traffic};
})(globalThis.Swarm);
