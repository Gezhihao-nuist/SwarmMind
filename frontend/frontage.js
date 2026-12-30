// Planning layers are drawn in the same projection as the buildings.
(function(S){
'use strict';
const F=S.Streets;
const colors={r:'#7bc56f',t:'#46ae86',b:'#509acf',p:'#9bb65f',i:'#e4ae57',s:'#f5f7eb',h:'#e78071',d:'#ad8062'};
function lot(g,point,[x,y,a],fill,stroke){
 const u=Math.cos(a*Math.PI/180)*17.55,v=Math.sin(a*Math.PI/180)*17.55;
 g.beginPath();
 for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])g.lineTo(...point([x+i*u-j*v,y+i*v+j*u,1]));
 g.closePath();g.fillStyle=fill;g.fill();
 if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
}
function street(g,point,[x,y,u,v],color,width){
 g.beginPath();g.moveTo(...point([x,y,1]));g.lineTo(...point([u,v,1]));
 g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function plan(g,cam,c){
 const {point,s}=cam;
 for(const r of c.streets)street(g,point,r,'#f1e6cc',Math.max(2,(r[4]===1?16:24)*s));
 for(const r of c.streets)street(g,point,r,'#596d75',Math.max(1,(r[4]===1?12:19)*s));
 for(const p of c.lots)lot(g,point,p,colors[p[3]],'#ffffff77');
 lot(g,point,[...S.City.xy(c.gateway),0],'#0a504a','#fff');
}
function layer(g,cam,c,tool,b,plots,badge,risk){
 const {point,s}=cam;
 const road=tool==='road',cut=tool==='cut',clear=tool==='bulldoze';
 g.save();g.lineCap='round';
 if(road||tool==='gateway'){
   g.setLineDash([4,5]);
   const corners=[[0,0],[1000,0],[1000,1000],[0,1000],[0,0]];
   for(let i=0;i<4;i++)street(g,point,[...corners[i],...corners[i+1]],'#fff9',1.2);
   g.setLineDash([]);
   const nodes=road?[...new Set(c.streets.flatMap(F.edge))].map(F.xy):Array.from({length:121},(_,i)=>S.City.xy(i));
   for(const p of nodes){
     g.beginPath();g.arc(...point(p),2.15,0,Math.PI*2);g.fillStyle='#f7fff7';g.fill();
   }
 }else if(tool!=='view'&&!cut){
   for(const p of plots){
     if(!p[3]&&clear)continue;
     lot(g,point,p,p[3]?colors[p[3]]+'66':'#f1ffe74f','#ffffffe0');
   }
 }
 if(risk){
   const {links,access,route}=risk.g,tree=route();
   c.streets.forEach((r,i)=>street(g,point,r,i===risk.id?'#e64b2e':tree.next.has(links[i][0])?'#09ac99aa':'#e78f46ca',Math.max(3,s*9)));
   c.lots.forEach((p,i)=>{
     const e=access[i],ok=e>=0&&e!==risk.id&&tree.next.has(links[e][0]);
     if(p[3]!=='p')lot(g,point,p,ok?'#36cfac6f':'#ec572ea6','#ffffff99');
   });
   const r=c.streets[risk.id];
   if(r)badge(...point([(r[0]+r[2])/2,(r[1]+r[3])/2,15]),'假设中断','#bc432a');
 }
 if(b){
   const tint=clear||cut?'#ea542c':'#008773';
   if(b.rows){
     for(const r of b.rows)street(g,point,r,'#f6fff3de',Math.max(9,s*(r[4]===2?27:19)));
     for(const r of b.rows)street(g,point,r,tint,Math.max(5,s*(r[4]===2?22:14)));
     for(const n of [b.s,b.t]){
       g.beginPath();g.arc(...point(n),6,0,Math.PI*2);g.fillStyle='#fff';g.fill();g.strokeStyle=tint;g.lineWidth=2.8;g.stroke();
     }
   }
   if(b.id>=0)street(g,point,c.streets[b.id],tint,Math.max(6,s*14));
   if(b.selected)for(const p of b.selected)lot(g,point,p,tint+'ce','#fff');
   if(b.rect){
     const [x,y,u,v]=b.rect;
     g.beginPath();for(const p of [[x,y],[x,v],[u,v],[u,y]])g.lineTo(...point(p));
     g.closePath();g.setLineDash([5,4]);g.strokeStyle='#fff';g.lineWidth=1.5;g.stroke();g.setLineDash([]);
   }
   if(b.node!==undefined)lot(g,point,[...S.City.xy(b.node),0],tint,'#fff');
 }
 if(tool==='gateway')badge(...point([...S.City.xy(c.gateway),120]),'地面网关');
 if(tool==='s'||risk)for(const p of c.lots)if(p[3]==='s')badge(...point([...p.slice(0,2),15]),'安置点');
 g.restore();
}
S.Frontage={layer,plan};
})(globalThis.Swarm);
