// Pure W03 evaluation. No DOM, timers or mutable access to the motion controller.
(function(S){
  'use strict';
  const radioDefaults=Object.freeze({access_dbm:0,backhaul_dbm:10,min_access_db:24,min_backhaul_db:23,
    interference_dbm:null,building_db:12,failed:''});
  const ranges={access_dbm:[-20,30],backhaul_dbm:[-20,30],min_access_db:[-10,50],
    min_backhaul_db:[-10,50],building_db:[0,40],interference_dbm:[-120,-50]};
  const q=x=>Math.floor(x*1e6+.5)/1e6;
  const squared=(a,b)=>(a[1]-b[1])**2+(a[2]-b[2])**2+(a[3]-b[3])**2;
  function checkRadio(r,drones){
    if(!r||Object.keys(r).sort().join()!==Object.keys(radioDefaults).sort().join())throw Error('通信参数不完整');
    for(const [key,[lo,hi]] of Object.entries(ranges)){
      if(key==='interference_dbm'&&r[key]===null)continue;
      if(!Number.isInteger(r[key])||r[key]<lo||r[key]>hi)throw Error('请输入范围内的整数');
    }
    if(r.failed!==''&&!drones.some(d=>d[0]===r.failed))throw Error('故障机编号无效');
  }
  function intersects(a,b,blocks){
    block:for(const box of blocks){
      let low=0,high=1;
      for(let i=1;i<=3;i++){
        const start=box[i]-(i===3?0:box[4]),stop=box[i]+(i===3?box[5]:box[4]);
        const delta=b[i]-a[i];
        if(!delta){
          if(a[i]<start||a[i]>stop)continue block;
        }else{
          const p=(start-a[i])/delta,t=(stop-a[i])/delta;
          low=Math.max(low,Math.min(p,t));high=Math.min(high,Math.max(p,t));
          if(low>high)continue block;
        }
      }
      return true;
    }
    return false;
  }
  function band(r,backhaul){
    const [f,bw,power]=backhaul?[5800,20,r.backhaul_dbm]:[2400,10,r.access_dbm];
    const l0=20*Math.log10(4*Math.PI*f*1e6/299792458);
    const noise=1.380649e-23*290*bw*1e9*10**.7;
    const n=10*Math.log10(noise);
    const floor=10*Math.log10(noise+(r.interference_dbm===null?0:10**(r.interference_dbm/10)));
    return function(d2,blocked){
      const loss=l0+10*Math.log10(Math.max(1,d2/10000))+(blocked?r.building_db:0);
      const rx=power-loss,sinr=rx-floor;
      return {distance_m:q(Math.sqrt(d2)/100),blocked,loss_db:q(loss),rx_dbm:q(rx),
        noise_dbm:q(n),snr_db:q(rx-n),sinr_db:q(sinr),capacity_mbps:q(bw*Math.log2(1+10**(sinr/10)))};
    };
  }
  function topology(radios,blocks,r,brief){
    const edges=[],adj=new Map(radios.map(a=>[a[0],[]])),cap=new Map(),relay=band(r,true);
    for(let i=0;i<radios.length;i++)for(let j=i+1;j<radios.length;j++){
      const x=radios[i],y=radios[j],a=x[0],b=y[0];
      const link=relay(squared(x,y),intersects(x,y,blocks));
      if(link.sinr_db<r.min_backhaul_db)continue;
      adj.get(a).push(b);adj.get(b).push(a);
      cap.set(a+'-'+b,link.capacity_mbps);cap.set(b+'-'+a,link.capacity_mbps);
      if(a!==r.failed&&b!==r.failed)edges.push({a,b,...link});
    }
    function paths(off){
      const routes=new Map([['GW',['GW']]]),queue=['GW'];
      for(let i=0;i<queue.length;i++){
        const v=queue[i];
        for(const u of adj.get(v))if(u!==off&&!routes.has(u)){
          routes.set(u,[u,...routes.get(v)]);queue.push(u);
        }
      }
      routes.delete('GW');return routes;
    }
    if(brief)return {online:paths(r.failed),links:edges,cap};
    const base=paths(''),online=r.failed?paths(r.failed):base;
    let critical=null;
    for(const [id,neighbors] of adj){
      if(!base.has(id)||neighbors.length<2)continue;
      const lost=base.size-1-paths(id).size;
      if(lost>(critical?.lost||0))critical={id,lost};
    }
    return {base,online,critical,links:edges,cap};
  }
  function radioFrame(world,mode,steps,r,brief=false){
    const {nodes,config,objects,heights}=world;
    const drones=nodes.slice(1,1+config.drones),points=nodes.slice(1+config.drones);
    checkRadio(r,drones);
    const blocks=objects.filter(o=>o[0]==='block'),accessLink=band(r,false);
    const {online,base,critical,links,cap}=topology([nodes[0],...drones],blocks,r,brief);
    const factor=10**(r.building_db/10),active=drones.filter(d=>d[0]!==r.failed);
    const choose=(point,all,paths)=>{
      let best=null,probe=null;
      for(const d of all){
        const ok=paths.has(d[0]),d2=squared(point,d),cur=ok?best:probe;
        let cost=Math.max(10000,d2);
        if(cur&&cost>=cur.cost)continue;
        const blocked=intersects(d,point,blocks);
        if(blocked)cost*=factor;
        if(cur&&cost>=cur.cost)continue;
        const candidate={id:d[0],cost,d2,blocked};
        if(ok)best=candidate;else probe=candidate;
      }
      let candidate=best;
      const link=c=>accessLink(c.d2,c.blocked);
      if(best){
        const budget=link(best);
        if(budget.sinr_db>=r.min_access_db)return {status:'served',via:best.id,budget};
      }
      if(probe&&(!best||probe.cost<best.cost||(probe.cost===best.cost&&probe.id<best.id)))candidate=probe;
      if(!candidate)return {status:'outage',via:null,budget:null};
      const budget=link(candidate);
      return {status:budget.sinr_db>=r.min_access_db?'isolated':'outage',via:candidate.id,budget};
    };
    function service(all,paths){
      let served=0,isolated=0,a=0,h=0;
      const users=points.map(p=>{
        const item=choose(p,all,paths);
        if(item.status==='served'){
          served++;a+=1/item.budget.capacity_mbps;
          const route=paths.get(item.via);
          for(let i=1;i<route.length;i++)h+=1/cap.get(route[i-1]+'-'+route[i]);
        }else if(item.status==='isolated')isolated++;
        return {id:p[0],...item};
      });
      const total=points.length,share=served?1/Math.max(a,h):0;
      const stats={total,online:paths.size,served,isolated,access:served+isolated,outage:total-served-isolated,
        access_pct:total?q(100*(served+isolated)/total):null,coverage_pct:total?q(100*served/total):null,
        share_mbps:q(share),sum_mbps:q(share*served),bottleneck:served?(a>=h?'access':'backhaul'):'none'};
      return {users,stats};
    }
    const {users,stats}=service(active,online);
    if(brief)return {stats,users};
    const reference=r.failed?service(drones,base).stats:stats;
    const routes=Object.fromEntries(drones.map(([id])=>[id,online.get(id)||null]));
    const side=config.size*100,grid=[],N=40;
    for(let j=0;j<N;j++){
      const row=[];
      for(let i=0;i<N;i++){
        const x=(i+.5)*side/N,y=(j+.5)*side/N;
        if(blocks.some(b=>Math.abs(x-b[1])<=b[4]&&Math.abs(y-b[2])<=b[4])){row.push(null);continue;}
        const cell=choose(['',x,y,S.elevation(heights,side,x,y)+150],active,online);
        row.push(cell.status==='outage'?-1:cell.status==='isolated'?-2:
          Math.floor((cell.budget.sinr_db-r.min_access_db)*100+.5));
      }
      grid.push(row);
    }
    return {schema:'swarmmind.radio/1',request:{config,mode,steps,radio:{...r}},stats,reference,critical,routes,links,users,grid};
  }
  // JSON objects may arrive with keys sorted by the Python encoder.
  function sameRadio(a,b){
    if(a===b)return true;
    if(typeof a==='number'&&typeof b==='number')return Math.abs(a-b)<=1.000001e-6;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameRadio(a[k],b[k]));
  }
  async function restoreRadio(data){
    const {mode,config,steps,radio}=data.request||{};
    if(!Number.isInteger(steps)||steps<0||steps>S.limit||!['hover','patrol'].includes(mode))throw Error('通信快照步数或策略无效');
    const world=S.generate(config);
    checkRadio(radio,world.nodes.slice(1,config.drones+1));
    const sim=new S.Simulation(world,mode);
    for(let k=0;k<steps;k++){
      sim.step();
      if(k%20===19)await new Promise(done=>setTimeout(done,0));
    }
    const scene={...world,nodes:[world.nodes[0],...sim.frames[steps],...world.nodes.slice(1+config.drones)]};
    if(!sameRadio(data,radioFrame(scene,mode,steps,radio)))throw Error('通信快照与复算不一致');
    return sim;
  }
  function relayProbe(objects,r){
    const blocks=objects.filter(o=>o[0]==='block'),relay=band(r,true);
    return (a,b)=>relay(squared(a,b),intersects(a,b,blocks)).sinr_db;
  }
  Object.assign(S,{band,relayProbe,radioDefaults,checkRadio,radioFrame,sameRadio,restoreRadio});
})(globalThis.Swarm);
