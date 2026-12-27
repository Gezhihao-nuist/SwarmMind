(function(S){
  'use strict';
  const TAU=2*Math.PI;
  function line(g,p,q,col,width=1){
    g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.lineWidth=width;g.strokeStyle=col;g.stroke();
  }
  function spot(g,x,y,rx,ry,bg,edge,l=1){
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);
    if(bg){g.fillStyle=bg;g.fill();}
    if(edge){g.lineWidth=l;g.strokeStyle=edge;g.stroke();}
  }
  function label(g,x,y,key,fg){
    const w=key.length*7+13;
    g.fillStyle='#09212bee';g.strokeStyle=fg;g.lineWidth=1;
    g.beginPath();g.roundRect(x-w/2,y-8,w,16,4);g.fill();g.stroke();
    g.textAlign='center';g.textBaseline='middle';g.font='bold 11px Menlo, Consolas, monospace';
    g.fillStyle=fg;g.fillText(key,x,y+.5);
  }
  // Survey symbols deliberately keep a readable screen size at different scales.
  function quad(g,x,y,pitch,color){
    g.save();g.translate(x,y);g.scale(1,.64+pitch*.31);
    for(let i of [-1,1])for(let j of [-1,1]){
      const p=[10*i,9*j];
      line(g,[0,0],p,'#071c26',4);line(g,[0,0],p,'#a9c4cc',1.6);
      spot(g,...p,5.8,5.2,'#03242abf',color,1.1);
      line(g,[p[0]-3.7,p[1]+i*2],[p[0]+3.7,p[1]-i*2],'#ecffffbd',1.5);
      spot(g,...p,1.5,1.5,'#ffffff');
    }
    g.beginPath();g.roundRect(-5,-8,10,16,4);g.fillStyle='#f3fffb';g.fill();
    g.strokeStyle='#092533';g.lineWidth=1.6;g.stroke();
    g.fillStyle='#163544';g.fillRect(-3,-3,6,6);g.fillStyle=color;g.fillRect(-2,-2,4,2);
    g.restore();
  }
  function overlay(g,world,cam,layers,selected,history){
    const {size,project:P,width,height,a}=cam,side=size*100,targets=[];
    const ground=(x,y)=>S.elevation(world.heights,side,x*100,y*100)/100;
    g.clearRect(0,0,width,height);
    if(layers.grid){
      for(let dir=0;dir<2;dir++)for(let i=0;i<=12;i++){
        const boundary=i===0||i===12;
        g.beginPath();
        for(let j=0;j<=48;j++){
          const x=size*(dir?i/12:j/48),y=size*(dir?j/48:i/12),p=P(x,y,ground(x,y)+.02);
          if(j===0)g.moveTo(p[0],p[1]);else g.lineTo(p[0],p[1]);
        }
        g.strokeStyle=boundary?'#bdede09c':'#e7fff732';g.lineWidth=boundary?1.3:.8;g.stroke();
      }
    }
    if(history&&layers.U){
      const {frames,cursor}=history;
      const project=s=>P(s[1]/100,s[2]/100,s[3]/100);
      frames[cursor].forEach((s,i)=>{
        const active=s[0]===selected;
        if(layers.trails&&cursor){
          g.beginPath();
          for(let k=Math.max(0,cursor-(active?600:48));k<=cursor;k++){
            const [x,y]=project(frames[k][i]);g.lineTo(x,y);
          }
          g.lineJoin='round';g.lineCap='round';
          g.strokeStyle='#0429339e';g.lineWidth=active?5:3.8;g.stroke();
          g.strokeStyle=active?'#ffdc7c':'#79ffe6da';g.lineWidth=active?2.8:1.7;g.stroke();
        }
        if(active){
          g.save();g.setLineDash([5,5]);g.beginPath();
          for(let k=0;k<=96;k++){
            const t=TAU*k/96;
            const [x,y]=P(s[1]/100+30*Math.cos(t),s[2]/100+30*Math.sin(t),s[3]/100);
            g.lineTo(x,y);
          }
          g.closePath();g.fillStyle='#ffdc7c09';g.fill();g.lineWidth=1.3;g.strokeStyle='#ffda78bc';g.stroke();g.restore();
        }
      });
    }
    const arr=world.nodes.map(n=>({n,p:P(n[1]/100,n[2]/100,n[3]/100)}));
    const priority=o=>o.n[0]===selected?4:({P:0,U:1,G:2})[o.n[0][0]];
    arr.sort((l,r)=>priority(l)-priority(r)||r.p[2]-l.p[2]);
    for(const {n,p} of arr){
      const [id,X,Y,Z]=n,type=id[0],active=id===selected;
      if(!layers[type])continue;
      const [x,y]=p;
      if(x<-25||x>width+25||y<-25||y>height+25)continue;
      const color=n[7]?'#ff9657':active?'#ffda78':type==='G'?'#ffbd59':type==='U'?'#70ffe7':'#e5f9ff';
      const foot=P(X/100,Y/100,ground(X/100,Y/100));
      targets.push({id,x,y,n,radius:type==='P'?7:19});
      if(type==='P'){
        spot(g,x,y,3.2,3.2,color,'#194355',1.45);
      }else{
        g.setLineDash([3,3]);line(g,foot,p,color+'c8',1.25);g.setLineDash([]);
        spot(g,foot[0],foot[1],7,Math.max(a*7,2),'#00212866',color,1);
        if(type==='G'){
          line(g,[x-5,y+4],[x,y-17],'#ffcb6b',2.6);line(g,[x+5,y+4],[x,y-17],'#ffcb6b',2.6);
          spot(g,x,y-17,4,4,color,'#603e23');
          for(let r of [8,13])for(let f of [0,Math.PI]){
            g.beginPath();g.arc(x,y-17,r,f-.75,f+.75);g.strokeStyle=color;g.lineWidth=1.7;g.stroke();
          }
        }else quad(g,x,y,a,color);
      }
      if(active)spot(g,x,y,type==='P'?9:21,type==='P'?9:21,null,color,1.6);
      if((type==='G' || (type==='U'&&layers.labels&&world.config.drones<=20))||active)
        label(g,x,y-(type==='G'?39:type==='P'?21:26),id,color);
    }
    return targets;
  }
  S.overlay=overlay;
})(globalThis.Swarm);
