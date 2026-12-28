// Offline, deterministic inspection of the same heatmap code used by the UI.
const fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas');
for(const file of ['world','radio','network'])require('../frontend/'+file);
const S=globalThis.Swarm,out=process.argv[2]||'runs';
fs.mkdirSync(out,{recursive:true});
for(const [name,kind,failed] of [['baseline','bamboo',''],['relay-cut','bamboo','U02'],['city','city','']]){
  const w=S.generate({...S.defaults,kind,...(kind==='city'?{relief:2,density:75}:{})});
  const result=S.radioFrame(w,'patrol',0,{...S.radioDefaults,failed});
  const c=createCanvas(780,800);
  S.radioMap(c,780,800,1,w,result,'P001');
  fs.writeFileSync(out+'/'+name+'.png',c.toBuffer('image/png'));
  console.log(name, result.stats.served, result.stats.isolated, result.stats.outage);
}
