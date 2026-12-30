// W09-U. Identical scene, propagation and event stream in both camera modes.
(function(S){
  'use strict';
  const schema='swarmmind.mission/1',citySchema='swarmmind.mission/2';
  class Radio {
    constructor(c) {
      for(const [k,min,max] of [['access_dbm',5,20],['backhaul_dbm',15,30]]) {
        if(!Number.isInteger(c[k])||c[k]<min||c[k]>max)throw Error('发射功率超出范围');
      }
      const cfg={...S.radioDefaults,...c};
      this.dz=c.city?110.5:66.5;this.fraction=c.city ? .9 : .7;
      if(c.city)this.gateway=S.City.xy(c.city.gateway,c.size_m/10);
      this.access=S.band(cfg,false);
      this.back=S.band(cfg,true);
      const budget=(band,threshold)=>Math.floor(10**((band(10000,false).snr_db-threshold)/10));
      this.radius=budget(this.access,24)-this.dz**2;
      const limit=budget(this.back,23);
      this.relay=[limit-(c.city?64:256),limit];
      this.cell=c.size_m/10;
      this.grid=Array.from({length:100},()=>[]);
      const k=c.size_m/1000;
      this.free=!!c.city?.streets;
      for(const [x,y,u,v,h] of (c.city?S.City.blocks(c.city):S.buildings)){
        const box=[(x-u)*k,(x+u)*k,(y-v)*k,(y+v)*k,(h-1.5)/this.dz];
        for(let j=Math.max(0,Math.floor((y-v)/100));j<=Math.min(9,Math.floor((y+v)/100));j++)
          for(let i=Math.max(0,Math.floor((x-u)/100));i<=Math.min(9,Math.floor((x+u)/100));i++)this.grid[j*10+i].push(box);
      }
    }
    shadow(p,q){
      const [x,y]=p,dx=q[0]-x,dy=q[1]-y,d=this.cell;
      if(!this.free&&((!dx && x%d===0)||(!dy&&y%d===0)))return false;
      const u=x+this.fraction*dx,v=y+this.fraction*dy;
      for(let j=Math.floor(Math.min(y,v)/d);j<=Math.min(9,Math.floor(Math.max(y,v)/d));j++){
        for(let i=Math.floor(Math.min(x,u)/d);i<=Math.min(9,Math.floor(Math.max(x,u)/d));i++){
          for(const box of this.grid[j*10+i]){
            let low=0,t=box[4];
            if(dx){
              const m=(box[0]-x)/dx,n=(box[1]-x)/dx;
              low=Math.max(0,Math.min(m,n));t=Math.min(t,Math.max(m,n));
              if(t<low)continue;
            }else if(x<box[0]||x>box[1])continue;
            if(dy){
              const m=(box[2]-y)/dy,n=(box[3]-y)/dy;
              if(Math.max(low,Math.min(m,n))<=Math.min(t,Math.max(m,n)))return true;
            }else if(y>=box[2]&&y<=box[3])return true;
          }
        }
      }
      return false;
    }
    cost(p,q,r){
      if(r>this.radius||!this.shadow(p,q))return r;
      return Math.round((r+this.dz**2)*10**1.2)-this.dz**2;
    }
    margin(r){return this.access((r+this.dz**2)*10000,false).sinr_db-24;}
    associate(p,drones,parent,old,pending,best,r,prev){
      if(r>this.radius)return [0,0,null];
      if(this.cost(p,drones[best-1],r)>r){
        this.blocked++;
        best=0;r=1e8;
        for(let j=0;j<drones.length;j++){
          if(parent[j]<0)continue;
          const a=drones[j];
          let z=(p[0]-a[0])**2+(p[1]-a[1])**2;
          if(z<r){
            z=this.cost(p,a,z);
            if(z<r&&z<=this.radius){best=j+1;r=z;}
          }
        }
        if(!best)return [0,0,null];
      }
      if(old&&old!==best&&prev<=this.radius)prev=this.cost(p,drones[old-1],prev);
      if(old&&old!==best&&prev<=this.radius){
        if(r+1600>prev){best=old;r=prev;}
        else if(pending!==best)return [old,best,this.margin(prev)];
      }
      return [best,0,this.margin(r)];
    }
  }
  function simulate(request){
    if(!request||typeof request!=='object'||Array.isArray(request))throw Error('配置格式不正确');
    const {access_dbm,backhaul_dbm,city,...base}=request;
    S.Dynamic.validate(base);
    const urban=Object.hasOwn(request,'city');
    const scene=urban?new S.City.Scene(city,base):undefined;
    const radio=new Radio(request),result=S.Dynamic.simulate(base,radio,scene);
    result.data.request=request; result.data.schema=urban?citySchema:schema;
    result.radio=radio;
    return result;
  }
  S.Mission={simulate,schema,citySchema,Radio};
})(globalThis.Swarm);
