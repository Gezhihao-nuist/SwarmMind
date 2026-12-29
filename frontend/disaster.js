// World axes: east, north, up in metres. All scene decoration is render-only.
(function(S){
 'use strict';
 const {sin,cos,hypot,PI}=Math;
 const plus=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]);
 const mul=(a,k)=>a.map(x=>x*k), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
 const norm=a=>mul(a,1/(hypot(...a)||1));
 function build(){
   const out=[];
   const tri=(a,b,c,col,k=1)=>{
     const r=(col>>16)*k/255,g=((col>>8)&255)*k/255,u=(col&255)*k/255;
     out.push(...a,r,g,u,...b,r,g,u,...c,r,g,u);
   };
   function face(a,b,c,d,col,k=1){tri(a,b,c,col,k);tri(a,c,d,col,k);}
   function box(o,x,y,z,col,top=col){
     const a=sub(sub(o,x),y),b=plus(sub(o,y),x),c=plus(plus(o,x),y),d=plus(sub(o,x),y);
     const [p,q,r,s]=[a,b,c,d].map(v=>plus(v,z));
     face(a,b,q,p,col,.79);face(b,c,r,q,col,.58);face(c,d,s,r,col,.92);
     face(d,a,p,s,col,1);face(p,q,r,s,top,1.13);face(d,c,b,a,col,.48);
   }
   function rect(x,y,z,u,v,h,col,top,ang=0){
      box([x,y,z],[u*cos(ang),u*sin(ang),0],[-v*sin(ang),v*cos(ang),0],[0,0,h],col,top);
   }
   function beam(a,b,w,col){
     const v=sub(b,a),x=norm(cross(v,Math.abs(v[2])>.99*hypot(...v)?[1,0,0]:[0,0,1]));
     box(a,mul(x,w),mul(norm(cross(v,x)),w),v,col);
   }
   return {face,tri,box,beam,rect,finish:()=>new Float32Array(out)};
 }
 function terrain(w){
   const city=w.config.kind==='city';
   const original=S.mesh(city?{...w,objects:[]}:w,city,.86);
   const m=build(),{rect,beam,face}=m;
   const rand=S.stream(w.config.seed,713),r=()=>rand(1000)/1000;
   const h=(x,y)=>S.elevation(w.heights,12000,Math.round(100*x),Math.round(100*y))/100;
   if(city){
     // Dashed lane markings, cut curbs, service vehicles and textured blocks.
     for(let k=15;k<120;k+=15)for(let t=1;t<119;t+=4){
       rect(t,k,h(t,k)+.04,.94,.063,.03,0xd2caae);
       rect(k,t,h(k,t)+.04,.065,.94,.03,0xd2caae);
       if(r()<.075){
         const x=t,y=k+.85,z=h(x,y);
         rect(x,y,z,.98,.41,.57,0x31536a,0xb2c3c0);
         rect(x-.12,y,z+.58,.54,.38,.31,0x182e3a,r()<.5?0xef925e:0xbac9c2);
       }
     }
     for(const [_,X,Y,Z,R,H,id] of w.objects){
       const x=X/100,y=Y/100,z=Z/100,a=R/100,t=H/100;
       const stone=[0x859399,0xb4b5ac,0x83949f,0xaca596][id%4];
       const wreck=id%5===0||id%11===0;
       rect(x,y,z-1,a+.51,a+.51,1.23,0x627781,0x6d7e85);
       if(wreck){
         const end=Math.max(2,Math.floor(t/3.1));
         rect(x-a*.62,y,z,a*.34,a*.86,t,0x677881);
         for(let i=0;i<end;i++){
           const j=i/(end-1),f=z+i*3.04;
           for(const sign of [-1,1])rect(x+a*.6,y+sign*a*.87,z,.19,.24,(t-.3)*(.55+.45*r()),0x867c72);
           m.box([x-a*j*.21,y,f],[a*(1-j*.25),0,-j*1.05],[0,a*.97,.07],[0,0,.34],0x6d767b,0x99958d);
         }
         for(let j=0;j<23;j++){
           const d=x+a*(r()-.1),e=y+a*(r()*2-1);
           m.box([d,e,z+.3+r()*1.4],[.46+r(),.35,r()-.5],[-.23,.25+r(),.34],[.08,0,.51],j%2?0x9d8574:0x697781);
         }
         for(let j=0;j<5;j++)beam([x-a*.66+j*.22,y-a*.64,z+t],[x-a*.7+j*.29,y-a*.64,z+t+1+r()],.033,0x974b2b);
       }else{
         rect(x,y,z-.6,a,a,t+.6,stone,0xb6c1c1);
         rect(x,y,z+t-.35,a+.12,a+.12,.42,0x5d6e78,0x919fa1);
         rect(x+a*.21,y-a*.13,z+t+.08,a*.38,a*.32,.86,0x485763,0x99a9aa);
         for(const d of [-.55,-.22])rect(x+d*a,y+.38*a,z+t+.09,.52,.62,.48,0x657887,0x485965);
         for(let f=1.6;f<t-1.45;f+=3.03){
           for(let j=-2;j<=2;j++){
             const u=a*j*.37;
             for(const s of [-1,1]){
               const color=()=>r()<.076?0xffc26e:r()<.45?0x365570:0x294257;
               rect(x+u,y+s*a,z+f,a*.143,.039,1.28,color());
               rect(x+s*a,y+u,z+f,.039,a*.143,1.28,color());
             }
           }
         }
       }
     }
     // Fallen cellular mast on a vacant lot, distinct from the mobile emergency gateway.
     const free=[];
     for(let j=0;j<8;j++)for(let i=0;i<8;i++){
       const x=i*15+7.5,y=j*15+7.5;
       if(!w.objects.some(o=>o[1]===x*100&&o[2]===y*100))free.push([x,y]);
     }
     if(free.length){
       const [x,y]=free[Math.floor(free.length*.38)],z=h(x,y);
       rect(x-3,y,z-.5,2,2,1.4,0x61727e);
       const point=(i,j)=>[x-3+Math.max(0,i-2)*1.28+.8*cos(j*2*PI/3),y+.85*sin(j*2*PI/3)+i*.2,z+1.1+Math.min(i,2)*2.1-Math.max(0,i-2)*.53+.71*cos(j*2*PI/3)];
       for(let i=0;i<8;i++)for(let j=0;j<3;j++){
         const col=i%2?0xe86647:0xe8e9d9;
         beam(point(i,j),point(i+1,j),.102,col);beam(point(i,j),point(i+1,j+1),.063,col);
       }
       rect(x+4.8,y+1.6,z+1,.43,1.6,.8,0xc0c7c4);
     }
   }
   const [x,y,z]=w.nodes[0].slice(1).map(n=>n/100);
   rect(x,y,z-3,1.43,1.02,1.39,0xc8ab69,0xffbf57);
   beam([x,y,z-2],[x,y,z+.5],.18,0xffbe5a);
   for(let v=0;v<24;v++){
     const a=v*PI/12,b=(v+1)*PI/12;
     m.tri([x,y,z],[x+1.05*cos(a),y+1.05*sin(a),z+.57],[x+1.05*cos(b),y+1.05*sin(b),z+.57],0xffdd89);
   }
   const extra=m.finish(),mesh=new Float32Array(original.length+extra.length);
   mesh.set(original);mesh.set(extra,original.length);
   return mesh;
 }
 function fleet(points,motion,frame,selected,time,hide,showLinks){
   const m=build(),{beam,box,tri}=m;
   for(let i=0;i<10;i++){
     const p=points[i+1],parent=frame.parents[i];
     if(parent>=0&&showLinks)beam(p,points[parent],.085,i===selected?0xffce66:0x63f8eb);
     if(hide===i)continue;
     const [dx,dy]=motion[i],dir=Math.atan2(dy,dx);
     // Display-scale airframes, tilt from the recorded horizontal displacement.
     const u=norm([cos(dir),sin(dir),-.23*hypot(dx,dy)]),v=[-sin(dir),cos(dir),0],z=cross(u,v);
     const pos=(x,y,h)=>plus(p,plus(mul(z,h),plus(mul(u,x),mul(v,y))));
     const offline=frame.actions[i]==='offline',col=offline?0xff5849:parent>=0?0x5df4ce:0xffb563;
     box(pos(0,0,-.24),mul(u,.85),mul(v,.48),mul(z,.53),0x162936,col);
     box(pos(.88,0,-.29),mul(u,.12),mul(v,.23),mul(z,.35),0xe3faff,0x203143);
     for(const x of [-1,1])for(const y of [-1,1]){
       const center=pos(x*1.19,y*1.19,.2);
       beam(p,center,.107,0xd0e4e3);
       beam(center,plus(center,mul(z,.36)),.15,col);
       const theta=(x*y*time*26+i)*1.6;
       const blade=mul(plus(mul(u,cos(theta)),mul(v,sin(theta))),.97);
       const c=plus(center,mul(z,.4));
       beam(sub(c,blade),plus(c,blade),.076,0xe6f5ff);
       for(let k=0;k<12;k++){
         const a=k*PI/6,b=a+PI/6;
         const rim=t=>pos(x*1.19+.98*cos(t),y*1.19+.98*sin(t),.49);
         beam(rim(a),rim(b),.031,0x98c6d0);
       }
     }
   }
   return m.finish();
 }
 function view(eye,yaw,pitch,focal,W,H){
   const right=[cos(yaw),sin(yaw),0],forward=[-sin(yaw)*cos(pitch),cos(yaw)*cos(pitch),-sin(pitch)],up=cross(right,forward);
   return {eye,right,forward,up,focal,W,H,project(p){
     const v=sub(p,eye),d=dot(v,forward);
     if(d<=.3)return null;
     return [W/2+focal*dot(v,right)/d,H/2-focal*dot(v,up)/d,d];
   }};
 }
 function camera(w,h,mode,orbit,points,sel){
   const p=points[sel+1];
   if(mode==='fpv'){
     const a=orbit.look;
     return view(p,a,orbit.lookPitch,w*.71*orbit.zoom,w,h);
   }
   const yaw=mode==='top'?0:orbit.yaw,pitch=mode==='top'?1.57079:orbit.pitch;
   const target=mode==='follow'?p:[60,60,mode==='top'?10:2],dist=mode==='follow'?22:mode==='top'?470:242;
   const v=view([0,0,0],yaw,pitch,1,w,h);
   const span=Math.abs(sin(yaw))+Math.abs(cos(yaw));
   const focal=mode==='follow'?w*.77:Math.min(w/(122*span+9),h/(115*span*sin(pitch)+34*cos(pitch)+12))*dist;
   return view(sub(target,mul(v.forward,dist)),yaw,pitch,focal*orbit.zoom*(mode==='orbit' ? .90 : 1),w,h);
 }
 function renderer(canvas){
   const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
   if(!gl)return null;
   const nl=String.fromCharCode(10);
   function compile(t,lines){
     const s=gl.createShader(t);
     gl.shaderSource(s,lines.join(nl));gl.compileShader(s);
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
     return s;
   }
   const program=gl.createProgram();
   gl.attachShader(program,compile(gl.VERTEX_SHADER,['#version 300 es',
     'layout(location=0) in vec3 a; layout(location=1) in vec3 rgb;',
     'uniform vec3 eye,forward,right,up; uniform vec2 scale; uniform float nearview; out vec3 color;',
     'void main(){vec3 v=a-eye;float d=dot(v,forward);',
     ' gl_Position=vec4(dot(v,right)*scale.x,dot(v,up)*scale.y,1.0004*d-.4,d);',
     ' float fog=nearview*clamp(d/160.,0.,.81);',
     ' color=mix(rgb*vec3(.91,.97,1.04),vec3(.4,.56,.64),fog); }']));
   gl.attachShader(program,compile(gl.FRAGMENT_SHADER,['#version 300 es',
     'precision highp float;in vec3 color;out vec4 frag;void main(){frag=vec4(color,1.);}']));
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
   const uniforms=Object.fromEntries(['eye','right','up','forward','nearview','scale'].map(n=>[n,gl.getUniformLocation(program,n)]));
   const buffers=[gl.createBuffer(),gl.createBuffer()];
   let prev;
   return function draw(cam,area,actors,isNear){
     gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     for(const k of ['eye','forward','up','right'])gl.uniform3fv(uniforms[k],cam[k]);
     gl.uniform2f(uniforms.scale,2*cam.focal/cam.W,2*cam.focal/cam.H);
     gl.uniform1f(uniforms.nearview,isNear?1:0);
     for(const [i,data] of [area,actors].entries()){
       gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
       if(i||prev!==area)gl.bufferData(gl.ARRAY_BUFFER,data,i?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
       for(let j=0;j<2;j++){
         gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,3,gl.FLOAT,false,24,j*12);
       }
       gl.drawArrays(gl.TRIANGLES,0,data.length/6);
     }
     prev=area;
   };
 }
 S.disaster={terrain,fleet,camera,renderer};
})(globalThis.Swarm);
