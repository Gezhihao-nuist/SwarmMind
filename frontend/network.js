(function(S){
  'use strict';
  const $=id=>document.getElementById(id),put=(id,s)=>$(id).textContent=s;
  const states={served:'有效接入',isolated:'回传中断',outage:'接入未达标'};
  const colors={served:'#effffd',isolated:'#ffbd60',outage:'#ff7d87'};
  const percent=x=>x===null?'—':x.toFixed(1)+'%';
  const labels={access:'接入',backhaul:'回传',none:'无有效业务'};
  const db=x=>x.toFixed(2);
  function options(el,items){
    el.textContent='';
    for(const [value,label] of items){
      const option=document.createElement('option');option.value=value;option.textContent=label;el.append(option);
    }
  }
  function map(canvas,w,h,ratio,world,data,selected){
    const g=canvas.getContext('2d'),{grid,users,routes,request}=data;
    const {config,radio,steps}=request;
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    g.setTransform(ratio,0,0,ratio,0,0);
    g.fillStyle='#0a1722';g.fillRect(0,0,w,h);
    const compact=w<450;
    const wide=w-h>180;
    const side=Math.max(100,Math.min(w-64,h-(wide?77:114))),left=Math.floor((w-side)/2),top=wide?12:Math.floor((h-side-14)/2);
    const unit=side/(100*config.size),dx=side/grid.length;
    function label(s,x,y,color='#a5bdcc',size=11,align='left',bold=false){
      g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';
      g.font=(bold?'bold ':'')+size+'px -apple-system, "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif';
      g.fillText(s,x,y);
    }
    function line(a,b,color,width=1,dash=[]){
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
      g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.stroke();g.setLineDash([]);
    }
    function dot(p,r,c,edge,width=1){
      g.beginPath();g.arc(p.x,p.y,r,0,Math.PI*2);g.fillStyle=c;g.fill();
      g.lineWidth=width;g.strokeStyle=edge;g.stroke();
    }
    label(S.names[config.kind]+(wide?'':'   /   '+(steps*.5).toFixed(1)+' s'),16,19,'#ecf8ff',13,'left',true);
    if(wide){
      label((steps*.5).toFixed(1)+' s',16,40);
      label('北 ↑',w-17,19,'#92bbc9',12,'right');
      if(radio.failed)label(radio.failed+' 离线',w-17,40,'#ffba89',11,'right');
    }else label((radio.failed?radio.failed+' 离线  ·  ':'')+'北 ↑',w-17,19,radio.failed?'#ffba89':'#92bbc9',12,'right');
    function shade(v){
      if(v===null)return '#15222d';
      if(v<0)return v===-1?'#563341':'#805829';
      const t=Math.min(1,v/1000);
      return 'rgb('+Math.round(24+16*t)+','+Math.round(73+124*t)+','+Math.round(106+57*t)+')';
    }
    grid.forEach((row,j)=>row.forEach((v,i)=>{
      g.fillStyle=shade(v);
      g.fillRect(left+i*dx,top+(grid.length-1-j)*dx,dx+.45,dx+.45);
    }));
    for(let i=0;i<=4;i++){
      const v=i*side/4,x=left+v,y=top+side-v;
      line({x,y:top},{x,y:top+side},'#c4eeff38');
      line({x:left,y},{x:left+side,y},'#c4eeff38');
      label(String(i*config.size/4),left-7,y,'#8fa9bd',10,'right');
      label(String(i*config.size/4),x,top+side+11,'#8fa9bd',10,'center');
    }
    label('m',left+side+19,top+side+11,'#8fa9bd',10);
    const points=world.nodes.map(([id,x,y])=>({id,x:left+x*unit,y:top+side-y*unit}));
    const index=new Map(points.map(p=>[p.id,p])),probe=users.find(u=>u.id===selected);
    const path=routes[probe?.via||selected]||[];
    const focus=probe?.status==='served'||!probe?path:[];
    for(const route of Object.values(routes)){
      if(!route)continue;
      const a=index.get(route[0]),b=index.get(route[1]);
      line(a,b,'#092a39aa',3.6);line(a,b,'#8eeafa',1.5);
    }
    for(let i=1;i<focus.length;i++)line(index.get(focus[i-1]),index.get(focus[i]),'#ffdf78',3);
    if(probe?.via)line(index.get(selected),index.get(probe.via),probe.status==='served'?'#ffdf78':'#ffae85',2,[4,3]);
    for(const u of users)dot(index.get(u.id),users.length>180?2.1:3.25,colors[u.status],'#102b39',1);
    const dense=config.drones>20,boxes=[];
    // Reserve marker and label space near gateways and tightly spaced relays.
    function tag(p,color){
      const x=p.x,y=p.y;
      for(const [tx,ty] of [[x,y-19],[x+30,y],[x-30,y],[x,y+19],[x+24,y-16],[x-24,y-16]]){
        if(tx-16<left||tx+16>left+side||ty-8<top||ty+8>top+side)continue;
        if(points.some(v=>v!==p&&v.id[0]!=='P'&&Math.abs(v.x-tx)<26&&Math.abs(v.y-ty)<17))continue;
        if(boxes.some(v=>Math.abs(v.x-tx)<34&&Math.abs(v.y-ty)<16))continue;
        boxes.push({x:tx,y:ty});
        g.fillStyle='#092330ee';g.fillRect(tx-16,ty-7,32,14);
        label(p.id,tx,ty,color,10,'center',true);
        return;
      }
    }
    for(const p of points){
      const {id,x,y}=p;
      if(id[0]==='P')continue;
      const off=radio.failed===id,gw=id==='GW',color=off?'#ff8787':gw?'#ffce65':routes[id]?'#7effe1':'#ffb262';
      const r=dense&&!gw?5:8;
      dot(p,r+1,'#092432',color,1.6);
      if(off){
        line({x:x-4,y:y-4},{x:x+4,y:y+4},color,2);line({x:x-4,y:y+4},{x:x+4,y:y-4},color,2);
      }else{
        g.save();g.translate(x,y);g.rotate(gw?0:Math.PI/4);g.fillStyle=color;
        g.fillRect(-r*.44,-r*.44,r*.88,r*.88);g.restore();
      }
      if(!dense||gw||off||id===selected)tag(p,color);
    }
    if(index.has(selected))dot(index.get(selected),selected[0]==='P'?7:13,'transparent','#ffe086',2);
    const lx=w/2-(compact?128:config.kind==='city'?205:168),y=h-19;
    label('余量',lx,y,'#aec6d5',11);
    const width=compact?60:93;
    for(let i=0;i<width;i++){g.fillStyle=shade(i*1000/width);g.fillRect(lx+53+i,y-4,1.1,8);}
    label('0',lx+37,y);label('10+ dB',lx+width+59,y);
    const tx=lx+width+(compact?110:121);
    g.fillStyle='#d9933f';g.fillRect(tx,y-4,8,8);label('孤岛',tx+13,y);
    g.fillStyle='#d06074';g.fillRect(tx+49,y-4,8,8);label('盲区',tx+62,y);
    if(config.kind==='city'&&!compact){
      g.fillStyle='#405461';g.fillRect(tx+98,y-4,8,8);label('建筑',tx+111,y);
    }
    return points;
  }

  function networkPanel({player,schedule,record,notify,save,json,online}){
    let visible=false,r={...S.radioDefaults},data,key='',points=[],frameWorld,controller=null;
    const inputs=Object.keys(r);
    function sync(){
      const levels=[-105,-95,-85,-75];
      if(r.interference_dbm!==null&&!levels.includes(r.interference_dbm))levels.push(r.interference_dbm);
      options($('interference_dbm'),[['','关闭'],...levels.sort((a,b)=>a-b).map(x=>[x,x+' dBm'])]);
      for(const name of inputs)$(name).value=r[name]??'';
      $('restoreRadio').disabled=!r.failed;
    }
    function resetWorld(world){
      const nodes=world.nodes.slice(1),drones=nodes.slice(0,world.config.drones);
      options($('failed'),[['','无故障'],...drones.map(([id])=>[id,id])]);
      options($('probe'),nodes.map(([id])=>[id,id]));
      $('probe').value=world.config.users?'P001':drones[0][0];
      r.failed='';key='';controller?.abort();sync();
    }
    function compute(){
      const {cursor,mode}=player.history(),next=JSON.stringify([cursor,mode,r]);
      if(key!==next){
        frameWorld=player.scene();
        data=S.radioFrame(frameWorld,mode,cursor,r);key=next;
      }
      return data;
    }
    function detail(){
      const id=$('probe').value,u=data.users.find(t=>t.id===id);
      const path=data.routes[u?u.via:id];
      let link,title;
      if(u){
        title=states[u.status]+'\n'+(u.status==='served'?[...path].reverse().concat(id).join(' → '):
          (u.via?'探测 '+u.via+' → '+id:'无可用发射机'));
        link=u.budget;
      }else if(path){
        title=(path.length-1)+' 跳回传\n'+[...path].reverse().join(' → ');
        link=data.links.find(e=>(e.a===id&&e.b===path[1])||(e.b===id&&e.a===path[1]));
      }else title=id===r.failed?'电台已关闭，运动轨迹保留':'当前无通往 GW 的路径';
      put('route',title);
      const info=link?[(u?'接入段':'上游段')+'  '+db(link.distance_m)+' m'+(link.blocked?' · 穿楼':''),
        '损耗   '+db(link.loss_db)+' dB','接收   '+db(link.rx_dbm)+' dBm','噪声   '+db(link.noise_dbm)+' dBm',
        'SNR    '+db(link.snr_db)+' dB','SINR   '+db(link.sinr_db)+' dB',
        '容量   '+db(link.capacity_mbps)+' Mb/s']:[];
      if(!u)info.push('服务   '+data.users.filter(t=>t.status==='served'&&t.via===id).length+' 人');
      put('linkInfo',info.join('\n'));
    }
    function draw(){
      const {stats:s,reference:ref,links,critical,request}=compute();
      put('coverage',percent(s.coverage_pct));put('accessPct',percent(s.access_pct));
      put('covered',s.total?s.served+' / '+s.total+' 人可达网关':'当前无用户');
      put('accessible',s.total?s.access+' / '+s.total+' 人信号达标':'当前无用户');
      put('onlineCount',s.online+' / '+request.config.drones);put('linkCount',links.length+' 条达标回传链路');
      put('capacity',db(s.sum_mbps)+' Mb/s');put('fair',s.served?'人均 '+db(s.share_mbps)+' Mb/s':'无有效接入');
      const diff=ref.served-s.served;
      put('faultLabel',r.failed?r.failed+' 已断开':'正常');
      $('faultLabel').classList.toggle('off',!!r.failed);
      put('baseline','无故障 '+ref.served+' 人  →  当前 '+s.served+' 人');
      const bars=$('balance').children;
      [s.served,s.isolated,s.outage].forEach((v,i)=>bars[i].style.width=(s.total?100*v/s.total:0)+'%');
      put('distribution','有效 '+s.served+'　孤岛 '+s.isolated+'　盲区 '+s.outage);
      put('rateInfo',(r.failed?'减少 '+diff+' 人 · ':'')+(s.served?'瓶颈在'+labels[s.bottleneck]+'段':'无有效业务'));
      $('cut').disabled=!critical||critical.id===r.failed;
      put('cut',critical?'断开关键中继  '+critical.id:'暂无关键中继');
      put('cutHelp',critical?'无故障图中，断开 '+critical.id+' 还会使 '+critical.lost+' 架无人机失去回传。':'移除任意一架均不会使其他在线机失去回传。');
      detail();
      const box=$('mapBox');
      points=map($('heat'),box.clientWidth,box.clientHeight,Math.min(devicePixelRatio||1,2),frameWorld,data,$('probe').value);
      put('mode','通信分析　·　40 × 40 格');put('zoomVal',request.config.size+' m');
      put('guide','自由空间 + 建筑穿透　·　双频时分　·　余量为有效接入 SINR 减门限');
    }
    function apply(edit){
      const next={...r,...edit};
      try{
        S.checkRadio(next,player.scene().nodes.filter(a=>a[0][0]==='U'));
        player.stop();controller?.abort();r=next;
        record('通信参数',{step:player.history().cursor,radio:{...r}});schedule();
      }catch(e){notify(e.message);}
      sync();
    }
    $('network').onclick=()=>{
      $('networkPane').scrollTop=0;
      visible=true;$('settings').hidden=true;$('radioSettings').hidden=$('networkPane').hidden=false;
      $('network').setAttribute('aria-pressed',true);
      for(const k of ['top','orbit'])$(k).setAttribute('aria-pressed',false);
      $('view').setAttribute('aria-label','通信覆盖与网关路由分析');
      record('通信视图',{step:player.history().cursor,radio:{...r}});schedule();
    };
    function hide(){
      visible=false;$('settings').hidden=false;$('radioSettings').hidden=$('networkPane').hidden=true;
      $('network').setAttribute('aria-pressed',false);controller?.abort();
      $('view').setAttribute('aria-label','三维场景，方向键旋转，按 0 复位');
      put('guide','每步 0.5 s　·　点选无人机查看速度与邻机　·　点击「通信」查看覆盖图');
    }
    for(const id of inputs){
      const el=$(id);
      el.onchange=()=>apply({[id]:id==='failed'?el.value:el.value===''?(id==='interference_dbm'?null:NaN):Number(el.value)});
      if(el.type==='number')el.onkeydown=e=>{if(e.key==='Enter')el.blur();};
    }
    $('heat').onclick=e=>{
      const dist=p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY);
      const nearest=points.filter(p=>p.id!=='GW'&&dist(p)<(p.id[0]==='P'?9:13)).sort((a,b)=>dist(a)-dist(b))[0];
      if(nearest){$('probe').value=nearest.id;schedule();}
    };
    $('probe').onchange=schedule;
    $('cut').onclick=()=>{if(compute().critical)apply({failed:data.critical.id});};
    $('restoreRadio').onclick=()=>apply({failed:''});
    $('resetRadio').onclick=()=>apply(S.radioDefaults);
    const prefix=()=>[data.request.config.kind,data.request.config.seed,data.request.mode,data.request.steps,r.failed||'base','radio'].join('-');
    $('radioJson').onclick=()=>{
      compute();json(data,prefix());record('导出通信快照',data.request);
    };
    $('radioCsv').onclick=()=>{
      const {stats,users,routes,request}=compute();
      const rows=['step,time_s,failed,id,status,via,path_user_to_gw,distance_m,loss_db,rx_dbm,noise_dbm,snr_db,sinr_db,capacity_mbps,allocated_mbps'];
      for(const u of users){
        const b=u.budget,ok=u.status==='served';
        rows.push([request.steps,request.steps*.5,r.failed,u.id,u.status,u.via,ok?[u.id,...routes[u.via]].join('>'):'',
          b?.distance_m,b?.loss_db,b?.rx_dbm,b?.noise_dbm,b?.snr_db,b?.sinr_db,b?.capacity_mbps,ok?stats.share_mbps:0].join(','));
      }
      save(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}),prefix()+'.csv');
      record('导出用户接入表',request);
    };
    $('radioCheck').hidden=!online;
    $('radioCheck').onclick=async()=>{
      player.stop();
      const local=compute(),ctl=new AbortController(),btn=$('radioCheck');
      controller=ctl;btn.disabled=true;btn.textContent='复算中…';
      const timer=setTimeout(()=>ctl.abort(),90000);
      try{
        const resp=await fetch('/api/v1/radio',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(local.request),signal:ctl.signal});
        if(!resp.ok)throw Error();
        const other=await resp.json();
        if(!ctl.signal.aborted){
          const msg='第 '+local.request.steps+' 步通信与 Python '+(S.sameRadio(local,other)?'一致':'不一致');
          notify(msg);record(msg,local.request);
        }
      }catch{notify(ctl.signal.aborted?'通信复算已取消或超时':'通信复算失败，请检查服务');}
      finally{clearTimeout(timer);controller=null;btn.disabled=false;btn.textContent='核对通信快照';}
    };
    function shot(){
      const c=document.createElement('canvas');compute();
      map(c,780,800,2,frameWorld,data,$('probe').value);
      const name=prefix();c.toBlob(b=>b?save(b,name+'.png'):notify('截图失败'));
      record('导出通信图',data.request);
    }
    new ResizeObserver(()=>{if(visible)schedule();}).observe($('mapBox'));
    function restore(radio){
      r={...radio};sync();
      $('timeline').value=player.history().frames.length-1;$('timeline').oninput();
      $('network').click();
    }
    return {params:()=>({...r}),active:()=>visible,resetWorld,draw,hide,shot,restore};
  }
  Object.assign(S,{networkPanel,radioMap:map});
})(globalThis.Swarm);
