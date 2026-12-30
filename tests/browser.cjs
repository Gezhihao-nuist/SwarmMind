// W11 integration checks. Run via ops/browser.py with a disposable loopback server.
'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), assert=require('node:assert/strict');
const port=Number(process.argv[2]);assert(Number.isInteger(port)&&port>0&&port<=65535);
(async()=>{
  const browser=await chromium.launch({headless:true});
  const errors=[];
  try{
    fs.mkdirSync('runs',{recursive:true});
    const url='http://127.0.0.1:'+port;
    const p=await browser.newPage({viewport:{width:1280,height:720},acceptDownloads:true});
    p.setDefaultTimeout(15000);
    p.on('pageerror',e=>errors.push(e.message));
    const read=id=>p.locator('#'+id).textContent();
    const click=id=>p.locator('#'+id).click();
    const open=name=>p.locator('nav [data-open="'+name+'"]').click();
    const capture=async(id,ext)=>{
      const pending=p.waitForEvent('download');
      await click(id);
      const file='runs/mission.'+ext;
      await (await pending).saveAs(file);
      return fs.readFileSync(file,'utf8');
    };
    const body=await (await p.request.get(url+'/')).text();
    for(const entry of ['index','dynamic','rescue','lab','demo']){
      assert.equal(await (await p.request.get(url+'/'+entry+'.html')).text(),body);
    }
    await p.goto(url+'/');
    assert.equal(await read('cityName'),'晴湾新城');
    await click('changeCity');
    await p.locator('[data-city="blank"]').click();
    await click('plan');
    await p.mouse.move(546,285);
    await p.mouse.down();await p.mouse.move(905,285,{steps:6});await p.mouse.up();
    assert.equal(await read('roadStat'),'0.8 km');
    await p.locator('[data-brush="r"]').click();await p.mouse.click(566,262);
    await p.locator('[data-brush="s"]').click();await p.mouse.click(882,308);
    assert.equal(await read('shelterStat'),'1 处');
    await click('undo');assert.equal(await read('shelterStat'),'0 处');
    await click('redo');assert.equal(await read('shelterStat'),'1 处');
    const draft=JSON.parse(await capture('saveCity','city.json'));
    assert.equal(draft.request.city.streets.length,9);
    await click('launch');await click('editCity');
    assert.match(await read('zoneStat'),/^2 \/ [0-9]+$/);
    await click('changeCity');await p.locator('[data-city="harbor"]').click();
    await click('launch');await click('reset');
    assert.equal(await read('served'),'240 / 240');
    await p.locator('#pins button[aria-label*="故障"]').click();
    assert.equal(await read('stamp'),'03:00');
    assert.equal(await read('online'),'24 / 25');
    for(const id of ['plan','orbit']){
      await click(id);
      assert.equal(await p.locator('#'+id).getAttribute('aria-pressed'),'true');
      assert.equal(await read('stamp'),'03:00');
      assert.equal(await read('served'),'240 / 240');
    }
    await p.screenshot({path:'runs/mission.png'});
    await open('compare');
    await p.locator('[data-policy="hold"]').click();
    assert.equal(await read('served'),'240 / 240');
    assert.equal((await capture('export','csv')).trim().split(/\r?\n/).length,603);
    await click('worst');
    assert.match(await read('detail'),/失联 24 s/);
    assert.match(await read('identity'),/P[0-9]+/);
    await open('other');
    const data=JSON.parse(await capture('save','json'));
    assert.deepEqual(data,require('../evidence/W11/bay.json'));
    await click('verify');
    await p.getByText(/两种策略共 602 帧指标一致/).waitFor({timeout:25000});
    await open('settings');
    await p.selectOption('#range','2000');
    await p.fill('#users','96');
    await p.selectOption('#preset','clear');
    await click('apply');
    assert.equal(await read('size'),'2 km');
    assert.equal(await read('stamp'),'00:00');
    assert.equal(await read('online'),'64 / 64');
    await open('events');
    await p.selectOption('#when','120');
    await p.locator('[data-kind="storm"]').click();
    assert.equal(await read('weather'),'风雨');
    assert.equal(await read('stamp'),'02:00');
    await click('step');
    assert.equal(await read('stamp'),'02:02');
    await open('other');
    await p.setInputFiles('#file','runs/mission.json');
    await p.getByText('已核对全部 602 帧指标').waitFor();
    assert.equal(await read('size'),'1 km');
    await click('play');
    await p.waitForFunction(()=>+document.querySelector('#time').value>0);
    await click('play');
    await click('reset');
    assert.equal(await read('stamp'),'00:00');
    for(const width of [1024,390]){
      await p.setViewportSize({width,height:800});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await open('settings');
      assert.ok(await p.locator('#apply').isVisible());
      await click('close');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS unified mission, two views, event editing, tracking, JSON, CSV, Python, layout');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
