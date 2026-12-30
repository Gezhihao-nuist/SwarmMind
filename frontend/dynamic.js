// Offline mirror of algorithms/dynamic.py. Simulation time and coordinates are integers.
(() => {
  'use strict';
  const SCHEMA = 'swarmmind.dynamic/1', GRID = {500:3, 1000:5, 2000:8, 5000:12};
  const DURATION = {storm:180, flood:180, outage:90};
  const ACCESS = 115**2, RELAY = 305**2, INF = 1e8;
  const floor = Math.floor;
  const count=c=>c.uavs??GRID[c.size_m]**2;
  const layouts=new Map();
  function formation(size,n){
    const key=size*1000+n;
    if(layouts.has(key))return layouts.get(key);
    const out=[],rows=Math.round(Math.sqrt(n));
    function axis(i,m){
      const span=n===GRID[size]**2?size:Math.min(size,380*m),edge=j=>floor((size-span)/2)+floor(j*span/m);
      return [floor(((size-span)*m+(2*i+1)*span)/(2*m)),i?edge(i)+10:10,i<m-1?edge(i+1)-10:size-10];
    }
    for(let j=0;j<rows;j++){
      const cols=floor(n/rows)+Number(j<n%rows),[y,top,bottom]=axis(j,rows);
      for(let i=0;i<cols;i++){
        const [x,left,right]=axis(i,cols);out.push([x,y,left,top,right,bottom]);
      }
    }
    layouts.set(key,out);return out;
  }
  function validate(c) {
    const keys = (o, fields) => o && typeof o === 'object' && !Array.isArray(o)
      && Object.keys(o).sort().join(' ') === fields && Object.keys(o).length === fields.split(' ').length;
    const int = (v, a, b) => Number.isInteger(v) && a <= v && v <= b;
    const specified=c&&Object.hasOwn(c,'uavs');
    if (!keys(c,specified?'events fixed_pct seed size_m uavs users':'events fixed_pct seed size_m users') || (specified&&!int(c.uavs,1,144)) || !int(c.size_m,500,5000) || !GRID[c.size_m]
        || !int(c.users,1,480) || !int(c.fixed_pct,0,100) || !int(c.seed,1,999999)
        || !Array.isArray(c.events) || c.events.length > 24) throw Error('场景参数不符合范围');
    for (const e of c.events) {
      if (!e || !int(e.at,0,598) || e.at%2 || !Object.keys(DURATION).includes(e.kind)
          || (e.kind==='outage' ? !keys(e,'at kind uav') || !int(e.uav,1,count(c))
                                : !keys(e,'at kind'))) throw Error('事件格式或机号有误');
    }
  }

  function neighbours(n, flood) {
    const x=n%11, y=floor(n/11), out=[];
    const bridge=y===2 || y===8 || (y===5 && !flood);
    if (x<10 && (x!==4 || bridge)) out.push(n+1);
    if (x>0 && (x!==5 || bridge)) out.push(n-1);
    if (y>0) out.push(n-11);
    if (y<10) out.push(n+11);
    return out;
  }
  const cache=new Map();
  function next(n, goal, flood) {
    const key=goal*2+Number(flood);
    if (!cache.has(key)) {
      const d=Array(121).fill(999), queue=[goal];
      d[goal]=0;
      for (const a of queue) for (const b of neighbours(a,flood)) {
        if (d[b]===999) {d[b]=d[a]+1; queue.push(b);}
      }
      cache.set(key,d);
    }
    const d=cache.get(key);
    return neighbours(n,flood).reduce((a,b)=>d[b]<d[a]?b:a);
  }
  function wet(pos, fronts, size) {
    return fronts.some(x=>(pos[0]-x)**2+(pos[1]-size/2)**2 <= (size*3/10)**2);
  }
  function weather(c,t) {
    const w={fronts:[],off:[],flood:false};
    for (const e of c.events) {
      const age=t-e.at;
      if (age<0 || age>=DURATION[e.kind]) continue;
      if (e.kind==='storm') w.fronts.push(floor(c.size_m*age/180));
      else if (e.kind==='flood') w.flood=true;
      else if (!w.off.includes(e.uav)) w.off.push(e.uav);
    }
    return w;
  }
  class Scene {
    constructor(c) {
      validate(c);
      this.c=c;
      this.size=c.size_m;
      const d=this.cell=this.size/10;
      this.fixed=floor(c.users*c.fixed_pct/100);
      this.kinds=[]; this.people=[];
      this.arrived=Array(c.users).fill(false);
      let seed=c.seed;
      const rand=n=>(seed=seed*48271%2147483647)%n;
      for (let i=0; i<c.users; ++i) {
        const k=i<this.fixed ? 0 : (i-this.fixed)%5===4 ? 2 : 1;
        this.kinds.push(k);
        if (k===0) {
          let x=rand(9*d);
          if (x>=4*d) x+=d;
          this.people.push([x,rand(11)*d,-1,-1,-1]);
        } else {
          const y=rand(11), x=rand(4), n=y*11+x, target=y<=3?2:y>=7?8:5;
          this.people.push([x*d+rand(d),y*d,n,n+1,target*11+9]);
        }
      }
    }
    step(t) {
      const w=weather(this.c,t), d=this.cell;
      if (t) this.people.forEach((p,i)=>{
        const k=this.kinds[i];
        if (!k || this.arrived[i]) return;
        let remain=k===2?8:2+i%3;
        if (wet(p,w.fronts,this.size)) remain=Math.ceil(remain/2);
        if (w.flood && ((p[2]===59 && p[3]===60) || (p[2]===60 && p[3]===59))) p[3]=p[2];
        while (remain) {
          const dx=p[3]%11*d-p[0], dy=floor(p[3]/11)*d-p[1];
          const dist=Math.abs(dx)+Math.abs(dy), step=Math.min(dist,remain);
          p[0]+=Math.sign(dx)*step; p[1]+=Math.sign(dy)*step;
          remain-=step;
          if (step<dist) break;
          p[2]=p[3];
          if (p[2]===p[4]) {
            if (k===1) {this.arrived[i]=true; break;}
            p[4]+=p[4]%11===9?-8:8;
          }
          p[3]=next(p[2],p[4],w.flood);
        }
      });
      return {t,w,people:this.people.map(p=>p.slice(0,2)),arrived:this.arrived.slice()};
    }
  }
  const dist2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
  function routes(drones,off,size,radio) {
    const parent=Array(drones.length).fill(-1), queue=[[0,radio?.gateway||[size/2,size/2]]];
    for (const [node,a] of queue) {
      const limit=radio?radio.relay[radio.surface?1:+!!node]:RELAY;
      for (let i=0;i<drones.length;i++) {
        if (parent[i]<0 && !off.includes(i+1) && dist2(a,drones[i])<=limit &&
            (!radio?.surface||radio.surface.relay(a,drones[i],node,limit))) {
          parent[i]=node;
          queue.push([i+1,drones[i]]);
        }
      }
    }
    return parent;
  }
  function nearest(p,drones,parent) {
    let best=0, r=INF;
    for (let j=0;j<drones.length;j++) {
      if (parent[j]<0) continue;
      const d=dist2(p,drones[j]);
      if (d<r) {best=j+1; r=d;}
    }
    return [best,r];
  }
  function attach(old,pending,best,d,prev) {
    if (d>ACCESS) return [0,0];
    if (prev>ACCESS) return [best,0];
    if (old!==best && d+1600<=prev) return pending===best?[best,0]:[old,best];
    return [old,0];
  }
  const penalty=(d,limit)=>Math.max(0,d-75**2)+(d>limit?50000:0);
  const breaks=(before,after)=>before.some((x,i)=>x>=0 && after[i]<0);
  function move(drones,people,fixed,parent,w,size,radio) {
    const limit=radio?radio.radius:ACCESS;
    const cells=formation(size,drones.length), owners=drones.map(()=>[]);
    people.forEach((p,i)=>{
      const [j,r]=nearest(p,drones,parent);
      if (j) owners[j-1].push([p,i<fixed,radio?radio.cost(p,drones[j-1],r):r]);
    });
    let candidate=drones.slice();
    owners.forEach((group,j)=>{
      if (group.every(x=>x[2]<=75**2)) return;
      const [x,y]=drones[j], [a,b]=wet(drones[j],w.fronts,size)?[5,3]:[12,8];
      const [,,left,top,right,bottom]=cells[j];
      let score=group.reduce((s,[,f,r])=>s+penalty(r,limit)*(f?4:1),0);
      for (const [dx,dy] of [[a,0],[-a,0],[0,a],[0,-a],[b,b],[b,-b],[-b,b],[-b,-b]]) {
        const q=[x+dx,y+dy];
        if (q[0]<left||q[0]>right||q[1]<top||q[1]>bottom) continue;
        let value=0;
        for (const [p,f,r] of group) {
          let z=dist2(q,p);
          if(radio) z=radio.cost(p,q,z);
          if (f && r<=limit && z>limit) {value=Infinity; break;}
          value+=penalty(z,limit)*(f?4:1);
        }
        if (value<score) {candidate[j]=q; score=value;}
      }
    });
    if (candidate.every((v,i)=>v===drones[i])) return [parent,0];
    let after=routes(candidate,w.off,size,radio);
    if (breaks(parent,after)) {
      const trial=drones.slice();
      after=parent;
      candidate.forEach((q,j)=>{
        if (q===drones[j]) return;
        trial[j]=q;
        if(radio?.surface){
          const keep=i=>radio.surface.relay(parent[i]?trial[parent[i]-1]:radio.gateway,trial[i],parent[i],radio.relay[1]);
          if(!keep(j)||parent.some((v,i)=>v===j+1&&!keep(i)))trial[j]=drones[j];
          return;
        }
        const check=routes(trial,w.off,size,radio);
        if (breaks(after,check)) trial[j]=drones[j];
        else after=check;
      });
      if(radio?.surface)after=routes(trial,w.off,size,radio);
      candidate=trial;
    }
    let delta=0;
    candidate.forEach((q,j)=>{
      delta+=floor(Math.sqrt(100*dist2(q,drones[j])));
      drones[j]=q;
    });
    return [after,delta];
  }
  class Fleet {
    constructor(s, policy) {
      this.drones=formation(s.size,count(s.c)).map(p=>p.slice(0,2));
      this.policy=policy;
      this.via=s.kinds.map(()=>0); this.pending=this.via.slice(); this.gap=this.via.slice();
      this.series=[];
      this.summary={served_s:0,fixed_s:0,max_gap_s:0,handoffs:0,distance_dm:0};
    }
    step(s,frame,radio) {
      const {t,people,w}=frame, z=this.summary, drones=this.drones;
      let parent=routes(drones,w.off,s.size,radio), delta=0;
      if (this.policy==='adaptive' && t) [parent,delta]=move(drones,people,s.fixed,parent,w,s.size,radio);
      const margins=[];
      if(radio)radio.blocked=0;
      let served=0, fixed=0, changes=0;
      people.forEach((p,i)=>{
        const [j,r]=nearest(p,drones,parent);
        const old=this.via[i], prev=old && parent[old-1]>=0?dist2(p,drones[old-1]):INF;
        const [v,pend,margin]=radio?radio.associate(p,drones,parent,old,this.pending[i],j,r,prev):attach(old,this.pending[i],j,r,prev);
        if(radio)margins.push(margin);
        this.via[i]=v; this.pending[i]=pend;
        if (v && old && old!==v) changes++;
        if (v) {served++; if (i<s.fixed) fixed++;}
        this.gap[i]=v?0:this.gap[i]+(t?2:0);
      });
      const gap=Math.max(...this.gap);
      if (t) {z.served_s+=2*served; z.fixed_s+=2*fixed;}
      z.max_gap_s=Math.max(z.max_gap_s,gap);
      z.distance_dm+=delta; z.handoffs+=changes;
      const row={t,served,fixed,arrived:frame.arrived.filter(Boolean).length,
        connected:parent.filter(x=>x>=0).length,handoffs:changes,max_gap_s:gap,distance_dm:delta};
      if(radio)row.blocked=radio.blocked;
      if(frame.waiting)row.waiting=frame.waiting.filter(Boolean).length;
      this.series.push(row);
      frame[this.policy]={drones:drones.slice(),parent,via:this.via.slice(),gap:this.gap.slice(),
        row, margins, totals:{...z}};
    }
  }
  function simulate(request,radio,s=new Scene(request)) {
    const frames=[], runs={};
    const fleets=['hold','adaptive'].map(k=>new Fleet(s,k));
    for (let t=0;t<=600;t+=2) {
      const frame=s.step(t);
      for (const f of fleets) f.step(s,frame,radio);
      frames.push(frame);
    }
    for (const {policy,series,summary} of fleets) runs[policy]={series,summary};
    return {data:{schema:SCHEMA,request,runs},frames,kinds:s.kinds,fixed:s.fixed};
  }
  (globalThis.Swarm ||= {}).Dynamic={count,formation,simulate,validate,weather,wet,neighbours,GRID,DURATION,SCHEMA,ACCESS};
})();
