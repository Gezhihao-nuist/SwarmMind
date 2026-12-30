// node ops/regions.cjs <directory containing TileJSON, XYZ pbf, Terrarium png and region names>
'use strict';
const fs=require('node:fs'),{createCanvas,loadImage}=require('@napi-rs/canvas');
for(const k of ['valley','city-kit','city','streets','planning','terrain','geodata','vector-lib','region'])require('../frontend/'+k+'.js');
const S=globalThis.Swarm,G=S.Geo,R=S.Region,dir=process.argv[2],version=JSON.parse(fs.readFileSync(dir+'/tile.json')).tiles[0].split('/')[4];
async function tile(z,x,y){
 const ctx=createCanvas(256,256).getContext('2d');
 ctx.drawImage(await loadImage(dir+'/'+[z,x,y].join('-')+'.png'),0,0);
 return G.decode(ctx.getImageData(0,0,256,256).data);
}
async function main(){
 const samples=[];
 for(const p of [...G.presets,['乌鲁木齐',87.62,43.82,1000],['海口',110.34,20.03,1000]]){
   const [name,x,y,d]=p,b=R.extent(x,y,d);
   const tiles=b.keys.map(key=>[...key,R.read(fs.readFileSync(dir+'/'+key.join('-')+'.pbf'))]);
   const heights=await G.elevations(x,y,d,tile);
   const c=R.create(p,heights,tiles,version,'2026-12-30'),g=c.geo,m=g.context;
   console.log(name,g.layout,tiles.length,'tiles',Math.min(...heights),Math.max(...heights),'m',m.roads.length,'roads',g.buildings.length,'buildings',m.lakes.length,'water',m.green.length,'green',c.streets.length,'paths',c.lots.length,'anchors');
   if(samples.length<3)samples.push(c);
 }
 fs.writeFileSync('frontend/regions.js','// OpenFreeMap, OpenMapTiles, © OpenStreetMap contributors. Mapzen DEM. See docs/REGION.md\nglobalThis.Swarm.regions='+JSON.stringify(samples)+';\n');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
