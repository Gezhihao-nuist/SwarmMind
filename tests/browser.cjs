// End-to-end acceptance for a fresh local test service. No personal browser profile.
const {chromium}=require('playwright'), fs=require('node:fs'), assert=require('node:assert/strict');
const port=Number(process.argv[2]);assert(Number.isInteger(port)&&port>0&&port<=65535);
(async()=>{
 const browser=await chromium.launch({headless:true});
 const errors=[];
 try{
   fs.mkdirSync('runs',{recursive:true});
   const p=await browser.newPage({viewport:{width:1440,height:880}});
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto('http://127.0.0.1:'+port+'/');
   const ready=()=>p.getByText('后端已核对',{exact:true}).waitFor({timeout:10000});
   await ready();
   await p.waitForFunction(()=>document.querySelector('#mode').textContent.includes('三角面'));
   console.log('Renderer:',await p.locator('#mode').textContent());
   await p.screenshot({path:'runs/default.png'});
   await p.locator('#rate').selectOption('8');
   await p.locator('#run').click();
   await p.waitForFunction(()=>Number(document.querySelector('#timeline').max)>=12);
   await p.locator('#compare').click();
   await p.getByText(/与 Python 逐帧一致/).waitFor({timeout:10000});
   const steps=Number(await p.locator('#timeline').getAttribute('max'));
   const download=p.waitForEvent('download');await p.locator('#trace').click();
   await (await download).saveAs('runs/trace.json');
   assert.equal(JSON.parse(fs.readFileSync('runs/trace.json','utf8')).steps,steps);
   await p.locator('#restart').click();
   assert.equal(await p.locator('#time').textContent(),'0.0 s');
   await p.locator('#file').setInputFiles('runs/trace.json');
   await p.getByText(/按运行回放/).waitFor();
   assert.equal(Number(await p.locator('#timeline').getAttribute('max')),steps);
   await p.locator('#single').click();
   assert.equal(await p.locator('#time').textContent(),'0.5 s');
   await p.screenshot({path:'runs/motion.png'});
   await p.locator('[data-kind="city"]').click();await ready();
   assert.equal(await p.locator('#name').textContent(),'城市街区');
   await p.locator('#top').click();
   await p.waitForFunction(()=>document.querySelector('#top').getAttribute('aria-pressed')==='true');
   const wait=p.waitForEvent('download');await p.locator('#export').click();
   const file=await wait;await file.saveAs('runs/export.json');
   assert.equal(JSON.parse(fs.readFileSync('runs/export.json','utf8')).config.kind,'city');
   await p.locator('#file').setInputFiles('examples/bamboo-2026.json');
   await p.waitForFunction(()=>document.querySelector('#name').textContent==='竹林山谷');
   await ready();await p.setViewportSize({width:1280,height:720});
   await p.screenshot({path:'runs/import.png'});
   await p.locator('#network').click();
   await p.getByText('60 / 60 人可达网关').waitFor();
   await p.screenshot({path:'runs/network.png'});
   await p.locator('#cut').click();
   await p.getByText('0 / 60 人可达网关',{exact:true}).waitFor();
   assert.equal(await p.locator('#accessPct').textContent(),'98.3%');
   await p.screenshot({path:'runs/fault.png'});
   await p.locator('#radioCheck').click();
   await p.getByText(/通信与 Python 一致/).waitFor({timeout:10000});
   for(const [id,name] of [['radioJson','radio.json'],['radioCsv','users.csv']]){
     const download=p.waitForEvent('download');await p.locator('#'+id).click();
     await (await download).saveAs('runs/'+name);
   }
   const radio=JSON.parse(fs.readFileSync('runs/radio.json','utf8'));
   assert.equal(radio.stats.isolated,59);
   assert.equal(fs.readFileSync('runs/users.csv','utf8').trim().split('\n').length,61);
   await p.locator('#restoreRadio').click();
   await p.getByText('60 / 60 人可达网关').waitFor();
   await p.locator('#single').click();
   await p.locator('#radioCheck').click();
   await p.getByText('第 1 步通信与 Python 一致').waitFor({timeout:10000});
   await p.locator('#file').setInputFiles('runs/radio.json');
   await p.getByText('已核对第 0 步通信快照').waitFor();
   assert.equal(await p.locator('#failed').inputValue(),'U02');
   assert.equal(await p.locator('#time').textContent(),'0.0 s');
   await p.locator('#orbit').click();
   assert(await p.locator('#networkPane').isHidden());
   await p.locator('#deployTab').click();
   await p.getByText('已完成三组对照',{exact:true}).waitFor();
   assert.equal(await p.locator('#dLive').textContent(),'59 / 60');
   await p.screenshot({path:'runs/deploy.png'});
   await p.locator('#dJump').click();
   assert.equal(await p.locator('#dLive').textContent(),'0 / 60');
   await p.locator('#dPrev').click();
   assert.equal(await p.locator('#dLive').textContent(),'60 / 60');
   await p.locator('#dPolicy1').click();
   assert.equal(await p.locator('#dTime').textContent(),'4.5 s');
   await p.locator('#dVerify').click();
   await p.getByText('三组实验与 Python 逐帧一致',{exact:true}).waitFor({timeout:30000});
   for(const [id,name] of [['dJson','deploy.json'],['dCsv','metrics.csv'],['dTrace','agents.csv']]){
     const event=p.waitForEvent('download');await p.locator('#'+id).click();
     await (await event).saveAs('runs/'+name);
   }
   for(const [name,length,cols] of [['metrics',364,11],['agents',3631,12]]){
     const lines=fs.readFileSync('runs/'+name+'.csv','utf8').trim().split('\n');
     assert.equal(lines.length,length);
     assert(lines.every(l=>l.split(',').length===cols));
   }
   await p.locator('#file').setInputFiles('runs/deploy.json');
   await p.getByText('已核对并导入三组实验',{exact:true}).waitFor();
   await p.locator('#dExit').click();
   assert.equal(await p.locator('#time').textContent(),'0.0 s');
   assert.deepEqual(errors,[]);console.log('HTTP browser smoke PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
