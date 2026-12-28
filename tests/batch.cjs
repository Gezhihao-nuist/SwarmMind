const assert=require('node:assert/strict'),fs=require('node:fs');
for(const f of ['world','motion','radio','deploy','batch'])require('../frontend/'+f);
const B=Swarm.batch,plan=require('../examples/batch.json');
(async()=>{
  assert.equal(B.check(plan),96);
  for(const change of [{kinds:['toString']},{faults:['U88']},{seeds:[1,1]},{seeds:[true]},{steps:125},{fault_step:0}]){
    assert.throws(()=>B.check({...plan,...change}));
  }
  assert.equal(await B.execute(plan,()=>{},()=>false),null);
  const r=await B.execute(plan);
  if(process.argv.includes('--capture'))fs.writeFileSync('../js-check.json',JSON.stringify(r));
  const saved=require('../evidence/W05/validation.json');
  require('../frontend/archive.js');assert.deepEqual(Swarm.archive,saved);
  assert.equal(saved.rows.length,r.rows.length);
  for(let i=0;i<r.rows.length;i++)assert.deepEqual(r.rows[i],saved.rows[i]);
  assert.deepEqual(r.summary,saved.summary);
  assert(B.same(r,saved));
  saved.rows[0].holds+=1;assert(!B.same(r,saved));
  const lines=B.csv(r).trim().split('\r\n');assert.equal(lines.length,769);
  assert(lines.every(l=>l.split(',').length===17));
  console.log('PASS: 96 scenarios, 768 matched summaries, 8 aggregates, 17 CSV fields, rejection and cancellation');
})().catch(e=>{console.error(e);process.exitCode=1;});
