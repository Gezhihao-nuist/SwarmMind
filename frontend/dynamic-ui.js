(() => {
  'use strict';
  const D=Swarm.Dynamic, $=id=>document.getElementById(id);
  const text=(id,v)=>$(id).textContent=v;
  const all=s=>Array.from(document.querySelectorAll(s));
  const uid=i=>'U'+String(i).padStart(2,'0'), pid=i=>'P'+String(i).padStart(3,'0');
  const clock=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
  const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
  const names=['固定求救','步行疏散','救援队'], titles={storm:'局地风雨',flood:'洪水封桥',outage:'电台故障'};
  const defaults={size_m:1000,users:240,seed:2026,fixed_pct:30};
  let sim,c,k=0,policy='adaptive',draftSize,timer,playing=false,last=0,spent=0;
  const map=Swarm.dynamicMap($('map'),id=>{$('focus').value=id;render();});
  const frame=()=>sim.frames[k], fleet=()=>frame()[policy];
  function toast(msg) {
    clearTimeout(timer);text('notice',msg);$('notice').hidden=false;
    timer=setTimeout(()=>$('notice').hidden=true,4000);
  }
  function plan(size,seed,mode){
    const count=D.GRID[size]**2;
    if(mode==='custom')return c.events;
    if(mode==='clear')return [];
    const rand=n=>(seed=seed*48271%2147483647)%n;
    const mixed=mode==='random';
    return [{at:mixed?2*rand(110):60,kind:'storm'},
            {at:mixed?2*(40+rand(130)):120,kind:'flood'},
            {at:mixed?2*(50+rand(190)):180,kind:'outage',uav:mixed?1+rand(count):Math.ceil(count/2)}];
  }
  function preview(){
    const n=Math.max(0,Math.min(480,Math.floor(+$('users').value)));
    const fixed=Math.floor(n*+$('fixed').value/100),team=Math.floor((n-fixed)/5);
    text('split',$('fixed').value+'%');
    text('mix','固定 '+fixed+'　疏散 '+(n-fixed-team)+'　救援队 '+team);
  }
  function choose(size,update){
    draftSize=size;
    for(const b of all('[data-size]'))b.setAttribute('aria-pressed',+b.dataset.size===size);
    if(update){
      $('users').value=({500:120,1000:240,2000:480})[size];
      preview();
    }
  }
  function setPlaying(value) {
    playing=value;spent=0;last=performance.now();
    text('play',playing?'Ⅱ 暂停':k===300?'▶ 重播':'▶ 播放');
    text('live',playing?'推演中':k===300?'已结束':'已暂停');
  }
  function seek(index){
    k=Math.min(300,Math.max(0,Math.round(index)));setPlaying(false);render();
  }
  function configure(request,mode='custom',keep=false,expected=null) {
    const result=D.simulate(request);
    if(expected && !equal(expected,result.data))throw Error('导入结果与复算不一致，已保留原场景');
    if(!keep)k=0;
    setPlaying(false);
    const old=$('focus').value, failed=$('failed').value;
    sim=result;c=request;
    $('users').value=c.users;$('fixed').value=c.fixed_pct;$('seed').value=c.seed;
    $('preset').value=mode;choose(c.size_m,false);preview();
    const count=D.GRID[c.size_m]**2;
    $('focus').replaceChildren();$('failed').replaceChildren();
    for(let i=1;i<=count;i++){
      $('failed').add(new Option(uid(i),String(i)));
      $('focus').add(new Option(uid(i)+' 无人机','U'+i));
    }
    for(let i=1;i<=c.users;i++)$('focus').add(new Option(pid(i)+' '+names[sim.kinds[i-1]],'P'+i));
    $('focus').value=keep?old:'P'+Math.min(sim.fixed+1,c.users);
    $('failed').value=keep?failed:String(Math.ceil(count/2));
    text('scaleTitle',c.size_m+' m × '+c.size_m+' m');
    text('sceneText',count+' 架无人机　'+c.users+' 人　种子 '+c.seed);
    makeEvents();render();
    if(!keep)map.fit();
  }
  function eventsChanged(events){
    if(events.length>24)return toast('事件上限为 24 条，请先移除部分事件');
    configure({...c,events},'custom',true);
  }
  function makeEvents(){
    const list=$('events'),markers=$('markers');
    list.replaceChildren();markers.replaceChildren();
    if(!c.events.length){list.textContent='暂无事件，可在下方加入';list.classList.add('sub');}
    else list.classList.remove('sub');
    $('clear').disabled=!c.events.length;
    c.events.map((e,i)=>[e,i]).sort(([a],[b])=>a.at-b.at).forEach(([e,i])=>{
      const row=document.createElement('div'),jump=document.createElement('button');
      const del=document.createElement('button'),caption=document.createElement('b');
      const status=document.createElement('em'),mark=document.createElement('i');
      row.className='event';row.dataset.event=i;
      caption.textContent=e.uav?uid(e.uav)+' 故障':titles[e.kind];
      jump.append(clock(e.at),caption,status);
      jump.title='跳至 '+clock(e.at)+'，持续 '+D.DURATION[e.kind]+' 秒';
      jump.onclick=()=>{if(e.uav)$('focus').value='U'+e.uav;seek(e.at/2);};
      del.textContent='×';del.setAttribute('aria-label','移除 '+clock(e.at)+' '+caption.textContent);
      del.onclick=()=>eventsChanged(c.events.filter((_,j)=>i!==j));
      row.append(jump,del);list.append(row);
      mark.style.left=e.at/6+'%';markers.append(mark);
    });
  }
  function chart(){
    const el=$('chart'),g=el.getContext('2d'),r=Math.min(2,devicePixelRatio||1);
    const W=el.clientWidth,H=el.clientHeight;
    el.width=W*r;el.height=H*r;g.scale(r,r);
    const x=i=>28+(W-30)*i/300,y=v=>7+(H-14)*(1-v/c.users);
    g.font='10px system-ui';g.textAlign='right';g.textBaseline='middle';
    for(const n of [0,50,100]) {
      const h=y(n*c.users/100);
      g.fillStyle='#9eb6c5';g.fillText(n,22,h);
      g.strokeStyle='#314454';g.beginPath();g.moveTo(28,h);g.lineTo(W,h);g.stroke();
    }
    for(const p of ['hold','adaptive']){
      g.beginPath();g.strokeStyle=p==='adaptive'?'#5ceac6':'#ffc277';g.lineWidth=1.6;
      sim.data.runs[p].series.forEach((a,i)=>g.lineTo(x(i),y(a.served)));
      g.stroke();
    }
    g.strokeStyle='#e0f3fa';g.lineWidth=1;g.beginPath();g.moveTo(x(k),2);g.lineTo(x(k),H-2);g.stroke();
    g.fillStyle='#fff';g.beginPath();g.arc(x(k),y(fleet().row.served),3,0,Math.PI*2);g.fill();
  }
  function comparison(){
    const cells=$('comparison');
    cells.replaceChildren();
    for(const [label,value] of [
      ['累计覆盖',s=>pct(s.served_s,c.users*k*2)],
      ['最长中断',s=>s.max_gap_s+' s'],
      ['切换次数',s=>s.handoffs],
      ['总航程',s=>(s.distance_dm/10000).toFixed(2)+' km']]){
      const tr=cells.insertRow();
      for(const v of [label,value(frame().adaptive.totals),value(frame().hold.totals)])tr.insertCell().textContent=v;
    }
  }
  function detail(){
    const f=frame(),a=fleet(),key=$('focus').value,i=Number(key.slice(1))-1;
    const person=key[0]==='P',p=person?f.people[i]:a.drones[i];
    const wet=D.wet(p,f.w.fronts,c.size_m);
    let v=person?a.via[i]:i+1, path=[];
    while(v>0){path.push(uid(v));v=a.parent[v-1];}
    const lines=['坐标 ('+p.join(', ')+') m · '+(wet?'风雨区':'晴区')];
    if(person){
      const move=f.arrived[i]?'已安置':names[sim.kinds[i]];
      lines.push(move+' · '+(a.via[i]?'在线':'失联 '+a.gap[i]+' 秒'));
    }else{
      const mode=f.w.off.includes(i+1)?'电台故障':a.parent[i]<0?'回传中断':policy==='hold'?'定点悬停':'动态调度';
      lines.push(mode+' · 接入 '+a.via.filter(v=>v===i+1).length+' 人');
    }
    lines.push(path.length && v===0?path.concat('GW').join(' → '):'暂无可用回传路径');
    $('detail').replaceChildren(...lines.map(l=>{const div=document.createElement('div');div.textContent=l;return div;}));
    return p;
  }
  function render(){
    const f=frame(), a=fleet(), s=a.row, t=f.t;
    $('time').value=t;text('stamp',clock(t));text('now',clock(t));$('step').disabled=k===300;
    text('pct',pct(s.served,c.users));text('served',s.served+' / '+c.users+' 人');
    text('priority',sim.fixed?s.fixed+' / '+sim.fixed:'—');
    text('online',s.connected+' / '+a.drones.length);
    const evac=sim.kinds.filter(i=>i===1).length;
    text('safe',evac?s.arrived+' / '+evac:'—');
    text('moving',(c.users-sim.fixed-s.arrived)+' 人');
    text('weather',[f.w.fronts.length?'局地风雨':'晴',f.w.flood?'封桥':'',f.w.off.length?f.w.off.length+' 机故障':''].filter(Boolean).join(' · '));
    for(const row of all('.event')){
      const e=c.events[row.dataset.event],age=t-e.at, active=age>=0 && age<D.DURATION[e.kind];
      row.classList.toggle('active',active);
      row.querySelector('em').textContent=age<0?'待发生':active?'进行中':'已结束';
    }
    for(const b of all('[data-kind]'))b.disabled=k===300;
    detail();chart();comparison();
    map.draw({sim,k,policy,focus:$('focus').value,links:$('links').checked,rings:$('rings').checked,tracks:$('tracks').checked});
  }
  function loop(now){
    if(playing){
      spent+=Math.max(0,now-last)*parseInt($('speed').value,10);
      last=now;
      if(spent>=2000) {
        k=Math.min(300,k+Math.floor(spent/2000));spent%=2000;
        if(k===300)setPlaying(false);
        render();
      }
    }
    requestAnimationFrame(loop);
  }
  function equal(a,b){
    if(a===b)return true;
    if(!a || !b || typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    return Object.keys(a).length===Object.keys(b).length &&
      Object.keys(b).every(key=>Object.hasOwn(a,key)&&equal(a[key],b[key]));
  }
  function download(content,ext) {
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([content],{type:ext==='csv'?'text/csv':'application/json'}));
    a.href=url;a.download='dynamic-'+c.size_m+'m-'+c.seed+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  const reset=()=>configure({...defaults,events:plan(1000,2026,'sample')},'sample');
  $('reset').onclick=reset;
  for(const b of all('[data-size]'))b.onclick=()=>choose(+b.dataset.size,true);
  for(const b of all('[data-policy]'))b.onclick=()=>{
    policy=b.dataset.policy;
    for(const a of all('[data-policy]'))a.setAttribute('aria-pressed',a===b);
    render();
  };
  $('users').oninput=$('fixed').oninput=preview;
  $('config').onsubmit=e=>{
    e.preventDefault();const seed=+$('seed').value,mode=$('preset').value;
    const events=plan(draftSize,seed,mode);
    if(events.some(e=>e.uav>D.GRID[draftSize]**2))return toast('新机群中没有该故障机号，请先移除相应事件或更换方案');
    configure({size_m:draftSize,users:+$('users').value,fixed_pct:+$('fixed').value,seed,events},mode);
    toast('已生成两组同场景实验');
  };
  $('clear').onclick=()=>eventsChanged([]);
  for(const b of all('[data-kind]'))b.onclick=()=>{
    const e={at:2*k,kind:b.dataset.kind};
    if(e.kind==='outage')e.uav=+$('failed').value;
    if(c.events.some(v=>equal(v,e)))return toast('同一时刻已有该事件');
    if(c.events.length>=24)return toast('事件上限为 24 条，请先移除部分事件');
    eventsChanged([...c.events,e]);
    if(e.uav){$('focus').value='U'+e.uav;render();}
  };
  $('time').oninput=()=>seek(+$('time').value/2);
  $('step').onclick=()=>seek(k+1);$('start').onclick=()=>seek(0);
  $('play').onclick=()=>{if(k===300)seek(0);setPlaying(!playing);};
  $('chart').onclick=e=>seek(300*(e.offsetX-28)/($('chart').clientWidth-30));
  $('focus').onchange=$('links').onchange=$('tracks').onchange=$('rings').onchange=render;
  $('plus').onclick=()=>map.magnify(1.4);$('minus').onclick=()=>map.magnify(1/1.4);$('fit').onclick=()=>map.fit();
  $('locate').onclick=()=>map.locate(detail());
  $('worst').onclick=()=>{
    let end=0,person=0,gap=0;
    sim.frames.forEach((f,j)=>f[policy].gap.forEach((v,i)=>{if(v>gap){gap=v;end=j;person=i;}}));
    if(!gap)return toast('此策略全程没有中断');
    $('focus').value='P'+(person+1);seek(end);map.locate(detail());
    toast(pid(person+1)+' 全程最长中断 '+gap+' 秒 · '+clock(end*2-gap)+' 至 '+clock(end*2));
  };
  $('help').onclick=()=>{setPlaying(false);$('info').showModal();};$('close').onclick=()=>$('info').close();
  $('save').onclick=()=>download(JSON.stringify(sim.data),'json');
  $('csv').onclick=()=>{
    const keys=Object.keys(frame().hold.row), out=[['policy',...keys].join(',')];
    for(const [name,run] of Object.entries(sim.data.runs)) {
      for(const s of run.series)out.push([name,...keys.map(key=>s[key])].join(','));
    }
    download(out.join('\r\n')+'\r\n','csv');
  };
  $('load').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    const file=$('file').files[0];$('file').value='';
    if(!file)return;
    try {
      if(file.size>2000000)throw Error('文件超过 2 MB');
      const data=JSON.parse(await file.text()),full=data?.schema===D.SCHEMA;
      configure(full?data.request:data,'custom',false,full?data:null);
      toast(full?'已逐帧核对两组结果':'已按配置复算');
    }catch(e){toast(e instanceof SyntaxError?'无法解析 JSON':e.message);}
  };
  if(location.protocol==='file:')$('verify').hidden=true;
  else $('home').href='/';
  $('verify').onclick=async()=>{
    const run=sim.data;
    $('verify').disabled=true;text('verify','核对中…');
    try {
      const res=await fetch('/api/v1/dynamic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(run.request)});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(run===sim.data)toast(equal(data,run)?'两组共 602 帧指标与后台一致':'复算结果有差异');
    }catch{toast('本机服务不可用，请用服务模式打开');}
    finally{$('verify').disabled=false;text('verify','后台复算');}
  };
  reset();window.addEventListener('resize',render);requestAnimationFrame(loop);
})();
