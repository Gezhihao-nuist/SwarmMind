(function(S){
'use strict';
const $=id=>document.getElementById(id),G=S.Geo,{min,max,round,floor,cos,PI}=Math;
const km=m=>m<1000?m+' m':m/1000+' km';
const url=(z,x,y)=>'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+[z,x,y].join('/')+'.png';
async function loadTile(z,x,y,signal){
 const res=await fetch(url(z,x,y),{signal,referrerPolicy:'no-referrer',credentials:'omit'});
 if(!res.ok)throw Error('高程瓦片不可用');
 const blob=await res.blob();
 let img;
 if(typeof createImageBitmap==='function'){
   try{img=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});}catch{/* Image fallback below. */}
 }
 if(!img){
   const objectURL=URL.createObjectURL(blob);
   try{img=new Image();img.src=objectURL;await img.decode();}
   finally{URL.revokeObjectURL(objectURL);}
 }
 if(img.width!==256||img.height!==256)throw Error('高程格式不符');
 const cv=document.createElement('canvas');cv.width=cv.height=256;
 const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);img.close?.();
 return G.decode(ctx.getImageData(0,0,256,256).data);
}
function shading(raw,n,unit){
 const cv=document.createElement('canvas');cv.width=cv.height=n;
 const ctx=cv.getContext('2d'),im=ctx.createImageData(n,n);
 for(let i=0;i<raw.length;i++){
   const x=i%n,y=floor(i/n),z=raw[i],dx=raw[i+(x<n-1?1:0)]-raw[i-(x>0?1:0)],dy=raw[i+(y<n-1?n:0)]-raw[i-(y>0?n:0)];
   const k=max(.46,min(1.3,.98+.49*(dx+dy)/unit)),t=max(0,min(1,z/3200));
   const rgb=z<0?[89,149,164]:[129+t*88,175+t*15,141+t*15];
   for(let j=0;j<3;j++)im.data[i*4+j]=rgb[j]*k;
   im.data[i*4+3]=255;
 }
 ctx.putImageData(im,0,0);return cv;
}
const R=S.Region;
let version,vectorPromises=new Map();
async function endpoint(signal){
 if(!version){
   const res=await fetch('https://tiles.openfreemap.org/planet',{signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('地物服务暂时不可用');
   const m=(await res.json()).tiles[0].match(/^https:\/\/tiles\.openfreemap\.org\/planet\/([a-zA-Z0-9_-]{1,48})\//);
   if(!m)throw Error('地图服务版本无效');
   version=m[1];
 }
 return version;
}
async function vectorTile(key,v,signal){
 const k=key.join('/');
 if(vectorPromises.has(k))return vectorPromises.get(k);
 const res=await fetch('https://tiles.openfreemap.org/planet/'+v+'/'+k+'.pbf',{signal,referrerPolicy:'no-referrer',credentials:'omit'});
 if(!res.ok)throw Error('地物数据不可用');
 const layers=R.read(new Uint8Array(await res.arrayBuffer()));
 if(vectorPromises.size>=48)vectorPromises.delete(vectorPromises.keys().next().value);
 vectorPromises.set(k,layers);return layers;
}
async function features(p,signal){
 const b=R.extent(...p.slice(1)),jobs=b.keys.slice(),tiles=[],v=await endpoint(signal);
 async function worker(){
   while(jobs.length){
     const key=jobs.shift();tiles.push([...key,await vectorTile(key,v,signal)]);
   }
 }
 await Promise.all([worker(),worker(),worker(),worker()]);
 return [tiles.sort((a,b)=>a[2]-b[2]||a[1]-b[1]),v];
}
function init(commit,onPhoto){
 const dialog=$('geoDialog'),cv=$('reliefMap'),ctx=cv.getContext('2d'),back=new Image();
 const input=$('geoInput'),form=$('geoSearch'),results=$('geoResults'),launch=$('geoCreate');
 const names=S.places.concat(S.regionalNames),sizeButtons=$('geoSizes'),samples=$('geoSamples');
 const keyPlaces='乌鲁木齐 喀什 拉萨 西宁 昆明 西安 北京 广州 哈尔滨 上海 武汉 长沙 福州 海口 成都 兰州 呼和浩特 青岛 长春 杭州 银川 台北 贵阳 深圳 南宁 合肥 郑州 石家庄 沈阳 太原 南昌 济南 大连 重庆 南京 香港 澳门 杭州 三亚'.split(' ');
 const cities=keyPlaces.map(k=>[k,names.find(p=>p[0].split('|').includes(k))]).filter(r=>r[1]).map(([k,p])=>[k,p[1],p[2]]);
 $('wordmark').innerHTML=document.querySelector('header .brand').innerHTML;
 let cx=104,cy=33.4,zoom=4,W,H,drag,boxing=false,labels=[],selected=null,side=2000;
 let job=null,preview=null,serial=0,pending=null,loading=false,returning=false,timer,baseAbort;
 const backdrops=new Map(),photos=S.Imagery,originals=new WeakMap();
 let raw=false,activeGeo=null;
 photos.credit($('atlasCredit'));
 function photoControls(){
   const g=preview?.geo;
   $('photoOptions').hidden=!g;
   $('outlineRow').hidden=!g;
   $('loadOrtho').textContent=g&&photos.state(g).local?'移除正射影像':'导入正射影像';
   $('resetOutlines').hidden=!preview||!originals.has(preview);
   photos.control($('atlasPhoto'),$('atlasCredit'),g);
   const image=g&&photos.current(g);
   if(image&&dialog.open)photos.surround(g,draw);
   if(!image)raw=false;
   $('rawPhoto').hidden=!image;
   $('rawPhoto').setAttribute('aria-pressed',raw);
   $('rawPhoto').textContent=raw?'恢复叠加':'对照原图';
 }
 function loadPhoto(g,on){
   const layer=photos.state(g);
   photos.enable(g,on,()=>{
     if(preview&&photos.state(preview.geo)===layer&&dialog.open){photoControls();draw();}
     if(activeGeo&&photos.state(activeGeo)===layer)onPhoto(activeGeo);
   });
 }
 $('atlasPhoto').onclick=()=>{
   const g=preview.geo;loadPhoto(g,!photos.state(g).active);
 };
 $('rawPhoto').onclick=()=>{raw=!raw;photoControls();draw();};
 function replaceBuildings(city){
   photos.share(preview.geo,city.geo);
   preview=city;pending=null;photoControls();info(description(city));draw();
 }
 $('loadOrtho').onclick=()=>{
   const g=preview.geo;
   if(photos.state(g).local){photos.setLocal(g,null);photoControls();info(description(preview));draw();return;}
   info('请同时选择同名 WGS84 正射图和世界文件，例如 area.jpg 和 area.jgw');
   $('orthoFiles').click();
 };
 $('orthoFiles').oncancel=()=>{if(preview)info(description(preview));};
 $('orthoFiles').onchange=async()=>{
   const files=Array.from($('orthoFiles').files),source=preview,id=serial;
   $('orthoFiles').value='';
   if(!files.length||!source||loading)return;
   try{
     const image=await photos.ortho(source.geo,files);
     if(source!==preview||serial!==id||loading)return;
     photos.setLocal(source.geo,image);photoControls();info(description(source));draw();
   }catch(err){
     if(source===preview&&serial===id)info('已保留原图 · '+err.message,true);
   }
 };
 $('loadOutlines').onclick=()=>$('outlineFile').click();
 $('resetOutlines').onclick=()=>replaceBuildings(originals.get(preview));
 $('outlineFile').onchange=async()=>{
   const f=$('outlineFile').files[0],source=preview,id=serial;
   $('outlineFile').value='';
   if(!f||!source||loading)return;
   try{
     if(f.size>20e6)throw Error('GeoJSON 文件超过 20 MB');
     const data=JSON.parse(await f.text());
     if(source!==preview||serial!==id||loading)return;
     const city=R.importBuildings(source,data);
     originals.set(city,originals.get(source)||source);
     replaceBuildings(city);
   }catch(err){
     if(source===preview&&serial===id)info('已保留原建筑 · '+(err instanceof SyntaxError?'GeoJSON 格式错误':err.message),true);
   }
 };
 const info=(text,bad=false)=>{$('geoStatus').textContent=text;$('geoStatus').classList.toggle('bad',bad);};
 const hint=text=>{$('mapHint').textContent=text;};
 const sample=()=>selected?S.regions.find(c=>c.geo.size===side&&c.geo.lonE6===round(selected[1]*1e6)&&c.geo.latE6===round(selected[2]*1e6)):null;
 function buttons(){
   for(const el of sizeButtons.children)el.setAttribute('aria-pressed',Number(el.value)===side);
   for(const el of samples.children)el.setAttribute('aria-pressed',S.regions[el.value]===sample());
   photoControls();
   launch.disabled=!selected||loading||!!input.value.trim();
 }
 function population(){
   const n=+$('personCount').value,p=+$('staticRatio').value,f=floor(n*p/100),rescue=floor((n-f)/5);
   $('share').textContent=p+'%';
   $('populationMix').textContent=n>=1&&n<=480&&Number.isInteger(n)?'固定 '+f+' 人　疏散 '+(n-f-rescue)+' 人　救援 '+rescue+' 人':'请输入 1 至 480 的整数';
 }
 $('personCount').oninput=$('staticRatio').oninput=population;
 function busy(state){
   loading=state;
   for(const el of dialog.querySelectorAll('button,input,select'))el.disabled=state;
   $('geoCancel').hidden=!state;$('geoCancel').disabled=false;
   launch.querySelector('span').textContent=state?'正在生成三维场景…':'自动建模并开始仿真';
   buttons();
 }
 function stop(){
   serial++;job?.abort();job=null;pending=null;clearTimeout(timer);baseAbort?.abort();busy(false);
 }
 function frame(){
   const [x,y]=G.project(cx,cy,zoom),left=x-W/2,top=y-H/2;
   return {left,top,pt:(a,b)=>{const [u,v]=G.project(a,b,zoom);return [u-left,v-top];},
     geo:(x,y)=>G.inverse(left+x,top+y,zoom)};
 }
 function draw(){
   if(!dialog.open)return;
   W=cv.clientWidth;H=cv.clientHeight;if(!W||!H)return;
   const ratio=min(2,devicePixelRatio||1);
   if(cv.width!==round(W*ratio)||cv.height!==round(H*ratio)){cv.width=round(W*ratio);cv.height=round(H*ratio);}
   const {left,top,pt}=frame(),f=2**(zoom-5);
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#85adaa';ctx.fillRect(0,0,W,H);
   if(back.naturalWidth)ctx.drawImage(back,20*256*f-left,9*256*f-top,2816*f,1792*f);
   for(const [key,img] of backdrops){
     const [z,x,y]=key.split('/').map(Number),w=256*2**(zoom-z);
     if(z===level())ctx.drawImage(img,x*w-left,y*w-top,w+.4,w+.4);
   }
   ctx.strokeStyle='#ffffff36';ctx.lineWidth=1;
   const tick=zoom<6?10:zoom<9?2:0;
   if(tick)for(let i=0;i<=150;i+=tick){
     const [x]=pt(i,33),y=pt(100,min(i,70))[1];ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();
   }
   let rect=null;
   if(selected){
     const [,x,y,L]=selected,[s,w,n,e]=G.bounds(x,y,L);
     const [a,b]=pt(w,n),[u,v]=pt(e,s);
     rect=[a,b,u-a,v-b];
     if(u-a>14){
       const g=preview?.geo,image=g&&photos.current(g);
       const margin=image&&!photos.state(g).local&&photos.state(g).margin;
       if(margin){
         // Match the visible WGS84 edge coordinates, independent of camera pan/zoom.
         const [s0,w0,n0,e0]=G.bounds(x,y,L*3);
         const [l,t]=pt(w0,n0),[r,h]=pt(e0,s0);
         ctx.drawImage(margin,l,t,r-l,h-t);
       }
       if(g?.context)ctx.drawImage(raw&&image?image:S.SurfaceMap.texture(g),...rect);
       ctx.fillStyle='#0f344151';ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(...rect);ctx.fill('evenodd');
       ctx.lineWidth=4;ctx.strokeStyle='white';ctx.strokeRect(...rect);ctx.lineWidth=2;ctx.strokeStyle='#007863';ctx.strokeRect(...rect);
       ctx.fillStyle='#004d43';ctx.fillRect((a+u)/2-33,b-23,66,23);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='600 12px sans-serif';ctx.fillText(km(L),(a+u)/2,b-7);ctx.textAlign='left';
     }
   }
   const pts=cities.slice();labels=[];
   if(zoom>5.4){
     const span=1600/2**zoom;
     for(const p of names)if(Math.abs(p[1]-cx)<span&&Math.abs(p[2]-cy)<span&&/^[一-龥]/.test(p[0]))pts.push([p[0].split('|')[0],p[1],p[2]]);
   }
   ctx.lineJoin='round';
   for(const [name,lon,lat] of pts){
     const [x,y]=pt(lon,lat);
     if(x<0||y<12||x>W-24||y>H-18||labels.some(p=>Math.abs(p.x-x)<64&&Math.abs(p.y-y)<24))continue;
     if(rect&&rect[2]>50&&x>rect[0]-32&&x<rect[0]+rect[2]&&y>rect[1]&&y<rect[1]+rect[3])continue;
     labels.push({name,x,y,lon,lat});
     ctx.beginPath();ctx.arc(x,y,3,0,2*PI);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#203f40';ctx.fill();
     ctx.font='600 13px sans-serif';ctx.strokeStyle='#ffffffe6';ctx.lineWidth=3;ctx.strokeText(name,x+7,y+4);ctx.fillText(name,x+7,y+4);
   }
   if(selected){
     const [x,y]=pt(selected[1],selected[2]);
     ctx.beginPath();ctx.arc(x,y,6,0,2*PI);ctx.fillStyle='#e9643b';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
   }
   if(drag&&boxing){
     ctx.setLineDash([7,4]);ctx.strokeStyle='#fff';ctx.strokeRect(drag.x,drag.y,drag.dx,drag.dy);ctx.setLineDash([]);
   }
   const mpp=40075016.7*cos(cy*PI/180)/(256*2**zoom);
   const length=10**floor(Math.log10(136*mpp)),len=length*(length/mpp<45?2:1);
   ctx.font='bold 11px sans-serif';ctx.fillStyle='#183d39';ctx.strokeStyle='#ffffffda';ctx.lineWidth=3;
   ctx.strokeText(km(len),20,H-40);ctx.fillText(km(len),20,H-40);ctx.fillRect(20,H-36,len/mpp,2);
 }
 const level=()=>min(13,max(6,floor(zoom)-1));
 function refresh(){
   draw();clearTimeout(timer);baseAbort?.abort();
   if(!dialog.open||zoom<7||sample()||loading||drag)return;
   timer=setTimeout(async()=>{
     const ctrl=baseAbort=new AbortController(),z=level(),{left,top}=frame(),w=256*2**(zoom-z),keys=[];
     for(let y=floor(top/w);y<=floor((top+H)/w);y++)for(let x=floor(left/w);x<=floor((left+W)/w);x++)keys.push([z,x,y]);
     async function worker(){
       while(keys.length&&!ctrl.signal.aborted){
         const key=keys.shift(),id=key.join('/');if(backdrops.has(id))continue;
         try{
           const data=await loadTile(...key,ctrl.signal);
           if(backdrops.size>=36)backdrops.delete(backdrops.keys().next().value);
           backdrops.set(id,shading(data,256,40075016.7/(256*2**z)));draw();
         }catch{break;}
       }
     }
     const end=setTimeout(()=>ctrl.abort(),15000);
     await Promise.all([worker(),worker()]);clearTimeout(end);
   },650);
 }
 function home(){
   cx=104;cy=33;zoom=max(2.6,min(Math.log2(W/50),Math.log2(H/50)));
   hint('点击地图选择区域，滚轮缩放');refresh();
 }
 function focus(){
   if(!selected)return hint('请先点击地图或搜索地点');
   cx=selected[1];cy=selected[2];
   zoom=min(17,Math.log2(min(W*.75,H*.62)*40075016.7*cos(cy*PI/180)/(256*side)));
   hint('框内为仿真范围，单击可移动中心');refresh();
 }
 function description(city){
   const g=city.geo,m=g.context,status=g.layout==='field'?(m.version==='unavailable'?'地物服务不可用':'缺少连通路网')+'，采用模拟步行路径':m.roads.length+' 段路 · '+g.buildings.length+' 个建筑轮廓';
   const sparse=g.buildings.length<10*(g.size/1000)**2;
   const note=m.capped?' · 达到上限':sparse?' · 轮廓稀疏':'';
   const source=m.custom?'本地建筑':sample()?'离线':'在线';
   const counts=g.layout==='field'?status+' · '+g.buildings.length+' 个建筑轮廓':status;
   return source+' · 高程 '+min(...g.heights)+'–'+max(...g.heights)+' m\n'+counts+note;
 }
 function prepare(){
   if(pending)return pending;
   const i=serial,p=selected.slice(),snap=sample();
   if(snap){preview=snap;photoControls();info(description(snap));draw();return Promise.resolve(snap);}
   const active=job=new AbortController(),ctrl=new AbortController();
   active.signal.addEventListener('abort',()=>ctrl.abort(),{once:true});
   const time=setTimeout(()=>active.abort(),30000),end=setTimeout(()=>ctrl.abort(),21000);
   let draft={lonE6:round(p[1]*1e6),latE6:round(p[2]*1e6),size:p[3]};
   loadPhoto(draft,true);
   active.signal.addEventListener('abort',()=>photos.cancel(draft),{once:true});
   let gotHeight=false;info('正在读取选区高程、道路和建筑…');
   pending=(async()=>{
     const layers=features(p,ctrl.signal).catch(()=>[[],'unavailable']);
     const h=await G.elevations(...p.slice(1),(...key)=>loadTile(...key,active.signal));
     gotHeight=true;if(i===serial)info('高程已就绪，正在匹配地物…');
     const [data,v]=await layers;
     if(active.signal.aborted||i!==serial)throw Error('已取消');
     const city=R.create(p,h,data,v);preview=city;
     photos.share(draft,city.geo);draft=null;photoControls();
     info(description(city),city.geo.layout==='field');draw();return city;
   })().catch(()=>{
     photos.cancel(draft);
     if(i===serial){info(gotHeight?'此选区数据无法建模，请缩小范围或移动中心。':'高程加载失败。请检查网络后重试，或选择离线样例。',true);pending=null;ctrl.abort();}
     return null;
   }).finally(()=>{clearTimeout(time);clearTimeout(end);});
   return pending;
 }
 function choose(name,x,y,L=side){
   if(loading)return;
   results.hidden=true;raw=false;
   if(preview&&preview.geo!==activeGeo)photos.cancel(preview.geo);
   if(!G.within(x,y)){stop();selected=null;preview=null;buttons();draw();$("geoCenter").textContent="请重新选区";$("geoCoords").textContent="";info('请输入东经 72–136°、北纬 3–55° 范围的坐标。',true);return;}
   stop();preview=null;side=L;selected=[Array.from(name).slice(0,22).join(''),round(x*1e6)/1e6,round(y*1e6)/1e6,L];
   input.value='';$('geoCenter').textContent=selected[0];$('geoCoords').textContent=x.toFixed(6)+'° E  /  '+y.toFixed(6)+'° N';
   buttons();focus();prepare();
 }
 function button(label,fn,details){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;
   if(details){const span=document.createElement('span');span.textContent=details;b.append(span);}
   return b;
 }
 for(const size of G.sizes){
   const b=button(km(size),()=>{side=size;if(selected)choose(...selected.slice(0,3),size);else buttons();});b.value=size;sizeButtons.append(b);
 }
 G.presets.forEach((p,i)=>{
   const b=button(p[0].split(' ')[0],()=>choose(...p),km(p[3]));b.value=i;b.title=p[0];samples.append(b);
 });
 function lookup(submit){
   const q=input.value.trim().toLowerCase();results.replaceChildren();results.hidden=!q;
   if(!q)return;
   const nums=q.split(/[\s,，]+/).map(Number);
   if(!/^[,，]|[,，]$/.test(q)&&nums.length===2&&nums.every(Number.isFinite)){
     if(submit)choose('坐标选区',...nums);else results.append(button('使用输入的经纬度',()=>choose('坐标选区',...nums),nums.join(', ')));
     return;
   }
   const list=names.filter(p=>p[0].includes(q)||p[3].toLowerCase().startsWith(q));
   const exact=p=>p[0].split('|').includes(q)||p[3].toLowerCase()===q;
   const seen=new Set();
   for(const [str,x,y] of list.sort((a,b)=>+exact(b)-+exact(a))){
     const key=x.toFixed(4)+','+y.toFixed(4);
     if(seen.has(key))continue;
     seen.add(key);if(seen.size>7)break;
     const name=str.split('|').find(k=>k.includes(q))||str.split('|')[0];
     results.append(button(name,()=>choose(name,x,y),x.toFixed(4)+', '+y.toFixed(4)));
   }
   if(!results.childElementCount)results.textContent='未收录此地名，请在地图点选或输入经度, 纬度';
   else if(submit)results.firstElementChild.click();
 }
 input.oninput=()=>{lookup(false);buttons();};form.onsubmit=e=>{e.preventDefault();lookup(true);};
 dialog.onpointerdown=e=>{if(!form.contains(e.target))results.hidden=true;};
 function box(v){boxing=v;$('geoBox').setAttribute('aria-pressed',v);cv.style.cursor=v?'crosshair':'';}
 $('geoBox').onclick=()=>{box(!boxing);hint(boxing?'拖动框选，长边自动匹配最近的可用尺寸':'单击地图选择区域');};
 cv.onpointerdown=e=>{
   if(loading)return;cv.setPointerCapture(e.pointerId);drag={x:e.offsetX,y:e.offsetY,dx:0,dy:0,...frame()};
 };
 cv.onpointermove=e=>{
   if(!drag||loading)return;
   drag.dx=e.offsetX-drag.x;drag.dy=e.offsetY-drag.y;
   if(!boxing){
     const [x,y]=drag.geo(W/2-drag.dx,H/2-drag.dy);cx=min(136,max(72,x));cy=min(55,max(3,y));
   }
   draw();
 };
 cv.onpointercancel=()=>{drag=null;draw();};
 cv.onpointerup=()=>{
   if(!drag||loading)return;
   const {dx,dy,x,y,geo}=drag;drag=null;
   const length=max(Math.abs(dx),Math.abs(dy));
   if(length<5){
     const hit=labels.find(p=>x>=p.x-6&&x<=p.x+10+p.name.length*13&&Math.abs(y-p.y)<11);
     if(hit)choose(hit.name,hit.lon,hit.lat);else choose('地图选区',...geo(x,y));
   }else if(boxing){
     const [a,b]=geo(x+dx/2,y+dy/2),dist=length*40075016.7*cos(b*PI/180)/(256*2**zoom);
     const size=G.sizes.reduce((k,n)=>Math.abs(n-dist)<Math.abs(k-dist)?n:k);
     box(false);choose('框选区域',a,b,size);
   }else refresh();
 };
 function magnify(delta,x=W/2,y=H/2){
   if(drag||loading)return;
   const p=frame().geo(x,y);zoom=min(17,max(3,zoom+delta));
   const [a,b]=G.project(...p,zoom),[u,v]=G.inverse(a+W/2-x,b+H/2-y,zoom);
   cx=min(136,max(72,u));cy=min(55,max(3,v));refresh();
 }
 cv.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?.5:-.5,e.offsetX,e.offsetY);};
 $('geoHome').onclick=()=>{box(false);home();};$('geoFocus').onclick=focus;$('geoIn').onclick=()=>magnify(1);$('geoOut').onclick=()=>magnify(-1);
 back.onload=draw;back.src='frontend/relief.jpg';
 new ResizeObserver(()=>{if(dialog.open)draw();}).observe(cv);
 $('geoClose').onclick=()=>dialog.close();
 $('geoCancel').onclick=()=>{stop();info('加载已取消，可重新开始。');};
 dialog.oncancel=e=>{if(!returning||loading){e.preventDefault();if(loading)$('geoCancel').click();}};
 dialog.onclose=()=>{
   stop();drag=null;box(false);
   if(preview&&preview.geo!==activeGeo)photos.cancel(preview.geo);
   onPhoto(activeGeo);
 };
 $('regionSetup').onsubmit=async e=>{
   e.preventDefault();if(!selected||loading||!!input.value.trim())return;
   const id=serial;busy(true);
   const opts={users:+$('personCount').value,uavs:+$('fleetCount').value,fixed_pct:+$('staticRatio').value,mode:$('initialEvents').value};
   try{
     const city=preview||await prepare();if(!city||id!==serial)return;
     info('正在计算机群部署和用户接入…');
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     if(id!==serial||!dialog.open)return;
     commit(city,opts);activeGeo=city.geo;dialog.close();
   }catch(err){info('仿真未启动 · '+err.message,true);}
   finally{if(id===serial)busy(false);}
 };
 function show(req){
   raw=false;activeGeo=req?.city?.geo;input.value='';results.hidden=true;returning=!!req;$('geoClose').hidden=!returning;
   if(req){
     $('personCount').value=req.users;$('fleetCount').value=S.Dynamic.count(req);$('staticRatio').value=req.fixed_pct;
   }
   dialog.showModal();population();buttons();draw();
   if(req?.city?.geo?.context){
     const g=req.city.geo;side=g.size;selected=[req.city.name,g.lonE6/1e6,g.latE6/1e6,side];preview=req.city;
     $('geoCenter').textContent=selected[0];$('geoCoords').textContent=selected[1].toFixed(6)+'° E  /  '+selected[2].toFixed(6)+'° N';
     info(description(preview));focus();buttons();
   }else{home();if(!selected)info('从全国地图选区，或直接使用离线示例。');}
 }
 show();return {show};
}
S.Atlas={init,features};
})(globalThis.Swarm);
