// Browser mirror of algorithms/motion.py. Coordinates are cm and velocities cm per tick.
(function(S){
  'use strict';
  const stepMs=500, limit=600, speed=[100,100,40], slew=[25,25,10], zero=[0,0,0];
  const {floor,min,max,abs}=Math;
  function sense(world,states,index,tick){
    const own=states[index], [id,x,y,z]=own, contacts=[], obstacles=[];
    function detect([key,a,b,c]){
      if(key===id)return;
      const u=a-x,v=b-y,w=c-z;
      if(u*u+v*v+w*w<=3000**2)contacts.push(Object.freeze([key,u,v,w]));
    }
    states.forEach(detect);
    detect(world.nodes[0]);
    for(let i=states.length+1;i<world.nodes.length;i++)detect(world.nodes[i]);
    for(const [,a,b,base,r,h] of world.objects){
      if(abs(a-x)>r+800||abs(b-y)>r+800)continue;
      const dx=max(a-x-r,min(0,a-x+r)),dy=max(b-y-r,min(0,b-y+r)),dz=min(0,base+h-z);
      if(dx*dx+dy*dy+dz*dz<=800**2)obstacles.push(Object.freeze([dx,dy,dz]));
    }
    const altitude=z-S.elevation(world.heights,world.config.size*100,x,y);
    const side=world.config.size*100;
    const edges=Object.freeze([x,side-x,y,side-y].map(d=>min(500,d)));
    return Object.freeze({tick,edges,own:Object.freeze([...own]),home:Object.freeze(world.nodes[index+1].slice(1)),
      altitude,contacts:Object.freeze(contacts),obstacles:Object.freeze(obstacles)});
  }
  function patrol(obs){
    const [uid,x,y]=obs.own,i=Number(uid.slice(1)),phase=(obs.tick+i*23)%96;
    const a=phase%24*100-1200;
    const [dx,dy]=[[a,-1200],[1200,a],[-a,1200],[-1200,-a]][floor(phase/24)];
    let vx=floor((obs.home[0]+dx-x)/4),vy=floor((obs.home[1]+dy-y)/4);
    let vz=floor((2000+i%3*100-obs.altitude)/5);
    for(const [peer,u,v,w] of obs.contacts){
      if(peer[0]==='U'&&u*u+v*v+w*w<600**2){
        vx-=floor(u/3);vy-=floor(v/3);
        vz+=w<0||(w===0&&i>Number(peer.slice(1)))?40:-40;
      }
    }
    for(const [u,v,w] of obs.obstacles){
      if(u*u+v*v+w*w<250**2&&w>-100)return [0,0,40];
      if(u*u+v*v+w*w<450**2){vx-=floor(u/3);vy-=floor(v/3);vz=40;}
    }
    if(obs.own[7]==='object')return [0,0,40];
    const [west,east,south,north]=obs.edges.map(d=>max(0,floor((d-100)/4)));
    return [max(-west,min(vx,east))||0,max(-south,min(vy,north))||0,vz];
  }
  function collide(a,va,b,vb){
    const x=a[1]-b[1],y=a[2]-b[2],z=a[3]-b[3];
    if(abs(x)>=400||abs(y)>=400||abs(z)>=280)return false;
    const u=va[0]-vb[0],v=va[1]-vb[1],w=va[2]-vb[2];
    const rr=x*x+y*y+z*z,vv=u*u+v*v+w*w,dot=x*u+y*v+z*w;
    if(dot>=0)return rr<200**2;
    if(-dot>=vv)return rr+2*dot+vv<200**2;
    return (rr-200**2)*vv<dot*dot;
  }
  function terrainClear(world,x,y,z,u,v,w){
    const side=world.config.size*100,cell=side/world.grid,times=[[0,1],[1,1]];
    for(const [start,delta] of [[x,u],[y,v],[x+y,u+v]]){
      const low=min(start,start+delta),high=max(start,start+delta);
      for(let line=(floor(low/cell)+1)*cell;line<high;line+=cell)
        times.push([abs(line-start),abs(delta)]);
    }
    for(const [p,q] of times){
      const ground=S.elevation(world.heights,side*q,x*q+u*p,y*q+v*p);
      if(z*q+w*p<(ground+501)*q)return false;
    }
    return true;
  }
  function blocked(world,[,x,y,z],[u,v,w]){
    const side=world.config.size*100;
    if(x+u<50||x+u>side-50||y+v<50||y+v>side-50||z+w>6000)return 'bounds';
    if(!terrainClear(world,x,y,z,u,v,w))return 'terrain';
    for(const [,a,b,base,r,h] of world.objects){
      const pad=r+50;
      if(min(z,z+w)>base+h+50||abs(x-a)>pad+abs(u)||abs(y-b)>pad+abs(v))continue;
      let lo=0,hi=1;
      for(const [origin,d,lower,upper] of [[x,u,a-pad,a+pad],[y,v,b-pad,b+pad],[z,w,0,base+h+50]]){
        if(!d){
          if(origin<lower||origin>upper){hi=-1;break;}
        }else{
          const t0=(lower-origin)/d,t1=(upper-origin)/d;
          lo=max(lo,min(t0,t1));hi=min(hi,max(t0,t1));
        }
      }
      if(lo<=hi)return 'object';
    }
    return '';
  }
  function advance(world,states,actions){
    if(states.length!==actions.length)throw Error('动作数量错误');
    const reasons=[];
    const moves=states.map((own,i)=>{
      const action=actions[i];
      if(!Array.isArray(action)||action.length!==3||![0,1,2].every(j=>Number.isSafeInteger(action[j])))
        throw Error('动作必须是三个整数');
      const move=action.map((target,j)=>max(-speed[j],own[j+4]-slew[j],min(speed[j],own[j+4]+slew[j],target)));
      const reason=move.some(Boolean)?blocked(world,own,move):'';
      reasons.push(reason);
      return reason?zero:move;
    });
    for(;;){
      const hold=new Set();
      for(let i=0;i<states.length;i++)for(let j=0;j<i;j++)
        if(collide(states[i],moves[i],states[j],moves[j])){hold.add(i);hold.add(j);}
      let changed=false;
      for(const i of hold)if(moves[i].some(Boolean)){
        moves[i]=zero;reasons[i]='peer';changed=true;
      }
      if(!changed)break;
    }
    return states.map(([id,x,y,z],i)=>{
      const [u,v,w]=moves[i];
      return [id,x+u,y+v,z+w,u,v,w,reasons[i]];
    });
  }
  class Simulation{
    constructor(world,mode='patrol'){
      if(!['patrol','hover'].includes(mode))throw Error('未知策略');
      this.world=world;this.mode=mode;this.reset();
    }
    reset(){this.frames=[this.world.nodes.filter(p=>p[0][0]==='U').map(p=>[...p,...zero,''])];}
    step(controller){
      const tick=this.frames.length-1;
      if(tick>=limit)throw Error('已达到步数上限');
      const old=this.frames[tick],policy=controller||patrol;
      const actions=old.map((_,i)=>!controller&&this.mode==='hover'?zero:policy(sense(this.world,old,i,tick)));
      const next=advance(this.world,old,actions);
      this.frames.push(next);return next;
    }
    trace(){
      return {schema:'swarmmind.trace/1',step_ms:stepMs,config:this.world.config,
        mode:this.mode,steps:this.frames.length-1,frames:this.frames};
    }
  }
  Object.assign(S,{Simulation,sense,advance,stepMs,limit});
})(globalThis.Swarm);
