import {V} from './format.js'
export function clearance(grid,data){
 const [x0,y0,z0]=grid.origin,[nx,ny,nz]=grid.size,stride=nx*ny,h=grid.spacing
 const hi=[nx-1,ny-1,nz-1]
 const raw=new Int16Array(data,grid.offset||0,stride*nz)
 if(raw.length!==stride*nz)throw Error(grid.file+' size')
 function sample(x,y,z){
  x=(x-x0)/h;y=(y-y0)/h;z=(z-z0)/h
  let margin=Math.min(x,y,z,hi[0]-x,hi[1]-y,hi[2]-z)
  if(margin<=0)return h*(margin-2.3)
  let i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=(k*ny+j)*nx+i
  x-=i;y-=j;z-=k
  let l=(raw[a]*(1-x)+raw[a+1]*x)*(1-y)+(raw[a+nx]*(1-x)+raw[a+nx+1]*x)*y
  a+=stride
  let r=(raw[a]*(1-x)+raw[a+1]*x)*(1-y)+(raw[a+nx]*(1-x)+raw[a+nx+1]*x)*y
  return .01*(l*(1-z)+r*z)-.48*h
 }
 const dh=.52*h
 function gradient(x,y,z,n){
  return n.set(sample(x+dh,y,z)-sample(x-dh,y,z),sample(x,y+dh,z)-sample(x,y-dh,z),sample(x,y,z+dh)-sample(x,y,z-dh)).normalize()
 }
 return {sample,gradient,grid,h}
}
export function caseBounds(rect){
 const {min:a,max:b}=rect
 function sample(x,y,z){return Math.min(x-a.x,b.x-x,y-a.y,b.y-y,z-a.z,b.z-z)}
 function gradient(x,y,z,n){
  const m=sample(x,y,z)
  return n.set(m===x-a.x?1:m===b.x-x?-1:0,m===y-a.y?1:m===b.y-y?-1:0,m===z-a.z?1:m===b.z-z?-1:0).normalize()
 }
 return {sample,gradient,h:.015}
}
export function guards(proxy,names){
 const list=[]
 for(const [k,q]of Object.entries(proxy)){
  const a=names.get(k)
  if(!a)throw Error('Position unavailable '+k)
  const s=a.scale.x
  const set={name:k,a,s,center:new V(),radius:q.radius*s*1.25,balls:q.balls.map(([x,y,z,r,...wt])=>({x,y,z,r:r*s,p:new V(),u:new V(),wt}))}
  list.push(set)
 }
 function refresh(dt){
  for(let l of list){
   let {a,center,balls}=l,pose=a.rig?.pose
   center.setFromMatrixPosition(a.w)
   for(let b of balls){
    const {x,y,z,wt,p,u}=b
    let x0=p.x,y0=p.y,z0=p.z
    if(pose&&wt.length){
     let a0=0,a1=0,a2=0
     for(let k=0;k<wt.length;k+=2){
      let i=wt[k]*16,f=wt[k+1]
      a0+=(pose[i]*x+pose[i+4]*y+pose[i+8]*z+pose[i+12])*f
      a1+=(pose[i+1]*x+pose[i+5]*y+pose[i+9]*z+pose[i+13])*f
      a2+=(pose[i+2]*x+pose[i+6]*y+pose[i+10]*z+pose[i+14])*f
     }
     p.set(a0,a1,a2)
    }else p.set(x,y,z)
    p.applyMatrix4(a.w)
    if(dt>0)u.set(p.x-x0,p.y-y0,p.z-z0).multiplyScalar(1/dt).clampLength(0,2.85)
    else u.set(0,0,0)
   }
  }
 }
 function nearest(p,radius,ahead,n,reach=1){
  let best=reach
  for(let group of list){
   const margin=group.radius+radius+reach+ahead*2.85
   if(group.center.distanceToSquared(p)>margin*margin)continue
   for(let b of group.balls){
    let x=p.x-b.p.x-b.u.x*ahead,y=p.y-b.p.y-b.u.y*ahead,z=p.z-b.p.z-b.u.z*ahead
    let range=best+b.r+radius,dd=x*x+y*y+z*z
    if(range>0&&dd<range*range){
     let d=Math.sqrt(dd);best=d-b.r-radius;n.set(x,y,z).multiplyScalar(1/Math.max(.000001,d))
    }
   }
  }
  return best
 }
 return {list,nearest,refresh}
}
