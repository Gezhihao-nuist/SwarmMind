// The basemap is a display layer, never part of the numerical experiment.
// WMS 1.1.1 EPSG:4326 uses longitude first. The core is the exact
// simulation extent. Request the surrounding overview separately at lower resolution.
(function(S){
'use strict';
const states=new WeakMap();
function request(g,overview=false){
 const x=g.lonE6/1e6,y=g.latE6/1e6;
 const [s,w,n,e]=S.Geo.bounds(x,y,overview?3*g.size:g.size);
 const pixels=overview?Math.min(384,3*Math.ceil(g.size/10)):Math.ceil(g.size/10);
 const query=new URLSearchParams({SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',
   LAYERS:'s2cloudless-2025',SRS:'EPSG:4326',BBOX:[w,s,e,n].map(v=>v.toFixed(9)).join(','),
   WIDTH:pixels,HEIGHT:pixels,FORMAT:'image/jpeg',STYLES:''});
 return {url:'https://tiles.maps.eox.at/map?'+query,pixels};
}
function state(g){
 if(!states.has(g))states.set(g,{status:'off',image:null,active:false,controller:null});
 return states.get(g);
}
function current(g){
 const t=state(g);
 return t.active?(t.local||t.image):null;
}
// A north-up world file stores the CENTER of the upper-left pixel. Reject
// guessed bounds, partial coverage, rotation and projected coordinates.
function orthoCrop(g,world,width,height){
 const lines=world.trim().split(/\s+/).map(Number);
 const [dx,ry,rx,dy,x0,y0]=lines;
 if(lines.length!==6||!lines.every(Number.isFinite)||rx||ry||dx<=0||dy>=0||
    Math.abs(x0)>180||Math.abs(y0)>90||x0+(width-.5)*dx>180||y0+(height-.5)*dy< -90)
   throw Error('需正北朝上、无旋转的 WGS84 经纬度世界文件');
 const [s,w,n,e]=S.Geo.bounds(g.lonE6/1e6,g.latE6/1e6,g.size);
 const x=(w-x0)/dx+.5,y=(n-y0)/dy+.5,u=(e-x0)/dx+.5,v=(s-y0)/dy+.5;
 if(x<-.001||y<-.001||u>width+.001||v>height+.001||u-x<1||v-y<1)
   throw Error('正射影像未覆盖整个选区，请检查坐标系与范围');
 return [Math.max(0,x),Math.max(0,y),Math.min(width,u)-Math.max(0,x),Math.min(height,v)-Math.max(0,y)];
}
async function ortho(g,files){
 const f=files.find(f=>/\.(jpeg|jpg|png)$/i.test(f.name)),w=files.find(f=>/\.(jgw|pgw|wld|jpgw|pngw)$/i.test(f.name));
 if(files.length!==2||!f||!w||f.name.slice(0,f.name.lastIndexOf('.'))!==w.name.slice(0,w.name.lastIndexOf('.')))
   throw Error('请同时选择同名 JPG 或 PNG 和 JGW、PGW 或 WLD 世界文件');
 if(f.size>50e6||w.size>1024||!['image/jpeg','image/png'].includes(f.type))
   throw Error('仅支持 50 MB 内的 JPEG 或 PNG 和 1 KB 内的世界文件');
 const src=URL.createObjectURL(f),img=new Image();
 try{img.src=src;await img.decode();}finally{URL.revokeObjectURL(src);}
 if(img.naturalWidth*img.naturalHeight>64e6)throw Error('影像超过 6400 万像素，请裁切后导入');
 const bounds=orthoCrop(g,await w.text(),img.naturalWidth,img.naturalHeight);
 const out=document.createElement('canvas');
 out.width=out.height=Math.min(4096,Math.ceil(Math.max(bounds[2],bounds[3])));
 const ctx=out.getContext('2d');ctx.imageSmoothingQuality='high';
 ctx.drawImage(img,...bounds,0,0,out.width,out.height);
 return out;
}
function setLocal(g,photo){
 const t=state(g);cancel(g);
 t.local=photo;t.active=!!(photo||t.image);t.status=t.active?'ready':'off';
}
function share(from,to){
 states.set(to,state(from));
}
function cancel(g){
 if(!g)return;
 const t=state(g);
 t.background?.abort();t.background=null;
 if(t.controller){
   t.controller.abort();t.controller=null;t.status='off';t.active=false;
 }
}
async function read(g,overview,ctrl){
 const {url,pixels}=request(g,overview);
 const response=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok||!/^image\/jpeg\b/i.test(response.headers.get('Content-Type')||''))throw Error('影像服务不可用');
 const blob=await response.blob();
 if(!blob.size||blob.size>8e6)throw Error('影像大小异常');
 const src=URL.createObjectURL(blob),img=new Image();
 try{img.src=src;await img.decode();}finally{URL.revokeObjectURL(src);}
 if(img.naturalWidth!==pixels||img.naturalHeight!==pixels||ctrl.signal.aborted)throw Error('影像尺寸不匹配');
 return img;
}
async function surround(g,redraw){
 const t=state(g);
 if(!current(g)||t.local||t.background||t.margin)return;
 const ctrl=t.background=new AbortController(),alarm=setTimeout(()=>ctrl.abort(),18000);
 try{
   const img=await read(g,true,ctrl);
   if(t.background===ctrl){t.margin=img;redraw();}
 }catch{/* Keep the elevation overview. */}
 finally{clearTimeout(alarm);if(t.background===ctrl)t.background=null;}
}
async function enable(g,on,update){
 const t=state(g);
 cancel(g);
 t.active=on;
 if(!on||t.local||t.image){t.status=on?'ready':'off';update();return;}
 const ctrl=t.controller=new AbortController();
 const alarm=setTimeout(()=>ctrl.abort(),30000);
 t.status='loading';update();
 try{
   const img=await read(g,false,ctrl);
   if(t.controller!==ctrl)return;
   t.image=img;t.status='ready';
 }catch{
   if(t.controller!==ctrl)return;
   t.status='failed';t.active=false;
 }finally{
   clearTimeout(alarm);
   if(t.controller===ctrl){t.controller=null;update();}
 }
}
function credit(el){
 const link=(label,href)=>{
   const a=document.createElement('a');a.textContent=label;a.href=href;
   a.target='_blank';a.rel='noreferrer';return a;
 };
 el.append('EOxCloudless ',link('https://cloudless.eox.at','https://cloudless.eox.at'),
   ' by ',link('EOX IT Services GmbH','https://eox.at'),' (Contains modified Copernicus Sentinel data 2025) · ',
   link('CC BY-NC-SA 4.0','https://creativecommons.org/licenses/by-nc-sa/4.0/'));
}
function control(button,attribution,g){
 const t=g?state(g):null;
 button.hidden=!g;attribution.hidden=!!t?.local||!t?.image||!t.active;
 if(!g)return;
 button.setAttribute('aria-pressed',t.active);
 if(t.local){
   button.textContent='本地正射影像';
   button.title=t.active?'关闭本地正射影像':'显示本地正射影像';return;
 }
 button.textContent=({loading:'影像加载中',failed:'重试影像',ready:'卫星影像 · 10 m',off:'卫星影像'})[t.status];
 button.title=t.status==='failed'?'影像加载失败，已显示矢量图。点击重试。':
   t.active?'关闭 2025 年合成影像，查看矢量底图':'在线加载 2025 年合成影像，向 EOX 请求选区及周边';
}
S.Imagery={request,ortho,orthoCrop,setLocal,state,share,surround,current,cancel,enable,credit,control};
})(globalThis.Swarm);
