// One active run, one playback cursor. Maps, charts and inspector consume the same snapshot.
(() => {
'use strict';
const $=id=>document.getElementById(id), all=sel=>Array.from(document.querySelectorAll(sel));
const text=(id,s)=>$(id).textContent=s, node=(tag,s)=>{const n=document.createElement(tag);n.textContent=s;return n;};
const paths={
 build:'M3 21V6h8v15m0-12h10v12M2 21h20M6 10h2m-2 4h2m6-1h4m-4 4h4',
 road:'M5 21 8 3m11 18L16 3m-4 1v3m0 3v4m0 3v4',
 view:'M3 12h18M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4m10-8 4 4-4 4',
 cut:'M3 7h18v9H3zM5 16v5m14-5v5M3 12l5-5m-2 9 9-9m-2 9 8-8m-2 8 2-2',
 bulldoze:'M3 18h14l4-8-7-6-12 12 5 5h15M7 11l7 6',
 settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M8 4v4m8 2v4m-7 2v4',
 compare:'M4 3v17h17M9 16V9m5 7V5m5 11v-4',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',more:'M5 12h.1m6.9 0h.1m6.9 0h.1',
 up:'m6 14 6-6 6 6',next:'m10 6 6 6-6 6',close:'m6 6 12 12M18 6 6 18',
 cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
 layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
 play:'M7 4l13 8-13 8Z',pause:'M8 5v14m8-14v14',step:'m5 5 10 7-10 7ZM19 5v14',
 reset:'M3 5v6h6M4 10a8.5 8.5 0 1 1 1 7',
 fit:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5M10 12h4m-2-2v4',
 drone:'M10 10h4v4h-4zM5 5l5 5m4 0 5-5M5 19l5-5m4 0 5 5M8 5a3 3 0 1 0-6 0 3 3 0 0 0 6 0M22 5a3 3 0 1 0-6 0 3 3 0 0 0 6 0M8 19a3 3 0 1 0-6 0 3 3 0 0 0 6 0M22 19a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 people:'M15 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0M16 4a3 3 0 0 1 0 6m1 4q5 0 5 6',
 shield:'M12 2q3 3 8 3v6q0 7-8 11Q4 18 4 11V5q5 0 8-3ZM12 8v7m-3.5-3.5h7',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 rain:'M5 15a4 4 0 0 1 0-8 6 6 0 0 1 11-1 5 5 0 1 1 3 9M8 14l-2 5m7-4-2 6m7-7-2 5',
 water:'M2 6q3 3 6 0t6 0 8 0M2 12q3 3 6 0t6 0 8 0M2 18q3 3 6 0t6 0 8 0',
 history:'M3 5v5h5M4 9a9 9 0 1 1 0 7M12 7v6l4 2',
 pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 off:'M7 4a10 10 0 0 1 13 13M4 7a10 10 0 0 0 13 13M8 10a5 5 0 0 0 6 6M3 3l18 18',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'
};
function icon(el,key){
  const w=key==='more'?3.7:key==='pause'?4:1.75;
  el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(key==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+w+'"><path d="'+paths[key]+'"/></svg>';
}
all('[data-i]').forEach(e=>icon(e,e.dataset.i));
const panelTitles={settings:'场景设置',compare:'实验对比',events:'灾情事件',layers:'图层与查找',other:'数据与说明',inspect:'个体追踪'};
all('[data-open]').forEach(e=>e.setAttribute('aria-label',e.getAttribute('aria-label')||e.textContent.trim()));
const M=Swarm.Mission, D=Swarm.Dynamic, fmt=(n,p=2)=>String(n).padStart(p,'0');
const clock=t=>fmt(Math.floor(t/60))+':'+fmt(t%60);
const percent=(v,n)=>n?(100*v/n).toFixed(1)+'%':'—';
const uid=i=>'U'+fmt(i),pid=i=>'P'+fmt(i,3);
const labels=['固定求救','步行疏散','救援队'];
const defaults={size_m:1000,users:240,seed:2026,fixed_pct:30,access_dbm:11,backhaul_dbm:27};
const options={people:true,links:true,rings:false,weather:true,sites:true,names:false,trails:false};
const switches={people:'地面人员',links:'无人机回传',rings:'理论接入范围（不含遮挡）',weather:'移动风雨区',sites:'网关与安置点标注',names:'无人机编号',trails:'最近 30 秒航迹'};
let sim,c,k=0,policy='adaptive',focus=null,following=false,panel='',preset='sample';
let playing=false,last=0,fraction=0,timer,rendered=0;
const frame=()=>sim.frames[k],fleet=()=>frame()[policy];
const map=Swarm.Valley(id=>{
  if(id)pick(id);else if(panel)open('');
},v=>{$('plan').setAttribute('aria-pressed',v);$('orbit').setAttribute('aria-pressed',!v);});
function notice(s){
  text('notice',s);$('notice').hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>$('notice').hidden=true,3700);
}
function plan(size,seed,mode,count=D.GRID[size]**2){
  if(mode==='custom')return c.events;
  if(mode==='clear')return [];
  const rand=n=>(seed=seed*48271%2147483647)%n;
  const random=mode==='random';
  return [{at:random?2*rand(110):60,kind:'storm'},
    {at:random?2*(40+rand(130)):120,kind:'flood'},
    {at:random?2*(50+rand(190)):180,kind:'outage',uav:random?1+rand(count):Math.ceil(count/2)}];
}
function play(value){
  if(value&&options.modelOnly)modelView(false);
  playing=value;last=performance.now();
  if(!value&&fraction){fraction=0;draw();}
  $('play').setAttribute('aria-label',playing?'暂停':k===300?'重播':'播放');
  icon($('play').firstElementChild,playing?'pause':'play');
}
function jump(t){
  k=Math.min(300,Math.max(0,Math.round(t/2)));fraction=0;play(false);update();
  if(panel==='events')$('when').value=String(Math.min(598,2*k));
}
function open(name){
  if(name!=='inspect'){focus=null;following=false;}
  panel=name;$('summary').hidden=!!panel;$('drawer').hidden=!panel;
  if(name){
    if(options.modelOnly)modelView(false);
    $('drawer').scrollTop=0;
    text('drawerTitle',panelTitles[name]);
    for(const id of Object.keys(panelTitles))$(id).hidden=id!==panel;
    if(['settings','other','events'].includes(name)){play(false);fraction=0;}
    if(name==='settings')settings();
    if(name==='events')$('when').value=String(Math.min(598,2*k));
  }
  update();
}
const photos=Swarm.Imagery;
photos.credit($('sceneCredit'));
function imageryChanged(g){
  if(!g||g!==c?.city?.geo)return;
  photos.control($('scenePhoto'),$('sceneCredit'),g.context?g:null);
  draw();
}
$('scenePhoto').onclick=()=>{
  const g=c.city.geo;
  photos.enable(g,!photos.state(g).active,()=>imageryChanged(g));
};
function modelView(v){
  options.modelOnly=v;
  $('modelOnly').setAttribute('aria-pressed',v);
  $('modelOnly').textContent=v?'返回演练':'只看模型';
  $('modelOnly').title=v?'显示人员、无人机和通信指标':'暂停仿真，隐藏演练标记';
  document.body.classList.toggle('modelView',v);
}
$('modelOnly').onclick=()=>{
  if(!options.modelOnly){play(false);open('');}
  modelView(!options.modelOnly);update();
};
function configure(request,mode,keep=false,verify=null){
  const result=M.simulate(request);
  if(verify&&!equal(verify,result.data))throw Error('实验记录与复算不一致，已保留当前任务');
  const info=request.city?.geo;
  if(c?.city?.geo!==info){
    photos.cancel(c?.city?.geo);modelView(false);
  }
  $('modelOnly').hidden=!info?.context;
  photos.control($('scenePhoto'),$('sceneCredit'),info?.context?info:null);
  $('regionNote').hidden=!info;
  text('regionNote',info?(info.layout==='field'?'无可用路网 · 模拟步行路径':info.context?.custom?'本地建筑':info.layout==='osm'?'地形 / OSM 简化地物':'模拟路网')+' · '+Math.min(...info.heights)+'–'+Math.max(...info.heights)+' m':'');
  if(info?.context){
    const note=info.context.capped?' · 达到显示上限':info.buildings.length<10*(info.size/1000)**2?' · 轮廓稀疏':'';
    $('regionNote').append(document.createElement('br'),info.buildings.length+' 个建筑轮廓'+note);
  }
  text('geoDetails',info?('中心 '+info.lonE6/1e6+'° E，'+info.latE6/1e6+'° N。'+(info.context?info.context.roads.length+' 段道路、'+info.buildings.length+' 个建筑轮廓。'+(info.context.custom?'建筑来自本地 GeoJSON。':'')+'楼高含估算，立面为示意。OpenFreeMap · OpenMapTiles · © OpenStreetMap 贡献者。':'历史场景。')):'');
  $('overlay').style.cursor='grab';
  const geo=request.city?.geo;
  text('geoSource',geo?('高程 · Mapzen / USGS / NOAA，采集于 '+geo.stamp+'。'+(geo.layout==='osm'?'初始路网简化自 © OpenStreetMap 贡献者。':geo.layout==='field'?'未得到连通路网，步行路径为模拟。':'自建或模拟路网。')+'人群与事件为模拟。山体阻断回传，遮挡接入时加算 12 dB。'):'当前为模拟地图。');
  text('scenarioName',request.city?.name||'河谷镇震后救援');
  text('altitude',request.city?'112':'68');$('evacStat').hidden=!request.city;
  c=request;sim=result;preset=mode;
  if(!keep){k=0;focus=null;following=false;}
  fraction=0;play(false);
  text('size',c.size_m===500?'500 m':c.size_m/1000+' km');
  text('population',c.users+' 人');text('fleetTotal',D.count(c)+' 架');
  const n=D.count(c);
  if(!keep){
    $('failed').replaceChildren();$('search').replaceChildren();
    for(let i=1;i<=n;i++){
      $('failed').add(new Option(uid(i),String(i)));
      $('search').add(new Option(uid(i)+' 无人机','U'+i));
    }
    for(let i=1;i<=c.users;i++)$('search').add(new Option(pid(i)+' '+labels[sim.kinds[i-1]],'P'+i));
    $('failed').value=String(Math.ceil(n/2));
  }
  makeEvents();
  if(!keep){open('');map.fit();}else update();
}
function reset(){
  const size=c?.city?.geo?.size||1000;
  policy='adaptive';configure({...defaults,...(c?.city?{city:c.city,access_dbm:14}:{}),size_m:size,
    ...(c?.city?.geo?{access_dbm:20,backhaul_dbm:30}:{}),events:plan(size,2026,'sample')},'sample');
}
function settings(){
  $('uavs').value=D.count(c);$('range').disabled=!!c.city?.geo;
  for(const [id,key] of Object.entries({range:'size_m',users:'users',seed:'seed',fixed:'fixed_pct',access:'access_dbm',back:'backhaul_dbm'}))$(id).value=String(c[key]);
  $('preset').value=preset;mix();
}
function mix(){
  const n=Math.min(480,Math.max(0,+$('users').value|0)),fixed=Math.floor(n*+$('fixed').value/100),teams=Math.floor((n-fixed)/5);
  text('split',$('fixed').value+'%');
  text('mix',(+$('uavs').value)+' 架无人机 · 固定 '+fixed+' · 疏散 '+(n-fixed-teams)+' · 救援 '+teams);
}
$('range').onchange=()=>{$('users').value=({500:120,1000:240,2000:480})[$('range').value];mix();};
$('uavs').oninput=$('users').oninput=$('fixed').oninput=mix;
$('config').onsubmit=e=>{
  e.preventDefault();
  const size=+$('range').value, seed=+$('seed').value, mode=$('preset').value;
  const uavs=+$('uavs').value,events=plan(size,seed,mode,uavs);
  if(events.some(e=>e.uav>uavs))return notice('新机群没有原故障机号，请更换事件方案');
  configure({...(c.city?{city:c.city}:{}),size_m:size,uavs,users:+$('users').value,seed,fixed_pct:+$('fixed').value,access_dbm:+$('access').value,backhaul_dbm:+$('back').value,events},mode);
};
$('defaults').onclick=reset;
const eventName=e=>e.kind==='outage'?uid(e.uav)+' 故障':e.kind==='storm'?'局地风雨':cutName();
function cutName(){if(c.city?.geo?.layout==='field')return '路径中断';return !c.city||Swarm.City.bridge(c.city,Swarm.City.closure(c.city))?'桥梁中断':'道路中断';}
for(let t=0;t<=598;t+=2)$('when').add(new Option(clock(t),String(t)));
function makeEvents(){
  const list=$('eventList'),pins=$('pins');list.replaceChildren();pins.replaceChildren();
  $('clear').disabled=c.events.length===0;
  if(!c.events.length)list.append(node('p','尚未安排事件'));
  c.events.map((e,i)=>[e,i]).sort(([a],[b])=>a.at-b.at).forEach(([e,i])=>{
    const title=clock(e.at)+' '+eventName(e);
    const row=node('div',''), go=node('button',title),remove=node('button','×'),mark=node('button','');
    row.className='event';row.dataset.index=i;go.append(node('b',''));remove.className='tiny';
    remove.setAttribute('aria-label','移除 '+title);
    remove.onclick=()=>configure({...c,events:c.events.filter((_,j)=>j!==i)},'custom',true);
    go.onclick=mark.onclick=()=>{jump(e.at);open('');};
    row.append(go,remove);list.append(row);
    mark.append(node('b',''));mark.style.left=(e.at/6)+'%';mark.setAttribute('aria-label',title);mark.title=title;
    mark.firstElementChild.style.background={flood:'#188d87',storm:'#548ccd',outage:'#e17843'}[e.kind];pins.append(mark);
  });
}
function inject(kind,t,uav){
  const e={kind,at:t};if(kind==='outage')e.uav=uav;
  if(c.events.length>=24)return notice('最多 24 个事件，请先移除部分事件');
  if(t>=600)return notice('请先回到结束前的时刻');
  if(c.events.some(item=>equal(item,e)))return notice('同一时刻已安排相同事件');
  configure({...c,events:[...c.events,e]},'custom',true);
  jump(t);open('');notice(clock(t)+' 已加入'+eventName(e));
}
all('[data-kind]').forEach(b=>b.onclick=()=>inject(b.dataset.kind,+$('when').value,+$('failed').value));
$('clear').onclick=()=>configure({...c,events:[]},'custom',true);
function plot(id){
  const el=$(id),W=el.clientWidth,H=el.clientHeight;
  if(!W||!H)return;
  el.width=W*2;el.height=H*2;
  const g=el.getContext('2d'),small=id==='spark',left=small?2:29,top=small?5:8,base=H-(small?3:16);
  const values=sim.data.runs[policy].series.map(r=>r.served/c.users);
  const low=small?Math.max(0,Math.min(...values)-.04):0;
  const X=i=>left+(W-left-4)*i/300,Y=n=>base-(n-low)*(base-top)/(1-low);
  g.scale(2,2);g.lineCap='round';g.lineJoin='round';
  if(!small){
    g.font='11px system-ui';g.fillStyle='#617477';g.textAlign='right';
    for(const v of [0,.5,1]){
      g.fillText(v*100+'',23,Y(v)+4);g.fillStyle='#dce4e2';g.fillRect(left,Y(v),W-left,1);g.fillStyle='#617477';
    }
    g.fillText('00:00',60,H-1);g.fillText('10:00',W-3,H-1);
  }
  for(const p of small?[policy]:['hold','adaptive']){
    const color=p==='hold'?'#d59536':'#128675';
    g.strokeStyle=color;g.lineWidth=small?1.55:1.7;g.beginPath();
    sim.data.runs[p].series.forEach((a,i)=>g.lineTo(X(i),Y(a.served/c.users)));
    g.stroke();
    if(small){
      g.lineTo(X(300),base);g.lineTo(X(0),base);g.closePath();
      const fade=g.createLinearGradient(0,0,0,H);fade.addColorStop(0,color+'45');fade.addColorStop(1,color+'01');
      g.fillStyle=fade;g.fill();
    }
  }
  g.fillStyle='#315c5c88';g.fillRect(X(k),top,1,base-top);
  g.fillStyle='#173f3b';g.beginPath();g.arc(X(k),Y(values[k]),2.6,0,Math.PI*2);g.fill();
}
function compare(){
  plot('chart');
  text('until','截至 '+clock(k*2));
  const n=2*k;
  const rows=[['当前在线',p=>p.row.served+' 人'],['累计覆盖率',p=>percent(p.totals.served_s,n*c.users)],
    ['固定求救覆盖',p=>percent(p.totals.fixed_s,n*sim.fixed)],['最长中断',p=>p.totals.max_gap_s+' s'],
    ['直接切换',p=>p.totals.handoffs+' 次'],['机群总航程',p=>(p.totals.distance_dm/10000).toFixed(2)+' km']];
  $('rows').replaceChildren();
  for(const [name,val] of rows){
    const row=$('rows').insertRow();
    for(const v of [name,val(frame().adaptive),val(frame().hold)])row.insertCell().textContent=v;
  }
}
$('chart').onclick=e=>jump(600*(e.offsetX-29)/($('chart').clientWidth-33));
function pick(key){
  focus=key;following=false;$('search').value=key;
  open('inspect');
}
function inspect(){
  const a=fleet(),f=frame(),user=focus[0]==='P',i=+focus.slice(1)-1;
  const p=user?f.people[i]:a.drones[i],down=f.w.off.includes(i+1);
  text('identity',user?pid(i+1)+' · '+labels[sim.kinds[i]]:uid(i+1)+' · 无人机');
  const values=[['平面坐标',p.join(', ')+' m'],['高度',user?'1.5 m':c.city?'112 m':'68 m']];
  if(c.city?.geo){
    const z=sim.radio.surface.at(...p);
    values.push(['地表高程',z+' m'],['绝对高度',(z+(user?1.5:112))+' m']);
  }
  let v=user?a.via[i]:i+1;
  if(user){
    values.push(['通信状态',v?'已接入':('失联 '+a.gap[i]+' s')],['接入余量',v?a.margins[i].toFixed(1)+' dB':'—']);
    if(sim.kinds[i]===2&&f.waiting?.[i])values.push(['通行状态','等待道路恢复']);
    if(sim.kinds[i]===1)values.push(['疏散状态',f.arrived[i]?'已安置':f.waiting?.[i]?'等待道路恢复':'前往安置点']);
  }else{
    values.push(['通信状态',down?'电台故障':a.parent[i]<0?'回传中断':'联网'],
      ['服务用户',a.via.filter(n=>n===v).length+' 人']);
  }
  values.push(['所处天气',D.wet(p,f.w.fronts,c.size_m)?'风雨区':'晴']);
  const path=[];
  while(v>0){path.push(uid(v));v=a.parent[v-1];}
  const route=path.length&&v===0?path.concat('地面网关').join(' → '):'暂无有效路径';
  $('detail').replaceChildren(...values.map(([name,val])=>{const row=node('div',name);row.className='row';row.append(node('b',val));return row;}),node('p',route));
  $('failure').hidden=user;$('failure').disabled=down||k===300;
  text('follow',following?'取消跟随':'跟随');$('follow').setAttribute('aria-pressed',following);
  return p;
}
$('failure').onclick=()=>inject('outage',k*2,+focus.slice(1));
$('locate').onclick=()=>map.locate(inspect());
$('follow').onclick=()=>{following=!following;update();};
$('find').onclick=()=>{pick($('search').value);map.locate(inspect());};
$('worst').onclick=()=>{
  let gap=0,t=0,who=0;
  sim.frames.forEach(f=>f[policy].gap.forEach((v,i)=>{if(v>gap){gap=v;t=f.t;who=i;}}));
  if(!gap)return notice('当前策略全程无中断');
  jump(t);pick('P'+(who+1));map.locate(inspect());
  notice(pid(who+1)+' 最长中断 '+gap+' 秒 · '+clock(t-gap)+' 至 '+clock(t));
};
for(const [id,name] of Object.entries(switches)){
  const label=node('label',name),input=document.createElement('input');
  label.className='switch';input.type='checkbox';input.checked=options[id];input.id='layer-'+id;
  input.onchange=()=>{options[id]=input.checked;update();};
  label.append(input);$('switches').append(label);
}
function draw(){
  if(sim)map.draw({sim,k,fraction,focus,policy,options});
}
function update(){
  if(!sim){draw();return;}
  const f=frame(),s=fleet().row,w=f.w,t=2*k;
  $('time').value=String(t);$('time').style.setProperty('--progress',(t/6)+'%');
  text('stamp',clock(t));if(c.city)text('evac',s.arrived+' / '+s.waiting);$('step').disabled=k===300;
  text('percent',(100*s.served/c.users).toFixed(1));text('served',s.served+' / '+c.users);
  text('online',s.connected+' / '+fleet().drones.length);text('fixedOnline',sim.fixed?s.fixed+' / '+sim.fixed:'—');
  text('policy',policy==='hold'?'定点悬停':'自适应部署');
  icon($('weatherIcon'),w.fronts.length?'rain':'sun');text('weather',w.fronts.length?'风雨':'晴');
  const live=[w.flood?cutName():'',w.off.length?('电台故障 '+w.off.map(uid).slice(0,3).join(' ')+(w.off.length>3?' 等':'')):''].filter(Boolean);
  $('active').hidden=!live.length;text('active',live.join('　·　'));
  $('legend').hidden=!options.people||!!panel;
  all('[data-policy]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.policy===policy));
  if(!panel)plot('spark');
  if(panel==='events')for(const row of all('.event')){
    const event=c.events[+row.dataset.index],age=t-event.at,active=age>=0&&age<D.DURATION[event.kind];
    row.classList.toggle('live',active);row.querySelector('b').textContent=age<0?'待发生':active?'进行中':'已结束';
  }
  if(panel==='compare')compare();
  const location=focus?inspect():null;
  draw();if(location&&following)map.locate(location);
}
all('[data-open]').forEach(b=>b.onclick=()=>open(panel===b.dataset.open?'':b.dataset.open));
all('[data-policy]').forEach(b=>b.onclick=()=>{policy=b.dataset.policy;update();});
$('collapse').onclick=()=>{const v=$('summary').classList.toggle('compact');$('collapse').setAttribute('aria-expanded',!v);if(!v)plot('spark');};
if(innerWidth<=760)$('collapse').click();
$('close').onclick=()=>open('');
$('orbit').onclick=()=>map.plan(false);$('plan').onclick=()=>map.plan(true);
$('plus').onclick=()=>map.magnify(1.35);$('minus').onclick=()=>map.magnify(1/1.35);
$('fit').onclick=()=>{following=false;map.fit();update();};$('compass').onclick=()=>map.north();
$('play').onclick=()=>{if(k>=300)jump(0);play(!playing);};
$('step').onclick=()=>jump(k*2+2);$('reset').onclick=()=>jump(0);
$('time').oninput=()=>jump(+$('time').value);
document.addEventListener('keydown',e=>{
  if(!sim||$('geoDialog').open)return;
  if(e.key==='Escape')open('');
  if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,input,select,summary')){e.preventDefault();$('play').click();}
});
function tick(now){

  if(playing&&now-rendered>32){
    const elapsed=Math.max(0,now-last);
    last=rendered=now;
    fraction+=Math.min(400,elapsed)*parseInt($('speed').value,10)/2000;
    if(fraction>=1){
      k=Math.min(300,k+Math.floor(fraction));fraction%=1;
      if(k===300){fraction=0;play(false);}
      update();
    }else draw();
  }
  requestAnimationFrame(tick);
}
function equal(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&equal(a[k],b[k]));
}
function download(content,ext,filename){
  const el=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type:ext==='json'?'application/json':'text/csv'}));
  el.href=url;el.download=filename||'SwarmMind-'+c.size_m+'m-'+c.seed+'.'+ext;el.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
