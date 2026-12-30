import {V}from './format.js'
// A moving envelope for each original rig, with a damped offset from its
// authored track. The same offsets are used for the swarm and all exhibits.
const g=new V(),dir=new V(),p=new V(),offset=new V()
function translate(group,vector,amount){
 group.off.addScaledVector(vector,amount)
 group.center.addScaledVector(vector,amount)
 for(const b of group.balls){
  b.p.addScaledVector(vector,amount)
  b.u.addScaledVector(vector,amount*20).clampLength(0,2.85)
 }
}
function shift(a,d){
 const e=a.w.elements
 e[12]+=d.x;e[13]+=d.y;e[14]+=d.z
}
export function passage(big,reader,maps){
 const set=big.list
 for(const a of set){
  a.zone=a.name.startsWith('model.')?'shark':a.name.startsWith('Tripo_bio_hump')?'tropic':'pelagic'
  a.off=new V();a.last=new V();a.a.guard=true
  a.weight=a.name==='BIO_Main_Whale'?.018:a.a.rig?.43:1.
 }
 const pair=[]
 for(let i=0;i<set.length;i++)for(let j=i+1;j<set.length;j++)if(set[i].zone===set[j].zone)pair.push([set[i],set[j]])
 function rock(a){
  const field=maps[a.zone]
  let worst=.135,at=null
  for(const b of a.balls){
   const v=b.p,dist=field.sample(v.x,v.y,v.z)-b.r
   if(dist<worst){worst=dist;at=v}
  }
  if(!at)return
  const amount=Math.max(.027-worst,.042*(.135-worst))
  field.gradient(at.x,at.y,at.z,g);translate(a,g,amount)
 }
 function avoid(a,b){
  if(a.center.distanceToSquared(b.center)>(a.radius+b.radius+.54)**2)return
  // Keep a short range of soft separation outside the moving cross-sections.
  const margin=a.zone==='shark'?.34:.41
  let min=margin
  for(const x of a.balls)for(const y of b.balls){
   const d2=x.p.distanceToSquared(y.p),limit=min+x.r+y.r
   if(d2>=limit*limit||limit<=0)continue
   min=Math.sqrt(d2)-x.r-y.r;dir.subVectors(x.p,y.p)
  }
  if(min>=margin)return
  dir.normalize()
  if(dir.lengthSq()<.01)dir.set(0,0,1)
  const relax=Math.max(.057*(margin-min),.046-min)
  translate(a,dir,relax*a.weight/(a.weight+b.weight))
  translate(b,dir,-relax*b.weight/(a.weight+b.weight))
 }
 function tick(time,dt){
  for(const a of set){
   a.last.copy(a.off)
   a.off.multiplyScalar(.977)
   reader.pose(a.a,time,dt)
   shift(a.a,a.off)
  }
  big.refresh(dt)
  for(let [a,b]of pair)avoid(a,b)
  for(let a of set)rock(a)
  if(!dt)for(const a of set)a.last.copy(a.off)
 }
 function pose(time,t){
  for(const a of set){
   reader.pose(a.a,time,0)
   shift(a.a,offset.lerpVectors(a.last,a.off,t))
  }
 }
 return {tick,pose}
}
