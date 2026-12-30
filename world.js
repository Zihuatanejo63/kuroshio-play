import {galleryCover} from './occlusion.js'
import {steps,furniture} from './transit.js'
import {loadReef,installReef}from './benthos.js'
import {loadStock,stockSystem}from './stock.js'
import {poseReader}from './motion.js'
import * as T from './lib/three.module.js'
import {V,geometry,transform,kind,box}from'./format.js'
import {skin}from'./skin.js'
import {ocean,sky}from'./ocean.js'
import {physics,bistro}from'./physics.js'
import {interfaces,slab,volumeMap} from './hydro.js'
async function file(name,json=false){
 const r=await fetch('./data/'+name)
 if(!r.ok)throw Error(name+' '+r.status)
 return json?r.json():r.arrayBuffer()
}
export async function build(scene,progress,renderer){
 const [world,guide,solid,illum,motion,lods,levels,cycles,rigs]=await Promise.all([file('world.json',true),file('places.json',true),file('solid.bin'),file('illumination.bin'),file('motion.bin'),file('lod.json',true),file('lod.bin'),file('cycles.json',true),file('rig.json',true)])
 const reef=await loadReef(file)
 const oldLength=world.objects.length
 world.objects=world.objects.filter(o=>!reef.retire.has(o[0]))
 if(oldLength-world.objects.length!==reef.retire.size)throw Error('Exhibit version mismatch')
 const env=physics(new Float32Array(solid),bistro(world)),anim=new Float32Array(motion)
 const {geometry:meta,materials,parts,objects,tracks}=world,imgs={},geos=[],loader=new T.TextureLoader()
 const [phase,flux,surface,stock]=await Promise.all([file('ocean.json',true),file('flux.bin'),file('slope.bin'),loadStock(file,loader,imgs)])
 const wet=interfaces(),lightField={reef:reef.reef,open:reef.open,flux:volumeMap(flux,phase.optics,4),slope:volumeMap(surface,phase.optics,2)}
 const upgrades={'tex014.webp':'whale03.webp','tex017.webp':'manta02.webp'}
 const tasks=[...Array(parts).keys()].map(i=>async()=>{
  let b=await file('g'+String(i).padStart(2,'0')+'.bin')
  meta.forEach((q,j)=>{if(q[0]===i)geos[j]=geometry(q,b)})
 })
 for(let n of new Set([...Object.values(world.images),'whale04.webp','manta04.webp','manta06.webp']))if(n)tasks.push(async()=>{
  let tx=await loader.loadAsync('./data/'+(upgrades[n]||n))
  if(!/^(whale04|manta0[46])/.test(n))tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4;imgs[n]=tx
  // A first turn exposes new gallery materials all the way through the atrium.
  // Decode the large maps in the bounded loader queue and let Three upload them
  // while the visitor still sees progress. No change to WebP colour or mip level.
  if(renderer&&tx.image.width*tx.image.height>=1024*1024){
   if(tx.image.decode)await tx.image.decode()
   renderer.initTexture(tx)
  }
 })
 let next=0,done=0
 async function step(){while(next<tasks.length){await tasks[next++]();progress(5+Math.floor(75*(++done)/tasks.length),'Loading galleries and marine life')}}
 await Promise.all(Array.from({length:5},step))
 const skeletons={}
 await Promise.all(Object.entries(rigs).map(async([id,info])=>{skeletons[id]=skin(info,await file('bone'+id+'.bin'),geos[id])}))
 const oceanFX=ocean(new Uint8Array(illum),imgs,wet,lightField),tanks=[],groups=new Map(),matcache=new Map(),actors=[],names=new Map(),attachments=[]
 scene.add(sky(wet,oceanFX.lighting.storm))
 for(let [name,col,m,parts,tr,sc,parent]of objects){
  const w=transform(m)
  const align=/^(species\/|Chromis |Anomalops |Pseudanthias |Tripo_bio_humphead)/.test(name)
  const a={w,name,parent,tr,align,rig:skeletons[parts[0][0]],heading:null,scale:new V(...sc),initial:w.clone(),bindings:[]}
  names.set(name,a);if(tr>=0&&!/Landing door|Lift \/|lift car/i.test(name))actors.push(a)
  if(parent)attachments.push(a)
  for(let [id,mi]of parts){const m=materials[mi];if(kind(m[0])!==1)continue
   const tank={name,rect:box(meta[id],w),type:/Abyss/.test(m[0])?3:/Pelagic/.test(m[0])?2:1}
   tanks.push(tank);wet.addVolume(geos[id],w,tank)
  }
 }
 const motor=steps(names),seats=furniture(world)
 const reader=poseReader(tracks,cycles,anim),system=stockSystem(stock,world,tanks,names,reader)
 const {school}=system
 for(const b of school.agents)if(b.tr<0&&b.headY)actors.push(b.a)
 const cab=[...names.values()].filter(a=>a.parent==='Lift / car'||/^Landing door/.test(a.name))
 const parents=attachments.filter(a=>names.get(a.parent)?.tr>=0)
 for(let a of parents){a.host=names.get(a.parent);a.local=a.host.initial.clone().invert().multiply(a.w)}
 for(let [name,col,m,parts,tr,sc,parent]of objects){
  let entry=names.get(name),w=entry.w,active=entry.motor||tr>=0||!!entry.school||!!entry.host||entry.parent==='Lift / car'
  if(entry.packed)continue
  for(let [id,mi]of parts){
   const m=materials[mi],g=meta[id]
   if(kind(m[0])===1)continue
   if(/PMMA wet/.test(m[0]))continue
   const e=w.elements,cell=lods[id]?3:9,zone=active?'a':[12,13,14].map((j,i)=>Math.floor(e[j]/(i===2?4:cell))).join('/')
   const key=id+'-'+mi+'-'+zone
   if(!groups.has(key))groups.set(key,{id,mi,list:[],active})
   groups.get(key).list.push(entry)
  }
 }
 wet.finish()
 progress(85,'Connecting floors and tanks')
 const draws=[],moving=[],low=new Map(),cover=galleryCover()
 function levelsOf(id,g){
  if(!lods[id])return null
  if(!low.has(id)){
   const layers=lods[id].map(([off,count])=>{
    const b=new T.BufferGeometry()
    for(let [key,attr]of Object.entries(g.attributes))b.setAttribute(key,attr)
    b.setIndex(new T.BufferAttribute(new (g.index.array.constructor)(levels,off,count),1))
    b.boundingSphere=g.boundingSphere
    return b
   })
   low.set(id,[g,...layers])
  }
  return low.get(id)
 }
 for(let {id,mi,list,active}of groups.values()){
  const g=geos[id],m=materials[mi],name=list[0].name
  let bend=null
  const [,lid,num,size,lo,span]=meta[id]
  const rig=skeletons[id],sign=/^Type \/|^Lettering/.test(name)
  if(active&&/^(Kuroshio · |Selar |species\/|Anomalops |Chromis |Pseudanthias )/.test(name)&&span[0]>.42)
    bend=new T.Vector4(lo[0],1/span[0],span[0]*.071,3)
  if(active&&(/^model\.05[3-8]$|^Tripo_bio_humphead/.test(name)))
    bend=new T.Vector4(lo[1],1/span[1],span[1]*.086,4)
  if(name==='Aetobatus ocellatus')bend=new T.Vector4(0,1.02,.19,2)
  if(list[0].school?.headY)bend=new T.Vector4(lo[1],1/span[1],span[1]*(mi===1?.042:mi===298?.084:.074),mi===1?5:mi===298?7:6)
  const live=active&&!list[0].motor&&!/^Seston|^Landing|^Lift/.test(name)
  let key=mi+(live?'live':'')+((bend||rig)?'/'+id:'')+(sign?'sign':'')
  if(!matcache.has(key))matcache.set(key,oceanFX.material(m,bend,rig,live,name))
  const mat=matcache.get(key),many=list.length>1;if(sign)mat.side=T.FrontSide
  let mesh=many?new T.InstancedMesh(g,mat,list.length):new T.Mesh(g,mat)
  mesh.name=name
  if(/PMMA dry/.test(m[0])){
   mesh.layers.enable(1);const attr=new Float32Array(g.attributes.position.count);attr.fill(slab(name));g.setAttribute('thickness',new T.BufferAttribute(attr,1))
  }
  mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false
  list.forEach(({w,bindings},i)=>{
   if(many)mesh.setMatrixAt(i,w);else mesh.matrixWorld=mesh.matrix=w
   if(active)bindings.push([mesh,i,many])
  })
  if(active&&many){mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);moving.push(mesh)}
  if(!g.boundingSphere)g.computeBoundingSphere()
  let sphere
  if(many){mesh.computeBoundingSphere();sphere=mesh.boundingSphere}
  else sphere=g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld)
  mesh.frustumCulled=false
  const layers=levelsOf(id,g),radius=g.boundingSphere.radius*list[0].w.getMaxScaleOnAxis()
  if(list[0].guard)wet.cast.add(layers?layers[layers.length-1]:g,mat,list[0])
  // Long sightlines cross Ocean Blue, the main tank and the Aqua Room.
  // Keep actual opaque walls behind both windows at the full indoor range.
  const shell=!active&&/^(Wall return|Black return|Closure|Suspended soffit|Cobalt wall|Case return)/.test(name)
  const reach=(live?52:shell?162:Math.min(82,12+radius*41))+sphere.radius
  if(!active&&!rig&&!bend&&kind(m[0])===0)cover.register(mesh,list,meta[id],m)
  draws.push({mesh,sphere,active,many,layers,radius,level:1,reach})
  scene.add(mesh)
 }
 const display=system.display(scene,oceanFX),benthos=installReef(scene,oceanFX,reef)
 oceanFX.benthos=benthos
 oceanFX.school=school;oceanFX.stock=display
 const fr=new T.Frustum,cs=new T.Matrix4
 function bind(a){for(let [mesh,i,many]of a.bindings)if(many)mesh.setMatrixAt(i,a.w)}
 const sawfish=names.get('Pristiophorus japonicus')
 let prevTime=0
 function update(camera,time,lift){
  const dt=Math.min(.1,Math.max(0,time-prevTime));prevTime=time
  for(let a of actors){if(!a.school&&!a.guard){reader.pose(a,time,dt);bind(a)}}
  school.advance(time)
  for(let a of actors)if((a.school||a.guard)&&!a.packed)bind(a)
  for(let a of parents){a.w.multiplyMatrices(a.host.w,a.local);bind(a)}
  if(camera.position.distanceToSquared(new V(9,10.5,10))<58*58)motor(time,bind)
  for(let a of cab){
   a.w.copy(a.initial)
   const c=a.parent==='Lift / car',z=a.w.elements[14]
   if(c)a.w.elements[14]+=lift.h
   if((c&&a.name.startsWith('Split door'))||(!c&&Math.abs(z-1.2-lift.h)<.05))a.w.elements[13]+=(a.w.elements[13]<-36.4?-1:1)*lift.open*.86
   bind(a)
  }
  for(let mesh of moving){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()}
  const p=camera.position
  // Track the belly and long axis of the living animal, not its bind pose.
  const t=sawfish.w.elements
  oceanFX.lighting.benthic.value.set(t[12]-.10*t[4],t[13]-.10*t[5],t[14],Math.atan2(t[5],t[4]))
  oceanFX.update(p,time,tanks,lift)
  fr.setFromProjectionMatrix(cs.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  display.draw(fr,p);benthos.draw(fr,p)
  for(let item of draws){const {mesh,sphere,active,many,reach,layers,radius}=item
   if(active&&!many)sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld)
   const d=sphere.center.distanceToSquared(p)
   mesh.visible=d<reach*reach&&fr.intersectsSphere(sphere)
   if(layers&&mesh.visible){
    const coverage=radius/Math.max(.08,Math.sqrt(d)-Math.max(0,sphere.radius-radius)*.7)
    // Hysteresis around both projected sizes to avoid repeated switching near a boundary.
    item.level=coverage>(item.level===0?.22:.28)?0:coverage>(item.level===2?.105:.085)?1:2
    mesh.geometry=layers[item.level]
   }
  }
  cover.apply(p)
 }
 if(location.search.includes('qa'))oceanFX.skipped=cover.skipped
 return {env,guide,seats,oceanFX,tanks,update,names,stats:{seats:seats.length,entries:objects.length,reef:reef.meta.instances.length,batches:draws.length,actors:actors.length+system.additional+school.agents.filter(a=>a.tr===-1&&!a.headY).length,school:school.agents.length,added:system.additional,rigged:actors.filter(a=>a.rig).length,linked:parents.length,tanks:tanks.length,textures:Object.keys(imgs).length}}
}
