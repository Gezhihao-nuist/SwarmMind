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
   assert.deepEqual(errors,[]);console.log('HTTP browser smoke PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
