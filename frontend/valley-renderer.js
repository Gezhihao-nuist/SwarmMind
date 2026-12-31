// Blender triangles, orthographic orbit and a light-space depth map. No network dependencies.
(function(S){
'use strict';
const PI=Math.PI,{cos,sin}=Math,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
async function unpack(encoded){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw=await new Response(stream).arrayBuffer(), d=new DataView(raw);
  const nv=d.getUint32(0,true),nt=d.getUint32(4,true), v=new Float32Array(raw,8,nv*3);
  const data=new Float32Array(nt*18);
  let offset=8+12*nv,j=0;
  for(let i=0;i<nt;i++,offset+=15){
    for(let k=0;k<3;k++){
      const p=3*d.getUint32(offset+k*4,true);
      data[j++]=v[p];data[j++]=v[p+1];data[j++]=v[p+2];
      for(let l=0;l<3;l++)data[j++]=d.getUint8(offset+12+l)/255;
    }
  }
  return data;
}
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 rgb;
uniform vec4 rightRow,downRow,depthRow;
uniform vec4 model;
uniform vec4 rotor;
uniform float azimuth;
uniform vec3 stretch;
uniform bool depthOnly;
out vec3 color,world,sunPos;
vec2 rot(vec2 a,float t){return mat2(cos(t),sin(t),-sin(t),cos(t))*a;}
void main(){
 vec3 p=pos*stretch;
 if(rotor.w>0.)p.xy=rot(pos.xy,rotor.z)+rotor.xy;
 p.xy=rot(p.xy,azimuth);
 p=p*model.w+model.xyz;
 color=rgb;world=p;
 sunPos=vec3((p.xy-vec2(500.)+vec2(.47,.68)*p.z)/1450.,-p.z/500.);
 if(depthOnly){gl_Position=vec4(sunPos,1.);return;}
 vec4 h=vec4(p,1.);
 gl_Position=vec4(dot(h,rightRow),dot(h,downRow),dot(h,depthRow),1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 color,world,sunPos;
out vec4 pixel;
uniform highp sampler2D depthMap,groundMap;
uniform bool depthOnly,vehicle;
uniform vec3 eye;
uniform float texel,night,seconds,metres;
void main(){
 if(depthOnly){pixel=vec4(1.);return;}
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 if(dot(n,eye)<0.)n=-n;
 vec3 sun=normalize(vec3(-.47,-.68,1.));
 float sky=clamp(n.z*.5+.5,0.,1.);
 float lambert=max(0.,dot(n,sun));
 vec3 p=sunPos*.5+.5;
 float shade=0.;
 if(!vehicle && lambert>.0 && max(abs(sunPos.x),abs(sunPos.y))<.99){
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     float z=texture(depthMap,p.xy+texel*vec2(float(i),float(j))).r;
     shade+=step(z+.0018,p.z)/9.;
   }
 }
 vec3 base=mix(vec3(.61,.67,.73),vec3(.81,.85,.87),sky);
 vec3 sunlit=vec3(.39,.35,.27)*lambert*(1.-shade);
 vec3 albedo=color.r<0.?texture(groundMap,clamp(world.xy/1000.,0.,1.)).rgb:abs(color);
 // A scale-aware, illustrative facade material. Fade the pattern before
 // individual cells become subpixel, leaving silhouettes readable at overview.
 if(color.g<0.){
   vec2 uv=vec2(dot(world.xy,vec2(-n.y,n.x)),world.z)*metres/vec2(3.8,3.35);
   vec2 aa=max(fwidth(uv)*.57,vec2(.01));
   vec2 panes=1.-smoothstep(vec2(.34,.305)-aa,vec2(.34,.305)+aa,abs(fract(uv)-.5));
   float fade=1.-smoothstep(.16,.52,max(aa.x,aa.y));
   vec3 glass=mix(vec3(.15,.26,.32),vec3(.50,.66,.74),.5+.5*n.y);
   // Subtle horizon reflection and ground darkening on taller glass walls.
   float z=world.z*metres;
   float highrise=1.-smoothstep(.51,.69,albedo.r);
   float light=smoothstep(-12.,220.,z);
   vec3 lift=vec3(.13,.14,.14)*light;
   vec2 reflected=clamp(world.xy/1000.+reflect(-eye,n).xy*.16,.001,.999);
   vec3 surround=textureLod(groundMap,reflected,5.).rgb;
   glass+=lift+highrise*(surround-.43)*.21;
   albedo+=highrise*(lift-.065);
   albedo=mix(albedo,glass,panes.x*panes.y*fade*.94);
   float band=1.-smoothstep(.018,.018+aa.y*.8,abs(fract(uv.y/5.)-.5));
   albedo+=vec3(.10,.10,.09)*band*highrise*(1.-smoothstep(.4,1.4,aa.y));
 }
 vec3 c=albedo*(base+sunlit);
 c=mix(c,vec3(.80,.89,.9),.035+.16*smoothstep(515.,1060.,length(world.xy-vec2(500.))));
 if(vehicle)c=color*(.84+.28*lambert);
 if(world.z<-.65 && color.b>color.r && color.b>color.g){
   float wave=sin(world.y*.47+seconds*.65+sin(world.x*.041))*sin(world.x*.09+world.y*.22+seconds*.3);
   c+=vec3(.19,.30,.28)*smoothstep(.90,1.,wave);
 }
 if(night>0.){
   vec3 dusk=c*vec3(.24,.34,.56)+vec3(.012,.024,.063);
   vec2 uv=vec2(dot(world.xy,vec2(.215,.225)),world.z*.39);
   float lit=fract(sin(dot(floor(uv),vec2(17.31,27.711)))*1565.);
   if(abs(n.z)<.14 && world.z>4. && color.b>color.r+.09 && lit>.35 &&
      fract(uv.x)<.73 && fract(uv.y)<.61) dusk=mix(vec3(.55,.8,.99),vec3(1.,.73,.32),lit);
   if(world.z>4.7&&color.r>.97&&color.g>.78&&color.b<.52)dusk=vec3(1.,.85,.47);
   if(world.z>.36&&world.z<.46&&color.r>.82)dusk=vec3(.76,.64,.4);
   if(vehicle)dusk=color*vec3(1.,.93,.71);
   c=mix(c,dusk,night);
 }
 pixel=vec4(c,1.);
}`;
async function gpu(canvas){
  if(typeof DecompressionStream==='undefined')throw Error('无本地解压接口');
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('无 WebGL 2');
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc={};
  for(const k of ['model','rotor','stretch','night','seconds','depthOnly','vehicle','eye','azimuth','groundMap','metres','texel','rightRow','downRow','depthRow','depthMap'])
    loc[k]=gl.getUniformLocation(program,k);
  const keys=Object.keys(S.kit);
  const parts=await Promise.all([...Object.values(S.landscape),...Object.values(S.kit)].map(async raw=>{
    const data=await unpack(raw),vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
    return ()=>{gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,data.length/6);};
  }));
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  const kit=Object.fromEntries(keys.map((k,i)=>[k,parts[8+i]]));
  let built=false,lastCity,items;
  const buffer=gl.createBuffer(),decor=gl.createVertexArray();
  gl.bindVertexArray(decor);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
  const unit=[1,1,1];
  const surfaceTexture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,surfaceTexture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(loc.groundMap,1);
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  const maxDetail=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  let lastTexture;
  function ground(c,cam){
    const geo=c?.geo;
    if(!geo?.context)return;
    const size=cam.s*cam.dpr>2100?maxDetail:2048;
    const surface=S.SurfaceMap.texture(geo,size);
    if(surface===lastTexture)return;
    gl.activeTexture(gl.TEXTURE1);
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);
    gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE0);lastTexture=surface;
  }
  function assemble(c){
    const C=S.City,list=[];
    const land=c?.geo?S.Terrain.view(c.geo):null;
    const add=(type,x=0,y=0,rot=0,scale=unit)=>list.push([typeof type==='number'?parts[type]:kit[type],x,y,rot,
      land?[scale[0],scale[1],scale[2]*land.scale]:scale,land?land.z(x,y):0]);
    if(!c){for(let i=0;i<6;i++)add(i);return list;}
    if(!land&&c.terrain!=='harbor')add(0);
    if(c.terrain==='valley')add(1);
    if(!land)add(c.terrain);
    if(c.streets){
      const F=S.Streets;
      if(!land)c.streets.forEach(([x,y,u,v,w],i)=>{
        const d=Math.hypot(u-x,v-y),a=Math.atan2(v-y,u-x),r=w===2?1.52:1;
        add('road',(x+u)/2,(y+v)/2,a,[d/100,r,1]);
        if(F.bridge(c,i))add('bridge',(x+u)/2,(y+v)/2,a,[d/100,r,1]);
      });
      if(!c.geo?.context)for(const p of c.lots)add(F.model(p),p[0],p[1],p[2]*PI/180,[.42,.42,F.height(p[3])]);
      const mesh=land?S.Relief.mesh(c):S.Boulevard.scenery(c);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
      list.push([()=>{gl.bindVertexArray(decor);gl.drawArrays(gl.TRIANGLES,0,mesh.length/6);},0,0,0,unit]);
      add('gateway',...C.xy(c.gateway));
      return list;
    }
    const nodes=new Set();
    for(const id of c.roads){
      const [a,b]=C.edge(id),[x,y]=C.xy(a),vertical=id>=110;
      nodes.add(a);nodes.add(b);
      add('road',x+(vertical?0:50),y+(vertical?50:0),vertical?PI/2:0);
      if(C.bridge(c,id))add('bridge',x+50,y);
      else if(id%3===1)add('car',x+(vertical?3:36),y+(vertical?67:3),vertical?PI/2:0);
    }
    for(const n of nodes)add('junction',...C.xy(n));
    for(let i=0;i<100;i++)if(c.zones[i]!=='.')add(C.model(c,i),...C.cell(i));
    add('gateway',...C.xy(c.gateway));
    return list;
  }
  function town(hideGateway=false){
    gl.uniform1i(loc.vehicle,0);gl.uniform4f(loc.rotor,0,0,0,0);
    for(const [draw,x,y,rotation,scale,z=0] of items){
      if(hideGateway&&draw===kit.gateway)continue;
      gl.uniform3fv(loc.stretch,scale);
      gl.uniform4f(loc.model,x,y,z,1);gl.uniform1f(loc.azimuth,rotation);draw();
    }
  }
  const dim=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,dim,dim,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('无深度缓冲');
  gl.uniform1i(loc.depthMap,0);gl.uniform1f(loc.texel,1/dim);
  return function render(cam,drones,angles,phase,city,teams=[],night=false,seconds=0){
    ground(city,cam);
    gl.uniform1f(loc.metres,(city?.geo?.size||1000)/1000);
    gl.uniform1f(loc.night,night?1:0);gl.uniform1f(loc.seconds,seconds);
    if(!built||city!==lastCity){
      items=assemble(city);lastCity=city;built=true;
      gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.viewport(0,0,dim,dim);gl.uniform1i(loc.depthOnly,1);gl.clear(gl.DEPTH_BUFFER_BIT);
      town(!!city?.geo?.context);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(loc.depthOnly,0);
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(.76,.85,.84,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(loc.rightRow,cam.right);gl.uniform4fv(loc.downRow,cam.down);
    gl.uniform4fv(loc.depthRow,cam.depth);gl.uniform3fv(loc.eye,cam.eye);
    town(!drones.length&&!!city?.geo?.context);
    gl.uniform1i(loc.vehicle,1);gl.uniform3fv(loc.stretch,unit);
    for(const [x,y,angle] of teams){
      gl.uniform1f(loc.azimuth,angle);gl.uniform4f(loc.rotor,0,0,0,0);
      gl.uniform4f(loc.model,x,y,cam.land?cam.land.z(x,y)+2.5:.28,cam.land?.scale||clamp(4/cam.s,1,1.65));kit.car();
    }
    const width=clamp(cam.radius/cam.s,4,25);
    drones.forEach(([x,y,z],j)=>{
      gl.uniform1f(loc.azimuth,angles[j]);
      gl.uniform4f(loc.model,x,y,cam.land?cam.land.z(x,y,z):z,width);gl.uniform4f(loc.rotor,0,0,0,0);parts[6]();
      for(const a of [-1,1])for(const b of [-1,1]){
        gl.uniform4f(loc.rotor,.69*a,.63*b,phase*a*b+j,1);parts[7]();
      }
    });
  };
}
function setup(onPick,onView){
  const by=id=>document.getElementById(id);
  const canvas=by('terrain'),hud=by('overlay'),g=hud.getContext('2d');
  const bg=by('ground'),ctx=bg.getContext('2d');
  const images=['view','plan'].map(v=>{
    const img=new Image();img.onload=()=>draw();img.src='frontend/valley-'+v+'.jpg';return img;
  });
  let renderer=null,state,cam,drag,targets=[],plan=false;
  let yaw=-.52,pitch=.72,zoom=1.23,cx=500,cy=500;
  gpu(canvas).then(drawGL=>{renderer=drawGL;draw();}).catch(()=>{
    by('engine').textContent='兼容视图 · 城市以规划图显示';draw();
  });
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();renderer=null;by('engine').textContent='显卡上下文中断 · 兼容视图';draw();
  });
  function projection(){
    const W=hud.clientWidth,H=hud.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
    for(const c of [canvas,hud,bg]){
      const w=Math.round(W*dpr),h=Math.round(H*dpr);
      if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
    }
    const geo=(state.editor?.city||state.sim?.data.request.city)?.geo;
    const land=geo?S.Terrain.view(geo):null,flat=plan||(land&&!renderer);
    const a=flat?0:renderer?yaw:-.43,b=flat?PI/2:renderer?pitch:.84;
    const cw=cos(a),sw=sin(a),sb=sin(b),cb=cos(b);
    const ox=W/2+(W>820?Math.min(88,W*.067):0);
    // Fit all four outer intersections above the playback bar.
    const editing=Boolean(state.editor),compact=H<510;
    const oy=H/2+(W<=760?0:editing&&!compact?-64:-41);
    const s=zoom*Math.min((W-(W>820?225:32))/(plan?1070:1370),
      (H-(W<=760?216:editing&&!compact?164:124))/(plan?(editing?1090:1060):editing?995:1030));
    const safe=Math.max(.18,s);
    const eye=[sw*cb,cw*cb,sb];
    const row=(x,y,z,f,t)=>[x*f,y*f,z*f,t-(cx*x+cy*y)*f];
    const point=([x,y,z=0])=>[ox+safe*((x-cx)*cw-(y-cy)*sw),
      oy+safe*((x-cx)*sw*sb+(y-cy)*cw*sb-(land?land.z(x,y,z):z)*cb)];
    const plane=(x,y)=>[cx+((x-ox)*cw+(y-oy)*sw/sb)/safe,cy+(-(x-ox)*sw+(y-oy)*cw/sb)/safe];
    function unproject(x,y){
      if(!land||flat)return plane(x,y);
      // Intersect the view ray with the first visible crossing of the surface.
      let a=(land.high-land.base)*land.scale,b=(land.low-land.base)*land.scale;
      const step=(a-b)/96;
      if(step<.001)return plane(x,y);
      for(let j=1;j<=96;j++){
        const h=a-step*j,p=plane(x,y+safe*cb*h);
        if(h<=land.z(...p)+1e-6){b=h;a=h+step;break;}
      }
      for(let j=0;j<13;j++){
        const h=(a+b)/2;
        if(h>land.z(...plane(x,y+safe*cb*h)))a=h;else b=h;
      }
      return plane(x,y+safe*cb*b);
    }
    return {W,H,dpr,s:safe,ox,oy,eye,point,unproject,land,plane,
      radius:clamp((geo?.size===5000?6.2:state.sim?.data.request.size_m===2000?8.8:12.2)*zoom**.48,7,30),
      right:row(cw,-sw,0,2*safe/W,2*ox/W-1),down:row(sw*sb,cw*sb,-cb,-2*safe/H,1-2*oy/H),
      depth:row(...eye,-1/3800,0)};
  }
  function fallback(drones,city){
    const {dpr,W,H,point,s}=cam,[x,y]=point([500,500]);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#b4cbb3';ctx.fillRect(0,0,W,H);
    const img=images[+plan];
    if(city?.geo)S.Relief.fallback(ctx,cam,city);
    else if(city)S.Builder.fallback(ctx,cam,city);
    else if(img.naturalWidth)ctx.drawImage(img,x-1280*s,y-1280*s*2160/2720,2560*s,2560*s*2160/2720);
    for(const p of drones){
      const [u,v]=point(p);
      ctx.save();ctx.translate(u,v);ctx.scale(cam.radius/12,cam.radius/12);
      ctx.lineWidth=3;ctx.strokeStyle='#152e39';ctx.fillStyle='#f9ffff';
      for(const i of [-7,7])for(const j of [-6,6]){
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(i,j);ctx.stroke();
        ctx.beginPath();ctx.arc(i,j,4,0,2*PI);ctx.fill();ctx.stroke();
      }
      ctx.fillRect(-4,-4,8,8);ctx.restore();
    }
  }
  function stroke(a,b,c,w=1){
    g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=c;g.lineWidth=w;g.stroke();
  }
  function dot(x,y,r,c,edge,w=1){
    g.beginPath();g.arc(x,y,r,0,2*PI);g.fillStyle=c;g.fill();
    if(edge){g.strokeStyle=edge;g.lineWidth=w;g.stroke();}
  }
  function badge(x,y,text,color='#113b37'){
    g.font='600 12px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
    const width=g.measureText(text).width+18;
    g.save();g.shadowColor='#142f3933';g.shadowBlur=7;g.shadowOffsetY=2;
    g.beginPath();g.roundRect(x-width/2,y-12,width,24,7);
    g.fillStyle=color;g.fill();g.restore();
    g.fillStyle='white';g.fillText(text,x,y+.4);
  }
  function region(x,y,r,color,border){
    g.beginPath();
    for(let j=0;j<=88;j++){
      const a=PI*2*j/88;
      g.lineTo(...cam.point([x+r*cos(a),y+r*sin(a),2]));
    }
    g.fillStyle=color;g.fill();g.lineWidth=1.5;g.strokeStyle=border;g.stroke();
  }
  function draw(input){
    if(input)state=input;
    if(!state)return;
    cam=projection();
    const {sim,k,policy,focus,options,fraction=0,editor}=state;
    const city=editor?editor.city:sim.data.request.city;
    canvas.hidden=!renderer;bg.hidden=!!renderer;
    if(editor){
      targets=[];
      by('lighting').disabled=!renderer;
      if(renderer)renderer(cam,[],[],0,city,editor.cars,editor.night,editor.seconds);
      else fallback([],city);
      editOverlay();compass(1000/editor.size);
      return;
    }
    const f=sim.frames[k],alt=city?112:68;
    const data=f[policy],next=sim.frames[Math.min(300,k+1)],future=next[policy];
    const scale=1000/sim.data.request.size_m, {point,W,H,dpr,s,radius}=cam;
    if(!W||!H)return;
    const mix=(p,q,z)=>[(p[0]+(q[0]-p[0])*fraction)*scale,(p[1]+(q[1]-p[1])*fraction)*scale,z];
    const drones=data.drones.map((p,i)=>mix(p,future.drones[i],alt));
    const angles=drones.map((p,i)=>{
      const [x,y]=data.drones[i], [u,v]=future.drones[i];
      return x===u&&y===v?.16*(i%4):Math.atan2(x-u,v-y);
    });
    const teams=[];
    if(city&&options.people&&renderer&&city.geo?.layout!=='field'){
      f.people.forEach((p,i)=>{
        if(sim.kinds[i]!==2)return;
        const q=next.people[i];
        teams.push([...mix(p,q,0).slice(0,2),Math.atan2(q[1]-p[1],q[0]-p[0])]);
      });
    }
    if(options.modelOnly&&city?.geo?.context){
      if(renderer)renderer(cam,[],[],0,city);else fallback([],city);
      g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);targets=[];
      compass(scale);return;
    }
    if(renderer)renderer(cam,drones,angles,(k+fraction)*22,city,teams,false,(k+fraction)*2);
    else fallback(drones,city);
    const pos=drones.map(point),gw=point(city?[...S.City.xy(city.gateway),104]:[500,500,52]);
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
    targets=[];
    const isPerson=focus?.startsWith('P'),idx=focus?+focus.slice(1)-1:-1;
    const root=isPerson?data.via[idx]:idx+1,path=new Set();
    for(let v=root;v>0&&!path.has(v);v=data.parent[v-1])path.add(v);
    if(options.rings&&sim.radio.radius>0){
      g.setLineDash([4,4]);
      drones.forEach(([x,y],j)=>{if(data.parent[j]>=0&&(!root||root===j+1))
        region(x,y,Math.sqrt(sim.radio.radius)*scale,'#009e8b13','#08766b8a');});
      g.setLineDash([]);
    }
    if(options.weather){
      for(const front of f.w.fronts){
        const u=front*scale;
        g.save();region(u,500,300,'#27579444','#5185b5');
        g.clip();g.lineWidth=1.2;
        for(let j=0;j<420;j++){
          const [x,y]=point([u-300+(j*637%601),200+((j*131+(k+fraction)*33)%600),8]);
          stroke([x,y],[x-5,y+9],'#d2f2ff99');
        }
        g.restore();
        badge(...point([u,346,45]),'局地风雨','#305d85');
      }
    }
    if(f.w.flood){
      const road=city?S.City.closure(city):54;
      const [a,b]=city?.streets?S.Streets.edge(city.streets[road]).map(S.Streets.xy):S.City.edge(road).map(n=>S.City.xy(n));
      stroke(point([...a,5]),point([...b,5]),'#d05334',6);
      badge(...point([(a[0]+b[0])/2,(a[1]+b[1])/2,17]),!city||S.City.bridge(city,road)?'封桥':city.geo?.layout==='field'?'路径中断':'封路','#af4829');
    }
    const groups=new Map();
    if(options.people||isPerson)f.people.forEach((p,i)=>{
      if(!options.people&&i!==idx)return;
      const q=mix(p,next.people[i],1.5);
      const key=q[0]+','+q[1];
      if(!groups.has(key)) groups.set(key,{point:point(q),i,count:0});
      const group=groups.get(key);
      group.count++;
      if((isPerson&&i===idx)||(!(isPerson&&idx===group.i)&&!data.via[i]&&data.via[group.i]))group.i=i;
    });
    const crowds=[];
    for(const group of groups.values()){
      const {point:[x,y],i,count}=group;
      if(x<-15||y<-15||x>W+15||y>H+15)continue;
      const kind=sim.kinds[i],r=clamp(2.05*zoom**.5,1.7,4.8);
      const color=data.via[i]?['#e79231','#137a80','#6354b7'][kind]:'#df4838';
      dot(x,y,r+(!data.via[i]?1:0),color,'#fffdf0',.92);
      if(count>=6&&!focus)crowds.push([x,y,count]);
      targets.push([x,y,'P'+(i+1),Math.max(7,r+2)]);
    }
    const shown=[];
    for(const [x,y,count] of crowds.sort((a,b)=>b[2]-a[2])){
      const blocked=shown.some(([u,v])=>Math.abs(x-u)<65&&Math.abs(y-v)<30)
        ||pos.some(([u,v],j)=>f.w.off.includes(j+1)&&Math.abs(x-u)<85&&Math.abs(y-v)<65);
      if(!blocked&&(zoom>1.35||count>=12)){
        badge(x,y-19,count+' 人');shown.push([x,y]);
      }
    }
    if(isPerson){
      const p=point(mix(f.people[idx],next.people[idx],1.5));
      if(root)stroke(p,pos[root-1],'#08564b',2);
      dot(...p,7,'#ffffff6f','#0b665a',2);
      badge(p[0],p[1]+22,'P'+String(idx+1).padStart(3,'0'));
    }
    if(options.trails) {
      for(let j=0;j<drones.length;j++){
        g.beginPath();
        for(let t=Math.max(0,k-15);t<=k;t++){
          const [x,y]=sim.frames[t][policy].drones[j];
          g.lineTo(...point([x*scale,y*scale,alt]));
        }
        g.strokeStyle='#096f6ea3';g.lineWidth=1.6;g.stroke();
      }
    }
    for(let i=0;i<pos.length;i++){
      const [x,y]=pos[i],v=data.parent[i],active=path.has(i+1);
      if(v<0||(!options.links&&!active))continue;
      const b=v?pos[v-1]:gw,dx=b[0]-x,dy=b[1]-y,l=Math.hypot(dx,dy)||1;
      if(l<2*radius)continue;
      const start=[x+radius*dx/l,y+radius*dy/l],end=[b[0]-radius*dx/l,b[1]-radius*dy/l];
      stroke(start,end,active?'#fff5ca':'#e7fff4b3',active?4:2.6);
      stroke(start,end,active?'#f48232':'#007568cf',active?2.6:1.4);
      if(active){
        const p=((k+fraction)*.5)%1;
        dot(start[0]+p*(end[0]-start[0]),start[1]+p*(end[1]-start[1]),3,'#ff8c3d','#fff');
      }
    }
    for(let j=0;j<pos.length;j++){
      const [x,y]=pos[j],down=f.w.off.includes(j+1),watch=!isPerson&&j===idx;
      targets.push([x,y,'U'+(j+1),radius*1.42]);
      const tint=down?'#e24a36':data.parent[j]<0?'#bb5c2d':'#008576';
      dot(x,y,Math.max(2.2,radius*.22),tint,'#eafff3',1);
      if(watch||down||options.names){
        if(watch||down)dot(x,y,radius*1.55,'#ffffff14',down?'#d34b33':'#0b615c',2);
        badge(x,y-radius-19,'U'+String(j+1).padStart(2,'0')+(down?' · 故障':''),down?'#ac402e':'#173f41');
      }
    }
    if(options.sites){
      if(!root&&!f.w.flood && !f.w.off.length)badge(gw[0]+34,gw[1]+17,'地面网关','#133f42');
      if(city){
        if(zoom>1.2&&city.lots)for(const [x,y,,k] of city.lots){if(k==='s')badge(...point([x,y,10]),'安置点','#406354');}
        if(zoom>1.2&&city.zones)for(let i=0;i<100;i++)if(city.zones[i]==='s')badge(...point([...S.City.cell(i),15]),'安置点','#406354');
      }else if(zoom>1.2)for(const [y,name] of [[150,'北'],[450,'中'],[750,'南']]){
        badge(...point([850,y,15]),name+'安置点','#406354');
      }
    }
    compass(scale);
  }
  function editOverlay(){
    const {W,H,dpr}=cam;
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
    state.editor.overlay(g,cam,badge);
  }
  function compass(scale){
    const {s,point}=cam;
    const length=[500,200,100,50,20,10,5].find(v=>v*scale*s<95)||5;
    by('scale').style.width=length*s*scale+'px';by('scale').textContent=length+' m';
    const [nx,ny]=point([500,0]),[mx,my]=point([500,500]);
    by('north').style.transform='rotate('+Math.atan2(nx-mx,my-ny)+'rad)';
  }
  function magnify(f,x=cam.ox,y=cam.oy){
    if(!cam)return;
    const a=cam.unproject(x,y);
    zoom=clamp(zoom*f,.68,14);
    cam=projection();
    const b=cam.unproject(x,y);
    cx=clamp(cx+a[0]-b[0],0,1000);cy=clamp(cy+a[1]-b[1],0,1000);
    draw();
  }
  hud.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.15:1/1.15,e.offsetX,e.offsetY);};
  hud.oncontextmenu=e=>e.preventDefault();
  hud.onpointerdown=e=>{
    if(!cam||drag)return;
    const ed=state.editor;
    if(ed&&ed.tool!=='view'&&e.button===0&&!e.shiftKey&&!e.altKey){
      drag={paint:true};hud.setPointerCapture(e.pointerId);
      ed.start(cam.unproject(e.offsetX,e.offsetY));editOverlay();return;
    }
    drag={x:e.offsetX,y:e.offsetY,cx,cy,yaw,pitch,cam,pan:e.button===2||e.shiftKey||plan||!renderer};
    hud.setPointerCapture(e.pointerId);
  };
  hud.onpointermove=e=>{
    if(!cam)return;
    if(state.editor&&state.editor.tool!=='view'&&(!drag||drag.paint)){
      hud.style.cursor='crosshair';
      state.editor.move(cam.unproject(e.offsetX,e.offsetY));editOverlay();return;
    }
    if(!drag){
      hud.style.cursor=targets.some(([x,y,_,r])=>Math.hypot(x-e.offsetX,y-e.offsetY)<r)?'pointer':'grab';
      return;
    }
    const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;
    if(Math.hypot(dx,dy)<4)return;
    if(drag.pan){
      const a=drag.cam.plane(drag.x,drag.y),b=drag.cam.plane(e.offsetX,e.offsetY);
      cx=clamp(drag.cx+a[0]-b[0],0,1000);cy=clamp(drag.cy+a[1]-b[1],0,1000);
    }else{
      yaw=drag.yaw+dx*.006;pitch=clamp(drag.pitch+dy*.004,.24,1.52);
    }
    draw();
  };
  hud.onpointercancel=()=>{drag=null;if(state.editor){state.editor.cancelStroke();editOverlay();}};
  hud.onpointerleave=()=>{if(!drag&&state.editor){state.editor.cancelStroke();editOverlay();}};
  hud.onpointerup=e=>{
    if(!drag)return;
    if(drag.paint){
      drag=null;
      if(state.editor){state.editor.finish(cam.unproject(e.offsetX,e.offsetY));editOverlay();}
      return;
    }
    if(state.editor&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.y)<4)state.editor.inspect(cam.unproject(e.offsetX,e.offsetY));
    if(!state.editor&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.y)<4){
      let key=null,score=1;
      for(const [x,y,id,r] of targets){
        const d=Math.hypot(e.offsetX-x,e.offsetY-y)/r;
        if(d<=score){score=d;key=id;}
      }
      onPick(key);
    }
    drag=null;
  };
  return {draw,magnify,plan(v){plan=v;onView(v);draw();},
    fit(){cx=cy=500;zoom=1;yaw=-.52;pitch=.72;draw();},
    north(){if(!renderer){plan=true;onView(true);}yaw=0;draw();},locate(p){cx=p[0]*1000/state.sim.data.request.size_m;cy=p[1]*1000/state.sim.data.request.size_m;zoom=2.6;draw();}};
}
S.Valley=setup;
})(globalThis.Swarm);
