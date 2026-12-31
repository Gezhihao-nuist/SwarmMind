// W13 integration checks. Run via ops/browser.py with a disposable loopback server.
'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), assert=require('node:assert/strict');
const port=Number(process.argv[2]);assert(Number.isInteger(port)&&port>0&&port<=65535);
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.SWARMMIND_CHROMIUM||undefined});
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
    assert.ok(await p.locator('#geoDialog').isVisible());
    // Dynamic layer switches must not shadow status fields or any other control.
    const duplicateIds=await p.locator('[id]').evaluateAll(nodes=>{
      const ids=nodes.map(n=>n.id);
      return ids.filter((id,index)=>ids.indexOf(id)!==index);
    });
    assert.deepEqual(duplicateIds,[]);
    assert.ok(await p.locator('#geoCreate').isDisabled());
    await p.locator('#geoSamples button').nth(1).click();
    // Exercise image and geometry controls offline. A test-only orthophoto
    // uses a bundled PNG and a synthetic world file covering the whole site.
    const shape={type:'FeatureCollection',features:[{type:'Feature',properties:{height:25},
      geometry:{type:'Polygon',coordinates:[[[118.847,32.071],[118.849,32.071],
      [118.849,32.073],[118.847,32.073],[118.847,32.071]]]}}]};
    const initial=await read('geoStatus');
    await p.setInputFiles('#outlineFile',{name:'outline.geojson',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(shape))});
    await p.getByText(/本地建筑 · 高程/).waitFor();
    assert.match(await read('geoStatus'),/· 1 个建筑轮廓/);
    await click('resetOutlines');assert.equal(await read('geoStatus'),initial);
    const png=fs.readFileSync('frontend/tile-b0.png'),sx=.05/png.readUInt32BE(16),sy=-.05/png.readUInt32BE(20);
    const world=[sx,0,0,sy,118.823+sx/2,32.097+sy/2].join('\n');
    await p.setInputFiles('#orthoFiles',[
      {name:'test.png',mimeType:'image/png',buffer:png},
      {name:'test.pgw',mimeType:'text/plain',buffer:Buffer.from(world)}]);
    await p.getByText('本地正射影像',{exact:true}).waitFor();
    await click('rawPhoto');assert.equal(await read('rawPhoto'),'恢复叠加');
    await click('rawPhoto');assert.equal(await read('rawPhoto'),'对照原图');
    await click('loadOrtho');assert.equal(await p.locator('#rawPhoto').isVisible(),false);
    await p.route('https://tiles.maps.eox.at/**',r=>r.abort());
    await click('atlasPhoto');await p.getByText('重试影像').waitFor();
    assert.equal(await read('geoStatus'),initial);
    await p.fill('#geoInput','180,0');
    assert.ok(await p.locator('#geoCreate').isDisabled());
    await p.fill('#geoInput','');
    await p.fill('#fleetCount','7');await p.fill('#personCount','87');
    await click('geoCreate');
    await p.locator('#geoDialog').waitFor({state:'hidden'});
    await click('reset');
    await click('modelOnly');
    assert.equal(await read('modelOnly'),'返回演练');
    assert.equal(await p.locator('#summary').isVisible(),false);
    await click('modelOnly');
    assert.equal(await read('stamp'),'00:00');
    assert.equal(await read('online'),'7 / 7');
    assert.match(await read('served'),/\/ 87$/);
    await click('editCity');
    assert.equal(await p.inputValue('#fleetCount'),'7');
    await p.setInputFiles('#file','examples/bay.json');
    await p.locator('#geoDialog').waitFor({state:'hidden'});
    await click('reset');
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
    await p.fill('#uavs','64');await p.fill('#users','96');
    await p.selectOption('#preset','clear');
    await click('apply');
    assert.equal(await read('size'),'2 km');
    assert.equal(await read('stamp'),'00:00');
    assert.equal(await read('online'),'64 / 64');
    await open('events');
    await p.selectOption('#when','120');
    await p.locator('[data-kind="storm"]').click();
    assert.equal(await read('weather'),'风雨');
    await p.locator('[data-open="layers"]').click();
    const weatherLayer=p.locator('#layer-weather');
    assert.ok(await weatherLayer.isChecked());
    await weatherLayer.uncheck();
    assert.equal(await read('weather'),'风雨');
    await weatherLayer.check();
    await click('close');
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
