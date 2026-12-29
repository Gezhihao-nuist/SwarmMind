// Cartographic display only. All simulation coordinates come from the shared frames.
(() => {
  'use strict';
  const D=Swarm.Dynamic, mint='#5af1c7', amber='#ffc371', red='#ff756d', ice='#e0f1ff';
  const circle=(g,x,y,r)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);};
  const line=(g,a,b)=>{g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();};
  const clip=(v,l,h)=>Math.max(l,Math.min(h,v));

  function landscape() {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=2800;
    const g=canvas.getContext('2d');
    g.scale(2,2); g.translate(200,200);
    let seed=7491;
    const rand=()=> (seed=seed*48271%2147483647)/2147483647;
    g.fillStyle='#142833';g.fillRect(-200,-200,1400,1400);
    g.strokeStyle='#28404a';g.lineWidth=1;
    for (let v=-200;v<=1200;v+=25) {
      line(g,[v,-200],[v,1200]);line(g,[-200,v],[1200,v]);
    }
    for (const [x,y] of [[-58,330],[1030,818],[270,1070],[790,-5]]) {
      for(let j=0;j<24;j++) {
        g.beginPath();
        for(let i=0;i<=120;i++) {
          const a=i*Math.PI/60, r=(9+j*9)*(1+.1*Math.sin(4*a)+.15*Math.cos(3*a)+.07*Math.sin(8*a));
          g.lineTo(x+r*Math.cos(a),y+r*Math.sin(a)*1.3);
        }
        g.fillStyle='#173436';g.strokeStyle='#2e5150';
        if(!j) g.fill();
        g.stroke();
      }
    }
    // River kept strictly between columns 4 and 5.
    const river=y=>450+7*Math.sin(y/73)+3*Math.sin(y/25);
    for (const [w,col] of [[70,'#235454'],[62,'#376979'],[58,'#174761'],[48,'#16405a']]) {
      g.lineWidth=w;g.strokeStyle=col;g.beginPath();
      for(let y=-200;y<1202;y+=3)g.lineTo(river(y),y);
      g.stroke();
    }
    g.lineWidth=1; g.strokeStyle='#39718a';
    for(let j=0;j<400;j++) {
      const y=rand()*1400-200,x=river(y)+(rand()-.5)*46;
      line(g,[x,y],[x,y+rand()*9]);
    }
    for(let y=0;y<10;y++) for(let x=0;x<10;x++) {
      if (x===4) continue;
      g.save();g.translate(x*100,y*100);
      const park=rand()<.17, high=rand()<.5, n=high?3:2;
      g.fillStyle=park?'#1a3936':'#1b303c';g.fillRect(2,2,96,96);
      if (park) {
        for(let h=0;h<60;h++){
          const a=rand()*82+9,b=rand()*82+9;
          g.fillStyle=h%2?'#234842':'#215048';circle(g,a,b,rand()*4+2);g.fill();
        }
        g.strokeStyle='#375c51';g.lineWidth=2;line(g,[5,10],[95,88]);
      } else {
        for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
          if(rand()<.13) continue;
          const x0=10+i*(80/n)+rand()*4,y0=10+j*(80/n)+rand()*4;
          const w=80/n-5-rand()*9,h=80/n-6-rand()*10;
          g.fillStyle='#122531';g.fillRect(x0+3,y0+5,w,h);
          g.fillStyle='#233b47';g.fillRect(x0,y0,w,h+3);
          g.fillStyle=rand()>.5?'#304755':'#2a424f';g.fillRect(x0,y0,w,h);
          g.fillStyle='#3a5362';g.fillRect(x0,y0,w,1.7);
          if (w>20) {g.fillStyle='#253b48';g.fillRect(x0+4,y0+5,w/4,5);}
        }
      }
      g.restore();
    }
    for (const [width,color] of [[10,'#142530'],[6,'#415865'],[3,'#344b58']]) {
      g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';
      for(let j=0;j<121;j++) for(const k of D.neighbours(j,false)) {
        if(k>j)line(g,[j%11*100,Math.floor(j/11)*100],[k%11*100,Math.floor(k/11)*100]);
      }
    }
    for(const y of [200,500,800]) {
      g.fillStyle='#688498';g.fillRect(401,y-7,98,14);
      g.fillStyle='#364f61';g.fillRect(401,y-4,98,8);
      g.fillStyle='#9cb1b9';for(let x=405;x<497;x+=10)g.fillRect(x,y,5,1);
    }
    g.strokeStyle='#8ea6af';g.lineWidth=1;g.setLineDash([8,9]);g.strokeRect(-10,-10,1020,1020);
    return canvas;
  }

  function setup(canvas,select) {
    const g=canvas.getContext('2d'), terrain=landscape();
    let W,H,dpr,side,ox,oy,size,zoom=1,cx=.5,cy=.5,drag,targets=[],radius;
    const point=p=>[ox+side*p[0]/size,oy+side*p[1]/size];
    function label(str,x,y,col=ice) {
      g.font='500 11px system-ui,sans-serif';g.textBaseline='middle';g.textAlign='center';
      const w=g.measureText(str).width+12;
      g.fillStyle='#071722eb';g.fillRect(x-w/2,y-9,w,18);
      g.fillStyle=col;g.fillText(str,x,y+.5);
    }
    function drone(x,y,color,picked) {
      g.save();g.translate(x,y);
      circle(g,0,0,radius+2);g.fillStyle='#071b26';g.fill();g.strokeStyle=color;
      if(picked){g.lineWidth=1.4;g.stroke();}
      g.lineWidth=1.6;const v=radius*.55;
      for(const a of [-v,v])for(const b of [-v,v]){
        line(g,[0,0],[a,b]);circle(g,a,b,radius*.29);g.stroke();
      }
      g.fillStyle=color;circle(g,0,0,2.3);g.fill();g.restore();
    }
    let state;
    function draw(st=state) {
      if(!st)return;
      state=st;
      const {sim,k,policy,focus,links,rings,tracks}=st;
      const f=sim.frames[k], a=f[policy], w=f.w;
      size=sim.data.request.size_m;
      W=canvas.clientWidth;H=canvas.clientHeight;dpr=Math.min(2,devicePixelRatio||1);
      if(!W||!H)return;
      if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){
        canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
      }
      g.setTransform(dpr,0,0,dpr,0,0);
      const top=matchMedia('(max-width:620px)').matches?76:58;
      side=Math.max(80,Math.min(W-44,H-top-55))*zoom;
      ox=W/2-cx*side;oy=(H+top-55)/2-cy*side;
      radius=clip(side/Math.sqrt(a.drones.length)/10,5.5,9);
      g.fillStyle='#0b1923';g.fillRect(0,0,W,H);
      g.strokeStyle='#162935';g.lineWidth=1;
      for(let x=ox%(side/10);x<W;x+=side/10)line(g,[x,0],[x,H]);
      for(let y=oy%(side/10);y<H;y+=side/10)line(g,[0,y],[W,y]);
      g.drawImage(terrain,ox-side*.2,oy-side*.2,side*1.4,side*1.4);
      const shade=g.createLinearGradient(0,0,0,H);
      shade.addColorStop(0,'#08151ff2');shade.addColorStop(Math.min(.85,top/H),'#08151f00');
      shade.addColorStop(.9,'#08151f00');shade.addColorStop(1,'#08151fec');
      g.fillStyle=shade;g.fillRect(0,0,W,H);
      if (rings) {
        a.drones.forEach((p,i)=>{
          if(a.parent[i]<0)return;
          circle(g,...point(p),115*side/size);g.fillStyle='#4cfbd011';g.fill();
          g.strokeStyle='#61efc565';g.lineWidth=1;g.stroke();
        });
      }
      for (const front of w.fronts) {
        const [x,y]=point([front,size/2]),r=side*.3;
        g.save();circle(g,x,y,r);g.fillStyle='#428ddd4d';g.fill();g.strokeStyle='#91c6ff';g.lineWidth=1.2;
        g.setLineDash([6,5]);g.stroke();g.setLineDash([]);g.clip();g.strokeStyle='#92d3ff75';
        for(let i=0;i<260;i++) {
          const px=x+r*((i*2381%997)/500-1),py=y+r*(((i*97+k*35)%991)/500-1);
          line(g,[px,py],[px-4,py+8]);
        }
        g.restore();label('风雨带 →',x,y-r+14,'#afdaff');
      }
      if(w.flood){
        const [x,y]=point([size*.45,size*.5]);
        g.fillStyle='#fd766861';g.fillRect(x-side*.05,y-7,side*.10,14);
        g.strokeStyle=red;g.lineWidth=3;
        line(g,[x-6,y-6],[x+6,y+6]);line(g,[x+6,y-6],[x-6,y+6]);
        label('中桥封闭',x,y+21,red);
      }
      targets=[];
      const gw=point([size/2,size/2]), drones=a.drones.map(point);
      const person=focus[0]==='P', index=Number(focus.slice(1))-1;
      let root=person?a.via[index]:index+1;
      const path=new Set();
      while(root>0 && !path.has(root)){path.add(root);root=a.parent[root-1];}
      if(links) {
        g.lineWidth=1.2;g.strokeStyle='#63dbc990';
        a.parent.forEach((v,i)=>{if(v>=0)line(g,drones[i],v?drones[v-1]:gw);});
      }
      g.lineWidth=2;g.strokeStyle=amber;
      for (const u of path) {
        const v=a.parent[u-1];
        if(v>=0)line(g,drones[u-1],v?drones[v-1]:gw);
      }
      if(tracks) {
        const trail=(get,col,width)=>{
          g.beginPath();g.strokeStyle=col;g.lineWidth=width;
          for(let i=Math.max(0,k-20);i<=k;i++)g.lineTo(...point(get(sim.frames[i])));
          g.stroke();
        };
        drones.forEach((_,i)=>trail(frame=>frame[policy].drones[i],'#6cfede80',1.5));
        trail(frame=>person?frame.people[index]:frame[policy].drones[index],amber,2.4);
      }
      if(person && a.via[index]){
        g.strokeStyle='#ffe091';g.lineWidth=2;g.setLineDash([4,3]);
        line(g,point(f.people[index]),drones[a.via[index]-1]);g.setLineDash([]);
      }
      const buckets=new Map();
      f.people.forEach((p,i)=>{
        const key=p.join(',');
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(i);
      });
      for(const members of buckets.values()){
        const i=members.includes(index)&&person?index:members[0], [x,y]=point(f.people[i]);
        const type=sim.kinds[i],r=type===0?3.6:3;
        targets.push([x,y,'P'+(i+1)]);
        g.save();g.translate(x,y);
        g.fillStyle=[amber,ice,'#c8a3ff'][type];g.strokeStyle='#10212e';g.lineWidth=1.1;
        if(type===0)g.rotate(Math.PI/4);
        if(type===1)circle(g,0,0,r);
        else {g.beginPath();g.rect(-r,-r,r*2,r*2);}
        g.fill();g.stroke();g.restore();
        if(!a.via[i]){circle(g,x,y,5.5);g.strokeStyle=red;g.lineWidth=1.6;g.stroke();}
        if(members.length>1)label(String(members.length),x,y-13);
      }
      for(const y of [.2,.5,.8]) {
        const [x0,y0]=point([size*.9,size*y]);
        label('✚ '+({0.2:'北',0.5:'中',0.8:'南'}[y]),x0+20,y0+15,mint);
      }
      g.fillStyle='#ffd888';g.fillRect(gw[0]-4,gw[1]-4,8,8);
      label('GW',gw[0]-15,gw[1]-18,amber);
      drones.forEach(([x,y],i)=>{
        const down=w.off.includes(i+1),picked=!person && index===i;
        const color=down?red:a.parent[i]<0?'#96a3ac':path.has(i+1)?amber:mint;
        drone(x,y,color,picked);
        if(down || zoom>1.7 || picked)label('U'+String(i+1).padStart(2,'0')+(down?' 离线':''),x,y+21,color);
        targets.push([x,y,'U'+(i+1)]);
      });
      if(person) {
        const [x,y]=point(f.people[index]);
        circle(g,x,y,9);g.strokeStyle=amber;g.lineWidth=2;g.stroke();
        label('P'+String(index+1).padStart(3,'0'),x,y-23,amber);
      }
      const length=[500,200,100,50,20,10,5,2,1].find(m=>side*m/size<88)||1;
      g.fillStyle='#c3d2dc';g.fillRect(14,H-53,side*length/size,2);
      g.font='11px system-ui';g.textAlign='left';g.fillText(length+' m',14,H-63);
      g.fillText('N ↑',14,top+12);
    }
    function magnify(f,x=W/2,y=H/2){
      const before=zoom;zoom=clip(zoom*f,1,5);
      cx=clip(cx+(x-W/2)*(1-before/zoom)/side,0,1);
      cy=clip(cy+(y-H/2)*(1-before/zoom)/side,0,1);
      if (zoom===1) cx=cy=.5;
      draw();
    }
    canvas.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.18:1/1.18,e.offsetX,e.offsetY);};
    canvas.onpointerdown=e=>{
      drag=[e.offsetX,e.offsetY,cx,cy];canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(!drag)return;
      cx=clip(drag[2]+(drag[0]-e.offsetX)/side,0,1);
      cy=clip(drag[3]+(drag[1]-e.offsetY)/side,0,1);
      draw();
    };
    canvas.onpointercancel=()=>{drag=null;};
    canvas.onpointerup=e=>{
      if(!drag)return;
      if(Math.hypot(e.offsetX-drag[0],e.offsetY-drag[1])<4) {
        let best=13,key;
        for(const [x,y,id] of targets){
          const d=Math.hypot(x-e.offsetX,y-e.offsetY);
          if(d<=best){best=d;key=id;}
        }
        if(key)select(key);
      }
      drag=null;
    };
    return {draw,magnify,fit(){cx=cy=.5;zoom=1;draw();},
      locate(p){cx=p[0]/size;cy=p[1]/size;zoom=Math.max(zoom,2);draw();}};
  }
  Swarm.dynamicMap=setup;
})();
