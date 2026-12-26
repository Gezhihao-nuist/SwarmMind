// Deterministic offline implementation of algorithms/world.py. Inputs in metres, output in cm.
globalThis.Swarm = {};
(function(S){
  'use strict';
  const N=48, floor=Math.floor;
  const defaults={kind:'bamboo',seed:2026,size:120,relief:12,density:64,drones:10,users:60};
  const names={bamboo:'竹林山谷',plain:'开阔平原',city:'城市街区',hills:'山地丘陵'};
  const limits={seed:[0,4294967295],relief:[0,30],density:[0,100],drones:[1,100],users:[0,500]};
  function validate(c){
    if(!c || Object.keys(c).sort().join()!==Object.keys(defaults).sort().join() ||
        !Object.keys(names).includes(c.kind) || ![120,180,240].includes(c.size)) throw Error('配置不完整或类型有误');
    for(const [k,[a,b]] of Object.entries(limits)){
      if(!Number.isInteger(c[k]) || c[k]<a || c[k]>b)throw Error(k+' 需要 '+a+' 到 '+b+' 的整数');
    }
  }
  function stream(seed,salt){
    let s=seed^salt;
    return n=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return floor(s*n/4294967296);};
  }
  function terrain(c){
    const r=stream(c.seed,11),knots=Array.from({length:64},()=>r(1001)),h=[];
    const smooth=t=>t*t*(24-2*t);
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const k=floor(j/8)*8+floor(i/8),u=smooth(i%8),v=smooth(j%8);
      const top=knots[k]*(512-u)+knots[k+1]*u,bot=knots[k+8]*(512-u)+knots[k+9]*u;
      h.push(floor((top*(512-v)+bot*v)*c.relief*100/(1000*512*512)));
    }
    return h;
  }
  function elevation(h,side,x,y){
    const a=side/N,i=Math.min(N-1,floor(x/a)),j=Math.min(N-1,floor(y/a));
    const k=j*(N+1)+i,u=x-i*a,v=y-j*a;
    return floor((u+v<=a ? h[k]*(a-u-v)+h[k+1]*u+h[k+N+1]*v :
      h[k+N+2]*(u+v-a)+h[k+1]*(a-v)+h[k+N+1]*(a-u))/a);
  }
  function generate(c){
    validate(c);
    const side=c.size*100,h=terrain(c),ground=(x,y)=>elevation(h,side,x,y);
    const objects=[],nodes=[],m={bamboo:30,city:8,hills:17,plain:7}[c.kind];
    let r=stream(c.seed,23);
    for(let j=0;j<m;j++)for(let i=0;i<m;i++){
      let x=floor((i*1000+210+r(580))*side/(m*1000)),y=floor((j*1000+210+r(580))*side/(m*1000));
      const rank=r(100),code=r(10000);
      if(rank>=c.density)continue;
      if(c.kind==='city'){
        x=floor((2*i+1)*side/(2*m));y=floor((2*j+1)*side/(2*m));
        objects.push(['block',x,y,ground(x,y),340+code%220,600+code%2600,code]);
      }else{
        if(Math.abs(2*x-side)<floor(side/5)&&Math.abs(2*y-side)<floor(side*3/4))continue;
        const b=c.kind==='bamboo';
        objects.push([b?'bamboo':'tree',x,y,ground(x,y),b?13:30,b?680+code%970:360+code%650,code]);
      }
    }
    function place(x,y,margin,peers=[]){
      for(let i=0;i<400;i++){
        if(objects.every(o=>Math.abs(x-o[1])>o[4]+55||Math.abs(y-o[2])>o[4]+55) &&
           peers.every(p=>(x-p[1])**2+(y-p[2])**2>=200**2))return [x,y];
        x=margin+r(side-2*margin);y=margin+r(side-2*margin);
      }
      throw Error('未找到可放置位置，请降低密度');
    }
    r=stream(c.seed,37);
    const [gx,gy]=place(side/2,side/10,200);
    nodes.push(['GW',gx,gy,ground(gx,gy)+300]);
    r=stream(c.seed,41);
    const rows=floor(Math.sqrt(c.drones));
    for(let j=0;j<rows;j++){
      const cols=floor((j+1)*c.drones/rows)-floor(j*c.drones/rows);
      for(let i=0;i<cols;i++){
        const [x,y]=place(floor((i*1000+400+r(201))*side/(cols*1000)),floor((j*1000+400+r(201))*side/(rows*1000)),300,nodes.slice(1));
        nodes.push(['U'+String(nodes.length).padStart(2,'0'),x,y,ground(x,y)+1800+r(501)]);
      }
    }
    r=stream(c.seed,53);
    for(let i=0;i<c.users;i++){
      const [x,y]=place(100+r(side-200),100+r(side-200),100);
      nodes.push(['P'+String(i+1).padStart(3,'0'),x,y,ground(x,y)+150]);
    }
    return {schema:'swarmmind.world/1',config:{...c},grid:N,heights:h,objects,nodes};
  }
  function decode(data){
    const a=JSON.parse(data),b=generate(a?.config);
    if(Object.keys(a).sort().join()!==Object.keys(b).sort().join() ||
      Object.keys(b).some(k=>k!=='config'&&JSON.stringify(a[k])!==JSON.stringify(b[k])))
      throw Error('版本或数据不符，请使用本版导出的完整场景');
    return b;
  }
  Object.assign(S,{defaults,names,limits,validate,stream,elevation,generate,decode});
})(globalThis.Swarm);
