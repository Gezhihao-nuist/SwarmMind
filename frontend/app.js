(function(S){
 'use strict';
 const $=id=>document.getElementById(id), all=selector=>Array.from(document.querySelectorAll(selector));
 const paths={
   up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
   down:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
   help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.2 2.75Q12 12.3 12 14M12 17h.01',
   dice:'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1M7 7h.5m4.25 5h.5m4.25 5h.5M7 17h.5M17 7h.5',
   panel:'M3 4h18v16H3ZM9 4v16',
   fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M12 10v4m-2-2h4',
   reset:'M4 10a8.5 8.5 0 1 1 .5 6M4 4v6h6',
   history:'M3 9a9 9 0 1 1 .7 7M3 4v5h5m4-2v6l4 2',
   tag:'M3 3h9l10 10-9 9L3 12ZM8 8h.1',
   undo:'M9 5 3 11l6 6M4 11h10q7 0 7 8',
   redo:'M15 5l6 6-6 6m5-6H10q-7 0-7 8',
   cube:'m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10',
   grid:'M3 3h18v18H3ZM3 12h18M12 3v18',
   camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'
 };
 all('[data-icon]').forEach(i=>{
   i.innerHTML='<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+paths[i.dataset.icon]+'"/></svg>';
 });
 const root=document.querySelector('main'),view=$('view'),marks=$('marks');
 const presets={bamboo:[12,64],plain:[2,24],city:[2,75],hills:[29,53]};
 const layers={U:true,P:true,G:true,grid:true,labels:true,trails:true};
 const online=location.protocol==='http:'||location.protocol==='https:';
 let world,mesh,selected='',camera=S.defaultView(),targets=[],gpu=null,scene=$('scene');
 let scheduled=0,changes=[],index=-1,version=0,notification,scrollTimer;
 const player=S.playback({schedule,record,notify,save,json,online});
 const network=S.networkPanel({player,schedule,record,notify,save,json,online});
 const trials=S.trialPanel({player,network,record,notify,save,json,online});
 let rendered='';
 const records=[],tickets=new Map();
 if(innerWidth<=750)root.classList.add('hide');
 function notify(msg){
   $('toast').textContent=msg;$('toast').hidden=false;
   clearTimeout(notification);notification=setTimeout(()=>$('toast').hidden=true,3400);
 }
 function record(event,detail={}){
   records.push({at:new Date().toISOString(),event,config:world.config,...detail});
 }
 function status(message,warn=false){
   $('status').textContent=message;$('status').classList.toggle('warn',warn);
 }
 function fallback(){
   const replacement=document.createElement('canvas');replacement.id='scene';
   scene.replaceWith(replacement);scene=replacement;gpu=null;rendered='';
 }
 try{
   gpu=S.gpu(scene);
   scene.addEventListener('webglcontextlost',e=>{
     e.preventDefault();fallback();schedule();notify('已切换为软件渲染');record('渲染降级');
   });
 }catch(err){console.info('Software rendering:',err.message);fallback();}
 function draw(){
   scheduled=0;
   const width=view.clientWidth,height=view.clientHeight;
   if(!width||!height)return;
   if(network.active()){network.draw();return;}
   const dpr=Math.min(devicePixelRatio||1,2),scale=gpu?dpr:Math.min(dpr,1450/width,1120/height);
   const resize=(el,ratio)=>{
     const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
     if(el.width!==w)el.width=w;if(el.height!==h)el.height=h;
   };
   resize(scene,scale);resize(marks,dpr);
   const cam=S.camera(world,width,height,camera);
   const key=JSON.stringify([version,scene.width,scene.height,width,height,camera]);
   if(rendered!==key){
     if(gpu)gpu(mesh,cam);
     else S.software(scene.getContext('2d'),mesh,S.camera(world,scene.width,scene.height,camera));
     rendered=key;
   }
   const ctx=marks.getContext('2d');ctx.setTransform(marks.width/width,0,0,marks.height/height,0,0);
   targets=S.overlay(ctx,player.scene(),cam,layers,selected,player.history());
   if(selected)inspect(selected,false);
   $('mode').textContent=(gpu?'WebGL 2':'软件渲染')+'　'+(mesh.length/18).toLocaleString('en')+' 三角面';
   $('zoomVal').textContent=Math.round(camera.zoom*100)+'%';
   $('north').style.transform='rotate('+Math.atan2(cam.s,cam.c*cam.a)+'rad)';
   $('orbit').setAttribute('aria-pressed',!camera.top);$('top').setAttribute('aria-pressed',camera.top);
 }
 function schedule(){if(!scheduled)scheduled=requestAnimationFrame(draw);}
 function inspect(id,redraw=true){
   const p=player.scene().nodes.find(n=>n[0]===id);
   selected=p?id:'';
   $('inspector').hidden=!p;
   if(p){
     $('nodeId').textContent=({U:'无人机',P:'用户',G:'网关'})[id[0]]+'　'+id;
     const h=S.elevation(world.heights,world.config.size*100,p[1],p[2]);
     $('nodePos').textContent=['东 X','北 Y','高 Z','离地'].map((name,i)=>
       name+'  '+(((i===3?p[3]-h:p[i+1])/100).toFixed(2)).padStart(6)+' m').join('\n')+player.info(id);
   }
   if(redraw)schedule();
 }
 function displaySlider(key){
   const el=$(key);$(key+'Out').textContent=el.value+(key==='density'?'%':' m');
   el.style.setProperty('--p',Number(el.value)*100/Number(el.max)+'%');
 }
 function sync(){
   const c=world.config;
   for(const key of Object.keys(c))if(key!=='kind')$(key).value=c[key];
   for(const k of ['density','relief'])displaySlider(k);
   $('densityName').textContent=({city:'建筑',bamboo:'竹林',plain:'树木',hills:'树木'})[c.kind]+'密度';
   all('[data-kind]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.kind===c.kind));
   $('idx').textContent='0'+(Object.keys(presets).indexOf(c.kind)+1);
   $('name').textContent=S.names[c.kind];
   $('facts').textContent=c.size+' × '+c.size+' m　/　'+world.objects.length+' 个障碍物';
   $('undo').disabled=index<1;$('redo').disabled=index===changes.length-1;
 }
 async function matchServer(local,serial){
   status('核对中');
   const ctl=new AbortController();tickets.set(serial,ctl);
   const timer=setTimeout(()=>ctl.abort(),6000);
   try{
     const res=await fetch('/api/v1/world',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(local.config),signal:ctl.signal});
     if(!res.ok)throw Error('HTTP '+res.status);
     const text=await res.text();
     if(serial!==version)return;
     try{
       const checked=S.decode(text);
       if(Object.keys(local.config).some(k=>local.config[k]!==checked.config[k]))throw Error('配置不同');
       status('后端已核对');record('后端一致');
     }catch{
       status('比对失败',true);notify('数据不一致，已保留本地版本');record('后端不一致');
     }
   }catch{
     if(serial===version){status('本地副本',true);record('服务不可用');notify('服务未连接，继续使用本地副本');}
   }finally{clearTimeout(timer);tickets.delete(serial);}
 }
 function commit(c,event,append=true,restored=null){
   try{
     const next=S.generate(c),newMesh=S.mesh(next);
     world=next;mesh=newMesh;player.load(world,restored);
   }catch(err){notify(err.message);if(world)sync();return;}
   if(append){
     changes=changes.slice(0,index+1);changes.push({...c});index++;
   }
   version++;
   for(const t of tickets.values())t.abort();
   inspect('');sync();network.resetWorld(world);record(event);
   if(online)matchServer(world,version);else status('离线模式');
 }
 function edit(k,v){
   if(v!==world.config[k])commit({...world.config,[k]:v},'修改 '+k);
 }
 for(const [kind,[relief,density]] of Object.entries(presets)){
   const b=document.createElement('button');b.dataset.kind=kind;
   const thumb=document.createElement('canvas');thumb.width=236;thumb.height=146;
   b.append(thumb,document.createTextNode(S.names[kind]));$('themes').append(b);
   b.onclick=()=>{
     camera=S.defaultView();commit({...world.config,kind,relief,density},'选择预设');
   };
   const w=S.generate({...S.defaults,kind,relief,density});
   S.software(thumb.getContext('2d'),S.mesh(w,false),S.camera(w,236,146,{...S.defaultView(),zoom:1.42,pitch:.48}));
 }
 for(const k of Object.keys(S.defaults)){
   if(k==='kind')continue;
   $(k).onchange=()=>edit(k,$(k).value===''?NaN:Number($(k).value));
   if(k==='density'||k==='relief')$(k).oninput=()=>displaySlider(k);
   if($(k).type==='number')$(k).onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
 }
 all('[data-step]').forEach(el=>el.onclick=()=>{
   const k=el.dataset.key;edit(k,S.clamp(world.config[k]+Number(el.dataset.step),...S.limits[k]));
 });
 all('[data-layer]').forEach(el=>el.onclick=()=>{
   const k=el.dataset.layer;layers[k]=!layers[k];el.setAttribute('aria-pressed',layers[k]);
   if(selected[0]===k)inspect('');
   if(k==='labels'&&layers.labels&&world.config.drones>20)notify('超过 20 架时仅显示选中编号');
   record('图层',{layers:{...layers}});schedule();
 });
 $('togglePanel').onclick=()=>root.classList.toggle('hide');
 $('closeInfo').onclick=()=>inspect('');
 $('reset').onclick=()=>{camera=S.defaultView();commit(S.defaults,'重置场景');};
 $('dice').onclick=()=>edit('seed',crypto.getRandomValues(new Uint32Array(1))[0]);
 $('undo').onclick=()=>{if(index>0)commit(changes[--index],'撤销',false);};
 $('redo').onclick=()=>{if(index+1<changes.length)commit(changes[++index],'重做',false);};
 function pose(action){
   schedule();record(action,{view:{...camera}});
 }
 $('orbit').onclick=()=>{network.hide();camera.top=false;pose('透视');};
 $('top').onclick=()=>{network.hide();camera.top=true;pose('俯视');};
 $('home').onclick=()=>{camera=S.defaultView();pose('复位视角');};
 const zoom=m=>{camera.zoom=S.clamp(camera.zoom*m,.45,5);schedule();};
 $('plus').onclick=()=>{zoom(1.2);pose('缩放');};
 $('minus').onclick=()=>{zoom(1/1.2);pose('缩放');};
 let drag;
 view.oncontextmenu=e=>e.preventDefault();
 view.onpointerdown=e=>{
   if(e.target!==view||drag)return;
   view.focus();view.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,init:{...camera},pan:e.button!==0||e.shiftKey||camera.top,did:false};
 };
 view.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const x=e.clientX-drag.x,y=e.clientY-drag.y;
   if(!drag.did&&Math.abs(x)+Math.abs(y)<4)return;
   drag.did=true;
   if(drag.pan){
     camera.dx=S.clamp(drag.init.dx+x/view.clientWidth,-2,2);
     camera.dy=S.clamp(drag.init.dy+y/view.clientHeight,-2,2);
   }else{
     camera.yaw=drag.init.yaw-x*.007;camera.pitch=S.clamp(drag.init.pitch+y*.006,.16,1.47);
   }
   schedule();
 };
 view.onpointercancel=()=>drag=null;
 view.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(drag.did)pose('移动视角');
   else {
     const rect=view.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
     const hit=[...targets].reverse().find(t=>Math.hypot(x-t.x,y-t.y)<t.radius);
     inspect(hit?.id);record('点选',{id:selected});
   }
   drag=null;
 };
 view.addEventListener('wheel',e=>{
   if(network.active())return;
   e.preventDefault();zoom(Math.exp(-e.deltaY*.0014));
   clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>pose('缩放'),220);
 },{passive:false});
 view.onkeydown=e=>{
   if(e.target!==view||network.active())return;
   if(e.key==='0')camera=S.defaultView();
   else if(e.key==='Escape')inspect('');
   else if(e.key.startsWith('Arrow')){
     camera.top=false;camera.yaw+=({ArrowRight:.1,ArrowLeft:-.1})[e.key]||0;
     camera.pitch=S.clamp(camera.pitch+(({ArrowDown:.1,ArrowUp:-.1})[e.key]||0),.16,1.47);
   }else return;
   e.preventDefault();pose('键盘');
 };
 function save(blob,name){
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 }
 const prefix=()=>world.config.kind+'-'+world.config.seed;
 function json(data,name){save(new Blob([JSON.stringify(data)],{type:'application/json'}),name+'.json');}
 $('export').onclick=()=>{record('导出场景');json(world,prefix());};
 $('upload').onclick=()=>$('file').click();
 $('file').onchange=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f)return;
   try{
     if(f.size>5000000)throw Error('文件不得超过 5 MB');
     const serial=version,text=await f.text(),data=JSON.parse(text);
     if(trials.active()&&data?.schema!==S.deployment.schema)throw Error('请选择部署实验 JSON');
     if(data?.schema===S.deployment.schema){
       if(serial!==version)throw Error('场景已改变，请重新导入');
       await trials.restore(data);return;
     }
     if(data?.schema==='swarmmind.radio/1'){
       notify('正在复算通信快照…');
       const sim=await S.restoreRadio(data);
       if(serial!==version)throw Error('场景已改变，请重新导入');
       camera=S.defaultView();commit(sim.world.config,'导入通信快照',true,sim);
       network.restore(data.request.radio);notify('已核对第 '+data.request.steps+' 步通信快照');return;
     }
     if(data?.schema==='swarmmind.trace/1'){
       notify('正在逐帧复算轨迹…');
       const restored=await S.restoreTrace(data);
       if(serial!==version)throw Error('场景已改变，请重新导入');
       camera=S.defaultView();commit(data.config,'导入轨迹',true,restored);
       notify('已核对 '+data.steps+' 步，按运行回放');return;
     }
     const loaded=S.decode(text);camera=S.defaultView();commit(loaded.config,'导入场景');notify('已校验并导入场景');
   }catch(err){record('导入失败');(trials.active()?trials.status:notify)(err instanceof SyntaxError?'JSON 文件无效':err.message);}
 };
 $('shot').onclick=()=>{
   if(scheduled){cancelAnimationFrame(scheduled);draw();}
   if(network.active()){network.shot();return;}
   const out=document.createElement('canvas');out.width=marks.width;out.height=marks.height;
   const g=out.getContext('2d');g.fillStyle='#10232e';g.fillRect(0,0,out.width,out.height);
   g.drawImage(scene,0,0,out.width,out.height);g.drawImage(marks,0,0);
   const filename=prefix();out.toBlob(blob=>blob?save(blob,filename+'.png'):notify('截图失败'));
   pose('保存视图');
 };
 function modal(title,body,log=false){
   $('modalTitle').textContent=title;$('modalBody').textContent=body;
   $('exportLog').hidden=!log;$('modal').showModal();
 }
 $('journal').onclick=()=>modal('本次会话 · '+records.length+' 条',
   '仅保存于本页，关闭前可导出。以下为最近 12 条。\n\n'+records.slice(-12).reverse().map(t=>
     new Date(t.at).toLocaleTimeString()+'　'+t.event+'　'+S.names[t.config.kind]+' #'+t.config.seed).join('\n'),true);
 $('exportLog').onclick=()=>json({schema:'swarmmind.session/1',version:'0.8.0-rc.1',records},prefix()+'-log');
 $('help').onclick=()=>modal('集群仿真　0.8.0-rc.1',
   '左键拖动旋转，右键或 Shift 拖动平移，滚轮缩放。方向键旋转，0 复位。点击节点可查看坐标。\n\n西南角为原点，向东为 X，向北为 Y，向上为 Z。图标为放大符号，虚线表示垂直投影。网格间距是边长的 1/12。密度为候选点保留百分比，起伏为高度上限。超过 20 架时点选查看编号。\n\n局部巡航跟踪每机独立的方形参考路径，定点悬停用作对照。每步 0.5 秒，上限 600 步。拖动时间轴回看，归零清除本次轨迹。金色虚线圈表示选中无人机在同高度处的 30 m 感知范围，邻机按三维距离统计。橙色机标表示保护停步。\n\n通信视图按当前步重算。青色区域可接入且有网关路径，黄色为回传断开的孤岛，暗红色为接入不达标。断开电台后与同一帧无故障状态比较，不改变飞行。下行速率是双频时分模型估计，未模拟业务与协议。通信 JSON 可重新导入或使用后端 --radio 复核。导入仅重建至保存帧，之后的轨迹会清空。\n\n协同部署从当前场景初态开始，沿用通信参数。各策略从事件帧后开始移动，先连续三帧恢复至少九成原用户才确认。返回后保留原仿真。\n\n导出场景只保存初态。轨迹 JSON 包含全部已生成的帧，可以重新导入。CSV 供分析使用。更换策略、场景、撤销或重做会清空本轮轨迹。');
 commit(S.defaults,'启动');new ResizeObserver(schedule).observe(view);
 const trial=new URLSearchParams(location.search).get('trial');
 if(trial){
   try{
     const [kind,seed,fault,k,n]=trial.split(',');
     S.batch.check({kinds:[kind],seeds:[Number(seed)],faults:[fault],fault_step:Number(k),steps:Number(n)});
     trials.inspect(S.batch.spec(kind,Number(seed),fault,Number(k),Number(n))).catch(e=>trials.status(e.message));
   }catch{notify('实验地址无效，已保留默认场景');}
 }
})(globalThis.Swarm);
