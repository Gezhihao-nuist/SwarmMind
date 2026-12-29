(function(S){
 'use strict';
 const D=S.disaster,$=id=>document.getElementById(id),text=(id,s)=>$(id).textContent=s;
 const policies={fixed:'固定悬停',greedy:'局部贪心',cooperative:'回传协同',search:'历史搜索',learned:'共享 Q 学习',staged:'延迟搜索'};
 const verbs={fixed:'定点保持',greedy:'靠近用户',cooperative:'局部协同',hold:'悬停',protect:'保护弱链路',offline:'电台故障',
   climb:'爬升探测',detour:'绕开邻机',guard:'保护上游',recall:'沿历史方位搜索',sweep:'分区搜索',beacon:'追踪信标',secure:'重连后驻留',wait:'等待上游重连',timeout:'搜索超时',end:'回放结束'};
 const opts=(el,entries)=>{for(const [v,name] of entries)el.add(new Option(name,v));};
 const presets={city:[2,75],plain:[2,24],bamboo:[12,64],hills:[29,53]};
 const uid=i=>'U'+String(i+1).padStart(2,'0');
 const fleet=Array.from({length:10},(_,i)=>[i,uid(i)]);
 const key=r=>r.kind+'-'+r.seed;
 const archive=S.recordings;
 opts($('case'),new Map(archive.map(({request:r})=>[key(r),S.names[r.kind]+' · '+r.seed])));
 opts($('policy'),Object.entries(policies));opts($('drone'),fleet);opts($('kind'),Object.entries(S.names));opts($('failed'),fleet.map(v=>[v[1],v[1]]));
 const local=location.protocol==='file:';
 if(!local)$('home').href='/';
 const accent='#66f3ce',amber='#ffc273',red='#ff786d',ink='#071421';
 const density=()=>Math.min(devicePixelRatio||1,1.75);
 const cm=p=>p.map(x=>x/100);
 const diff=(a,b)=>a.map((x,i)=>x-b[i]);
 let mode='orbit',mapKey='',world,area,record,custom=[],sel=0,tick=38,start=0,play=false,dirty=true;
 let look={yaw:.41,pitch:.66,look:0,lookPitch:.4,zoom:1},dots=[],nodes=[],move=null;
 let shown=-1,lastRender=0,requestId=0;
 const canvas=$('scene'),hud=$('overlay'),inset=$('inset'),topo=$('topology'),timer=$('chart');
 const render=D.renderer(canvas),preview=D.renderer(inset);
 function sizing(c){
   const w=c.clientWidth,h=c.clientHeight,k=density();
   if(c.width!==Math.round(w*k)||c.height!==Math.round(h*k)){c.width=Math.round(w*k);c.height=Math.round(h*k);}
   return [w,h,k];
 }
 function draw2(c){
   const [w,h,k]=sizing(c),g=c.getContext('2d');
   g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,w,h);g.lineCap='round';g.lineJoin='round';
   return [g,w,h];
 }
 function dot(g,p,r,c){
   g.fillStyle=c;g.beginPath();g.arc(p[0],p[1],r,0,Math.PI*2);g.fill();
 }
 function line(g,a,b,c,width=1){
   g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();
 }
 function label(g,p,name,color,hot=false){
   g.font='600 11px ui-monospace,Menlo,monospace';g.textAlign='center';g.textBaseline='middle';
   const w=g.measureText(name).width+12;
   g.fillStyle=hot?color:'#071720ee';g.strokeStyle=hot?'#e1fffc':color+'ae';g.lineWidth=1;
   g.beginPath();g.roundRect(p[0]-w/2,p[1]-9,w,18,4);g.fill();g.stroke();
   g.fillStyle=hot?ink:color;g.fillText(name,p[0],p[1]+.7);
 }
 function picked(i){
   sel=i;$('drone').value=String(i);
   const [x,y]=cm(record.frames[tick].positions[i]);
   look.look=Math.atan2(x-60,60-y);look.lookPitch=.42;
   dirty=true;
 }
 function setMode(next){
   mode=next;look.zoom=1;
   $('stage').dataset.near=String(['fpv','follow'].includes(mode));
   for(const el of $('modes').children)el.setAttribute('aria-pressed',String(el.dataset.mode===mode));
   text('monitor',mode==='fpv'?'全景同步':'机载视野');
   $('aim').hidden=mode==='fpv';
   dirty=true;
 }
 function scope(){
   return $('case').value==='custom'?custom:archive.filter(({request:r})=>key(r)===$('case').value&&r.profile===$('profile').value);
 }
 function stop(){play=false;dirty=true;text('play','播放');}
 function load(){
   stop();
   record=scope().find(o=>o.request.policy===$('policy').value);
   const r=record.request,s=record.summary;
   if(mapKey!==key(r)){
     const [relief,density]=presets[r.kind];
     world=S.generate({...S.defaults,kind:r.kind,relief,density,seed:r.seed});
     area=D.terrain(world);mapKey=key(r);picked(sel);
   }
   text('source',$('case').value==='custom'?'本机复算':'离线轨迹 · 72 组');
   text('condition',r.fault+' 第 10 步故障　/　信标 +'+r.pilot_db+' dB　/　'+r.load_kbps+' kb/s');
   $('recover').disabled=s.recovery_s==null;
   $('recover').title=s.recovery_s==null?'该对照无确认恢复时刻':'定位连续三帧达标的第三帧';
   shown=-1;dirty=true;
 }
 function seek(k){stop();tick=Math.max(0,Math.min(k,120));dirty=true;}
 function topology(f,pts){
   const [g,w,h]=draw2(topo);
   nodes=pts.map(([x,y])=>[20+x/120*(w-40),h-13-y/120*(h-30)]);
   for(let j=1;j<5;j++)line(g,[0,h*j/5],[w,h*j/5],'#263847',.6);
   const path=new Set();
   let n=sel+1;
   while(n>0&&!path.has(n)){path.add(n);n=f.parents[n-1];}
   for(const [a,b] of f.edges)line(g,nodes[a],nodes[b],'#425968',.9);
   for(const [i,p] of f.parents.entries())if(p>=0)
      line(g,nodes[i+1],nodes[p],path.has(i+1)?amber:'#55d7b4',path.has(i+1)?2.3:1.3);
   const placed=[];
   for(const [j,x] of nodes.entries()){
     const col=!j?amber:status(f,j-1),hot=j===sel+1;
     dot(g,x,hot?8:5,ink);dot(g,x,hot?5:3.2,col);
     const name=j?String(j).padStart(2,'0'):'GW';
     const offsets=[[16,0],[-16,0],[0,-14],[0,14],[16,-13],[-16,13],[16,13],[-16,-13]];
     const candidates=offsets.map(([dx,dy])=>[x[0]+dx,x[1]+dy]).filter(([a,b])=>a>8&&a<w-8&&b>6&&b<h-6);
     const [px,py]=candidates.find(([a,b])=>!placed.some(([u,v])=>Math.abs(a-u)<18&&Math.abs(b-v)<12)
       && !nodes.some(([u,v])=>Math.abs(a-u)<14&&Math.abs(b-v)<11))||candidates[0]||x;
     placed.push([px,py]);
     g.font='600 11px ui-monospace,monospace';g.textAlign='center';g.textBaseline='middle';
     g.fillStyle=col;g.fillText(name,px,py);
   }
 }
 function status(f,i){return f.actions[i]==='offline'?red:f.parents[i]>=0?accent:amber;}
 function chart(){
   const [g,w,h]=draw2(timer),y=n=>h-11-n/60*(h-14),x=k=>6+k/120*(w-12);
   g.beginPath();g.moveTo(6,h-10);
   record.frames.forEach(f=>g.lineTo(x(f.step),y(f.served)));
   g.lineTo(w-6,h-10);g.closePath();
   const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#5be1bf60');grad.addColorStop(1,'#5be1bf08');
   g.fillStyle=grad;g.fill();
   for(let j=1;j<=120;j++)line(g,[x(j-1),y(record.frames[j-1].served)],[x(j),y(record.frames[j].served)],accent,1.35);
   line(g,[x(10),0],[x(10),h-4],amber,1.5);
   line(g,[x(tick),0],[x(tick),h-4],'#e6fffa',1.2);
   dot(g,[x(tick),y(record.frames[tick].served)],3,'#e6fffa');
   line(g,[6,h-4.5],[w-6,h-4.5],'#465866',3);line(g,[6,h-4.5],[x(tick),h-4.5],accent,3);
 }
 function numbers(f,pts){
   const s=record.summary,r=record.request;
   text('served',f.served+' / 60');text('retained',tick<10?'—':f.retained+' / '+s.baseline);
   text('online',f.online+' / '+(tick<10?10:9));
   text('speed',tick<10?'—':f.goodput_mbps.toFixed(2)+' Mb/s');text('queue',tick<10?'—':f.pending+' 包');
   const done=s.recovery_s!=null&&tick>=10+s.recovery_s*2;
   const state=tick<10?'故障前':!s.baseline?'无基线':f.retained<s.target?(done?'再次跌破':'低于门槛'):done?'恢复达标':s.state==='no_drop'?'当前达标':'等待确认';
   text('state',state);$('state').style.color=tick>=10&&f.retained<s.target?amber:accent;
   text('edges',f.edges.length+' 条业务边 · '+r.fault+(tick>=10?' 离线':' 正常'));
   text('cameraMode',mode==='fpv'?'全景 · 点击切换':uid(sel)+'　/　同步视野');
   text('alt',uid(sel)+'　高程 '+pts[sel+1][2].toFixed(1)+' m');
   text('action',verbs[f.actions[sel]]);
   text('stamp',(tick/2).toFixed(1)+' s');text('step',tick+' / 120 步');
   $('time').value=tick;
   topology(f,pts);chart();
 }
 function paint(cam,pts,f,time){
   const [g,w,h]=draw2(hud),near=mode==='fpv'||mode==='follow',positions=pts.map(cam.project);
   dots=[];
   const valid=p=>p&&p[0]>0&&p[0]<w&&p[1]>0&&p[1]<h;
   if(!render){
     // Canvas fallback keeps telemetry and topology available without a WebGL context.
     for(const o of world.objects){
       const p=cam.project(cm(o.slice(1,4)));
       if(valid(p))dot(g,p,Math.max(1,o[4]*.024),'#6a879655');
     }
   }
   if($('radio').checked){
     for(let i=0;i<10;i++){
       const j=f.parents[i],a=positions[i+1],b=positions[j];
       if(j<0||!a||!b||i===sel&&mode==='fpv')continue;
       const col=i===sel?amber:accent;
       line(g,a,b,col+'48',3.2);line(g,a,b,col+'c0',1.25);
       const k=(time*.57+i*.23)%1;
       dot(g,[a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])],2.1,'#efffff');
     }
   }
   if($('trails').checked&&!near){
     for(let i=0;i<10;i++)for(let a=Math.max(10,tick-36);a<tick;a++){
       const x=cam.project(cm(record.frames[a].positions[i])),y=cam.project(cm(record.frames[a+1].positions[i]));
       if(x&&y)line(g,x,y,i===sel?'#ffcc7eac':'#97d4f16b',i===sel?2.6:1.4);
     }
   }
   if($('people').checked||$('cover').checked){
     for(const [i,x] of f.via.entries()){
       const p=cm(world.nodes[i+11].slice(1)),a=cam.project(p);
       if(!valid(a))continue;
       const col=x>=0?accent:x===-2?amber:red;
       if($('cover').checked){
         const high=cam.project([p[0],p[1],p[2]+Math.max(0,Math.min(15,f.margin[i]||0))]);
         if(high)line(g,a,high,col+'ca',3);
         dot(g,a,near?9:7,col+'36');
         if(x===sel&&positions[sel+1]&&mode!=='fpv')line(g,a,positions[sel+1],'#caffe466',1);
       }
       dot(g,a,3,ink+'b4');dot(g,a,1.9,col);
     }
   }
   const taken=[];
   const order=[sel+1,0,...fleet.map(u=>u[0]+1).filter(i=>i!==sel+1)];
   for(const j of order){
     const p=positions[j],i=j-1;
     if(!valid(p)||mode==='fpv'&&sel===i)continue;
     const col=j?status(f,i):amber;
     if(!render||!j)dot(g,p,5,col);
     if(i===sel||f.actions[i]==='offline'){
       g.strokeStyle=col;g.lineWidth=1.25;g.beginPath();g.arc(p[0],p[1],15,0,7);g.stroke();
     }
     if(j)dots.push([p[0],p[1],i]);
     if(!$('tags').checked&&j&&i!==sel)continue;
     const left=Math.max(24,Math.min(p[0],w-24));
     let y=p[1]-23;
     for(const offset of [-24,24,-46,46]){
       y=p[1]+offset;
       if(y>12&&y<h-12&&!taken.some(([a,b])=>Math.abs(left-a)<43&&Math.abs(b-y)<19))break;
     }
     if(y<10||y>h-10)continue;
     taken.push([left,y]);
     line(g,p,[left,y],col+'80');label(g,[left,y],j?uid(i):'GW',col,i===sel);
     if(j)dots.push([left,y,i]);
   }
   if(mode==='fpv'){
     line(g,[w/2-9,h/2],[w/2+9,h/2],'white');line(g,[w/2,h/2-9],[w/2,h/2+9],'white');
   }
   $('needle').setAttribute('transform','rotate('+((mode==='top'?0:mode==='fpv'?look.look:look.yaw)*180/Math.PI)+' 20 20)');
 }
 function frame(now){
   if(play){
     const gap=500/Number($('rate').value);
     const steps=Math.floor((now-start)/gap);
     if(steps>0){start+=steps*gap;tick=Math.min(120,tick+steps);dirty=true;}
     if(tick>=120)stop();
   }
   if(dirty||play&&now-lastRender>33){
     const f=record.frames[tick],prev=record.frames[Math.max(0,tick-1)];
     const base=[cm(world.nodes[0].slice(1)),...f.positions.map(cm)],motion=f.positions.map((p,i)=>cm(diff(p,prev.positions[i])));
     const blend=play?Math.max(0,Math.min(1,(now-start)*Number($('rate').value)/500)):0;
     // Interpolate only the drawn positions. The topology and all readings stay on the sampled frame.
     const pts=blend&&tick<120?[base[0],...record.frames[tick+1].positions.map((p,i)=>
        p.map((v,j)=>base[i+1][j]+blend*(v/100-base[i+1][j])))]:base;
     const time=(tick+blend)*.5;
     const [w,h]=sizing(canvas),[u,v]=sizing(inset);
     const cam=D.camera(w,h,mode,look,pts,sel);
     if(w&&h){
       if(render)render(cam,area,D.fleet(pts,motion,f,sel,time,mode==='fpv'?sel:-1,$('radio').checked),mode==='fpv'||mode==='follow');
       paint(cam,pts,f,time);
       if(preview&&u&&v){
         const m=mode==='fpv'?'orbit':'fpv',p=D.camera(u,v,m,{...look,zoom:1},pts,sel);
         preview(p,area,D.fleet(pts,motion,f,sel,time,m==='fpv'?sel:-1,$('radio').checked),m==='fpv');
       }
       if(dirty||shown!==tick){numbers(f,base);shown=tick;}
     }
     dirty=false;lastRender=now;
   }
   requestAnimationFrame(frame);
 }
 function modal(id,title){
   for(const k of ['parameters','comparison','help'])$(k).hidden=k!==id;
   text('title',title);$('box').showModal();
 }
 function compare(){
   const el=$('comparison'),tab=document.createElement('table');
   el.replaceChildren(tab);
   const tr=(items,head=false)=>{
     const row=tab.insertRow();
     for(const item of items){const c=document.createElement(head?'th':'td');c.textContent=item;row.append(c);}
     return row;
   };
   tr(['策略','平均覆盖','确认用时','末帧留存','送达率','总航程'],true);
   for(const {summary:s,request:r} of scope()){
     const msg=s.recovery_s==null?({no_drop:'未跌破',not_recovered:'未恢复',no_baseline:'无基线'})[s.state]:s.recovery_s+' s';
     const row=tr([policies[r.policy],s.average_pct.toFixed(1)+'%',msg,s.end_retained+'/'+s.baseline,s.delivery_pct.toFixed(1)+'%',s.distance_m.toFixed(1)+' m']);
     if(r.policy===record.request.policy)row.className='current';
   }
   const p=document.createElement('p'),s=record.summary;
   p.textContent='第 10 至 120 步等权平均。当前策略共生成 '+s.offered+' 包，送达 '+s.delivered+' 包，传输失败 '+s.errors+' 包，超时 '+s.expired+' 包，末帧积压 '+s.pending+' 包。已送达包的平均时延为 '+(s.mean_delay_ms==null?'无数据':s.mean_delay_ms.toFixed(1)+' ms')+'。';
   el.append(p);modal('comparison',S.names[record.request.kind]+' · '+record.request.seed+'　同场景对照');
 }
 $('setup').onclick=()=>{
   const r=record.request;
   for(const [id,k] of Object.entries({kind:'kind',seed:'seed',failed:'fault',pilot:'pilot_db',load:'load_kbps',leakage:'leakage_db',shadow:'shadow_db',offset:'offset_db'}))$(id).value=r[k];
   text('msg',local?'离线页面可查看 72 组回放。自定义计算请双击根目录的服务模式启动器，再进入灾区重建。':'');
   $('run').disabled=local;modal('parameters','自定义实验');
 };
 $('parameters').onsubmit=async e=>{
   e.preventDefault();
   if(local)return;
   const id=++requestId;
   const req={kind:$('kind').value,seed:+$('seed').value,fault:$('failed').value,profile:$('profile').value,
     pilot_db:+$('pilot').value,load_kbps:+$('load').value,leakage_db:+$('leakage').value,shadow_db:+$('shadow').value,offset_db:+$('offset').value};
   $('run').disabled=true;
   const next=[];
   try{
     for(const policy of Object.keys(policies)){
       text('msg','正在计算 '+(next.length+1)+' / 6　'+policies[policy]);
       const res=await fetch('/api/v1/rescue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...req,policy})});
       if(id!==requestId)return;
       if(!res.ok)throw Error('输入参数或本机服务异常');
       next.push(await res.json());
     }
     if(id!==requestId)return;
     custom=next;
     if($('case').options.length>6)$('case').remove(6);
     $('case').add(new Option('自定义 · '+S.names[req.kind]+' '+req.seed,'custom'));
     $('case').value='custom';$('profile').disabled=true;load();$('box').close();
   }catch(err){text('msg',err.message+'，保留原场景');}
   finally{if(id===requestId)$('run').disabled=false;}
 };
 $('case').onchange=()=>{const isCustom=$('case').value==='custom';$('profile').disabled=isCustom;if(isCustom)$('profile').value=custom[0].request.profile;load();};
 $('policy').onchange=$('profile').onchange=load;
 $('box').onclose=()=>{requestId++;};
 $('close').onclick=()=>$('box').close();$('info').onclick=()=>modal('help','模型与图例');$('compare').onclick=compare;
 $('save').onclick=()=>{
   const a=document.createElement('a'),r=record.request;
   a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));
   a.download='SwarmMind-'+key(r)+'-'+r.fault+'-'+r.policy+'-'+r.profile+'.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 };
 $('play').onclick=()=>{
   if(play){stop();return;}
   if(tick===120)tick=0;
   play=true;start=performance.now();text('play','暂停');dirty=true;
 };
 $('fault').onclick=()=>seek(10);
 $('recover').onclick=()=>seek(10+2*record.summary.recovery_s);
 $('rate').onchange=()=>{start=performance.now();};
 $('time').oninput=e=>seek(+e.target.value);
 $('drone').onchange=e=>picked(+e.target.value);
 $('reset').onclick=()=>{look.yaw=.41;look.pitch=.66;picked(sel);setMode('orbit');};
 for(const el of $('modes').children)el.onclick=()=>setMode(el.dataset.mode);
 for(const el of document.querySelectorAll('.layers input'))el.onchange=()=>{dirty=true;};
 inset.parentElement.onclick=()=>setMode(mode==='fpv'?'orbit':'fpv');
 function select(e,canvas,list){
   const b=canvas.getBoundingClientRect();
   let best=22,hit=null;
   for(const [x,y,i] of list){
     const d=Math.hypot(e.clientX-b.left-x,e.clientY-b.top-y);
     if(i>=0&&d<best){hit=i;best=d;}
   }
   if(hit!=null)picked(hit);
 }
 topo.onclick=e=>select(e,topo,nodes.map(([x,y],i)=>[x,y,i-1]));
 hud.onpointerdown=e=>{hud.setPointerCapture(e.pointerId);move={x:e.clientX,y:e.clientY,look:{...look}};};
 hud.onpointermove=e=>{
   if(!move)return;
   const x=e.clientX-move.x,y=e.clientY-move.y;
   if(mode==='fpv'){
     look.look=move.look.look+x*.007;look.lookPitch=Math.min(1.48,Math.max(-.5,move.look.lookPitch-y*.006));
   }else if(mode!=='top'){
     look.yaw=move.look.yaw+x*.006;look.pitch=Math.max(.07,Math.min(1.53,move.look.pitch+y*.006));
   }
   dirty=true;
 };
 hud.onpointerup=e=>{if(move&&Math.hypot(e.clientX-move.x,e.clientY-move.y)<6)select(e,hud,dots);move=null;};
 hud.onpointercancel=()=>{move=null;};
 hud.onwheel=e=>{e.preventDefault();look.zoom=Math.max(.65,Math.min(4,look.zoom*Math.exp(-e.deltaY*.001)));dirty=true;};
 document.onkeydown=e=>{
   if($('box').open||e.target.matches('input,select,button')||e.ctrlKey||e.metaKey)return;
   if(e.code==='Space'){e.preventDefault();$('play').click();}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')seek(tick+(e.key==='ArrowLeft'?-1:1));
 };
 new ResizeObserver(()=>{dirty=true;}).observe($('stage'));
 $('policy').value='search';load();setMode('orbit');
 if(!render||!preview){
   $('selected').style.display='block';text('selected','WebGL 2 不可用 · 简化投影');
   if(!preview)$('flight').querySelector('.mini').hidden=true;
 }
 requestAnimationFrame(frame);
})(globalThis.Swarm);
