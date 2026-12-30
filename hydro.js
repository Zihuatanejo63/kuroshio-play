import * as T from './lib/three.module.js'
import {movingShade}from './sun.js'
import {V} from './format.js'

// The indices are from the actual closed Blender meshes, including the vaulted dry
// cutout, the diagonal corners of Tropical and all small wet cases. No distance sorting.
export function interfaces(){
 const cast=movingShade()
 const positions=[],info=[],meta=[],indices=[],pass=new T.Scene()
 const noFilter={type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false}
 const enter=new T.WebGLRenderTarget(1,1,noFilter),exit=new T.WebGLRenderTarget(1,1,noFilter)
 function addVolume(g,w,tank){
  const v=new V(),ps=g.attributes.position,offset=positions.length/3
  const id=meta.length+1,top=tank.rect.max.z
  const tag=tank.type===3?3:tank.type===2?2:tank.name==='Shark body'?4:tank.name==='Tropical body'?5:/Inoh /.test(tank.name)?6:tank.rect.max.z-tank.rect.min.z<1?7:1
  for(let i=0;i<ps.count;i++){
   v.fromBufferAttribute(ps,i).applyMatrix4(w)
   positions.push(v.x,v.y,v.z);info.push(top,tag,id)
  }
  for(const i of g.index.array)indices.push(i+offset)
  meta.push({id,top,tag,name:tank.name})
 }
 let front,back,mesh
 function finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('basin',new T.Float32BufferAttribute(info,3));g.setIndex(indices)
  const params={
   vertexShader:`attribute vec3 basin;varying vec3 B,W;
   void main(){B=basin;W=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 B,W;
   void main(){gl_FragColor=vec4(distance(W,cameraPosition),B);}`
  }
  front=new T.ShaderMaterial({...params,side:T.FrontSide});back=new T.ShaderMaterial({...params,side:T.BackSide})
  mesh=new T.Mesh(g,front);mesh.name='Wet boundary • 3A';mesh.frustumCulled=false;pass.add(mesh)
 }
 function draw(renderer,camera,w,h){
  cast.draw(renderer,camera)
  if(enter.width!==w||enter.height!==h){enter.setSize(w,h);exit.setSize(w,h)}
  renderer.setClearColor(0,0)
  mesh.material=front;renderer.setRenderTarget(enter);renderer.render(pass,camera)
  mesh.material=back;renderer.setRenderTarget(exit);renderer.render(pass,camera)
 }
 return {get boundary(){return mesh},addVolume,meta,finish,draw,enter,exit,cast,uniforms:{liveMask:{value:cast.target.texture},entryMap:{value:enter.texture},exitMap:{value:exit.texture}}}
}
// One physical thickness per dry interface. Preserve the wet interface for
// geometry audit, but avoid a second tint/reflection in the graphics pipeline.
export function slab(name){
 if(name.startsWith('Kuroshio / 22500'))return .6
 if(name.startsWith('Aqua Room / 380'))return .38
 if(name.startsWith('Aqua Room / observation'))return .135
 if(/Tropical \/ bay|Coral panorama/.test(name))return .18
 if(/^Shark/.test(name))return .15
 if(/^Mini panel/.test(name))return .033
 if(/^Tidal rim/.test(name))return .07
 if(/^Deep Sea /.test(name))return .16
 return .12
}
export function volumeMap(buf,s,channels){
 const len=s.size*s.size*s.frames*channels
 if(buf.byteLength!==len)throw Error('Light map size mismatch')
 const t=new T.Data3DTexture(new Uint8Array(buf),s.size,s.size,s.frames)
 t.format=channels===4?T.RGBAFormat:T.RGFormat
 t.magFilter=t.minFilter=T.LinearFilter;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping
 t.unpackAlignment=1;t.needsUpdate=true;return t
}
