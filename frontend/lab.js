(function(S){
  'use strict';
  const B=S.batch,$=id=>document.getElementById(id),put=(id,t)=>$(id).textContent=t;
  const labels=['固定悬停','局部贪心','回传协同','信标差 0 dB','信标差 3 dB','关闭链路保护','信标延迟 1 步','信标丢失约 20%'];
  const colors=['#91aff3','#f7b970','#5be2c0'];
  const home=location.protocol==='file:'?'启动.html':'/';
  $('back').href=home;
  const fmt=x=>x.toFixed(2)+'%',signed=v=>(v>0?'+':'')+v.toFixed(2);
  const kinds=[...document.querySelectorAll('[name="kind"]')];
  const cell=(el,tag,t)=>{const node=document.createElement(tag);node.textContent=t;el.append(node);return node;};
  let result,job=0;
  function options(id,items){
    const el=$(id);el.replaceChildren();
    for(const [value,label] of items)el.add(new Option(label,value));
  }
  function render(){
    const {rows,request:p}=result,scope=$('kind').value,fault=$('fault').value,state=$('state').value;
    const show=r=>(!scope||r.kind===scope)&&(!fault||r.fault===fault)&&(!state||
      (state==='eligible'?['recovered','not_recovered'].includes(r.state):r.state===state));
    const data=rows.filter(show),n=data.length/B.arms.length;
    put('title',(scope?S.names[scope]:'全部环境')+'　'+(fault||'全部故障')+'　'+
      $('state').selectedOptions[0].text+'　/　'+n+' 组');
    for(const key of ['facts','bars','summary','rows','counts'])$(key).replaceChildren();
    if(!n){put('facts','所选条件下没有样本，请调整筛选。');return;}
    const sums=B.aggregate(data),c=sums.cooperative;
    const rate=m=>c.eligible?m+' / '+c.eligible:'—';
    const facts=[['协同平均有效覆盖',fmt(c.average_pct),'前 10 秒 '+fmt(c.early_pct)],
      ['协同相对贪心（百分点）',signed(c.delta_pp),c.wins+' 组提高，'+c.losses+' 组下降，'+(n-c.wins-c.losses)+' 组持平'],
      ['协同确认恢复',rate(c.recovered),'确认后末帧仍达标 '+c.stable_end+' 组'],
      ['协同平均总航程',c.distance_m.toFixed(1)+' m','贪心 '+sums.greedy.distance_m.toFixed(1)+' m']];
    for(const [label,value,caption] of facts){
      const d=cell($('facts'),'div',label);d.className='fact';cell(d,'strong',value);cell(d,'span',caption);
    }
    for(const [i,arm] of B.arms.entries()){
      const a=sums[arm],bar=cell($('bars'),'div','');bar.className='bar';
      cell(bar,'span',labels[i]);const track=cell(bar,'div','');track.className='track';
      const fill=cell(track,'i','');fill.style.width=a.average_pct+'%';fill.style.background=colors[i]||'#6395ae';
      cell(track,'em','').style.left=a.early_pct+'%';bar.title='前 10 秒平均 '+fmt(a.early_pct);
      cell(bar,'b',fmt(a.average_pct));
      const tr=cell($('summary'),'tr','');if(i===2)tr.className='hi';
      for(const v of [labels[i],rate(a.recovered),rate(a.stable_end),a.median_s===null?'—':a.median_s+' s',a.distance_m.toFixed(1)+' m'])cell(tr,'td',v);
    }
    put('counts',c.eligible+' 组跌破门槛，'+c.no_drop+' 组未跌破，'+c.no_baseline+' 组无基线');
    const list=[];
    for(let j=0;j<data.length;j+=B.arms.length){
      const [f,g,r]=data.slice(j,j+3);
      list.push({f,g,r,d:r.average_pct-g.average_pct});
    }
    const direction=$('order').value;
    if(direction!=='original')list.sort((a,b)=>(a.d-b.d)*(direction==='best'?-1:1));
    for(const {f,g,r,d} of list){
      const tr=cell($('rows'),'tr','');
      for(const t of [S.names[r.kind]+' / '+r.seed,r.fault,fmt(f.average_pct),fmt(g.average_pct),fmt(r.average_pct)])cell(tr,'td',t);
      cell(tr,'td',signed(d)).className=d<0?'down':d>0?'up':'';
      const names={no_baseline:'无基线',no_drop:'未跌破',not_recovered:'未恢复',recovered:r.recovery_s+' s'+(r.end_ok?'':'，末帧失守')};
      cell(tr,'td',names[r.state]);cell(tr,'td',r.baseline?r.end_retained+' / '+r.baseline:'—');
      const a=cell(cell(tr,'td',''),'a','三策略回放 ↗');
      a.href=home+'?trial='+[r.kind,r.seed,r.fault,p.fault_step,p.steps].join(',');
      a.target='_blank';a.rel='noopener';
    }
  }
  function apply(report,source){
    result=report;
    const p=result.request;
    put('origin',source+'　/　'+result.model+'　/　'+result.rows.length+' 条记录');
    put('configNote','当前结果含 '+p.kinds.length+' 类环境 × '+p.seeds.length+' 个种子 × '+p.faults.length+' 个故障节点，事件步 '+p.fault_step+'，末步 '+p.steps);
    kinds.forEach(v=>v.checked=p.kinds.includes(v.value));
    for(const id of ['faults','seeds'])$(id).value=p[id].join(',');
    $('event').value=p.fault_step;$('steps').value=p.steps;
    options('kind',[['','全部环境'],...p.kinds.map(v=>[v,S.names[v]])]);
    options('fault',[['','全部故障'],...p.faults.map(v=>[v,v])]);
    $('state').value='';$('order').value='worst';$('panel').open=false;render();
  }
  function lock(b){
    for(const el of [...$('form').elements,$('reference'),$('load'),$('save'),$('csv'),$('print')])el.disabled=b;
    $('cancel').hidden=$('progress').hidden=!b;
  }
  function plan(){
    const split=id=>$(id).value.trim().split(/[,，\s]+/);
    const seeds=split('seeds').map(v=>/^\d+$/.test(v)?Number(v):NaN);
    return {kinds:kinds.filter(e=>e.checked).map(e=>e.value),seeds,
      faults:split('faults').map(s=>s.toUpperCase()),fault_step:Number($('event').value),steps:Number($('steps').value)};
  }
  async function run(file){
    const id=++job;
    lock(true);$('progress').value=0;put('status','正在检查计划…');
    try{
      if(file?.size>3000000)throw Error('报告不得超过 3 MB');
      const report=file?JSON.parse(await file.text()):null;
      if(id!==job)return;
      if(file&&(report?.schema!==B.schema||report.model!==B.model))throw Error('需要 W05.1 批次报告');
      const p=file?report.request:plan();
      const fresh=await B.execute(p,(n,total)=>{
        $('progress').value=n/total;put('status','已计算 '+n+' / '+total+' 条，下方保留上一批结果');
      },()=>id===job);
      if(id!==job||!fresh)return;
      if(file&&!B.same(fresh,report))throw Error('导入报告与复算不一致，已拒绝');
      apply(fresh,file?'导入并复核':'本机复算');
      put('status',file?'导入报告已逐项核对':'已完成 '+fresh.rows.length+' 条记录');
    }catch(e){
      if(id===job)put('status',e instanceof SyntaxError?'JSON 无效':e.message);
    }finally{if(id===job)lock(false);}
  }
  $('cancel').onclick=()=>{job++;lock(false);put('status','已取消，原结果保留');};
  $('reference').onclick=()=>{apply(S.archive,'归档验证样本');put('status','');};
  $('form').onsubmit=e=>{e.preventDefault();run();};
  $('load').onclick=()=>$('file').click();
  $('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)run(f);};
  function download(csv){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv?B.csv(result):JSON.stringify(result)],{type:csv?'text/csv':'application/json'}));
    a.download='SwarmMind-'+result.model+'-'+(result.rows.length/8)+(csv?'.csv':'.json');
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  $('save').onclick=()=>download(false);$('csv').onclick=()=>download(true);
  $('print').onclick=()=>window.print();
  for(const key of ['kind','fault','state','order'])$(key).onchange=render;
  apply(S.archive,'归档验证样本');
})(globalThis.Swarm);