$('save').onclick=()=>download(JSON.stringify(sim.data),'json');
$('export').onclick=()=>{
  const keys=Object.keys(fleet().row),rows=[['policy',...keys].join(',')];
  for(const [tag,run] of Object.entries(sim.data.runs))for(const r of run.series)rows.push([tag,...keys.map(key=>r[key])].join(','));
  download(rows.join('\r\n')+'\r\n','csv');
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  try{
    if(f.size>4000000)throw Error('文件超过 4 MB');
    const raw=JSON.parse(await f.text()),full=[M.schema,M.citySchema].includes(raw?.schema);
    if(raw?.schema==='swarmmind.city/1'){
      configure(raw.request,'custom');if($('geoDialog').open)$('geoDialog').close();
      notice('已载入区域并计算两组策略');return;
    }
    if(raw?.schema===D.SCHEMA){
      const prev=D.simulate(raw.request);
      if(!equal(prev.data,raw))throw Error('旧版记录未通过核对');
      configure({...defaults,...raw.request},'custom');notice('已导入旧场景，按三维通信模型重新计算');
    }else{
      configure(full?raw.request:raw,'custom',false,full?raw:null);
      notice(full?'已核对全部 602 帧指标':'已按配置生成任务');
    }
    if($('geoDialog').open)$('geoDialog').close();
  }catch(e){
    const msg=e instanceof SyntaxError?'无法解析 JSON':e.message;
    if($('geoDialog').open)text('geoStatus',msg);else notice(msg);
  }
};
$('verify').hidden=location.protocol==='file:';
$('verify').onclick=async()=>{
  const data=sim.data;$('verify').disabled=true;text('verify','复算中…');
  try{
    const res=await fetch('/api/v1/mission',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data.request)});
    if(!res.ok)throw Error();
    const result=await res.json();
    if(data===sim.data)notice(equal(data,result)?'两种策略共 602 帧指标一致':'复算不一致，请保留 JSON');
  }catch{notice('无法连接本机仿真服务');}
  finally{$('verify').disabled=false;text('verify','后台复算');}
};
text('version','SwarmMind 0.14.0-rc.1 · 应急通信演练');
const atlas=Swarm.Atlas.init((city,opts)=>{
  const {users,uavs,fixed_pct,mode}=opts,size=city.geo.size;
  const actual=mode;
  const events=plan(size,2026,actual,uavs);
  policy='adaptive';configure({...defaults,city,size_m:size,users,uavs,fixed_pct,access_dbm:20,backhaul_dbm:30,events},actual);
  map.plan(false);map.fit();play(true);
},imageryChanged);
$('editCity').onclick=()=>{play(false);open('');atlas.show(c);};
$('importRun').onclick=()=>$('file').click();
window.addEventListener('resize',update);requestAnimationFrame(tick);
})();
