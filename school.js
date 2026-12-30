import * as T from './lib/three.module.js'
import {flows,central} from './current.js'
import {passage} from './passage.js'
import {V} from './format.js'
import {seedFor,schools} from './roster.js'
import {clearance,caseBounds,guards} from './clearance.js'

const TAU=2*Math.PI, min=Math.min,max=Math.max,sin=Math.sin,cos=Math.cos,clamp=T.MathUtils.clamp
const p=new V(),q=new V(),n=new V(),m=new V(),u=new V(),v=new V(),w=new V(),tangent=new V(),cohesion=new V(),align=new V()
const escapeDirections=Array.from({length:26},(_,i)=>{let k=i>=13?i+1:i;return new V(k%3-1,Math.floor(k/3)%3-1,Math.floor(k/9)-1).normalize()})
const angles=new T.Euler(),spin=new T.Quaternion(),STEP=.05
const yForward=new T.Quaternion().setFromAxisAngle(new V(0,0,1),Math.PI*.5)
// Distinct starting sectors at the live clock's origin. Fixed offsets
// in tank space are identical across rooms and do not follow the camera.
const sectors={crest:-.99,strait:1.27,wall:.36,pelagic:.17}
function target(a,t,r,reader){
 if(a.pilot||a.flow)return central(a,t,r)
 const g=schools[a.group],f=a.phase
 if(!g){
  if(a.tr>=0)return reader.guide(a.tr,t,r)
  return r.fromArray(a.origin).add(p.set(.102*cos(f+t*.51),.05*sin(f+t*.46),.026*sin(t*.97+f)))
 }
 const [x,y,z,rx,ry,heave,rate,phase,spread,vert]=g
 let turn=phase+t*rate+a.slot+(reader.linear?0:(sectors[a.group]||0))
 // Individual surge and depth lag, no reset when a school leaves the frustum.
 turn+=a.wobble*sin(f+(.16+a.rand*.061)*t)+.058*sin(.317*t+phase)
 const reach=a.lateral+.16*sin(t*.23+1.9*f)
 const j=a.half*.36*sin(t*(.51+.22*a.rand)+f)
 return r.set(x+(rx+reach*spread)*cos(turn)+j,y+(ry+reach*spread*.69)*sin(turn)+j,
  z+heave*sin(turn*2+.57)+a.height*vert+vert*.18*sin(.52*t+f)+j)
}
export function makeSchool({fish,tanks,names,proxy,fields,arrays,reader}){
 const maps={},big=guards(proxy,names),agents=[],grid=new Map(),bins=[],report={steps:0,wall:0,evade:0,separate:0,contact:0,spawn:0}
 const zones=new Map(),closePairs=[]
 for(const [key,field]of Object.entries(fields))maps[key]=clearance(field,arrays[key])
 for(const t of tanks)if(!maps[t.name])maps[t.name]=caseBounds(t.rect)
 const majors=passage(big,reader,maps)
 for(const entry of fish){
  const a=names.get(entry.name),s=entry.length,r=seedFor(entry.name),g=schools[entry.group],f=r()*TAU
  if(!a||!maps[entry.zone])throw Error('Missing actor/volume '+entry.name+' / '+entry.zone)
  const isPel=entry.zone==='pelagic',own=entry.frac!==null&&entry.frac!==undefined
  const habitat=maps[entry.zone]
  const pilot=entry.group==='grouper'||entry.group==='saw',flow=flows[entry.group]
  const speed=entry.speed||(flow?Math.abs(flow[1]):pilot?.234:0)|| (g?Math.abs(g[6])*(g[3]+g[4])*.5:min(.55,max(.059,s*1.44)))
  const small=habitat.h<.02,flat=entry.zone==='inoh'
  const cell=isPel?1.31:entry.zone==='deep'?1.12:small?.22:entry.zone==='tropic'?.85:.46
  const depth=entry.model==='velifer'||entry.model==='bennetti'||[52,55,88].includes(entry.mi)
  const breadth=(depth?.202:[79,162].includes(entry.mi)?.124:.157)*s
  if(!zones.has(entry.zone))zones.set(entry.zone,zones.size+1)
  const b={...entry,a,map:habitat,p:new V(),prev:new V(),vel:new V(),desired:new V(),dir:new V(),oldDir:new V(),seed:r,phase:f,
    own,isPel,flat,small,flow,pilot,slow:0,escape:0,zoneKey:zones.get(entry.zone)*1e12,cell,
    tips:s*(depth?.123:[79,162].includes(entry.mi)?.073:.094),half:s*.5,radius:s*(entry.mi===298?.164:entry.model==='velifer'?.557:small?.487:.523),width:breadth,side:s*.53-breadth,
    core:s*(entry.model==='velifer'?.342:entry.model==='bennetti'?.313:.22),
    rand:r(),slot:flow?((r()*.75+.25*r())-.5):own?TAU*entry.frac:(r()+r()-1)*(g?min(.74,1.32*g[8]/g[3]):0),
    lateral:r()+r()-1,height:r()+r()-1,wobble:isPel?.048:.112,
    cruise:speed*(.88+.25*r()),power:1,curve:0,bank:0,oldBank:0,
    school:entry.group??entry.mi}
  agents.push(b);a.school=b
 }
 function initialise(){
  majors.tick(0,0)
  for(let b of agents){
   const {map,p:pos,radius:r,seed:random}=b
   target(b,0,pos,reader)
   target(b,.32,q,reader)
   b.dir.subVectors(q,pos)
   if(b.dir.lengthSq()<1e-9)b.dir.set(cos(b.phase),sin(b.phase),0)
   b.dir.normalize()
   const yaw0=Math.atan2(b.dir.y,b.dir.x),z0=clamp(b.dir.z,-.37,.37),xy0=Math.sqrt(1.-z0*z0)
   b.dir.set(Math.cos(yaw0)*xy0,Math.sin(yaw0)*xy0,z0)
   b.vel.copy(b.dir).multiplyScalar(b.cruise)
   let score=-1e8
   const best=m.copy(pos)
   for(let k=0;k<(b.pilot?1:84);k++){
    const spread=(k?Math.sqrt(k)*.17:0)*(b.isPel?2.03:b.small?.126:.82)
    q.set(pos.x+(random()*2-1)*spread,pos.y+(random()*2-1)*spread,pos.z+(random()*2-1)*spread*(b.flat?.076:.72))
    let d=map.sample(q.x,q.y,q.z)-r
    if(b.isPel||b.zone==='shark'||b.zone==='tropic')d=min(d,big.nearest(q,r,0,n,1))
    for(let other of agents){
     if(other===b)break
     if(other.zone===b.zone)d=min(d,other.p.distanceTo(q)-.99*(b.half+other.half))
    }
    if(d>score){score=d;best.copy(q)}
    if(score>=min(.063,r*.45))break
   }
   if(best.distanceToSquared(pos)>1.e-7)report.spawn++
   pos.copy(best);b.prev.copy(pos);b.oldDir.copy(b.dir)
  }
 }
 function key(a){return a.zoneKey+Math.floor(a.p.x/a.cell)*1e6+Math.floor(a.p.y/a.cell)*1000+Math.floor(a.p.z/a.cell)}
 function index(){
  let count=0
  grid.clear()
  for(let a of agents){
   a.key=key(a)
   let t=grid.get(a.key)
   if(!t){
    t=bins[count]??(bins[count]=[]);count++
    t.length=0;grid.set(a.key,t)
   }
   t.push(a)
  }
 }
 function steer(a,time){
  if(a.pilot){
   central(a,time,q)
   a.vel.subVectors(q,a.p).multiplyScalar(1/STEP)
   return
  }
  const {p:pos,cruise,half:h,core:r,desired:want,dir,vel,map}=a
  const pel=a.isPel,space=a.cell,delay=pel?.69:a.small?.29:.47
  target(a,time+delay,q,reader)
  target(a,time+delay+.29,u,reader)
  tangent.subVectors(u,q).normalize()
  want.subVectors(q,pos).multiplyScalar(pel?.83:1.56)
  want.clampLength(0,cruise*1.61).addScaledVector(tangent,cruise*.53)
  if(!a.group)want.multiplyScalar(.84)
  align.set(0,0,0);cohesion.set(0,0,0)
  let peers=0
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
   let bucket=grid.get(a.key+x*1e6+y*1000+z);if(!bucket)continue
   for(let other of bucket){
    if(a===other)continue
    let gap2=pos.distanceToSquared(other.p)
    if(gap2>space*space*1.52||gap2<1.e-11)continue
    let distance=Math.sqrt(gap2)
    const spacing=max((r+other.core)*2.05,(h+other.half)*.94)
    m.subVectors(pos,other.p).multiplyScalar(1/distance)
    if(distance<spacing*1.42){
     let force=max(0,1-distance/(spacing*1.42))
     want.addScaledVector(m,cruise*4.21*force*force*min(3.,other.core/r))
     report.separate++
    }
    // Closest point of approach, with smaller fish yielding to large ones.
    if(distance<spacing*1.9){
     v.subVectors(vel,other.vel)
     const tt=clamp(-m.dot(v)*distance/(v.lengthSq()+.00002),0,.39)
     if(tt>.003){
      w.copy(m).multiplyScalar(distance).addScaledVector(v,tt)
      const ahead=w.length(),guard=spacing*.84
      if(ahead<guard){
       const right=1.-ahead/guard
       want.addScaledVector(w,cruise*1.8*right*min(2.6,other.core/r)/max(ahead,.0001))
      }
     }
    }
    if(a.school===other.school&&dir.dot(m)<.66){
     align.add(other.vel);cohesion.add(other.p);peers++
    }
   }
  }
  if(peers){
   align.multiplyScalar(1/peers)
   cohesion.multiplyScalar(1/peers).sub(pos).clampLength(0,space)
   want.addScaledVector(align,a.own?.14:.48).addScaledVector(cohesion,(a.own?.052:.17)*cruise/space)
  }
  if(a.flat)want.z*=.21
  const baseline=cruise*(a.own?.81:.75)*(1.+.18*sin(time*.98+a.phase))
  want.clampLength(0,cruise*1.44)
  if(want.lengthSq()<baseline*baseline*.14)want.addScaledVector(dir,baseline*.46)
  const horizon=max(a.radius*1.52,cruise*delay)
  q.copy(pos).addScaledVector(dir,horizon)
  let avoid=map.sample(q.x,q.y,q.z)-a.radius
  let near=map.sample(pos.x,pos.y,pos.z)-a.radius
  let margin=max(.025,horizon*.54)
  if(min(near,avoid)<margin){
   const at=avoid<near?q:pos
   map.gradient(at.x,at.y,at.z,n)
   const push=clamp((margin-min(near,avoid))/margin,0,2.1)
   want.addScaledVector(n,max(0,-n.dot(want))*min(push,1.)+cruise*push*.88)
   if(n.dot(dir)<-.68){
    v.set(-n.y,n.x,0)
    want.addScaledVector(v,(a.rand>.5?1:-1)*cruise*.91)
   }
   report.wall++
  }
  if(a.slow>7&&!a.escape){a.escape=23;a.slow=0}
  if(a.escape>0){
   map.gradient(pos.x,pos.y,pos.z,n)
   // Retreat from a concave notch, then follow an open tangent.
   v.set(n.y,-n.x,0).normalize()
   want.multiplyScalar(.26).addScaledVector(n,cruise*1.2).addScaledVector(v,(a.rand>.5?1.:-1.)*cruise*.64)
   a.escape--
  }
  let fleeing=0
  if(pel||a.zone==='tropic'||a.zone==='shark'){
   const look=pel?.88:.61,danger=pel?.72:.36
   q.copy(pos).addScaledVector(vel,look)
   const d=big.nearest(q,a.radius,look,n,danger)
   if(d<danger){
    fleeing=min(2.,1.-d/danger)
    const kick=pel?1.46:1.12
    v.set(-n.y,n.x,0)
    want.addScaledVector(n,kick*fleeing+max(0,-n.dot(want)))
    want.addScaledVector(v,(v.dot(dir)>0?1:-1)*.29*kick*fleeing)
    report.evade++
   }
   const close=big.nearest(pos,a.radius,0,n,danger*.52)
   if(close<danger*.52){
    fleeing=max(fleeing,.8)
    want.addScaledVector(n,(pel?1.75:1.12)*clamp(1-close/(danger*.52),0,1.65))
   }
  }
  const maxSpeed=cruise*1.52+fleeing*(pel?.92:.69)
  want.z=clamp(want.z,-maxSpeed*.64,maxSpeed*.64)
  want.clampLength(0,maxSpeed)
  if(want.lengthSq()<1e-9)want.copy(dir).multiplyScalar(.32*cruise)
  const t=clamp(.3+cruise*.17-.19*fleeing,.078,.54)
  vel.lerp(want,1.-Math.exp(-STEP/t))
  if(vel.lengthSq()<(cruise*.16)**2)vel.addScaledVector(dir,cruise*.061)
 }
 function constrain(a){
  if(a.pilot)return
  const {map,prev,p:pos,vel,radius:r}=a
  const danger=a.isPel||a.zone==='shark'||a.zone==='tropic'
  for(let pass=0;pass<4;pass++){
   let clear=map.sample(pos.x,pos.y,pos.z)-r-.003
   if(!a.small&&clear<map.h*1.45&&clear>=0){
    for(let end=-1;end<=1;end+=2){
     w.copy(pos).addScaledVector(a.dir,end*a.length*.405)
     const d=map.sample(w.x,w.y,w.z)-a.tips
     if(d<.003){
      map.gradient(w.x,w.y,w.z,n)
      pos.addScaledVector(n,Math.min(map.h*.31,.004-d))
      vel.addScaledVector(n,max(0,-n.dot(vel))+.08*a.cruise)
      clear=-.000001
     }
    }
    if(clear<0)continue
   }
   if(clear<0){
    map.gradient(pos.x,pos.y,pos.z,n)
    const walk=min(map.h*.84,-clear+.0011)
    if(map.sample(pos.x+n.x*walk,pos.y+n.y*walk,pos.z+n.z*walk)<r+clear+walk*.18+.003){
     let best=clear
     for(const test of escapeDirections){
      const d=map.sample(pos.x+test.x*walk,pos.y+test.y*walk,pos.z+test.z*walk)-r-.003
      if(d>best){best=d;n.copy(test)}
     }
    }
    pos.addScaledVector(n,walk)
    vel.addScaledVector(n,max(0,-n.dot(vel))*1.17)
    report.contact++
   }
   const dist=danger?big.nearest(pos,r,0,n,.01):1
   if(dist<0){
    pos.addScaledVector(n,.001-dist);vel.addScaledVector(n,max(0,-n.dot(vel))+.12);report.contact++
   }
   if(clear>=0&&dist>=0)break
  }
  if(map.sample(pos.x,pos.y,pos.z)<r&&map.sample(prev.x,prev.y,prev.z)>=r){
   // A sampled ridge can have a vanishing gradient in a narrow notch.
   // Use the last valid position and steer back into the open half-space.
   pos.copy(prev)
   map.gradient(prev.x,prev.y,prev.z,n)
   vel.multiplyScalar(.22).addScaledVector(n,.5*a.cruise)
  }
 }
 function separate(){
  // Project the support of each swept body onto the centre line. This
  // preserves narrow side-by-side schools while allowing room at the tails.
  index();let count=0
  for(const a of agents){
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    const cells=grid.get(a.key+i*1e6+j*1000+k);if(!cells)continue
    for(const b of cells){
     if(a===b||a.name>b.name)continue
     if(a.p.distanceToSquared(b.p)>1.26*(a.half+b.half)**2)continue
     closePairs[count++]=a;closePairs[count++]=b
    }
   }
  }
  for(let pass=0;pass<3;pass++){
   let changed=false
   for(let k=0;k<count;k+=2){
    const a=closePairs[k],b=closePairs[k+1]
    q.subVectors(a.p,b.p)
    let d=q.length()
    if(d<1e-9)q.set(1,0,0)
    else q.multiplyScalar(1/d)
    const radius=a.width+b.width+a.side*Math.abs(q.dot(a.dir))+b.side*Math.abs(q.dot(b.dir))
    if(d>=radius)continue
    let push=radius-d+.00032,ratio=a.pilot?0:b.pilot?1:b.core**2/(a.core**2+b.core**2)
    a.p.addScaledVector(q,push*ratio);b.p.addScaledVector(q,-push*(1.-ratio))
    const change=max(0,q.dot(b.vel)-q.dot(a.vel))*.57
    a.vel.addScaledVector(q,change*ratio)
    b.vel.addScaledVector(q,-change*(1.-ratio))
    constrain(a);constrain(b);changed=true
   }
   if(!changed)break
  }
 }
 function step(time){
  majors.tick(time,STEP)
  index()
  for(let a of agents)steer(a,time)
  for(let a of agents){
   a.prev.copy(a.p);a.oldDir.copy(a.dir);a.oldBank=a.bank
   a.p.addScaledVector(a.vel,STEP);constrain(a)
  }
  for(const b of agents){
   const move=q.subVectors(b.p,b.prev)
   if(move.lengthSq()<1.e-11)continue
   const speed=Math.hypot(move.x,move.y)
   const curYaw=Math.atan2(b.dir.y,b.dir.x),curPitch=Math.asin(clamp(b.dir.z,-1,1))
   const yaw=speed<.00004?curYaw:Math.atan2(move.y,move.x)
   const limit=b.flat?.12:b.length>.51?.318:.472
   const pitch=clamp(Math.atan2(move.z,speed),-limit,limit)
   // Dampen angular noise from near-wall projections on the body envelope.
   const maxTurn=STEP*(b.length>.55?1.38:b.length>.22?2.23:3.08)
   const response=b.pilot?.42:b.flow?.266:b.small?.62:.4
   const turn=clamp(response*Math.atan2(sin(yaw-curYaw),cos(yaw-curYaw)),-maxTurn,maxTurn)
   const h=curYaw+turn,e=curPitch+clamp(response*(pitch-curPitch),-maxTurn*.62,maxTurn*.62)
   b.dir.set(cos(h)*cos(e),sin(h)*cos(e),sin(e))
   b.power+=.132*(clamp(move.length()/(STEP*b.cruise),.05,1.89)-b.power)
   b.curve+=.17*(turn/maxTurn-b.curve)
   b.bank+=(turn*1.35-b.bank)*.18
   if(!b.small&&b.map.sample(b.p.x,b.p.y,b.p.z)<b.radius+b.map.h*1.45)constrain(b)
  }
  separate()
  for(let b of agents)b.slow=b.p.distanceToSquared(b.prev)<(b.cruise*.0035)**2?b.slow+1:0
  report.steps++
 }
 let tick=0,started=false
 function advance(time){
  if(!started){initialise();separate();for(let b of agents)b.prev.copy(b.p);started=true}
  const goal=Math.floor(time/STEP+1.e-7)
  while(tick<goal)step(++tick*STEP)
  const t=clamp(time/STEP-tick,0,1)
  majors.pose(time,t)
  for(let b of agents){
   const a=b.a
   p.lerpVectors(b.prev,b.p,t);v.lerpVectors(b.oldDir,b.dir,t)
   angles.set(b.oldBank+(b.bank-b.oldBank)*t,-Math.atan2(v.z,Math.hypot(v.x,v.y)),Math.atan2(v.y,v.x),'ZYX')
   spin.setFromEuler(angles)
   if(b.headY)spin.multiply(yForward)
   a.w.compose(p,spin,a.scale)
  }
 }
 return {agents,report,big,maps,advance}
}
