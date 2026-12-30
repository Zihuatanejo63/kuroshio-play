import * as T from './lib/three.module.js'
import {wrasse} from './current.js'
import {V} from './format.js'
// Original timed curves are retained as sources of pose and as moving targets
// for the existing exhibition schools. Neither depends on an active camera.
export function poseReader(tracks,cycles,anim,linear=false){
 const rot=new T.Euler(),quat=new T.Quaternion(),blend=new T.Quaternion(),v=new V,quarter=new V
 const delta=(x,y)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*mix
 let mix=0
 function pose(a,time,dt){
   if(a.name.startsWith('Tripo_bio_humphead'))return wrasse(a,time)
   const frame=(linear?0:9285)+time*24
   const [byte,count,step,mode]=tracks[a.tr],[start,end,join]=cycles[a.tr],span=end-start,t=linear?Math.min(count-1,frame/step):start+((frame/step-start)%span),i=Math.floor(t)
   let j=byte/4+6*Math.min(count-1,i),k=i+1>=count?j:j+6
   mix=t-i
   for(let h=0;h<3;h++)v.setComponent(h,anim[j+h]+mix*(anim[k+h]-anim[j+h]))
   rot.set(delta(anim[j+3],anim[k+3]),delta(anim[j+4],anim[k+4]),delta(anim[j+5],anim[k+5]),mode.length===3?mode:'XYZ')
   quat.setFromEuler(rot)
   if(a.rig){
    const w=linear?0:Math.max(0,(t-end+join)/join)
    a.rig.apply(t*step,(t-span)*step,w*w*(3-2*w))
   }
   if(!linear&&t>end-join){
    const u=(t-end+join)/join,weight=u*u*(3-2*u)
    j-=span*6;k-=span*6
    for(let h=0;h<3;h++)quarter.setComponent(h,anim[j+h]+mix*(anim[k+h]-anim[j+h]))
    v.lerp(quarter,weight)
    rot.set(delta(anim[j+3],anim[k+3]),delta(anim[j+4],anim[k+4]),delta(anim[j+5],anim[k+5]),'XYZ')
    quat.slerp(blend.setFromEuler(rot),weight)
   }
   if(a.align&&dt>=0){
    // Face the tangent of the sampled curve, with angular inertia at a turnaround.
    const l=byte/4+6*Math.max(0,i-1),b=byte/4+6*Math.min(count-1,i+2)
    const x=anim[b]-anim[l],y=anim[b+1]-anim[l+1],z=anim[b+2]-anim[l+2],speed=Math.hypot(x,y)
    if(speed>.006){
     const yaw=Math.atan2(y,x),pitch=Math.atan2(z,speed)
     if(a.name.startsWith('Tripo_bio'))rot.set(-pitch,0,yaw+Math.PI*.5,'ZXY')
     else rot.set(0,-pitch,yaw,'ZYX')
     quat.setFromEuler(rot)
    }
    if(!a.heading)a.heading=quat.clone()
    else a.heading.rotateTowards(quat,2.8*dt)
    quat.copy(a.heading)
   }
   a.w.compose(v,quat,a.scale)
 }
 function guide(id,time,point){
   const [off,count,step]=tracks[id],[start,end,join]=cycles[id],span=end-start
   const t=linear?Math.min(count-1,time*24/step):start+(((9285+time*24)/step-start)%span),i=Math.floor(t),k=t-i
   let j=off/4+6*Math.min(count-1,i),b=i+1>=count?j:j+6
   point.set(anim[j]+k*(anim[b]-anim[j]),anim[j+1]+k*(anim[b+1]-anim[j+1]),anim[j+2]+k*(anim[b+2]-anim[j+2]))
   if(!linear&&t>end-join){
    const u=(t-end+join)/join
    j-=span*6;b-=span*6
    quarter.set(anim[j]+k*(anim[b]-anim[j]),anim[j+1]+k*(anim[b+1]-anim[j+1]),anim[j+2]+k*(anim[b+2]-anim[j+2]))
    point.lerp(quarter,u*u*(3-2*u))
   }
   return point
 }
 return {pose,guide,linear}
}
