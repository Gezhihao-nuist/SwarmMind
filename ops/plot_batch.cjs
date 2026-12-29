// Plot the archived measured percentages and paired differences at their numeric positions.
const fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas');
const dir=process.argv[2]||'runs';
fs.mkdirSync(dir,{recursive:true});
const d=require('../evidence/W05/groups.json'),src=require('../evidence/W05/validation.json');
const c=createCanvas(1660,904),g=c.getContext('2d');
const ink='#152f41',mute='#476078',col=['#879ab0','#c05d1c','#027b70'];
function text(t,x,y,size=26,color=ink,bold=false,align='left'){
  g.font=(bold?'bold ':'')+size+'px "Hiragino Sans GB","Microsoft YaHei",sans-serif';
  g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(t,x,y);
}
function box(x,y,w,h,fill){g.fillStyle=fill;g.fillRect(x,y,w,h);}
function dot(x,y,r,fill){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();}
box(0,0,c.width,c.height,'#ffffff');
text('不同环境下的平均有效覆盖率',24,46,36,ink,true);
text('每类环境 24 组，统计事件帧至末帧',24,98,25,mute);
['固定悬停','局部贪心','回传协同'].forEach((s,i)=>{box(30+255*i,151,24,24,col[i]);text(s,69+255*i,163,26);});
for(const x of [0,25,50,75,100]){
  box(126+5.95*x,205,1,582,'#d7e1e7');
  text(x+'%',126+5.95*x,820,23,mute,false,'center');
}
['bamboo','plain','city','hills'].forEach((key,i)=>{
  const y=260+i*150;
  text(['竹林','平原','城市','丘陵'][i],25,y+9,30,ink,true);
  ['fixed','greedy','cooperative'].forEach((a,j)=>{
    const v=d.kind[key][a].average_pct,w=v*5.95;
    box(126,y-40+37*j,w,25,col[j]);
    text(v.toFixed(2),137+w,y-27+37*j,24,ink,j===2);
  });
});
box(846,24,2,838,'#d7e1e7');
text('协同相对贪心的覆盖率差值',900,46,36,ink,true);
text('按种子分组，每个种子平均 12 组，单位为百分点',900,98,25,mute);
const delta=src.summary.cooperative.delta_pp,x=v=>1030+v*14;
text('全部 96 组的配对均值  +'+delta.toFixed(2),900,163,28,col[2],true);
for(const n of [0,10,20,30]){
  box(x(n),205,1,582,'#d7e1e7');text(n,x(n),820,23,mute,false,'center');
}
for(let h=205;h<787;h+=14)box(x(delta),h,3,8,col[1]);
Object.entries(d.seed).forEach(([k,v],i)=>{
  const y=243+72*i,a=v.cooperative.delta_pp;
  text(k,916,y,26);box(x(0),y-2,x(a)-x(0),4,'#acd8ce');dot(x(a),y,10,col[2]);box(x(a)+17,y-14,90,28,'#fff');text('+'+a.toFixed(2),x(a)+19,y,24,ink,true);
});
text('差值为正表示协同组平均覆盖率更高，组内仍可能存在反例。',900,871,22,mute);
fs.writeFileSync(dir+'/paired.png',c.toBuffer('image/png'));
