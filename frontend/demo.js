(function(S){
  'use strict';
  const $=id=>document.getElementById(id),text=(id,t)=>$(id).textContent=t;
  const cases=[
    ['初始连通','bamboo',2026,9,2,'怎样才算一个用户在线？','第 9 步，60 人都能经无人机连到地面网关 GW。观察 U02 与网关之间的链路，再切到下一时刻。'],
    ['中继故障','bamboo',2026,10,2,'有信号，为什么还会断网？','第 10 步，U02 电台停止工作。59 人仍收到达标的接入信号，但这些接入点都失去了回传路径，另有 1 人处于盲区。'],
    ['确认恢复','bamboo',2026,18,2,'恢复从哪一帧开始计？','协同组在第 16、17、18 步连续服务 59 位原用户，门槛为 54 人。按第三个达标采样点确认，距第 10 步故障恰好 4 秒。'],
    ['末帧对照','bamboo',2026,120,2,'首次恢复后能维持多久？','第 120 步，贪心组只接回 15 人，协同组接回 59 人。切换地图，观察网关附近的无人机和可用的回传路径。'],
    ['城市反例','city',701,120,2,'收不到引导信标时会怎样？','该例原有 6 人在线。故障后无人机听不到已联网邻居的信标，协同组停留在原位。贪心组仍然移动，末帧有效人数达到 7 人。'],
    ['再次失联','city',601,120,2,'末帧服务人数能代表恢复吗？','该例协同组在故障后 8 秒确认恢复，末帧服务 39 人。原来的 29 人中仅 23 人仍在线，低于 27 人的门槛。可拖到第 26 步复核。']
  ];
  const names=['固定悬停','局部贪心','回传协同'],colors=['#9ab7ff','#ffc277','#5fe9c7'];
  const home=location.protocol==='file:'?'启动.html':'/';$('home').href=home;
  let tick=0,selected=2,index=0,exp,timer=null,serial=0;
  const cache=new Map();
  function stop(){clearInterval(timer);timer=null;text('play','播放');}
  function draw(){
    if(!exp)return;
    const {request:q,runs}=exp.report,r=runs[selected],s=r.series[tick];
    const scene=S.deployment.scene(exp.world,exp.frames[selected][tick]);
    const radio={...q.radio,failed:tick>=q.fault_step?q.radio.failed:''};
    const map=S.radioFrame(scene,'hover',tick,radio),box=$('box');
    S.radioMap($('map'),box.clientWidth,box.clientHeight,Math.min(devicePixelRatio||1,2),scene,map,'');
    text('scenario',S.names[q.config.kind]+' / '+q.config.seed+'　'+names[selected]);
    text('stamp','第 '+tick+' 步　'+(tick/2).toFixed(1)+' s');
    $('time').value=tick;
    $('metrics').replaceChildren();
    for(const [label,v] of [['接入达标',s.access+' / 60'],['有效服务',s.served+' / 60'],['原用户留存',s.retained+' / '+r.summary.baseline]]){
      const d=document.createElement('div'),b=document.createElement('strong');
      b.textContent=v;d.append(b,label);$('metrics').append(d);
    }
    runs.forEach((v,i)=>{
      const btn=$('choices').children[i],n=v.series[tick].served;
      btn.setAttribute('aria-pressed',i===selected);btn.querySelector('em').style.width=n*100/60+'%';
      btn.querySelector('b').textContent=n+' 人';
    });
  }
  function seek(k){stop();tick=k;draw();}
  async function show(i){
    stop();const id=++serial;
    index=i;
    const [,kind,seed,k,arm,title,story]=cases[i];
    const w=S.batch.spec(kind,seed,'U02',10,120);
    if(!cache.has(seed))cache.set(seed,S.deployment.experiment(w,()=>{}));
    const value=await cache.get(seed);
    if(id!==serial)return;
    exp=value;selected=arm;
    text('heading',title);text('story',story);
    $('detail').href=home+'?trial='+[kind,seed,'U02',10,120].join(',');
    [...$('cases').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));seek(k);
  }
  cases.forEach(([label],i)=>{
    const b=document.createElement('button');b.textContent=label;b.onclick=()=>show(i);$('cases').append(b);
  });
  names.forEach((name,i)=>{
    const b=document.createElement('button'),bar=document.createElement('i'),fill=document.createElement('em');
    fill.style.background=colors[i];bar.append(fill);b.append(name,bar,document.createElement('b'));
    b.onclick=()=>{selected=i;draw();};$('choices').append(b);
  });
  $('time').oninput=e=>seek(Number(e.target.value));
  $('jump').onclick=()=>seek(10);
  $('play').onclick=()=>{
    if(timer!==null){stop();return;}
    if(tick>=120)seek(0);
    text('play','暂停');timer=setInterval(()=>{tick++;draw();if(tick===120)stop();},125);
  };
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  document.onfullscreenchange=()=>text('full',document.fullscreenElement?'退出全屏':'全屏');
  document.onkeydown=e=>{
    if(e.target===$('time')||e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();show((index+(e.key==='ArrowRight'?1:cases.length-1))%cases.length);
    }
  };
  new ResizeObserver(draw).observe($('box'));show(0);
})(globalThis.Swarm);
