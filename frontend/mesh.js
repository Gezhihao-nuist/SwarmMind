// Scene geometry in metres. Coordinate origin is the south-west corner.
// The surface is subdivided along the reference triangles. Decoration never changes the world.
(function(S){
  'use strict';
  const {sin,cos,min,max,floor,PI}=Math,TAU=PI*2;
  function mesh(w,detail=true,sun=1){
    const {size,kind,seed}=w.config,side=size*100,cell=size/w.grid;
    const h=(x,y)=>S.elevation(w.heights,side,max(0,min(side,x*100)),max(0,min(side,y*100)))/100;
    const rand=S.stream(seed,71),r=()=>rand(65536)/65536;
    const verts=new Float32List();
    function tri(a,b,c,color,light=1){
      const red=min(1,(color>>>16)*light/255),green=min(1,((color>>8)&255)*light/255),blue=min(1,(color&255)*light/255);
      verts.add(a,red,green,blue);verts.add(b,red,green,blue);verts.add(c,red,green,blue);
    }
    function face(a,b,c,d,col,t=1){
      tri(a,b,c,col,t);tri(a,c,d,col,t);
    }
    function prism(x,y,z,radius,height,col,n=5,taper=1,lean=0){
      const base=[],cap=[];
      for(let i=0;i<n;i++){
        const a=TAU*i/n,dx=radius*cos(a),dy=radius*sin(a);
        base.push([x+dx,y+dy,z]);cap.push([x+dx*taper+lean,y+dy*taper,z+height]);
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        face(base[i],base[j],cap[j],cap[i],col,.74+.29*cos(TAU*(i+.5)/n+2.65)*sun);
        tri(cap[i],cap[j],[x+lean,y,z+height],col,1.16);
      }
    }
    function slab(x,y,z,dx,dy,dz,col,roof){
      const a=[x-dx,y-dy,z],b=[x+dx,y-dy,z],c=[x+dx,y+dy,z],d=[x-dx,y+dy,z];
      const top=[a,b,c,d].map(p=>[p[0],p[1],z+dz]);
      const [e,f,g,k]=top;
      face(a,b,f,e,col,.94);face(b,c,g,f,col,.68);face(c,d,k,g,col,.76);face(d,a,e,k,col,1.14);
      face(e,f,g,k,roof||col,1.1);
    }
    // Bake directional shadows to terrain samples; this is an illustration, not RF attenuation.
    const m=detail?144:48,ds=size/m,stride=m+1;
    const shade=new Float32Array(stride*stride);
    for(const [type,X,Y,,R,L] of w.objects){
      const x=X/100,y=Y/100,height=L/100;
      const radius=type==='block'?R/100:type==='tree'?2.8:1.85;
      const dx=.46*height*sun,dy=.30*height*sun;
      for(let j=max(0,floor((y-radius)/ds));j<=min(m,(y+dy+radius)/ds);j++){
        for(let i=max(0,floor((x-radius)/ds));i<=min(m,(x+dx+radius)/ds);i++){
          const a=i*ds-x,b=j*ds-y,t=max(0,min(1,(dx*a+dy*b)/(dx*dx+dy*dy+.01)));
          const dist=type==='block'?max(Math.abs(a-dx*t),Math.abs(b-dy*t)):Math.hypot(a-dx*t,b-dy*t);
          const k=j*stride+i;
          shade[k]=max(shade[k],sun*.45*max(0,min(1,1.6-1.45*dist/radius)));
        }
      }
    }
    const pts=[],colors={bamboo:0x739455,plain:0xa1b967,hills:0x819c62,city:0x748b85};
    for(let j=0;j<=m;j++)for(let i=0;i<=m;i++)pts.push([i*ds,j*ds,h(i*ds,j*ds)]);
    for(let j=0;j<m;j++)for(let i=0;i<m;i++){
      const k=j*stride+i,a=pts[k],b=pts[k+1],c=pts[k+stride],d=pts[k+stride+1];
      const x=i/m,y=j/m;
      const slope=((b[2]-a[2])*.58+(c[2]-a[2])*.36)/ds;
      const light=.97+.095*sin(x*25+y*16)+.06*cos(x*9-y*27)+.09*r()+min(.3,max(-.36,slope*.7))*sun;
      const ao=(shade[k]+shade[k+1]+shade[k+stride]+shade[k+stride+1])/4;
      let col=colors[kind];
      if(kind==='city'){
        const road=min(Math.abs(x*8-Math.round(x*8)),Math.abs(y*8-Math.round(y*8)));
        col=road<.08?0x364857:road<.14?0x8c9a9a:0x718883;
      }else if(kind==='bamboo'&&Math.abs(.5-x+.041*sin(y*9))<.018+.003*r())col=0xbca774;
      else if(kind==='hills'&&a[2]>w.config.relief*.72)col=0xa7ac81;
      tri(a,b,c,col,light-ao);tri(c,b,d,col,light-ao+.036*r());
    }
    // Visible cut edges show height above a common base plane.
    for(let i=0;i<m;i++){
      for(const [index,step,l] of [[i,1,1],[m*stride+i,1,.78],[i*stride,stride,1.16],[i*stride+m,stride,.81]]){
        const a=pts[index],b=pts[index+step];
        const lower=(p,z)=>[p[0],p[1],z];
        const p=lower(a,a[2]-.62),q=lower(b,b[2]-.62);
        face(a,b,q,p,0x678452,l);face(p,q,lower(b,-2.8),lower(a,-2.8),0x344947,l*(.92+r()*.1));
        face(lower(a,-2.8),lower(b,-2.8),lower(b,-3.15),lower(a,-3.15),0x54b5a9,l);
        face(lower(a,-3.15),lower(b,-3.15),lower(b,-4.5),lower(a,-4.5),0x192e38,l);
      }
    }
    if(detail&&kind!=='city'){
      for(let i=0;i<3600;i++){
        const x=.5+r()*(size-1),y=.5+r()*(size-1),a=h(x,y);
        if(i%39===0)prism(x,y,a-.28,.35+r()*.39,r()*.65+.34,0x818a76,5,.65);
        else tri([x-.11,y,a-.09],[x+.16,y,a-.09],[x+r()*.25,y+.12,a+.13+r()*.4],i%2?0xb4c259:0x526f39);
      }
    }
    for(const [type,X,Y,Z,R,L,id] of w.objects){
      const x=X/100,y=Y/100,z=Z/100,a=R/100,t=L/100;
      if(type==='block'){
        let low=z;
        for(const u of [-a,0,a])for(const v of [-a,0,a])low=min(low,h(x+u,y+v));
        const col=[0x798e9d,0xb9c7c2,0x688a99,0xb5aba0][id%4];
        slab(x,y,low-1,a,a,z-low+1+t,col,0xc2d0cf);
        slab(x,y,z+t,a*.53,a*.55,.4+id%4*.4,0x71818e,0xa5b6b7);
        if(detail){
          slab(x+a*.63,y-a*.65,z+t,.55,.56,.75,0x65808f);
          for(let f=2.7;f<t-.45;f+=3.25){
            slab(x,y,z+f,a+.03,a+.03,1.05,0x315970,0x4f6974);
          }
        }
      }else if(type==='bamboo'){
        const lean=(id%17-8)*.068;
        prism(x,y,z-.13,a,t,0x89a54c,detail?5:3,.55,lean);
        if(detail)for(let j=1;j<t*.65;j+=1.85)
          prism(x+lean*j/t,y,z+j,a*1.12,.10,0xb0c165,4);
        const branchCount=detail?12:6, blades=detail?5:3;
        const col=[0x5d933a,0x3e863e,0x519441,0x739f38,0x558c38,0x7cae42][id%6];
        for(let b=0;b<branchCount;b++){
          const u=b/branchCount,ang=b*2.4+id,level=t*(.38+u*.61);
          const origin=[x+lean*level/t,y,z+level],len=(1-u*.44)*(.8+r()*.66);
          const tip=[origin[0]+cos(ang)*len,origin[1]+sin(ang)*len,origin[2]+len*.68];
          tri(origin,tip,[tip[0],tip[1],tip[2]-.14],0x42642d);
          for(let v=0;v<blades;v++){
            const q=ang+v*2.4,rad=.58+r()*.95,dx=cos(q)*rad,dy=sin(q)*rad;
            const mid=[tip[0]+dx*.52,tip[1]+dy*.52,tip[2]+.25];
            const end=[tip[0]+dx,tip[1]+dy,tip[2]-r()*.88+u*.4];
            const lum=(.62+u*.52+r()*.25)-.14*cos(q)*sun;
            tri(tip,[mid[0]+dy*.23,mid[1]-dx*.23,mid[2]],end,col,lum);
            tri(tip,[mid[0]-dy*.16,mid[1]+dx*.16,mid[2]],end,col,lum*.83);
          }
        }
      }else{
        prism(x,y,z-.2,a,t*.7,0x57483c);
        for(let tier=0;tier<3;tier++)
          prism(x,y,z+t*(.26+tier*.19),t*(.31-tier*.052),t*.37,[0x256348,0x378250,0x61994e][tier],7,.04);
      }
    }
    return verts.data.subarray(0,verts.length);
  }
  class Float32List {
    constructor(){this.data=new Float32Array(262144);this.length=0;}
    add(p,r,g,b){
      if(this.length+6>this.data.length){
        const buf=new Float32Array(2*this.data.length);buf.set(this.data);this.data=buf;
      }
      let i=this.length,d=this.data;
      d[i++]=p[0];d[i++]=p[1];d[i++]=p[2];d[i++]=r;d[i++]=g;d[i++]=b;
      this.length=i;
    }
  }
  S.mesh=mesh;
})(globalThis.Swarm);
