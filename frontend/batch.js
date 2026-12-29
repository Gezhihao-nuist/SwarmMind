// Eight matched arms, offline. Numeric fields use integer micro-units before averaging.
(function(S){
  'use strict';
  const schema='swarmmind.batch/1',model='W05.1';
  const arms=['fixed','greedy','cooperative','pilot0','pilot3','unguarded','delay1','loss20'];
  const presets={bamboo:[12,64],plain:[2,24],city:[2,75],hills:[29,53]};
  const faults=Array.from({length:10},(_,i)=>'U'+String(i+1).padStart(2,'0'));
  function check(p){
    if(!p||Object.keys(p).sort().join()!=='fault_step,faults,kinds,seeds,steps')throw Error('批次字段不符');
    const rules={kinds:v=>typeof v==='string'&&Object.hasOwn(presets,v),
      seeds:v=>Number.isInteger(v)&&v>=0&&v<=4294967295,faults:v=>faults.includes(v)};
    let n=1;
    for(const [key,valid] of Object.entries(rules)){
      const a=p[key];
      if(!Array.isArray(a)||!a.length||a.length>96||!a.every(valid)||new Set(a).size!==a.length)
        throw Error('请检查环境、种子和故障机，不能留空或重复');
      n*=a.length;
    }
    if(!Number.isInteger(p.fault_step)||!Number.isInteger(p.steps)||p.fault_step<1||
        p.fault_step>p.steps||p.steps>600)throw Error('事件步须在 1 至总步数之间，总步数上限为 600');
    if(n>96||n*p.steps>11520)throw Error('最多 96 组，组数与总步数的乘积不能超过 11520');
    return n;
  }
  function spec(kind,seed,fault,fault_step,steps){
    const [relief,density]=presets[kind];
    return {config:{...S.defaults,kind,seed,relief,density},radio:{...S.radioDefaults,failed:fault},steps,fault_step};
  }
  const micro=v=>Math.round(v*1e6),mean=a=>Math.floor(a.reduce((s,v)=>s+v,0)/a.length+.5)/1e6;
  function aggregate(rows){
    const out={};
    for(const arm of arms){
      const group=rows.filter(r=>r.policy===arm),n=group.length;
      const success=group.filter(r=>r.state==='recovered');
      const t=success.map(r=>r.recovery_s).sort((a,b)=>a-b),m=t.length;
      const count=s=>group.filter(r=>r.state===s).length;
      const avg=f=>mean(group.map(x=>micro(x[f])));
      const delta=group.map((r,i)=>micro(r.average_pct)-micro(rows[arms.length*i+1].average_pct));
      out[arm]={n,eligible:m+count('not_recovered'),recovered:m,
        stable_end:success.filter(r=>r.end_ok).length,no_drop:count('no_drop'),no_baseline:count('no_baseline'),
        median_s:m?(t[(m-1)>>1]+t[m>>1])/2:null,average_pct:avg('average_pct'),early_pct:avg('early_pct'),
        distance_m:avg('distance_m'),holds:group.reduce((v,r)=>v+r.holds,0),delta_pp:mean(delta),
        wins:delta.filter(v=>v>0).length,losses:delta.filter(v=>v<0).length};
    }
    return out;
  }
  async function execute(p,progress,alive=()=>true){
    const total=check(p)*arms.length,rows=[];
    let last=Date.now();
    for(const kind of p.kinds)for(const seed of p.seeds)for(const fault of p.faults){
      const request=spec(kind,seed,fault,p.fault_step,p.steps),w=S.generate(request.config);
      for(const [i,arm] of arms.entries()){
        const g=S.deployment.trial(w,request,i<3?arm:'cooperative',arm==='pilot0'?0:arm==='pilot3'?3:6,arm);
        let it;
        do{
          if(!alive())return null;
          it=g.next();
          if(progress&&Date.now()-last>=32){
            progress(rows.length,total);
            await new Promise(done=>setTimeout(done,0));last=Date.now();
          }
        }while(!it.done);
        const r=it.value.run,early=r.series.slice(p.fault_step,p.fault_step+21);
        const early_pct=micro(100*early.reduce((s,x)=>s+x.served,0)/(early.length*w.config.users))/1e6;
        rows.push({kind,seed,fault,policy:arm,...r.summary,early_pct});
      }
    }
    return alive()?{schema,model,step_ms:S.stepMs,request:p,rows,summary:aggregate(rows)}:null;
  }
  function same(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  }
  function csv(report){
    const fields='kind,seed,fault,policy,baseline,target,at_fault,end_served,end_retained,minimum,average_pct,early_pct,distance_m,holds,state,recovery_s,end_ok'.split(',');
    return [fields.join(','),...report.rows.map(r=>fields.map(k=>r[k]).join(','))].join('\r\n')+'\r\n';
  }
  S.batch={schema,model,arms,faults,presets,spec,check,execute,aggregate,same,csv};
})(globalThis.Swarm);
