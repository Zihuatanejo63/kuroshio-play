import {mouthGeometry} from './body.js'
import * as T from './lib/three.module.js'
// A vertex is influenced by at most four of the original deform bones.
// The armature samples are local. The world transform is shared with all attachments.
export function skin([n,offset,count],raw,g){
 const size=g.attributes.position.count
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(raw,0,size*3),3))
 g.setAttribute('normal',new T.BufferAttribute(new Int16Array(raw,size*12,size*3),3,true))
 g.setAttribute('joint',new T.BufferAttribute(new Uint8Array(raw,size*18,size*4),4))
 g.setAttribute('influence',new T.BufferAttribute(new Uint16Array(raw,size*22,size*4),4,true))
 const data=new Float32Array(raw,offset),len=16*n,pose=new Float32Array(len)
 if(data.length!==len*count)throw Error('Invalid rig mapping')
 if(n===12)mouthGeometry(g)
 g.computeBoundingSphere();g.boundingSphere.radius*=1.18
 function apply(time,blendAt,weight){
  let t=time*.25,h=blendAt*.25
  let i=Math.floor(t),j=Math.max(0,Math.floor(h))
  let u=t-i,v=h-j
  let k=i*len,l=Math.min(i+1,count-1)*len,p=j*len,q=Math.min(j+1,count-1)*len
  for(let a=0;a<len;a++){
   let m=data[k+a]+u*(data[l+a]-data[k+a])
   pose[a]=weight>0?m+weight*(data[p+a]+v*(data[q+a]-data[p+a])-m):m
  }
 }
 return {n,pose,apply}
}
