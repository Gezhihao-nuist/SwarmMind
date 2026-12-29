// Deployment experiments own their timeline. Never move the W02 player on replay or import.
(function(S){
  'use strict';
  const D=S.deployment,$=id=>document.getElementById(id),put=(id,s)=>$(id).textContent=s;
  const labels=['固定悬停','局部贪心','回传协同'],colors=['#9ab7ff','#ffc277','#5fe9c7'];
  const states={no_fault:'无故障',no_baseline:'无基线',no_drop:'未跌破',not_recovered:'未恢复'};
  const ratio=()=>Math.min(devicePixelRatio||1,2);
  const sec=n=>(n*S.stepMs/1000).toFixed(1)+' s';
  const retained=(n,b)=>b?n+' / '+b:'—';
  function plot(report,tick,selected){
    const c=$('dPlot'),box=$('dPlotBox'),w=box.clientWidth,h=box.clientHeight,dpr=ratio();
    const {steps,fault_step:k,config:{users}}=report.request;
    const g=c.getContext('2d'),x=i=>37+(w-52)*i/steps,y=p=>11+(h-35)*(1-p);
    c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
    g.setTransform(dpr,0,0,dpr,0,0);
    g.font='10px -apple-system, sans-serif';g.textBaseline='middle';
    function line(x1,y1,x2,y2,color){
      g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.strokeStyle=color;g.lineWidth=1;g.stroke();
    }
    g.fillStyle='#99b4c6';g.textAlign='right';
    for(const p of [0,.5,1]){
      line(x(0),y(p),x(steps),y(p),'#294052');
      g.fillText(p*100+'%',31,y(p));
    }
    for(let i=0;i<=4;i++){
      g.textAlign=i===0?'left':i===4?'right':'center';
      g.fillText(Number((steps*i/8).toFixed(2))+' s',x(steps*i/4),h-8);
    }
    g.setLineDash([3,3]);line(x(k),y(0),x(k),y(1),'#ffc277');g.setLineDash([]);
    if(!users){
      g.textAlign='center';g.fillText('无地面用户',w/2,y(.5)-10);return;
    }
    const order=[0,1,2].filter(i=>i!==selected).concat(selected);
    for(const i of order){
      const rows=report.runs[i].series;
      g.beginPath();g.strokeStyle=colors[i];g.lineWidth=i===selected?2.5:1.5;
      rows.forEach((r,j)=>g.lineTo(x(j),y(r.served/users)));g.stroke();
    }
    line(x(tick),y(0)+4,x(tick),y(1)-4,'#c4dcee');
    for(const i of order){
      g.beginPath();g.fillStyle=colors[i];
      g.arc(x(tick),y(report.runs[i].series[tick].served/users),i===selected?4:3,0,2*Math.PI);g.fill();
    }
  }
  function trialPanel({player,network,record,save,json,online}){
    let visible=false,source,exp=null,tick=0,selected=2,timer=null,revision=0,ctl=null;
    const status=s=>put('dStatus',s);
    const controls=['dFailed','dFault','dSteps'];
    function enable(){
      const ready=!!exp,busy=!$('dCancel').hidden;
      $('dIdle').hidden=ready;$('dResults').hidden=!ready;
      for(const id of ['dJson','dCsv','dTrace','dVerify'])$(id).disabled=!ready||busy;
      for(const id of [...controls,'dRun','dOpen'])$(id).disabled=busy;
      $('dVerify').hidden=!online;
    }
    function stop(){
      if(timer!==null)clearInterval(timer);
      timer=null;put('dPlay','▶ 回放');
    }
    function invalidate(){
      revision++;stop();ctl?.abort();ctl=null;
      $('dCancel').hidden=true;
    }
    function show(){
      player.stop();visible=true;
      document.querySelector('main').inert=document.querySelector('header').inert=true;
      $('deployPane').hidden=false;$('dExit').focus();
      $('dRate').value='4';
    }
    function configure(spec){
      source=spec;
      const {config:c,radio:r}=spec,select=$('dFailed');
      select.textContent='';
      for(let i=0;i<=c.drones;i++){
        const o=document.createElement('option');
        o.value=i?'U'+String(i).padStart(2,'0'):'';
        o.textContent=o.value||'无故障';select.append(o);
      }
      select.value=r.failed;$('dFault').value=spec.fault_step;$('dSteps').value=spec.steps;
      put('dScenario',S.names[c.kind]+' · 种子 '+c.seed+' · '+c.drones+' 架 / '+c.users+' 人 · 初始位置起算');
      $('dScenario').title='边长 '+c.size+' m，接入 / 回传发射功率 '+r.access_dbm+' / '+r.backhaul_dbm+
        ' dBm，门限 '+r.min_access_db+' / '+r.min_backhaul_db+' dB，穿楼损耗 '+r.building_db+
        ' dB，干扰 '+(r.interference_dbm===null?'关闭':r.interference_dbm+' dBm');
    }
    function render(){
      if(!visible||!exp)return;
      const {report,frames,world}=exp,{request:q,runs}=report;
      const run=runs[selected],s=run.summary,row=run.series[tick],k=q.fault_step;
      const failed=tick>=k?q.radio.failed:'',box=$('dMapBox');
      const scene=D.scene(world,frames[selected][tick]);
      const radio=S.radioFrame(scene,'hover',tick,{...q.radio,failed});
      S.radioMap($('dMap'),box.clientWidth,box.clientHeight,ratio(),scene,radio,'');
      put('dStrategy',labels[selected]);
      put('dPhase',tick<k?'初始悬停':failed?failed+' 故障':'无故障部署');
      $('dPhase').classList.toggle('fault',!!failed);
      put('dPosition','接入达标 '+row.access+' 人');
      put('dLive',row.served+' / '+q.config.users);
      put('dRetained',retained(row.retained,s.baseline));
      put('dConnected',row.online+' / '+q.config.drones);
      put('dDistance',row.distance_m.toFixed(1)+' m');
      put('dTime',sec(tick));put('dTick',tick+' / '+q.steps+' 步');
      $('dTimeline').value=tick;
      $('dTimeline').style.setProperty('--p',100*tick/q.steps+'%');
      $('dPrev').disabled=tick===0;$('dNext').disabled=tick===q.steps;
      plot(report,tick,selected);
    }
    function choose(i){
      selected=i;
      exp.report.runs.forEach(({summary:s},j)=>{
        const btn=$('dPolicy'+j),cells=btn.children;
        btn.setAttribute('aria-pressed',j===i);
        cells[1].textContent=s.average_pct===null?'—':s.average_pct.toFixed(1)+'%';
        cells[2].textContent=states[s.state]||s.recovery_s.toFixed(1)+' s';
        cells[3].textContent=retained(s.end_retained,s.baseline);
        cells[3].classList.toggle('alert',s.end_ok===false);
        cells[4].textContent=s.distance_m.toFixed(1)+' m';
      });
      const {request:q,runs}=exp.report,s=runs[i].summary;
      const description={no_fault:'未设置故障，观察主动部署代价',no_baseline:'事件前无有效用户，无法判定恢复',
        no_drop:'事件帧留存未跌破门槛',not_recovered:'观察期内未确认恢复',
        recovered:'故障后 '+s.recovery_s?.toFixed(1)+' s 确认恢复'};
      put('dInterpret',labels[i]+' · '+description[s.state]+
        (s.end_ok===false?'，末帧低于门槛':'')+'。末帧有效 '+s.end_served+' 人，累计保护停步 '+s.holds+' 机步。');
      put('dScale','虚线为事件 '+sec(q.fault_step)+' · 点击曲线定位');
      put('dLimits','平均覆盖从事件帧起算。原用户留存连续 3 帧达到 90%'+
        (s.baseline?'（'+s.target+' 人）':'')+' 才确认恢复。信标门限假设低于业务 6\u00a0dB。');
      render();
    }
    async function run(spec,imported){
      D.check(spec);
      invalidate();
      const id=revision;
      $('dCancel').hidden=false;enable();status(imported?'正在逐帧复算…':'正在生成对照…');
      try{
        const result=await D.experiment(spec,p=>status('正在计算 '+Math.floor(p*100)+'%'),()=>id===revision);
        if(!result||id!==revision)return;
        if(imported&&!S.sameRadio(result.report,imported))throw Error('部署实验与复算不一致，已拒绝导入');
        exp=result;configure(spec);tick=spec.steps;$('dTimeline').max=tick;
        $('dCancel').hidden=true;enable();choose(2);
        const msg=imported?'已核对并导入三组实验':'已完成三组对照';
        status(msg);record(msg,spec);
      }finally{
        if(id===revision){$('dCancel').hidden=true;enable();}
      }
    }
    async function restore(data){
      D.check(data.request);
      if(!visible){show();configure(data.request);put('dIdle','请导入可复算的实验或重新运行');}
      await run(data.request,data);
    }
    $('deployTab').onclick=async()=>{
      show();exp=null;
      const config=player.scene().config,radio=network.params();
      if(!radio.failed)radio.failed=S.radioFrame(S.generate(config),'hover',0,radio).critical?.id||'U01';
      const spec={config,radio,fault_step:10,steps:120};
      configure(spec);put('dIdle','正在构建三组实验…');
      try{await run(spec);}catch(e){status(e.message);}
    };
    $('dExit').onclick=()=>{
      invalidate();visible=false;exp=null;
      $('deployPane').hidden=true;
      document.querySelector('main').inert=document.querySelector('header').inert=false;
      $('deployTab').focus();
    };
    $('deployPane').onkeydown=e=>{if(e.key==='Escape')$('dExit').click();};
    $('dCancel').onclick=()=>{
      invalidate();enable();status('已取消');put('dIdle','可调整参数后重新运行');record('取消部署复算或对照');
    };
    $('dOpen').onclick=()=>$('file').click();
    for(const id of controls)$(id).oninput=()=>{
      invalidate();exp=null;enable();status('参数已更改');put('dIdle','点击「运行对照」生成新的结果');
    };
    $('dRun').onclick=async()=>{
      try{
        await run({config:source.config,radio:{...source.radio,failed:$('dFailed').value},
          steps:Number($('dSteps').value),fault_step:Number($('dFault').value)});
      }catch(e){status(e.message);}
    };
    for(let i=0;i<3;i++)$('dPolicy'+i).onclick=()=>choose(i);
    function seek(n){
      stop();tick=Math.max(0,Math.min(n,exp.report.request.steps));render();
    }
    $('dTimeline').oninput=()=>seek(Number($('dTimeline').value));
    $('dPrev').onclick=()=>seek(tick-1);$('dNext').onclick=()=>seek(tick+1);
    $('dJump').onclick=()=>seek(exp.report.request.fault_step);
    $('dPlot').onclick=e=>seek(Math.round((e.offsetX-37)/Math.max(1,$('dPlotBox').clientWidth-52)*exp.report.request.steps));
    function play(){
      const end=exp.report.request.steps;
      if(tick===end)seek(0);
      put('dPlay','Ⅱ 暂停');
      timer=setInterval(()=>{tick++;render();if(tick===end)stop();},S.stepMs/Number($('dRate').value));
    }
    $('dPlay').onclick=()=>timer===null?play():stop();
    $('dRate').onchange=()=>{if(timer!==null){stop();play();}};
    const resize=new ResizeObserver(render);
    for(const box of ['dMapBox','dPlotBox'])resize.observe($(box));
    $('dVerify').onclick=async()=>{
      stop();
      const local=exp.report,id=revision,controller=new AbortController();
      ctl=controller;$('dCancel').hidden=false;enable();status('正在请求 Python 复算…');
      const timeout=setTimeout(()=>controller.abort(),120000);
      try{
        const resp=await fetch('/api/v1/deploy',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(local.request),signal:controller.signal});
        if(!resp.ok)throw Error();
        const other=await resp.json();
        if(id!==revision)return;
        const msg='三组实验与 Python 逐帧'+(S.sameRadio(local,other)?'一致':'不一致');
        status(msg);record(msg,local.request);
      }catch{
        if(id===revision)status(controller.signal.aborted?'复算超时':'复算失败，请检查服务');
      }finally{
        clearTimeout(timeout);
        if(id===revision){ctl=null;$('dCancel').hidden=true;enable();}
      }
    };
    function prefix(){
      const {config:c,radio:r,fault_step:k,steps}=exp.report.request;
      return [c.kind,c.seed,r.failed||'base',k,steps,'deploy'].join('-');
    }
    $('dJson').onclick=()=>{json(exp.report,prefix());record('导出部署实验',exp.report.request);};
    function csv(trace){
      const {report:{runs,request:q},frames}=exp;
      const rows=[trace?'policy,step,time_s,failed,id,x_cm,y_cm,z_cm,vx_cm_step,vy_cm_step,vz_cm_step,hold':
        'policy,step,time_s,failed,served,retained,access,online,sum_mbps,distance_m,holds'];
      runs.forEach(({policy,series},i)=>{
        for(const r of series){
          const head=[policy,r.step,r.step*.5,r.step>=q.fault_step?q.radio.failed:''];
          if(trace)for(const a of frames[i][r.step])rows.push([...head,...a].join(','));
          else rows.push([...head,r.served,r.retained,r.access,r.online,r.sum_mbps,r.distance_m,r.holds].join(','));
        }
      });
      save(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}),prefix()+(trace?'-trace':'-metrics')+'.csv');
      record(trace?'导出部署轨迹':'导出部署指标',q);
    }
    $('dTrace').onclick=()=>csv(true);$('dCsv').onclick=()=>csv(false);
    async function inspect(spec){
      D.check(spec);show();configure(spec);await run(spec);
    }
    return {active:()=>visible,status,restore,inspect};
  }
  S.trialPanel=trialPanel;
})(globalThis.Swarm);
