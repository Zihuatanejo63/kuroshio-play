// Metres, Z up. 2 m broad phase grid, exact triangle floor intersections and capsule vs clipped polygons.
import {Ray,Vector3}from './lib/three.module.js'
// Table tops were classified as set dressing by an older export. Their
// dimensioned footprints also keep the listener clear of the two seated arms.
import {box,transform} from './format.js'
export function bistro(world){
 const result=[]
 for(const [name,,pose,parts] of world.objects){
  if(!name.startsWith('Tripo_cafe_bistro_table'))continue
  const bounds=box(world.geometry[parts[0][0]],transform(pose))
  const mid=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3())
  result.push({x:mid.x,y:mid.y,z:bounds.max.z,radius:.5*Math.max(size.x,size.y)})
 }
 return result
}
export function physics(data,tables=[]){
 const groups=new Map(),unit=2
 const key=(x,y)=>x+2048*y
 for(let i=0;i<data.length;i+=10){
  const a=Math.floor((Math.min(data[i],data[i+3],data[i+6])-.3)/unit),b=Math.floor((Math.max(data[i],data[i+3],data[i+6])+.3)/unit)
  const c=Math.floor((Math.min(data[i+1],data[i+4],data[i+7])-.3)/unit),d=Math.floor((Math.max(data[i+1],data[i+4],data[i+7])+.3)/unit)
  for(let y=c;y<=d;y++)for(let x=a;x<=b;x++){
   const id=key(x,y);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(i)
  }
 }
 const eye=1.604,r=.213
 let reason=-1
 function floor(x,y,z,cells){
  let highest=-1e3
  for(const i of cells){
   if(!data[i+9]||Math.max(data[i+2],data[i+5],data[i+8])<z-.26||Math.min(data[i+2],data[i+5],data[i+8])>z+.233)continue
   const ax=data[i],ay=data[i+1],bx=data[i+3]-ax,by=data[i+4]-ay,cx=data[i+6]-ax,cy=data[i+7]-ay
   const det=bx*cy-cx*by;if(Math.abs(det)<1e-8)continue
   const u=((x-ax)*cy-(y-ay)*cx)/det,v=((y-ay)*bx-(x-ax)*by)/det
   if(u<-.0003||v<-.0003||u+v>1.0003)continue
   const f=(1-u-v)*data[i+2]+u*data[i+5]+v*data[i+8]
   if(f<=z+.233&&f>highest)highest=f
  }
  return highest
 }
 function clip(p,z,sg){
  let q=[]
  for(let i=0;i<p.length;i++){
   let a=p[i],b=p[(i+1)%p.length],ok=(a[2]-z)*sg>=0
   if(ok)q.push(a)
   if(ok!==((b[2]-z)*sg>=0)){
    const f=(z-a[2])/(b[2]-a[2]);q.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,z])
   }
  }return q
 }
 function tryStep(p,x,y){
  const cells=groups.get(key(Math.floor(x/unit),Math.floor(y/unit)));reason=-1
  if(!cells)return false
  const z=p.z-eye;let h=floor(x,y,z,cells)
  if(h<z-.26){
   // Radius of contact under a shoe, including narrow joints between two stair nosings.
   for(let [u,v]of [[0,.023],[0,-.023],[.023,0],[-.023,0]])h=Math.max(h,floor(x+u,y+v,z,cells))
   if(h<z-.26)return false
  }
  let bottom=h+.245,top=h+1.82
  for(const t of tables){
   if(bottom<t.z&&top>t.z&&(x-t.x)**2+(y-t.y)**2<(r+t.radius)**2){reason=-2;return false}
  }
  for(const i of cells){
   if(Math.max(data[i+2],data[i+5],data[i+8])<bottom||Math.min(data[i+2],data[i+5],data[i+8])>top)continue
   if(Math.min(data[i],data[i+3],data[i+6])>x+r||Math.max(data[i],data[i+3],data[i+6])<x-r||Math.min(data[i+1],data[i+4],data[i+7])>y+r||Math.max(data[i+1],data[i+4],data[i+7])<y-r)continue
   let q=clip(clip([[data[i],data[i+1],data[i+2]],[data[i+3],data[i+4],data[i+5]],[data[i+6],data[i+7],data[i+8]]],bottom,1),top,-1)
   let inside=false
   for(let j=0;j<q.length;j++){
    let a=q[j],b=q[(j+1)%q.length],dx=b[0]-a[0],dy=b[1]-a[1]
    if((a[1]>y)!=(b[1]>y)&&x<(y-a[1])*dx/dy+a[0])inside=!inside
    let t=Math.min(1,Math.max(0,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)))
    if((x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2<r*r){reason=i/10;return false}
   }
   if(inside){reason=i/10;return false}
  }
  p.x=x;p.y=y;p.z=h+eye;return true
 }
 function move(p,dx,dy){
  let n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.073));dx/=n;dy/=n
  for(let i=0;i<n;i++){
   if(!tryStep(p,p.x+dx,p.y+dy)){
    if(dx&&dy){if(!tryStep(p,p.x+dx,p.y))tryStep(p,p.x,p.y+dy)}
    else break
   }
  }
 }
 // Reuse the collision grid for the occasional short acoustic ray. Crossing
 // a floor or a pane attenuates a fixture without treating a distant prop as a wall.
 const ray=new Ray(),A=new Vector3(),B=new Vector3(),C=new Vector3(),hit=new Vector3()
 function blocked(ear,source){
  ray.origin.copy(ear);ray.direction.subVectors(source,ear)
  const d=ray.direction.length()
  if(d<.35)return false
  ray.direction.multiplyScalar(1/d)
  let prev=null
  const n=Math.ceil(d/.44)
  for(let step=0;step<=n;step++){
   const u=d*step/n
   const id=key(Math.floor((ear.x+ray.direction.x*u)/unit),Math.floor((ear.y+ray.direction.y*u)/unit))
   if(id===prev)continue
   prev=id
   const cells=groups.get(id)
   if(!cells)continue
   for(const i of cells){
    if(Math.max(data[i+2],data[i+5],data[i+8])<Math.min(ear.z,source.z)||Math.min(data[i+2],data[i+5],data[i+8])>Math.max(ear.z,source.z))continue
    if(ray.intersectTriangle(A.fromArray(data,i),B.fromArray(data,i+3),C.fromArray(data,i+6),false,hit)
     &&hit.distanceToSquared(ear)>.009&&hit.distanceToSquared(ear)<(d-.11)**2)return true
   }
  }
  return false
 }
 return {move,tryStep,blocked,get reason(){return reason},cells:groups.size}
}
