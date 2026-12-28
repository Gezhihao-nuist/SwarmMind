// W04 offline twin. All policies see immutable local observations. No DOM access.
(function(S){
  'use strict';
  const policies=['fixed','greedy','cooperative'],schema='swarmmind.deployment/1';
  const {floor,min,max,sqrt}=Math;
  function check(spec){
    if(!spec||typeof spec!=='object'||Object.keys(spec).sort().join()!=='config,fault_step,radio,steps')
      throw Error('部署请求字段不匹配');
    const {config,radio,steps,fault_step:k}=spec;
    S.validate(config);
    if(!Number.isInteger(k)||!Number.isInteger(steps)||k<1||steps<k||steps>S.limit)
      throw Error('请填写 1 至 600 的整数，故障步不能超过总步数');
    S.checkRadio(radio,Array.from({length:config.drones},(_,i)=>['U'+String(i+1).padStart(2,'0')]));
  }
  function received(w,frame,r,pilot=6){
    const probe=S.relayProbe(w.objects,r),nodes=[w.nodes[0],...frame];
    const peers=nodes.map(()=>[]),ranks=nodes.map(()=>null),parents=nodes.map(()=>'');
    for(let i=0;i<nodes.length;i++){
      const a=nodes[i];
      if(a[0]===r.failed)continue;
      for(let j=i+1;j<nodes.length;j++){
        const b=nodes[j];if(b[0]===r.failed)continue;
        const m=floor(probe(a,b)*1e6+.5)-r.min_backhaul_db*1e6;
        if(m>=-pilot*1e6){peers[i].push([j,m]);peers[j].push([i,m]);}
      }
    }
    let front=[0];ranks[0]=0;
    while(front.length){
      const next=new Map();
      for(const i of front)for(const [j,m] of peers[i]){
        if(m<0||ranks[j]!==null)continue;
        const best=next.get(j);
        if(!best||m>best.m||(m===best.m&&i<best.i))next.set(j,{i,m});
      }
      for(const [j,{i}] of next){ranks[j]=ranks[i]+1;parents[j]=nodes[i][0];}
      front=Array.from(next.keys());
    }
    return frame.map((a,i)=>Object.freeze(peers[i+1].map(([j,m])=>Object.freeze({
      sender:nodes[j][0],dx:nodes[j][1]-a[1],dy:nodes[j][2]-a[2],
      margin:m,rank:ranks[j],parent:parents[j]
    }))));
  }
  function action(policy,obs,inbox,guard=true){
    const users=obs.contacts.filter(p=>p[0][0]==='P');
    let sx=0,sy=0,n=users.length,guards=[];
    if(policy==='fixed')return [0,0,0];
    for(const [,x,y] of users){sx+=x;sy+=y;}
    if(policy==='cooperative'){
      const audible=inbox.filter(b=>b.rank!==null),strong=audible.filter(b=>b.margin>=0);
      if(!strong.length){
        if(!audible.length)return [0,0,0];
        const anchor=audible.sort((a,b)=>b.margin-a.margin||a.rank-b.rank)[0];
        sx=anchor.dx;sy=anchor.dy;n=1;
      }else{
        const parent=strong.sort((a,b)=>a.rank-b.rank||b.margin-a.margin)[0];
        guards=strong.filter(b=>guard&&b.margin<1200000&&(b===parent||b.parent===obs.own[0]));
      }
    }
    const nearby=obs.contacts.filter(([id,x,y,z])=>id[0]==='U'&&x*x+y*y+z*z<500**2);
    let best=0,vx=0,vy=0;
    for(const x of [0,-60,60])for(const y of [0,-60,60]){
      const d=x*x+y*y,score=2*(x*sx+y*sy)-n*d;
      if(score<=best||guards.some(b=>2*(x*b.dx+y*b.dy)<d))continue;
      if(nearby.some(([,u,v])=>2*(x*u+y*v)>d))continue;
      best=score;vx=x;vy=y;
    }
    if((vx||vy)&&(['object','terrain'].includes(obs.own[7])||
        obs.obstacles.some(([x,y,z])=>x*x+y*y+z*z<250**2&&z>-100&&x*vx+y*vy>0)))return [0,0,40];
    const [west,east,south,north]=obs.edges.map(v=>max(0,floor((v-100)/4)));
    return [max(-west,min(east,vx))||0,max(-south,min(north,vy))||0,0];
  }
  function summary(series,spec){
    const k=spec.fault_step,after=series.slice(k),last=after[after.length-1];
    const baseline=series[k-1].served,target=Math.ceil(.9*baseline),total=spec.config.users;
    let state=!spec.radio.failed?'no_fault':!baseline?'no_baseline':
      after[0].retained>=target?'no_drop':'not_recovered';
    let streak=0,recovery_s=null;
    if(state==='not_recovered')for(let i=0;i<after.length;i++){
      streak=after[i].retained>=target?streak+1:0;
      if(streak===3){state='recovered';recovery_s=i*S.stepMs/1000;break;}
    }
    const average=total?100*after.reduce((s,r)=>s+r.served,0)/(after.length*total):0;
    return {baseline,target,at_fault:after[0].served,end_served:last.served,end_retained:last.retained,
      minimum:min(...after.map(s=>s.served)),average_pct:total?floor(average*1e6+.5)/1e6:null,
      distance_m:last.distance_m,holds:last.holds,state,recovery_s,end_ok:baseline?last.retained>=target:null};
  }
  function scene(w,frame){
    return {...w,nodes:[w.nodes[0],...frame,...w.nodes.slice(1+frame.length)]};
  }
  function metrics(w,frame,r){
    const {stats,users}=S.radioFrame(scene(w,frame),'',0,r,true);
    return {stats,ids:users.filter(u=>u.status==='served').map(u=>u.id)};
  }
  function* trial(w,spec,policy,pilot=6,variant=''){
    let delayed=Array.from({length:w.config.drones},()=>[]),state=w.config.seed^0x51a7;
    const heard=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state>=858993459;};
    const {radio:r,steps,fault_step:k}=spec;
    const frames=[new S.Simulation(w,'hover').frames[0]],series=[];
    let data=metrics(w,frames[0],{...r,failed:''}),distance=0,holds=0,moved=false;
    const cohort=new Set(data.ids);
    for(let t=0;t<=steps;t++){
      const f=frames[t];
      if(t===k||(t>k&&moved))data=metrics(w,f,r);
      const {served,access,online,sum_mbps}=data.stats;
      series.push({step:t,served,retained:data.ids.filter(id=>cohort.has(id)).length,access,
        online,sum_mbps,distance_m:distance/1e6,holds});
      yield t;
      if(t===steps)break;
      if(t<k||policy==='fixed'){frames.push(f);continue;}
      let messages=policy==='cooperative'?received(w,f,r,pilot):[];
      if(variant==='delay1')[messages,delayed]=[delayed,messages];
      if(variant==='loss20')messages=messages.map(a=>a.filter(heard));
      const actions=f.map((a,i)=>a[0]===r.failed?[0,0,0]:action(policy,S.sense(w,f,i,t),messages[i],variant!=='unguarded'));
      const next=S.advance(w,f,actions);
      moved=false;
      next.forEach((s,i)=>{
        const d=(s[1]-f[i][1])**2+(s[2]-f[i][2])**2+(s[3]-f[i][3])**2;
        if(d)moved=true;
        distance+=floor(sqrt(d*100000000)+.5);
        if(s[7])holds++;
      });
      frames.push(next);
    }
    return {frames,run:{policy,series,summary:summary(series,spec)}};
  }
  async function experiment(spec,progress,alive=()=>true){
    check(spec);
    const w=S.generate(spec.config),frames=[],runs=[];
    let timestamp=Date.now();
    for(const policy of policies){
      const g=trial(w,spec,policy);
      while(true){
        if(!alive())return null;
        const part=g.next();
        if(part.done){frames.push(part.value.frames);runs.push(part.value.run);break;}
        if(progress&&Date.now()-timestamp>=25){
          progress((runs.length+(part.value+1)/(spec.steps+1))/3);
          await new Promise(done=>setTimeout(done,0));timestamp=Date.now();
        }
      }
    }
    return {world:w,frames,report:{schema,request:spec,step_ms:S.stepMs,runs}};
  }
  S.deployment={check,received,action,summary,scene,trial,experiment,schema};
})(globalThis.Swarm);
