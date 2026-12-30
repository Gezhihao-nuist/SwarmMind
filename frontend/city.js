// Editable urban grid. A road is an edge, a district is a face and a gateway is a vertex.
(function(S){
'use strict';
const floor=Math.floor, TERRAIN=['harbor','valley','plain'];
const weights={r:3,t:7,b:5,i:2,d:5,h:3};
const edge=id=>{const a=id<110?id+floor(id/10):id-110;return [a,a+(id<110?1:11)];};
const xy=(v,d=100)=>[v%11*d,floor(v/11)*d];
const cell=i=>[50+i%10*100,50+floor(i/10)*100];
const model=(c,i)=>c.zones[i]+(i%3);
const water=(c,i)=>c.terrain==='valley'&&i%10===4;
const bridge=(c,id)=>c.streets?S.Streets.bridge(c,id):id<110&&water(c,id);
function blocks(c){
  if(c.streets)return S.Streets.blocks(c);
  const out=[];
  for(let i=0;i<100;i++){
    const [x,y]=cell(i);
    for(const [u,v,a,b,h] of S.cityBoxes[model(c,i)]||[])out.push([x+u,y+v,a,b,h]);
  }
  return out;
}
function validate(c){
  if(c&&Object.hasOwn(c,'streets'))return S.Streets.validate(c);
  const int=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
  if(!c||typeof c!=='object'||Object.keys(c).sort().join()!=='closure,gateway,name,roads,terrain,zones'||
     typeof c.name!=='string'||!c.name.trim()||Array.from(c.name).length>24||/[\x00-\x1f]/.test(c.name)||
     !TERRAIN.includes(c.terrain)||!int(c.gateway,121)||typeof c.zones!=='string'||
     !/^[.rtbipshd]{100}$/.test(c.zones)||c.zones.length!==100||!Array.isArray(c.roads)||c.roads.length>220||
     c.roads.some((v,i)=>!int(v,220)||(i&&v<=c.roads[i-1]))||
     (c.closure!==null&&!c.roads.includes(c.closure))||
     Array.from(c.zones).some((v,i)=>v!=='.'&&water(c,i)))throw Error('城市文件无效，请检查地形、街区和道路编号');
}
function closure(c){
  if(c.streets)return S.Streets.closure(c);
  if(c.closure!==null)return c.closure;
  const distance=id=>{
    const [u,v]=edge(id).map(n=>xy(n));
    return (u[0]+v[0]-1000)**2+(u[1]+v[1]-1000)**2-(bridge(c,id)?3e6:0);
  };
  return c.roads.reduce((a,b)=>a===null||distance(b)<distance(a)?b:a,null);
}
function sides(i){const x=i%10,y=floor(i/10);return [i,i+10,110+y*11+x,111+y*11+x];}
function graph(c,cut=null){
  if(c.streets)return S.Streets.graph(c,cut);
  const adj=Array.from({length:121},()=>[]),available=new Set(),sources=[],shelters=[];
  for(const e of c.roads){
    if(e===cut)continue;
    const [a,b]=edge(e);adj[a].push(b);adj[b].push(a);available.add(e);
  }
  let inactive=0;
  Array.from(c.zones).forEach((k,i)=>{
    if(!weights[k]&&k!=='s')return;
    const roads=sides(i).filter(e=>available.has(e));
    if(!roads.length){inactive++;return;}
    if(k==='s')shelters.push(edge(roads[0])[0]);
    else for(let n=0;n<weights[k];n++)sources.push(roads);
  });
  const cache=new Map();
  function route(dest=-1){
    if(cache.has(dest))return cache.get(dest);
    const queue=dest<0?shelters.slice():[dest],dist=Array(121).fill(999),next=Array(121).fill(-1);
    queue.forEach(v=>{dist[v]=0;next[v]=v;});
    for(const n of queue)for(const v of adj[n])if(dist[v]===999){
      dist[v]=dist[n]+1;next[v]=n;queue.push(v);
    }
    const tree={dist,next};cache.set(dest,tree);return tree;
  }
  const disconnected=new Set(sources.filter(roads=>route().dist[edge(roads[0])[0]]===999)).size;
  return {adj,route,sources,shelters,inactive,disconnected};
}
function problem(g){
  return !g.sources.length?'请在道路旁建一片住宅或其他有人活动的街区':!g.shelters.length?'请在道路旁设置安置点':'';
}
class Scene{
  constructor(c,base){
    if(c?.streets)return new S.Streets.Scene(c,base);
    validate(c);this.c=base;this.size=base.size_m;this.cell=this.size/10;
    this.cut=closure(c);this.normal=graph(c);this.closed=graph(c,this.cut);
    const err=problem(this.normal);if(err)throw Error(err);
    const src=this.normal.sources;
    this.fixed=floor(base.users*base.fixed_pct/100);
    this.arrived=Array(base.users).fill(false);this.kinds=[];this.people=[];
    let seed=base.seed;
    const rand=n=>(seed=seed*48271%2147483647)%n;
    for(let i=0;i<base.users;i++){
      const k=i<this.fixed?0:(i-this.fixed)%5===4?2:1;this.kinds.push(k);
      const roads=src[rand(src.length)],id=roads[rand(roads.length)];
      let [a,b]=edge(id);
      const dist=this.normal.route().dist;
      if(dist[a]<dist[b])[a,b]=[b,a];
      const [x,y]=xy(a,this.cell),[u,v]=xy(b,this.cell),step=1+rand(this.cell-1);
      this.people.push([x+Math.sign(u-x)*step,y+Math.sign(v-y)*step,a,b,a,false]);
    }
  }
  step(t){
    const w=S.Dynamic.weather(this.c,t),g=w.flood?this.closed:this.normal;
    const waiting=Array(this.people.length).fill(false);
    if(t)this.people.forEach((p,i)=>{
      const k=this.kinds[i];if(!k||this.arrived[i])return;
      let remain=k===2?8:2+i%3;
      if(S.Dynamic.wet(p,w.fronts,this.size))remain=Math.ceil(remain/2);
      if(p[2]!==p[3]&&!g.adj[p[2]].includes(p[3]))p[3]=p[2];
      while(remain){
        const [x,y]=xy(p[3],this.cell),dx=x-p[0],dy=y-p[1];
        const dist=Math.abs(dx)+Math.abs(dy),step=Math.min(dist,remain);
        p[0]+=Math.sign(dx)*step;p[1]+=Math.sign(dy)*step;remain-=step;
        if(step<dist)break;
        const n=p[2]=p[3];
        let next=g.route(p[5]?p[4]:-1).next[n];
        if(next===n){
          if(k===1){this.arrived[i]=true;break;}
          p[5]=!p[5];next=g.route(p[5]?p[4]:-1).next[n];
        }
        if(next<0||next===n){waiting[i]=true;break;}
        p[3]=next;
      }
    });
    return {t,w,waiting,people:this.people.map(p=>p.slice(0,2)),arrived:this.arrived.slice()};
  }
}
function template(kind,seed=217){
  const rand=n=>(seed=seed*48271%2147483647)%n;
  const names={harbor:'晴湾新城',valley:'双桥河谷',plain:'林间小镇',blank:'我的城市',random:'新城 '+seed};
  const terrain=kind==='blank'?'plain':kind==='random'?TERRAIN[rand(3)]:kind;
  const c={name:names[kind],terrain,zones:'.'.repeat(100),roads:[],gateway:60,closure:null};
  if(kind==='blank')return c;
  const z=Array(100).fill('.');
  const put=(i,k)=>{if(!water(c,i))z[i]=k;};
  const core=kind==='random'?2+rand(6):5;
  for(let i=0;i<100;i++){
    const x=i%10,y=floor(i/10),d=Math.hypot(x-core,y-4),u=rand(100);
    if(water(c,i))continue;
    if(terrain==='plain'){
      if((x<4&&y<5)||(x>5&&y>=5)||Math.abs(y-5)<=1)put(i,u<28?'p':u<82?'r':'t');
      else if(u<38)put(i,'p');
    }else if(terrain==='valley'){
      put(i,u<24?'p':u<29?'d':u<34?'i':x>=6&&d<4?'t':'r');
    }else if(d<2.55)put(i,u<14?'p':u<34?'t':'b');
    else if(y>=8&&x<4)put(i,'i');
    else if(d<4.35)put(i,u<17?'p':u<42?'r':u<46?'d':'t');
    else if(u<78)put(i,u<37?'p':'r');
  }
  for(const [i,k] of [[11,'r'],[37,'h'],[16,'s'],[81,'s'],[78,'s'],[53,'d'],[42,'t']])put(i,k);
  if(terrain==='valley'){put(81,'r');put(65,'s');}
  if(terrain==='plain')put(16,'p');
  c.zones=z.join('');
  const roads=new Set();
  z.forEach((k,i)=>{
    if(k==='.'||k==='p')return;
    const side=sides(i);
    side.forEach((e,j)=>{if(j===0||j===2||rand(3))roads.add(e);});
  });
  for(let x=0;x<10;x++){
    for(const y of [2,5,8])if(!water(c,x)||y!==5)roads.add(10*y+x);
    for(const i of [1,5,8])roads.add(110+x*11+i);
  }
  c.roads=Array.from(roads).sort((a,b)=>a-b);
  return c;
}
S.City={xy,edge,cell,blocks,model,closure,graph,template,validate,Scene,bridge,water,problem};
})(globalThis.Swarm);
