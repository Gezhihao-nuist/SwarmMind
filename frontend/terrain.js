// Integer metre samples. The DEM is stored north to south, independent of the camera.
(function(S){
'use strict';
const {min,max,floor,round,abs}=Math;
const intervals={500:16,1000:32,2000:64,5000:128};
function validate(g){
 const num=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
 function rows(list,cap,w){
   return Array.isArray(list)&&list.length<=cap&&list.every(r=>Array.isArray(r)&&r.length===w&&
     r.slice(0,4).every(p=>num(p,0,1000))&&num(r[4],1,600)&&(w===5||r[0]<r[2]&&r[1]<r[3]&&num(r[5],0,1)));
 }
 if(g&&Object.hasOwn(g,'context')){
   const c=g.context;
   const point=x=>Number.isFinite(x)&&x>=0&&x<=1000;
   const rings=(a,m,w)=>Array.isArray(a)&&a.length<=m&&a.every(p=>Array.isArray(p)&&p.length>=6&&p.length<=w&&p.length%2===0&&p.every(point));
   if(!c||Object.keys(c).filter(k=>!['detail','custom','capped'].includes(k)).sort().join()!=='green,lakes,outlines,roads,version'||typeof c.version!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(c.version)||
      !['osm','field'].includes(g.layout)||!rows(c.roads,12000,5)||c.roads.some(r=>r[4]>2)||
      !rings(c.lakes,1600,6000)||!rings(c.green,1600,6000)||!rings(c.outlines,3200,256)||g.buildings?.length!==c.outlines.length||
      ['custom','capped'].some(k=>Object.hasOwn(c,k)&&c[k]!==true))throw Error('地物数据无效');
   let total=[...c.lakes,...c.green,...c.outlines].reduce((n,r)=>n+r.length,0);
   if(Object.hasOwn(c,'detail')){
     if(!c.detail||typeof c.detail!=='object'||Array.isArray(c.detail))throw Error('建筑分层无效');
     for(const [i,p] of Object.entries(c.detail)){
       if(!/^(0|[1-9]\d{0,3})$/.test(i)||i>=g.buildings.length||!Array.isArray(p)||
          !num(p[0],0,g.buildings[i]?.[4]-1)||!rings(p.slice(1),256,256))throw Error('建筑分层无效');
       total+=p.slice(1).reduce((n,r)=>n+r.length,0);
     }
   }
   if(total>170000)throw Error('地物数据过多');
 }
 if(!g||Object.keys(g).filter(k=>k!=='context').sort().join()!=='buildings,heights,latE6,layout,lonE6,size,source,stamp,water'||
    !num(g.lonE6,72000000,136000000)||!num(g.latE6,3000000,55000000)||
    !Number.isInteger(g.size)||!intervals[g.size]||g.source!=='terrarium-13'||
    !(g.context||['model','osm','empty'].includes(g.layout))||typeof g.stamp!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(g.stamp)||
    !Array.isArray(g.heights)||g.heights.length!==(intervals[g.size]+1)**2||!g.heights.every(h=>num(h,-11000,9000))||
    !rows(g.buildings,g.context?3200:900,6)||!rows(g.water,1000,5))throw Error('地形快照无效');
}
class Surface{
 constructor(g){
   this.h=g.heights;this.size=g.size;this.n=intervals[g.size];this.links=new Map();
   this.low=min(...this.h);this.high=max(...this.h);this.base=(this.low+this.high)/2;
   this.scale=min(1000/g.size,420/max(1,this.high-this.low));
 }
 sample(x,y,den=1){
   const {n,h}=this,d=den*this.size;
   x=max(0,min(x*n,d*n));y=max(0,min(y*n,d*n));
   const i=min(n-1,floor(x/d)),j=min(n-1,floor(y/d)),u=x-i*d,v=y-j*d,a=j*(n+1)+i,b=a+n+1;
   return (((d-u)*h[a]+u*h[a+1])*(d-v)+((d-u)*h[b]+u*h[b+1])*v)/(d*d);
 }
 at(x,y){return round(this.sample(x,y));}
 z(x,y,h=0){return (this.sample(x*this.size/1000,y*this.size/1000)-this.base+h)*this.scale;}
 blocked(a,b,z0,z1){
   const [x,y]=a,dx=b[0]-x,dy=b[1]-y;
   const m=max(2,Math.ceil(2*this.n*max(abs(dx),abs(dy))/this.size));
   for(let i=1;i<m;i++)if(round(this.sample(x*m+dx*i,y*m+dy*i,m))*m>=z0*(m-i)+z1*i)return true;
   return false;
 }
 relay(a,b,node,limit){
   const k=(((a[0]*5001+a[1])*5001+b[0])*5001+b[1])*2+Number(!!node);
   if(!this.links.has(k)){
     if(this.links.size>60000)this.links.clear();
     const z0=this.at(...a)+(node?112:104),z1=this.at(...b)+112;
     this.links.set(k,(a[0]-b[0])**2+(a[1]-b[1])**2+(z1-z0)**2<=limit&&!this.blocked(a,b,z0,z1));
   }
   return this.links.get(k);
 }
}
const cache=new WeakMap();
function view(g){
 if(!cache.has(g))cache.set(g,new Surface(g));
 return cache.get(g);
}
S.Terrain={intervals,validate,Surface,view};
})(globalThis.Swarm);
