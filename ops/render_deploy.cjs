// Numerical figure from the versioned W04 case, using the application's actual W03 grid renderer.
const assert=require('node:assert/strict'),fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas');
for(const file of ['world','motion','radio','network','deploy'])require('../frontend/'+file);
const S=globalThis.Swarm,D=S.deployment,spec=require('../examples/deploy.json');
const dir=process.argv[2]||'runs';
(async()=>{
  const {world,report,frames}=await D.experiment(spec);
  assert.deepEqual(report,require('../evidence/W04/default.json'));
  const {steps,fault_step:k,config,radio}=spec;
  const c=createCanvas(1560,1010),g=c.getContext('2d');
  const colors=['#a7bfff','#ffc375','#67f0d1'],names=['固定悬停','局部贪心','回传协同'];
  const light='#eef7fb',dim='#9eb8ca';
  function text(t,x,y,size,color=light,weight=400,align='left'){
    g.fillStyle=color;g.font=(weight>=600?'bold ':'')+size+'px "PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif';
    g.textBaseline='middle';g.textAlign=align;g.fillText(t,x,y);
  }
  function line(a,b,x,y,color){
    g.beginPath();g.moveTo(a,b);g.lineTo(x,y);g.strokeStyle=color;g.lineWidth=1;g.stroke();
  }
  g.fillStyle='#0a1722';g.fillRect(0,0,c.width,c.height);
  text('中继故障后的网络恢复',38,45,32,light,650);
  text(S.names[config.kind]+'    /    种子 '+config.seed+'    /    '+config.drones+' 架无人机    /    '+config.users+' 位用户',1520,45,19,dim,400,'right');
  line(38,86,1522,86,'#385365');
  report.runs.forEach(({summary:s},i)=>{
    const x=18+i*512,t=steps;
    const scene=D.scene(world,frames[i][t]);
    const data=S.radioFrame(scene,'hover',t,radio);
    assert.equal(data.stats.served,s.end_served);
    const map=createCanvas(496,484);S.radioMap(map,496,484,1,scene,data,'');
    g.drawImage(map,x,170);
    text(names[i],x+18,124,23,colors[i],650);
    text('末帧有效  '+s.end_served+' / '+config.users+' 人',x+476,124,21,light,600,'right');
    text('平均覆盖 '+s.average_pct.toFixed(1)+'%     ·     总航程 '+s.distance_m.toFixed(1)+' m',x+18,157,17,dim);
    if(i<2)line(x+506,102,x+506,653,'#294455');
  });
  line(38,667,1522,667,'#385365');
  text('有效覆盖率',38,701,22,light,650);
  text('第 '+k+' 步断开 '+radio.failed+'    /    每步 0.5 秒    /    信标门限比业务低 6 dB',1520,701,17,dim,400,'right');
  const x=t=>104+1330*t/steps,y=n=>938-180*n/config.users;
  for(const pct of [0,25,50,75,100]){
    const yy=y(pct*config.users/100);line(x(0),yy,x(steps),yy,'#273d50');
    text(pct+'%',86,yy,16,dim,400,'right');
  }
  for(let t=0;t<=steps;t+=20)text((t/2)+' s',x(t),967,16,dim,400,'center');
  g.setLineDash([5,5]);line(x(k),740,x(k),944,'#ffc375');g.setLineDash([]);
  text('故障',x(k),728,15,'#ffc375',500,'center');
  report.runs.forEach(({series,summary:s},i)=>{
    g.beginPath();g.strokeStyle=colors[i];g.lineWidth=3.3;
    series.forEach(r=>g.lineTo(x(r.step),y(r.served)));g.stroke();
    text((100*s.end_served/config.users).toFixed(1)+'%',1448,y(s.end_served),17,colors[i],600);
  });
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(dir+'/comparison.png',c.toBuffer('image/png'));
})().catch(e=>{console.error(e);process.exitCode=1;});
