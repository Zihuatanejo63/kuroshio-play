import * as T from './lib/three.module.js'
import {transform} from './format.js'

function height(data,width,height){
 if(data.byteLength!==width*height*2)throw Error('Light field dimensions')
 const map=new T.DataTexture(new Uint8Array(data),width,height,T.RGFormat)
 map.minFilter=map.magFilter=T.LinearFilter
 map.generateMipmaps=false;map.needsUpdate=true
 return map
}
export async function loadReef(file){
 const [meta,buffer,reef,open,retire]=await Promise.all([
  file('inverts.json',true),file('inverts.bin'),file('solar-reef.bin'),file('solar-open.bin'),file('retire.json',true)])
 return {meta,buffer,reef:height(reef,2304,768),open:height(open,2048,1024),retire:new Set(retire)}
}
export function installReef(scene,ocean,{meta,buffer}){
 const batches=[],mats=[],inventory={}
 for(const [key,a] of Object.entries(meta.templates)){
  const {n,vo,io,count,fx}=a,items=meta.instances.filter(([id])=>id===key)
  if(!items.length)continue
  const raw=new T.InterleavedBuffer(new Float32Array(buffer,vo,n*10),10)
  const pos=new T.InterleavedBufferAttribute(raw,3,0),nor=new T.InterleavedBufferAttribute(raw,3,3),color=new T.InterleavedBufferAttribute(raw,4,6)
  const mat=mats[fx]??=ocean.material([fx===1?'V2 Branch':'02 / Case '+fx,[1,1,1],fx===4?.27:fx===2?.08:.76,0,[0,0,.8,.07,.08,.55,0,1.3][fx]],null,null,false,key,{colors:true,fx})
  const bins=[[io,count],...a.lods].map(([off,len],level)=>{
   const g=new T.BufferGeometry()
   g.setAttribute('position',pos);g.setAttribute('normal',nor);g.setAttribute('pigment',color)
   g.setAttribute('beat',new T.InstancedBufferAttribute(new Float32Array(items.length),1).setUsage(T.DynamicDrawUsage))
   g.setIndex(new T.BufferAttribute(new Uint32Array(buffer,off,len),1))
   g.computeBoundingSphere()
   const obj=new T.InstancedMesh(g,mat,items.length)
   obj.name='02 • '+key+' @'+level;obj.count=0;obj.visible=false
   obj.matrixAutoUpdate=obj.matrixWorldAutoUpdate=obj.frustumCulled=false
   obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
   if(fx===2)obj.renderOrder=key==='bell'?-1:-2
   scene.add(obj)
   return obj
  })
  const group=items.map(([,m,name,phase],j)=>{
   const w=transform(m),s=bins[0].geometry.boundingSphere.clone().applyMatrix4(w)
   if(fx!==1)s.radius+=.04
   return {name,w,s,phase:fx===1?((j+.231)*.61803399)%1:phase,level:0}
  })
  inventory[key]=items.length
  batches.push({bins,group})
 }
 let visible=0
 function draw(fr,eye){
  visible=0
  for(const {bins,group} of batches){
   for(const mesh of bins)mesh.count=0
   for(const item of group){
    const {s,w,phase}=item
    const d=eye.distanceToSquared(s.center)
    if(d>(bins.length===1?14*14:45*45)||!fr.intersectsSphere(s))continue
    const span=s.radius/Math.sqrt(d+.001)
    const l=bins.length===1?0:span>(item.level===0?.079:.094)?0:span>(item.level===1?.026:.031)?1:2
    const mesh=bins[l],i=mesh.count++
    mesh.setMatrixAt(i,w);mesh.geometry.attributes.beat.setX(i,phase)
    item.level=l;visible++
   }
   for(const mesh of bins){
    mesh.visible=mesh.count>0
    if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.geometry.attributes.beat.needsUpdate=true}
   }
  }
 }
 return {draw,get visible(){return visible},inventory,batches}
}
