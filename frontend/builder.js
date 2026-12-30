// All edits are transactions on immutable request snapshots. Simulation reads the committed snapshot only.
(function(S){
'use strict';
const C=S.City,P=S.Planning,F=S.Streets,$=id=>document.getElementById(id);
const clamp=(n,hi)=>Math.max(0,Math.min(n,hi)), floor=Math.floor;
const tools=[
 ['view','浏览','view','拖动旋转 · 右键平移 · 滚轮缩放'],
 ['road','道路','road','沿网格拖动铺路，跨河自动架桥'],
 ['r','低层住宅','r0'],['t','高层住宅','t1'],['b','商务区','b0'],['i','工业区','i0'],['p','公园','p2'],
 ['h','医院','h0'],['s','安置点','s0','在路边放置营地，疏散人员会寻找最近的可达入口'],
 ['gateway','网关','gateway','点击路口迁移地面网关，改变无人机回传路径'],
 ['d','受损区','d0'],['cut','断路点','cut','选择已建道路，指定道路中断事件的位置'],
 ['bulldoze','拆除','bulldoze','点击道路拆路，拖过街区拆除建筑']
];
function nearest([x,y]){
  const a=clamp(Math.round(x/100),10),b=clamp(Math.round(y/100),10);
  const dx=Math.abs(x-100*a),dy=Math.abs(y-100*b);
  return {node:b*11+a,i:clamp(floor(y/100),9)*10+clamp(floor(x/100),9),
    edge:dy<=dx?b*10+clamp(floor(x/100),9):110+clamp(floor(y/100),9)*11+a,
    dist:Math.min(dx,dy),inside:x>=-8&&y>=-8&&x<=1008&&y<=1008};
}
function selection(city,tool,start,end){
  if(!end||tool==='view')return null;
  const a=nearest(start||end),b=nearest(end);
  if(!a.inside||!b.inside)return null;
  if(tool==='gateway')return {node:b.node};
  if(tool==='cut')return {roads:[b.edge]};
  const removeRoad=tool==='bulldoze'&&a.dist<15&&city.roads.includes(a.edge);
  if(tool==='road'||removeRoad){
    if(a.node===b.node)return {roads:[removeRoad?a.edge:b.edge]};
    const roads=[];
    let [x,y]=C.xy(a.node,1);const [u,v]=C.xy(b.node,1);
    function across(){while(x!==u){const sign=Math.sign(u-x);roads.push(y*10+Math.min(x,x+sign));x+=sign;}}
    function along(){while(y!==v){const sign=Math.sign(v-y);roads.push(110+11*Math.min(y,y+sign)+x);y+=sign;}}
    if(Math.abs(x-u)>=Math.abs(y-v)){across();along();}else{along();across();}
    return {roads};
  }
  const cells=[];
  const [x,y]=C.cell(a.i),[u,v]=C.cell(b.i);
  for(let j=Math.min(y,v);j<=Math.max(y,v);j+=100)for(let i=Math.min(x,u);i<=Math.max(x,u);i+=100){
    const n=floor(j/100)*10+floor(i/100);
    if(!C.water(city,n))cells.push(n);
  }
  return {cells};
}
function stamp(city,tool,sel){
  if(!sel)return city;
  if(sel.node!==undefined)return {...city,gateway:sel.node};
  if(tool==='cut'){
    if(!city.roads.includes(sel.roads[0]))throw Error('请点击一段已建道路');
    return {...city,closure:sel.roads[0]};
  }
  if(sel.roads){
    const updated=new Set(city.roads);
    for(const id of sel.roads)if(tool==='road')updated.add(id);else updated.delete(id);
    return {...city,roads:[...updated].sort((a,b)=>a-b),closure:updated.has(city.closure)?city.closure:null};
  }
  if(!sel.cells.length)throw Error('河道用地只能铺设桥梁');
  const zones=Array.from(city.zones);
  for(const i of sel.cells)zones[i]=tool==='bulldoze'?'.':tool;
  return {...city,zones:zones.join('')};
}
function polygon(g,point,x,y,w,h,fill,outline){
  g.beginPath();
  for(const [u,v] of [[x-w,y-h],[x+w,y-h],[x+w,y+h],[x-w,y+h]])g.lineTo(...point([u,v,1]));
  g.closePath();g.fillStyle=fill;g.fill();
  if(outline){g.strokeStyle=outline;g.lineWidth=1.7;g.stroke();}
}
function line(g,point,id,color,width){
  const [a,b]=C.edge(id);
  g.beginPath();g.moveTo(...point(C.xy(a)));g.lineTo(...point(C.xy(b)));g.lineWidth=width;g.strokeStyle=color;g.stroke();
}
const colors={r:'#df8960',t:'#d6c5a5',b:'#6188a1',i:'#8b9894',p:'#719b5e',s:'#fff0d1',h:'#e9f0ef',d:'#ad8663'};
function fallback(g,cam,c){
  const {s,point,W,H}=cam;
  g.fillStyle=c.terrain==='harbor'?'#62b4bb':'#8ea977';g.fillRect(0,0,W,H);
  polygon(g,point,500,500,546,546,'#b0c991');
  if(c.terrain==='valley')polygon(g,point,450,500,36,3000,'#57b0bb');
  if(c.streets)return S.Frontage.plan(g,cam,c);
  for(const id of c.roads)line(g,point,id,'#647679',Math.max(1,12*s));
  Array.from(c.zones).forEach((k,i)=>{
    if(k==='.')return;
    const [x,y]=C.cell(i);
    polygon(g,point,x,y,41,41,colors[k]);
    if(k==='h'||k==='s'){
      polygon(g,point,x,y,18,5,'#dc574b');polygon(g,point,x,y,5,18,'#dc574b');
    }else if(k!=='p')for(const dx of [-18,18])for(const dy of [-18,18])
      polygon(g,point,x+dx,y+dy,13,11,'#ffffff80');
  });
  const [x,y]=C.xy(c.gateway);polygon(g,point,x,y,12,12,'#12695a','#fff');
}
function init({initial,draw,fit,notice,icon,save,launch,resize,valid}){
  let req=initial,tool='view',start=null,sel=null,active=false;
  const past=[],future=[],buttons={},storeKey='swarmmind.city.v1';
  let plots=[],flow,risk=null,night=false,seconds=0,cars=[],last=0,rate=1,queue=[],due=0,sequence=false;
  const opt={mode:'straight',width:1};
  const editor={inspect,tick,get cars(){return cars;},get night(){return night;},get seconds(){return seconds;},get city(){return req.city;},get size(){return req.size_m;},get tool(){return tool;},get active(){return active;},
    get request(){return req;},overlay,enter,leave,importDraft,start:p=>{start=p;move(p);},move,finish,cancelStroke};
  function cancelStroke(){sel=start=null;$('readout').textContent='';}
  function move(p){
    if(req.city.streets){
      sel=P.select(req.city,tool,start,p,opt,plots);
      $('readout').textContent=!sel?'':sel.rows?Math.round(sel.rows.reduce((n,r)=>n+P.size(r),0)*req.size_m/1000)+' m':
       sel.selected?sel.selected.length+' 块':sel.id>=0?'路段 '+(sel.id+1):sel.node!==undefined?'站位 '+sel.node:'';
      return;
    }
    sel=selection(req.city,tool,start,p);
    $('readout').textContent=!sel?'':sel.roads?sel.roads.length*req.size_m/10+' m':sel.cells?sel.cells.length+' 块':'路口 '+sel.node;
  }
  function finish(p){
    move(p);const brush=sel;cancelStroke();
    try{
      if(!brush)return;
      const city=(req.city.streets?P.stamp:stamp)(req.city,tool,brush);
      if(tool==='cut'&&city.streets)$('risk').setAttribute('aria-pressed','true');
      commit({...req,city});
      if(tool==='cut')diagnose();
    }catch(e){notice(e.message);}
  }
  function choose(name){
    cancelStroke();tool=name;
    for(const [k,b] of Object.entries(buttons))b.setAttribute('aria-pressed',k===tool);
    const [,label,,help]=tools.find(t=>t[0]===tool);
    $('instruction').textContent=help||label+' · 单击放置或拖动批量建造';
    $('overlay').style.cursor=tool==='view'?'grab':'crosshair';
    if(req.city.streets){
      if(tool==='road')$('instruction').textContent=opt.mode==='circle'?'从圆心向外拖动 · 松开生成环路':'拖动铺路 · 靠近现有道路自动连接';
      if(tool==='view')$('instruction').textContent='拖动旋转 · 右键平移 · 点击街区查看疏散距离';
      if(tool==='gateway')$('instruction').textContent='点击白色站位迁移地面网关';
      if('rtbipshd'.includes(tool))$('instruction').textContent=label+' · 点击亮框建造，拖动可批量划区';
      if(tool==='bulldoze')$('instruction').textContent='点击拆除路段 · 从地块起笔拖动可批量清理建筑';
    }
    $('streetBar').hidden=tool!=='road'||!req.city.streets;
    if(active)draw();
  }
  function refresh(){
    const c=req.city,g=C.graph(c);
    $('cityName').textContent=c.name;
    const geo=c.geo;
    $('geoInfo').hidden=!geo;
    if(geo){
      const t=S.Terrain.view(geo);
      const line=geo.layout==='osm'?'OSM 路网':geo.layout==='model'?'模拟路网':'自建路网';
      $('geoInfo').textContent='高程 '+t.low+' – '+t.high+' m · '+line+'\n'+geo.buildings.length+' 栋简模 · 人群与安置点模拟\nMapzen · © OpenStreetMap 贡献者';
      $('geoInfo').title='中心 '+geo.lonE6/1e6+', '+geo.latE6/1e6+' · Mapzen / USGS / NOAA · © OpenStreetMap 贡献者 · '+geo.buildings.filter(r=>r[5]).length+' 栋带高度标签，其他楼高估算';
    }
    $('cityLife').hidden=!c.streets;
    $('streetBar').hidden=tool!=='road'||!c.streets;
    if(c.streets){
      plots=P.parcels(c);
      if(flow?.streets!==c.streets){
        flow=S.Boulevard.traffic(c,g);flow.streets=c.streets;cars=flow(0);
      }
      $('roadStat').textContent=(c.streets.reduce((n,r)=>n+P.size(r),0)*req.size_m/1e6).toFixed(1)+' km';
      $('zoneStat').textContent=c.lots.length+' / '+plots.length;
    }else{
      flow=null;cars=[];risk=null;
      $('roadStat').textContent=(c.roads.length*req.size_m/10000).toFixed(1)+' km';
      $('zoneStat').textContent=Array.from(c.zones).filter(k=>k!=='.').length+' / '+(c.terrain==='valley'?90:100);
    }
    diagnose();
    $('shelterStat').textContent=g.shelters.length+' 处';
    $('cityScale').textContent=(req.size_m===500?'500 m':req.size_m/1000+' km')+' · '+req.users+' 人 · '+S.Dynamic.GRID[req.size_m]**2+' 架';
    const warning=c.streets&&!c.streets.length?'选择道路工具，拖动铺设第一条街道':c.streets&&!c.lots.length?'可点击沿街发展，也可手动选择住宅和安置点':C.problem(g)||(g.disconnected?g.disconnected+' 个街区有住户无法沿路到达安置点':g.inactive?g.inactive+' 个未临路街区暂不参与仿真':'');
    $('cityAlert').textContent=warning;$('cityAlert').hidden=!warning;
    $('undo').disabled=!past.length;$('redo').disabled=!future.length;
    $('launch').title=C.problem(g)||'从 00:00 运行当前城市';
    draw();
  }
  function inspect(p){
    const c=req.city;
    if(!c.streets||tool!=='view')return;
    const i=c.lots.findIndex(q=>F.dist(p,q)<23**2);
    if(i===-1)return;
    const g=risk?.g||C.graph(c),id=g.access[i],kind=c.lots[i][3];
    const d=id===-1||risk?.id===id?Infinity:Math.min(...g.links[id].map(n=>g.route().costs.get(n)??Infinity));
    notice(tools.find(t=>t[0]===kind)[1]+' · '+(Number.isFinite(d)?'最近路口到安置点 '+Math.round(d*req.size_m/100000)+' m':'当前无可用疏散路径'));
  }
  function diagnose(){
    const c=req.city;
    risk=null;
    if(c.streets&&$('risk').getAttribute('aria-pressed')==='true'){
      const id=C.closure(c),g=C.graph(c,id);
      risk={id,g};
      const blocked=c.lots.filter((p,i)=>{
        const e=g.access[i];
        return !['s','p'].includes(p[3])&&(e===-1||e===id||!g.route().next.has(g.links[e][0]));
      }).length;
      $('riskNote').textContent=id===null?'请先铺设道路':'封闭路段 '+(id+1)+' 后 · '+blocked+' 个需求地块不可达';
    }
    $('riskNote').hidden=!risk;
  }
  function stopGrowing(){
    queue=[];sequence=false;
    $('grow').textContent='沿街发展';$('grow').setAttribute('aria-pressed','false');
  }
  function grow(){
    if(queue.length){stopGrowing();return;}
    const c=req.city;
    const order=plots.filter(p=>!p[3]).sort((a,b)=>F.dist(a,[500,500])-F.dist(b,[500,500]));
    if(!order.length)return notice('没有可建空地，请铺设新路，或新建城市时选择「保留路网」');
    const hasCamp=c.lots.some(p=>p[3]==='s');
    const hasHomes=c.lots.some(p=>'rtbihd'.includes(p[3]));
    queue=order.slice(0,700-c.lots.length).map(([x,y,a],i)=>{
      const d=Math.hypot(x-500,y-500),u=(x*17+y*53)%100;
      const k=i===0&&!hasHomes?'r':!hasCamp&&i===(hasHomes?0:1)?'s':u<11?'p':u<14?'h':
        d<165?'b':d<315?'t':y>735&&u>48?'i':'r';
      return [x,y,a,k];
    });
    if(!queue.length)return notice('已达到地块上限');
    due=0;rate=rate||1;speedLabel();
    $('grow').setAttribute('aria-pressed','true');
  }
  function tick(now){
    if(!active||!flow||document.hidden||now-last<60)return;
    const dt=Math.min(.15,(now-last)/1000)*rate;last=now;
    if(!rate||document.querySelector('dialog[open]')||!req.city.streets.length)return;
    seconds+=dt;cars=flow(dt);
    if(queue.length&&seconds>=due&&!start){
      sel=null;
      const lots=req.city.lots.concat(queue.splice(0,3));
      const next={...req,city:{...req.city,lots}};
      valid(next);
      if(!sequence){past.push(req);if(past.length>100)past.shift();future.length=0;sequence=true;}
      req=next;due=seconds+.46;
      refresh();persist();
      $('grow').textContent='停止 · '+queue.length;
      if(!queue.length)stopGrowing();
    }else draw();
  }
  function speedLabel(){
    $('flow').textContent=rate===0?'继续':rate===1?'1×':rate+'×';
    $('flow').setAttribute('aria-label',rate?'城市速度 '+rate+' 倍，点击切换':'继续城市发展');
  }
  $('flow').onclick=()=>{rate=rate===1?3:rate===3?0:1;speedLabel();};
  $('risk').onclick=()=>{$('risk').setAttribute('aria-pressed',!risk);diagnose();draw();};
  $('grow').onclick=grow;
  $('lighting').onclick=()=>{night=!night;$('lighting').setAttribute('aria-pressed',night);$('lighting').textContent=night?'日景':'夜景';document.body.classList.toggle('evening',night);draw();};
  for(const b of $('streetBar').querySelectorAll('button'))b.onclick=()=>{
    const which=b.dataset.mode?'mode':'width';
    opt[which]=which==='mode'?b.dataset.mode:+b.dataset.width;
    for(const x of $('streetBar').querySelectorAll('[data-'+which+']'))x.setAttribute('aria-pressed',x===b);
    choose('road');
  };
  function persist(){
    try{localStorage.setItem(storeKey+'.streets',JSON.stringify(req));}
    catch{notice('此浏览器不能自动暂存，请用“保存城市”下载文件');}
  }
  function commit(next,reset=false){
    valid(next);stopGrowing();
    if(JSON.stringify(req)===JSON.stringify(next))return;
    past.push(req);if(past.length>100)past.shift();future.length=0;req=next;
    refresh();if(reset)fit();persist();
  }
  function history(from,to){
    if(from.length){stopGrowing();cancelStroke();to.push(req);req=from.pop();refresh();persist();}
  }
  function enter(data){
    if(data?.city){
      if(JSON.stringify(req)!==JSON.stringify(data)){past.push(req);future.length=0;req=data;persist();}
    }else if(data)notice('旧版实验按原口径保留，已返回上次建造草图');
    active=true;document.body.classList.add('building');choose('view');refresh();
  }
  function leave(){stopGrowing();active=false;cancelStroke();document.body.classList.remove('building');}
  function importDraft(data){
    valid(data);
    if(!active)enter();
    commit(data,true);choose('view');notice('已载入城市草图');
  }
  function overlay(g,cam,badge){
    const {point,s}=cam,c=req.city;
    if(c.streets)return S.Frontage.layer(g,cam,c,tool,sel,plots,badge,risk);
    g.save();g.lineCap='round';
    if(tool!=='view'){
      g.setLineDash([3,4]);
      for(let i=0;i<=10;i++)for(const vert of [false,true]){
        g.beginPath();g.moveTo(...point(vert?[100*i,0]:[0,100*i]));g.lineTo(...point(vert?[100*i,1000]:[1000,100*i]));
        g.strokeStyle='#ffffffb0';g.lineWidth=1;g.stroke();
      }
      g.setLineDash([]);
      if(tool==='road'||tool==='gateway')for(let n=0;n<121;n++){
        const [x,y]=point(C.xy(n));g.beginPath();g.arc(x,y,2.2,0,Math.PI*2);g.fillStyle='#fff';g.fill();
      }
    }
    if(tool==='cut'&&c.roads.length)line(g,point,C.closure(c),'#f4813c',6);
    if(sel){
      const color=tool==='bulldoze'||tool==='cut'?'#ed6744':'#00a17c';
      if(sel.roads)for(const e of sel.roads){
        line(g,point,e,'#ffffffcb',Math.max(8,s*19));line(g,point,e,color,Math.max(4,s*13));
      }
      if(sel.cells)for(const i of sel.cells)polygon(g,point,...C.cell(i),44,44,color+'73','#fff');
      if(sel.node!==undefined)polygon(g,point,...C.xy(sel.node),15,15,color,'#fff');
    }
    if(tool==='cut'&&c.roads.length&&!req.events.some(e=>e.kind==='flood'))$('instruction').textContent='选定位置后，请在仿真中添加道路中断事件';
    if(tool==='gateway')badge(...point([...C.xy(c.gateway),128]),'地面网关');
    if(tool==='s')for(const n of C.graph(c).shelters)badge(...point([...C.xy(n),12]),'入口');
    g.restore();
  }
  function addTools(){
    for(const [key,label,img] of tools){
      if(['road','r','h','d','bulldoze'].includes(key))$('palette').append(document.createElement('span'));
      const b=document.createElement('button');buttons[key]=b;b.dataset.brush=key;
      b.title=label;b.setAttribute('aria-label',label);
      if(['view','cut','bulldoze'].includes(key)){
        const i=document.createElement('i');icon(i,key);b.append(i);
      }else{
        const pic=new Image();pic.alt='';pic.draggable=false;pic.src='frontend/tile-'+img+'.png';b.append(pic);
      }
      b.append(label);b.onclick=()=>choose(key);$('palette').append(b);
    }
  }
  function replace(c){
    if($('starting').value==='land')c={...P.template('blank'),terrain:c.terrain};
    if($('starting').value==='roads')c={...c,lots:[]};
    $('starting').value='full';
    $('risk').setAttribute('aria-pressed','false');
    stopGrowing();
    const base=req.city.geo?resize(req,1000):req;
    $('atlas').close();commit({...base,city:c},true);diagnose();choose(c.streets.length?'view':'road');
  }
  function cards(){
    for(const [kind,label,caption] of [['harbor','晴湾新城','滨海商务区'],['valley','双桥河谷','跨河疏散'],['plain','林间小镇','分散居住'],['blank','空白用地','从第一条路开始']]){
      const b=document.createElement('button'),cv=document.createElement('canvas'),c=P.template(kind);
      cv.width=540;cv.height=280;
      const g=cv.getContext('2d');
      fallback(g,{W:540,H:280,s:.315,point:([x,y])=>[268+(x-500)*.364+(y-500)*.143,136+(y-500)*.234-(x-500)*.083]},c);
      const strong=document.createElement('b'),small=document.createElement('small');
      strong.textContent=label;small.textContent=caption;
      b.append(cv,strong,small);b.onclick=()=>replace(c);b.dataset.city=kind;$('templates').append(b);
    }
  }
  $('undo').onclick=()=>history(past,future);$('redo').onclick=()=>history(future,past);
  $('cities').onclick=$('changeCity').onclick=()=>{$('starting').value='full';$('atlas').showModal();};
  $('atlasClose').onclick=()=>$('atlas').close();
  $('roll').onclick=()=>replace(P.template('random',1+Math.floor(Math.random()*999999)));
  $('importCity').onclick=()=>{$('atlas').close();$('file').click();};
  $('saveCity').onclick=()=>save(req);
  $('buildConfig').onclick=()=>{
    $('newSize').disabled=!!req.city.geo;$('newName').value=req.city.name;$('newSize').value=req.size_m;
    $('newUsers').value=req.users;$('newFixed').value=req.fixed_pct;$('citySettings').showModal();
  };
  $('configClose').onclick=()=>$('citySettings').close();
  $('cityForm').onsubmit=e=>{
    e.preventDefault();
    const name=$('newName').value.trim();if(!name){$('newName').focus();return;}
    const next=resize(req,+$('newSize').value);
    commit({...next,users:+$('newUsers').value,fixed_pct:+$('newFixed').value,city:{...req.city,name}});
    $('citySettings').close();
  };
  $('launch').onclick=()=>{
    const err=C.problem(C.graph(req.city));if(err)return notice(err);
    launch(req);
  };
  document.addEventListener('keydown',e=>{
    if(!active||document.querySelector('dialog[open]')||e.target.closest('input,select'))return;
    if(e.key==='Escape')choose('view');
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey){
      const key={v:'view',r:'road',b:'bulldoze','1':'r','2':'t','3':'b','4':'s'}[e.key.toLowerCase()];
      if(key)choose(key);
    }
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
      e.preventDefault();(e.shiftKey||e.key.toLowerCase()==='y'?$('redo'):$('undo')).click();
    }
  });
  addTools();cards();
  try{
    const saved=localStorage.getItem(storeKey+'.streets');
    if(saved){const data=JSON.parse(saved);valid(data);req=data;}
  }catch{/* File origins can disable browser storage. JSON export remains available. */}
  return editor;
}
S.Builder={init,selection,stamp,fallback};
})(globalThis.Swarm);
