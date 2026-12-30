// Offline asset build. node ops/atlas.cjs <folder with XYZ PNG, GeoNames TSV and OSM responses>
'use strict';
const fs=require('node:fs'),{createCanvas,loadImage}=require('@napi-rs/canvas');
const src=process.argv[2];
for(const k of ['valley','city-kit','city','streets','planning','terrain','geodata'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm,G=S.Geo;
async function tile(z,x,y){
 const ctx=createCanvas(256,256).getContext('2d');
 ctx.drawImage(await loadImage(src+'/'+[z,x,y].join('-')+'.png'),0,0);
 return G.decode(ctx.getImageData(0,0,256,256).data);
}
async function build(){
 const samples=[];
 for(const preset of G.presets){
   const [name,x,y,d]=preset,h=await G.elevations(x,y,d,tile);
   const data=JSON.parse(fs.readFileSync(src+'/'+name.slice(0,2)+'.json','utf8'));
   const city=G.create(preset,h,data,'osm','2026-12-30'),g=city.geo;
   console.log(name,Math.min(...h),Math.max(...h),g.layout,city.streets.length,g.buildings.length,g.water.length,city.lots.length);
   samples.push(city);
 }
 const places=fs.readFileSync(src+'/places.tsv','utf8').trim().split('\n').map(line=>line.split('\t'))
   .filter(r=>G.within(+r[5],+r[4])).sort((a,b)=>b[14]-a[14]).map(r=>{
     const names=r[3].split(',').filter(n=>/^[一-龥]{2,12}$/.test(n));
     return [names.slice(0,4).join('|')||r[2],+r[5],+r[4],r[2]];
   });
 console.log(places.length,'places');
 fs.writeFileSync('frontend/geo-samples.js','// Mapzen terrain, OSM contributors, GeoNames. See docs/TERRAIN.md\n'+
   'globalThis.Swarm.samples='+JSON.stringify(samples)+';\nglobalThis.Swarm.places='+JSON.stringify(places)+';\n');
 const w=2816,h=1792,grid=new Float32Array(w*h);
 for(let y=0;y<7;y++)for(let x=0;x<11;x++){
   const raw=await tile(5,x+20,y+9);
   for(let j=0;j<256;j++)grid.set(raw.subarray(j*256,j*256+256),(256*y+j)*w+256*x);
 }
 const canvas=createCanvas(w,h),ctx=canvas.getContext('2d'),out=ctx.createImageData(w,h);
 const palette=[[-6000,38,77,95],[-2000,53,111,127],[-1,101,168,177],[0,126,177,144],[200,158,192,148],
   [900,196,207,157],[1700,221,209,166],[3000,201,174,141],[4400,178,155,141],[5500,219,217,203],[9000,255,255,255]];
 for(let i=0;i<w*h;i++){
   const z=grid[i],j=Math.max(1,palette.findIndex(a=>a[0]>=z)),a=palette[j-1],b=palette[j];
   const t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));
   const dx=(grid[i+1]-grid[i-1])||0,dy=(grid[i+w]-grid[i-w])||0;
   const m=z<0?1:Math.max(.54,Math.min(1.3,1+(dx+dy)/2600));
   for(let k=0;k<3;k++)out.data[4*i+k]=(a[k+1]*(1-t)+b[k+1]*t)*m;
   out.data[4*i+3]=255;
 }
 ctx.putImageData(out,0,0);
 fs.writeFileSync('frontend/relief.jpg',canvas.toBuffer('image/jpeg',93));
}
build().catch(e=>{console.error(e);process.exitCode=1;});
