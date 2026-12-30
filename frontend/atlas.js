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
function init(commit){
 const dialog=$('geoDialog'),cv=$('reliefMap'),ctx=cv.getContext('2d'),back=new Image();
 const places=S.places,packs=S.samples.map(c=>shading(c.geo.heights,Math.sqrt(c.geo.heights.length),c.geo.size/S.Terrain.intervals[c.geo.size]));
 const form=$('geoSearch'),input=$('geoInput'),results=$('geoResults'),mode=$('geoMode'),create=$('geoCreate');
 const cache=new Map(),labelKeys=['乌鲁木齐','喀什','拉萨','西宁','昆明','西安','北京','广州','哈尔滨','上海','武汉','长沙','福州','海口','成都','兰州','呼和浩特','青岛','长春','杭州','银川','台北','贵阳','深圳','南宁','合肥','郑州','石家庄','沈阳','太原','南昌','济南','大连'];
 const capitals=labelKeys.map(k=>[k,places.find(r=>r[0].split('|').includes(k))]).filter(r=>r[1]).map(([k,p])=>[k,p[1],p[2]]);
 let selected=G.presets[0].slice(),center=[104,33.5],zoom=4.25,W,H,drag,boxing=false,request,timer,tiles,online=false;
 const index=()=>G.presets.findIndex(p=>p.slice(1).every((x,i)=>selected[i+1]===x));
 const text=(key,t)=>$(key).textContent=t;
 function tell(msg,bad=false){text('geoStatus',msg);$('geoStatus').classList.toggle('bad',bad);}
 const frame=()=>{
   const [a,b]=G.project(...center,zoom);
   return {screen:(x,y)=>{const [u,v]=G.project(x,y,zoom);return [W/2+u-a,H/2+v-b];},
           geo:(u,v)=>G.inverse(a+u-W/2,b+v-H/2,zoom),left:a-W/2,top:b-H/2};
 };
 function paint(){
   if(!dialog.open)return;
   W=cv.clientWidth;H=cv.clientHeight;if(!W||!H)return;
   const ratio=min(2,devicePixelRatio||1);
   if(cv.width!==round(W*ratio)||cv.height!==round(H*ratio)){cv.width=round(W*ratio);cv.height=round(H*ratio);}
   ctx.setTransform(ratio,0,0,ratio,0,0);
   const {screen,left,top}=frame(),f=2**(zoom-5),idx=index();
   ctx.fillStyle='#92b6b6';ctx.fillRect(0,0,W,H);
   if(back.naturalWidth)ctx.drawImage(back,20*256*f-left,9*256*f-top,2816*f,1792*f);
   let visible=0;
   for(const [key,img] of cache){
     const [z,x,y]=key.split('/').map(Number),width=256*2**(zoom-z),a=x*width-left,b=y*width-top;
     if(z!==level()||a>W||a+width<0||b>H||b+width<0)continue;
     ctx.drawImage(img,a,b,width+.5,width+.5);visible++;
   }
   if(zoom<8){
     ctx.lineWidth=1;ctx.strokeStyle='#f4ffff3d';
     for(let i=0;i<=150;i+=10){
       const [x]=screen(i,33),y=screen(100,min(i,70))[1];
       ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();
     }
   }
   const [,lon,lat,size]=selected,[s,w,n,e]=G.bounds(lon,lat,size);
   const [x,y]=screen(lon,lat),[a,b]=screen(w,n),[u,v]=screen(e,s);
   if(idx>=0&&zoom>9){
     ctx.drawImage(packs[idx],a,b,u-a,v-b);
     const c=S.samples[idx];
     for(const rows of [c.geo.water,c.streets]){
       ctx.strokeStyle=rows===c.geo.water?'#57b2d1':'#f5eedc';ctx.lineWidth=rows===c.geo.water?2:1;
       ctx.beginPath();
       for(const [i,j,k,l] of rows){ctx.moveTo(a+i*(u-a)/1000,b+j*(v-b)/1000);ctx.lineTo(a+k*(u-a)/1000,b+l*(v-b)/1000);}
       ctx.stroke();
     }
   }
   text('geoMapState',idx>=0&&zoom>9?'样本高程':visible?'在线地形瓦片':zoom>7?'低分辨率概览':'全国高程概览');
   const taken=[],labels=[...G.presets.map(p=>[p[0].slice(0,2),p[1],p[2],true]),...capitals];
   if(zoom>6)for(const [name,x,y] of places){
     if(Math.abs(x-center[0])+Math.abs(y-center[1])<1800/2**zoom&&/^[一-龥]/.test(name))labels.push([name.split('|')[0],x,y]);
   }
   ctx.lineJoin='round';
   for(const [name,lon,lat,pack] of labels){
     const [i,j]=screen(lon,lat);
     if(i<-5||j<14||i>W-22||j>H-18||taken.some(([p,q])=>Math.abs(p-i)<(pack?40:63)&&Math.abs(q-j)<24))continue;
     taken.push([i,j]);ctx.beginPath();ctx.arc(i,j,pack?5:2.4,0,2*PI);
     ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle=pack?'#047b6b':'#203b3e';ctx.fill();
     ctx.font=(pack?'bold 14':'500 12')+'px sans-serif';ctx.strokeStyle='#ffffffe3';ctx.lineWidth=3;
     ctx.strokeText(name,i+7,j+4);ctx.fillText(name,i+7,j+4);
   }
   if(u-a>16){
     ctx.fillStyle='#102f3947';ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(a,b,u-a,v-b);ctx.fill('evenodd');
     ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.strokeRect(a,b,u-a,v-b);
     ctx.lineWidth=2;ctx.strokeStyle='#076d62';ctx.strokeRect(a,b,u-a,v-b);
     ctx.fillStyle='#074e48';ctx.fillRect(x-34,b-23,68,23);
     ctx.fillStyle='#fff';ctx.font='600 12px sans-serif';ctx.textAlign='center';ctx.fillText(km(size),x,b-7);ctx.textAlign='left';
   }
   ctx.beginPath();ctx.arc(x,y,9,0,2*PI);ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();
   ctx.fillStyle='#da5d36';ctx.fill();ctx.beginPath();ctx.arc(x,y,3,0,2*PI);ctx.fillStyle='white';ctx.fill();
   if(drag&&boxing){
     ctx.strokeStyle='#fff';ctx.setLineDash([6,4]);ctx.strokeRect(drag.x,drag.y,drag.dx,drag.dy);ctx.setLineDash([]);
   }
   const mpp=40075016.7*cos(center[1]*PI/180)/(256*2**zoom),length=10**floor(Math.log10(150*mpp));
   ctx.font='bold 11px sans-serif';ctx.fillStyle='#193f3a';ctx.strokeStyle='#ffffffd0';ctx.lineWidth=3;
   ctx.strokeText(km(length),18,H-61);ctx.fillText(km(length),18,H-61);ctx.fillRect(18,H-56,length/mpp,2);
 }
 const level=()=>min(13,max(6,floor(zoom)-1));
 function redraw(){
   paint();clearTimeout(timer);tiles?.abort();
   if(!online||!dialog.open||zoom<7||request)return;
   timer=setTimeout(async()=>{
     const controller=tiles=new AbortController(),{left,top}=frame(),z=level(),width=256*2**(zoom-z);
     const jobs=[];
     for(let y=floor(top/width);y<=floor((top+H)/width);y++)
       for(let x=floor(left/width);x<=floor((left+W)/width);x++)jobs.push([z,x,y]);
     const end=setTimeout(()=>controller.abort(),12000);
     async function worker(){
       while(!controller.signal.aborted&&jobs.length){
         const p=jobs.shift(),id=p.join('/');
         if(cache.has(id))continue;
         try{
           const h=await loadTile(...p,controller.signal);
           if(cache.size>=48)cache.delete(cache.keys().next().value);
           cache.set(id,shading(h,256,40075016.7/(256*2**z)));paint();
         }catch{if(!controller.signal.aborted)text('geoMapState','在线瓦片缺失 · 概览');}
       }
     }
     await Promise.all([worker(),worker(),worker()]);clearTimeout(end);
   },450);
 }
 function summary(){
   const [name,x,y,size]=selected,i=index();
   text('geoCenter',name);text('geoCoords',x.toFixed(6)+'° E  /  '+y.toFixed(6)+'° N');
   for(const [id,value] of [['geoSizes',String(size)],['geoSamples',String(i)]])
     for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.value===value));
   const g=S.samples[i]?.geo;
   tell(g?'离线可用 · '+min(...g.heights)+' 至 '+max(...g.heights)+' m'+(mode.value==='osm'?'\n'+S.samples[i].streets.length+' 段道路 · '+g.buildings.length+' 栋简模':''):
       '需联网 · 约 '+(size/S.Terrain.intervals[size]).toFixed(1)+' m 网格，精度取决于数据源');
   create.textContent=(g?'生成场景':'联网生成场景')+'  ·  '+km(size);
 }
 function focus(){
   center=selected.slice(1,3);
   const scale=min(W,H)*.65*40075016.7*cos(center[1]*PI/180)/(256*selected[3]);
   zoom=min(17,Math.log2(scale));redraw();
 }
 function choose(name,x,y,size=selected[3],fly=true){
   if(!G.within(x,y)){results.hidden=true;return tell('请输入东经 72–136°、北纬 3–55° 内的坐标',true);}
   selected=[Array.from(name).slice(0,22).join(''),round(x*1e6)/1e6,round(y*1e6)/1e6,size];
   results.hidden=true;input.value='';summary();if(fly)focus();else redraw();
 }
 function home(){
   center=[104,33.4];zoom=max(3,min(Math.log2(W/49),Math.log2(H/45)));redraw();
 }
 function button(label,fn,hint){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;
   if(hint){const span=document.createElement('span');span.textContent=hint;b.append(span);}
   return b;
 }
 for(const size of G.sizes){
   const b=button(km(size),()=>{selected[3]=size;summary();focus();});b.value=size;$('geoSizes').append(b);
 }
 G.presets.forEach((p,i)=>{
   const b=button(p[0],()=>choose(...p),km(p[3]));b.value=i;$('geoSamples').append(b);
 });
 function lookup(submit){
   const q=input.value.trim().toLowerCase();results.replaceChildren();results.hidden=!q;
   if(!q)return;
   const numbers=q.split(/[\s,，]+/).map(Number);
   if(numbers.length===2&&numbers.every(Number.isFinite)){
     if(submit)choose('坐标选区',...numbers);
     else results.append(button('使用输入坐标',()=>choose('坐标选区',...numbers)));
     return;
   }
   const candidates=places.filter(p=>p[0].includes(q)||p[3].toLowerCase().startsWith(q));
   const exact=p=>p[0].split('|').includes(q)||p[3].toLowerCase()===q;
   const list=[...G.presets.filter(p=>p[0].includes(q)),...candidates.sort((a,b)=>Number(exact(b))-Number(exact(a)))];
   for(const [str,x,y,d] of list.slice(0,6)){
     const name=str.split('|').find(k=>k.includes(q))||str.split('|')[0];
     results.append(button(name,()=>choose(name,x,y,typeof d==='number'?d:selected[3]),x.toFixed(2)+', '+y.toFixed(2)));
   }
   if(!results.childElementCount)results.textContent='未收录该地点，请输入经度, 纬度';
   else if(submit)results.firstElementChild.click();
 }
 input.oninput=()=>lookup(false);form.onsubmit=e=>{e.preventDefault();lookup(true);};
 dialog.onpointerdown=e=>{if(!form.contains(e.target))results.hidden=true;};
 function box(value){boxing=value;$('geoBox').setAttribute('aria-pressed',value);cv.style.cursor=value?'crosshair':'';}
 $('geoBox').onclick=()=>{box(!boxing);if(boxing)tell('拖出矩形，按长边匹配最近的预设边长，松开后可调整。');else summary();};
 cv.onpointerdown=e=>{
   if(request)return;
   cv.setPointerCapture(e.pointerId);drag={x:e.offsetX,y:e.offsetY,dx:0,dy:0,...frame()};
 };
 cv.onpointermove=e=>{
   if(!drag||request)return;
   drag.dx=e.offsetX-drag.x;drag.dy=e.offsetY-drag.y;
   if(!boxing){
     const [x,y]=drag.geo(W/2-drag.dx,H/2-drag.dy);
     center=[min(136,max(72,x)),min(55,max(3,y))];
   }
   redraw();
 };
 cv.onpointercancel=()=>{drag=null;paint();};
 cv.onpointerup=e=>{
   if(!drag)return;
   const {dx,dy,x,y,geo}=drag;drag=null;
   const side=max(Math.abs(dx),Math.abs(dy));
   if(side<5){
     const [a,b]=geo(x,y);
     const p=G.presets.find(p=>{const [i,j]=frame().screen(p[1],p[2]);return Math.hypot(i-x,j-y)<13;});
     if(p)choose(...p);else choose('地图选点',a,b,selected[3],zoom<8);
   }else if(boxing){
     const [a,b]=geo(x+dx/2,y+dy/2),length=side*40075016.7*cos(b*PI/180)/(256*2**zoom);
     const size=G.sizes.reduce((k,n)=>Math.abs(n-length)<Math.abs(k-length)?n:k);
     box(false);choose('框选区域',a,b,size);
   }
   redraw();
 };
 function magnify(delta,x=W/2,y=H/2){
   if(drag||request)return;
   const p=frame().geo(x,y);
   zoom=min(17,max(3,zoom+delta));
   const [a,b]=G.project(...p,zoom),[u,v]=G.inverse(a+W/2-x,b+H/2-y,zoom);
   center=[min(136,max(72,u)),min(55,max(3,v))];redraw();
 }
 cv.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?.65:-.65,e.offsetX,e.offsetY);};
 $('geoHome').onclick=home;$('geoFocus').onclick=focus;$('geoIn').onclick=()=>magnify(1);$('geoOut').onclick=()=>magnify(-1);
 $('geoOnline').onchange=e=>{online=e.target.checked;redraw();};
 mode.onchange=summary;
 back.onload=paint;back.src='frontend/relief.jpg';
 new ResizeObserver(()=>{if(dialog.open)redraw();}).observe(cv);
 function busy(b){
   for(const el of dialog.querySelectorAll('button,input,select'))if(el.id!=='geoClose')el.disabled=b;
 }
 $('openAtlas').onclick=()=>{
   results.hidden=true;input.value='';online=false;$('geoOnline').checked=false;
   dialog.showModal();paint();home();summary();
 };
 $('geoClose').onclick=()=>dialog.close();
 dialog.onclose=()=>{request?.abort();request=null;tiles?.abort();clearTimeout(timer);drag=null;box(false);busy(false);};
 create.onclick=async()=>{
   const controller=request=new AbortController(),signal=controller.signal;
   const [name,x,y,size]=selected,pack=S.samples[index()];
   clearTimeout(timer);tiles?.abort();busy(true);
   let deadline;
   try{
     let city;
     if(pack&&mode.value==='osm')city=JSON.parse(JSON.stringify(pack));
     else{
       tell('正在读取选区高程…');
       deadline=setTimeout(()=>controller.abort(),24000);
       const h=pack?.geo.heights||await G.elevations(x,y,size,(...p)=>loadTile(...p,signal));
       clearTimeout(deadline);
       let data;
       if(mode.value==='osm'){
         if(signal.aborted)return;
         tell('高程已就绪，正在读取道路、建筑与水系…');
         const osm=new AbortController();signal.addEventListener('abort',()=>osm.abort(),{once:true});
         deadline=setTimeout(()=>osm.abort(),26000);
         try{
           const res=await fetch('https://overpass-api.de/api/interpreter?'+new URLSearchParams({data:G.query(x,y,size)}),
               {signal:osm.signal,referrerPolicy:'no-referrer',credentials:'omit'});
           if(res.ok){
             const obj=await res.json();if(!obj.remark&&Array.isArray(obj.elements))data=obj;
           }
         }catch{/* An unavailable street layer never substitutes terrain. */}
       }
       if(signal.aborted)return;
       city=G.create([name,x,y,size],h,data,mode.value,pack?.geo.stamp);
     }
     if(signal.aborted||!dialog.open)return;
     commit(city);dialog.close();
   }catch(e){
     if(dialog.open&&request===controller)tell(signal.aborted?'高程请求超时，已保留原场景。可选离线样本。':'未能生成，原场景已保留。请检查网络或切换离线样本。',true);
   }finally{
     clearTimeout(deadline);
     if(request===controller){request=null;busy(false);}
   }
 };
}
S.Atlas={init};
})(globalThis.Swarm);
