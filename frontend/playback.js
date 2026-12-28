(function(S){
  'use strict';
  const $=id=>document.getElementById(id);
  const labels={object:'障碍物',terrain:'地形',bounds:'边界',peer:'机间距'};
  function playback({schedule,record,notify,save,json,online}){
    let sim,cursor=0,timer=null,client=null;
    const reasons=[0];
    const frame=()=>sim.frames[cursor];
    const end=()=>sim.frames.length-1;
    function refresh(){
      $('run').textContent=timer!==null?'Ⅱ　暂停':cursor===S.limit?'▶　重播':'▶　运行';
      $('run').setAttribute('aria-pressed',timer!==null);
      $('single').disabled=cursor===S.limit;
      $('time').textContent=(cursor*S.stepMs/1000).toFixed(1)+' s';
      $('stepNo').textContent='第 '+cursor+' / '+end()+' 步';
      $('phase').textContent=cursor<end()?'轨迹回放':timer!==null?'仿真运行中':cursor===0?'初始部署':cursor===S.limit?'本轮结束':'已暂停';
      $('stops').textContent='保护停步 '+reasons[cursor];
      $('timeline').max=Math.max(end(),1);$('timeline').value=cursor;
      $('timeline').disabled=!end();
      $('timeline').style.setProperty('--p',100*cursor/Math.max(1,end())+'%');
      $('trace').disabled=$('csv').disabled=!end();
      $('compare').disabled=!end()||client!==null;
      schedule();
    }
    function pause(){
      if(timer!==null)clearInterval(timer);
      timer=null;
    }
    function count(f){reasons.push(reasons[reasons.length-1]+f.filter(s=>s[7]).length);}
    function load(world,restored){
      pause();client?.abort();client=null;
      sim=restored||new S.Simulation(world,$('policy').value||'patrol');
      $('policy').value=sim.mode;cursor=0;reasons.length=1;
      for(const f of sim.frames.slice(1))count(f);
      $('compare').hidden=!online;
      refresh();
    }
    function next(){
      if(cursor===S.limit){pause();refresh();return;}
      if(cursor===end())count(sim.step());
      cursor++;
      if(cursor===S.limit){pause();record('本轮完成',{step:cursor,mode:sim.mode});}
      refresh();
    }
    function start(){
      pause();
      if(cursor===S.limit)cursor=0;
      timer=setInterval(next,S.stepMs/Number($('rate').value||1));
      refresh();
    }
    $('run').onclick=()=>{
      if(timer!==null){pause();refresh();record('暂停',{step:cursor});}
      else{start();record('运行',{mode:sim.mode,step:cursor,rate:$('rate').value});}
    };
    $('rate').onchange=()=>{if(timer!==null)start();record('播放倍率',{rate:$('rate').value});};
    $('single').onclick=()=>{pause();next();record('单步',{step:cursor});};
    $('timeline').oninput=()=>{pause();cursor=Math.min(end(),Number($('timeline').value));refresh();};
    $('timeline').onchange=()=>record('回看',{step:cursor});
    $('restart').onclick=()=>{load(sim.world);record('重置仿真');};
    $('policy').onchange=()=>{load(sim.world);record('更换策略',{mode:sim.mode});notify('已应用新策略，轨迹从第 0 步开始');};
    const name=()=>[sim.world.config.kind,sim.world.config.seed,sim.mode,end(),'trace'].join('-');
    $('trace').onclick=()=>{json(sim.trace(),name());record('导出完整轨迹',{steps:end(),mode:sim.mode});};
    $('csv').onclick=()=>{
      const rows=['tick,time_s,id,x_m,y_m,z_m,vx_m_s,vy_m_s,vz_m_s,hold'];
      sim.frames.forEach((f,t)=>f.forEach(([id,x,y,z,u,v,w,reason])=>{
        rows.push([t,t*S.stepMs/1000,id,x/100,y/100,z/100,u/50,v/50,w/50,reason].join(','));
      }));
      save(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}),name()+'.csv');
      record('导出轨迹表',{steps:end(),mode:sim.mode});
    };
    $('compare').onclick=async()=>{
      pause();
      const ctl=new AbortController(),{mode,steps,config,frames}=sim.trace();
      client=ctl;refresh();
      const local=JSON.stringify(frames),timeout=setTimeout(()=>ctl.abort(),60000);
      $('compare').textContent='复算中';
      try{
        const res=await fetch('/api/v1/simulate',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({config,mode,steps}),signal:ctl.signal});
        if(!res.ok)throw Error();
        const other=await res.json();
        if(client!==ctl)return;
        const ok=other.schema==='swarmmind.trace/1'&&other.step_ms===S.stepMs&&JSON.stringify(other.frames)===local;
        const msg='前 '+steps+' 步与 Python '+(ok?'逐帧一致':'比对不一致');
        notify(msg);record(msg,{mode,steps});
      }catch{
        if(client===ctl){notify('未能复算，请检查本地服务');record('复算失败',{mode,steps});}
      }finally{
        clearTimeout(timeout);
        if(client===ctl){client=null;refresh();}
        if(!client)$('compare').textContent='后端复算';
      }
    };
    function info(id){
      const i=frame().findIndex(s=>s[0]===id);
      if(i<0)return '';
      const obs=S.sense(sim.world,frame(),i,cursor),[,,,,u,v,w,reason]=obs.own;
      const peers=obs.contacts.filter(p=>p[0][0]==='U').length;
      return '\n速度  '+(Math.hypot(u,v,w)/50).toFixed(2)+' m/s\n邻机  '+peers+'  ·  近障 '+obs.obstacles.length+
        '\n'+(reason?'保护停步 · '+labels[reason]:u||v||w?'飞行中':'静止');
    }
    function scene(){
      const {world}=sim;
      return {...world,nodes:[world.nodes[0],...frame(),...world.nodes.slice(1+frame().length)]};
    }
    return {load,info,scene,stop(){pause();refresh();},history:()=>({frames:sim.frames,cursor,mode:sim.mode})};
  }
  // Never trust imported states. Recreate all steps before switching the active experiment.
  async function restoreTrace(data){
    if(data.step_ms!==S.stepMs||!Number.isInteger(data.steps)||data.steps<0||data.steps>S.limit||
       !Array.isArray(data.frames)||data.frames.length!==data.steps+1)throw Error('轨迹格式错误');
    const sim=new S.Simulation(S.generate(data.config),data.mode);
    for(let i=0;i<=data.steps;i++){
      const f=i?sim.step():sim.frames[0];
      if(JSON.stringify(f)!==JSON.stringify(data.frames[i]))throw Error('第 '+i+' 步与复算不符');
      if(i%20===19)await new Promise(done=>setTimeout(done,0));
    }
    return sim;
  }
  Object.assign(S,{playback,restoreTrace});
})(globalThis.Swarm);
