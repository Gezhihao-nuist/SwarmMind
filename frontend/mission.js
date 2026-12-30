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
      if(c.city?.geo){
        this.surface=new S.Terrain.Surface(c.city.geo);
        this.fraction=1;this.cache=new Map();
      }
      this.grid=Array.from({length:100},()=>[]);
      const k=c.size_m/1000;
      this.free=!!c.city?.streets;
      for(const [x,y,u,v,h] of (c.city?S.City.blocks(c.city):S.buildings)){
        const box=[(x-u)*k,(x+u)*k,(y-v)*k,(y+v)*k,(h-1.5)/this.dz];
        if(this.surface)box[4]=this.surface.at(x*k,y*k)+h;
        for(let j=Math.max(0,Math.floor((y-v)/100));j<=Math.min(9,Math.floor((y+v)/100));j++)
          for(let i=Math.max(0,Math.floor((x-u)/100));i<=Math.min(9,Math.floor((x+u)/100));i++)this.grid[j*10+i].push(box);
      }
    }
    shadow(p,q){
      const [x,y]=p,dx=q[0]-x,dy=q[1]-y,d=this.cell;
      if(!this.free&&((!dx && x%d===0)||(!dy&&y%d===0)))return false;
      let z0,z1;
      if(this.surface){
        z0=this.surface.at(x,y)+1.5;z1=this.surface.at(...q)+112;
        if(this.surface.blocked(p,q,z0,z1))return true;
      }
      const u=x+this.fraction*dx,v=y+this.fraction*dy;
      for(let j=Math.floor(Math.min(y,v)/d);j<=Math.min(9,Math.floor(Math.max(y,v)/d));j++){
        for(let i=Math.floor(Math.min(x,u)/d);i<=Math.min(9,Math.floor(Math.max(x,u)/d));i++){
          for(const box of this.grid[j*10+i]){
            let low=0,t=box[4];
            if(this.surface){
              if(t<Math.min(z0,z1))continue;
              if(z1>=z0)t=z1===z0?1:Math.min(1,(t-z0)/(z1-z0));
              else {low=Math.max(0,(t-z0)/(z1-z0));t=1;}
            }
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
    key(p,q){return ((p[0]*5001+p[1])*5001+q[0])*5001+q[1];}
    cost(p,q,r){
      if(this.surface){
        r+=(this.surface.at(...q)+112-this.surface.at(...p)-1.5)**2-this.dz**2;
        if(r>this.radius)return r;
        const k=this.key(p,q);
        if(!this.cache.has(k)){
          if(this.cache.size>80000)this.cache.clear();
          this.cache.set(k,this.shadow(p,q));
        }
        return this.cache.get(k)?Math.round((r+this.dz**2)*10**1.2)-this.dz**2:r;
      }
      if(r>this.radius||!this.shadow(p,q))return r;
      return Math.round((r+this.dz**2)*10**1.2)-this.dz**2;
    }
    margin(r){return this.access((r+this.dz**2)*10000,false).sinr_db-24;}
    associate(p,drones,parent,old,pending,best,r,prev){
      if(this.surface){
        if(!best||r>this.radius+this.dz**2)return [0,0,null];
        const nearest=drones[best-1];
        best=0;r=1e8;
        for(let j=0;j<drones.length;j++){
          if(parent[j]<0)continue;
          const a=drones[j];
          let z=(p[0]-a[0])**2+(p[1]-a[1])**2;
          if(z<=Math.min(r,this.radius)+this.dz**2){
            z=this.cost(p,a,z);
            if(z<r&&z<=this.radius){best=j+1;r=z;}
          }
        }
        if(this.cache.get(this.key(p,nearest)))this.blocked++;
        if(!best)return [0,0,null];
        if(old&&old!==best&&prev<=this.radius+this.dz**2){
          prev=this.cost(p,drones[old-1],prev);
          if(prev<=this.radius){
            if(r+1600>prev){best=old;r=prev;}
            else if(pending!==best)return [old,best,this.margin(prev)];
          }
        }
        return [best,0,this.margin(r)];
      }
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
