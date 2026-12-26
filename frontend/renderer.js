// Shared ENU camera for GL, software rendering and picking. All dimensions in pixels/metres.
(function(S){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const defaultView=()=>({yaw:.53,pitch:.62,zoom:1,dx:0,dy:0,top:false});
  function camera(w,width,height,v){
    const size=w.config.size,pitch=v.top?Math.PI/2:v.pitch,yaw=v.top?0:v.yaw;
    const s=Math.sin(yaw),c=Math.cos(yaw),a=Math.sin(pitch),b=Math.cos(pitch);
    const span=Math.abs(s)+Math.abs(c);
    const k=Math.min(width/(span+.13),height/(span*a+.39*b+.19))*v.zoom/size;
    const z=w.config.relief*.5+(w.config.kind==='city'?11:6);
    const ox=width*(.5+v.dx),oy=height*((v.top ? .5 : .463)+v.dy),persp=v.top?0:.23/size;
    function project(x,y,h){
      x-=size*.5;y-=size*.5;h-=z;
      const side=x*c+y*s,f=y*c-x*s,dep=f*b-h*a,scale=k/(1+dep*persp);
      return [ox+scale*side,oy-scale*(f*a+h*b),dep*scale/(size*k),scale];
    }
    return {width,height,size,z,s,c,a,b,ox,oy,k,persp,project};
  }
  function gpu(canvas){
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true,premultipliedAlpha:false});
    if(!gl)throw Error('WebGL 2 不可用');
    function shader(type,source){
      const x=gl.createShader(type);gl.shaderSource(x,source);gl.compileShader(x);
      if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));
      return x;
    }
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec3 pos;
      layout(location=1) in vec3 rgb;
      uniform vec4 basis;
      uniform vec4 scene;
      uniform vec4 frame;
      out vec3 color;
      void main(){
        vec3 p=pos-vec3(scene.x*.5,scene.x*.5,scene.y);
        float f=dot(p.xy,vec2(-basis.x,basis.y));
        float depth=f*basis.w-p.z*basis.z;
        float w=1.+depth*scene.z;
        vec2 q=vec2(dot(p.xy,basis.yx),f*basis.z+p.z*basis.w);
        gl_Position=vec4(q*frame.xy+frame.zw*w, depth/(scene.x*1.5), w);
        color=mix(rgb,vec3(.57,.79,.78),clamp(.07+.22*depth/scene.x,0.,.23));
      }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      in vec3 color;
      out vec4 frag;
      void main(){frag=vec4(color,1.);}`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
    }
    const uniform=(key,...values)=>gl.uniform4f(gl.getUniformLocation(program,key),...values);
    let old=null;
    return (mesh,cam)=>{
      if(mesh!==old){gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);old=mesh;}
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const {s,c,a,b,size,z,persp,k,width,height,ox,oy}=cam;
      uniform('basis',s,c,a,b);uniform('scene',size,z,persp,0);
      uniform('frame',2*k/width,2*k/height,2*ox/width-1,1-2*oy/height);
      gl.drawArrays(gl.TRIANGLES,0,mesh.length/6);
    };
  }
  // Deterministic triangle rasterizer for non-GL devices and headless QA.
  function raster(mesh,cam){
    const {width:W,height:H,size,z,k,ox,oy,persp,s,c,a,b}=cam;
    const bytes=new Uint8ClampedArray(W*H*4),depth=new Float32Array(W*H);
    depth.fill(Infinity);
    const u=[0,0,0],v=[0,0,0],d=[0,0,0];
    for(let i=0;i<mesh.length;i+=18){
      for(let j=0;j<3;j++){
        const idx=i+j*6,x=mesh[idx]-size/2,y=mesh[idx+1]-size/2,h=mesh[idx+2]-z;
        const f=y*c-x*s,dist=f*b-h*a,inv=1/(1+dist*persp);
        u[j]=ox+(x*c+y*s)*k*inv;v[j]=oy-(f*a+h*b)*k*inv;d[j]=dist*inv;
      }
      const x0=Math.max(0,Math.ceil(Math.min(...u))),x1=Math.min(W-1,Math.floor(Math.max(...u)));
      const y0=Math.max(0,Math.ceil(Math.min(...v))),y1=Math.min(H-1,Math.floor(Math.max(...v)));
      if(x1<x0||y1<y0)continue;
      const ax=u[1]-u[0],ay=v[1]-v[0],bx=u[2]-u[0],by=v[2]-v[0];
      const det=ax*by-ay*bx;
      if(Math.abs(det)<1e-8)continue;
      const fog=clamp(.07+.22*(d[0]+d[1]+d[2])/(3*size),0,.23);
      const r=mesh[i+3]*255*(1-fog)+145*fog,g=mesh[i+4]*255*(1-fog)+201*fog,blue=mesh[i+5]*255*(1-fog)+199*fog;
      for(let y=y0;y<=y1;y++){
        for(let x=x0;x<=x1;x++){
          const alpha=((x-u[0])*by-(y-v[0])*bx)/det;
          if(alpha<-.000001||alpha>1.000001)continue;
          const beta=((y-v[0])*ax-(x-u[0])*ay)/det;
          if(beta<-.000001||alpha+beta>1.000001)continue;
          const t=d[0]+alpha*(d[1]-d[0])+beta*(d[2]-d[0]),p=y*W+x;
          if(t>=depth[p])continue;
          depth[p]=t;
          bytes[p*4]=r;bytes[p*4+1]=g;bytes[p*4+2]=blue;bytes[p*4+3]=255;
        }
      }
    }
    return bytes;
  }
  function software(ctx,mesh,cam){
    const image=ctx.createImageData(cam.width,cam.height);
    image.data.set(raster(mesh,cam));ctx.putImageData(image,0,0);
  }
  Object.assign(S,{camera,defaultView,clamp,gpu,raster,software});
})(globalThis.Swarm);
