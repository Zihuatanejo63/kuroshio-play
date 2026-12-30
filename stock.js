import * as T from './lib/three.module.js'
import {V}from './format.js'
import {profiles,manifest,forkLength} from './roster.js'
import {makeSchool} from './school.js'
export async function loadStock(file,loader,images){
 const [pbr,stock,small,mixed,meta,proxy]=await Promise.all([file('stock.json',true),file('stock.bin'),file('schools.json',true),file('schools.bin'),file('ocean.json',true),file('proximity.json',true)])
 const arrays={},fields=meta.fields
 const fieldsData=new Map()
 for(const g of Object.values(fields))if(!fieldsData.has(g.file))fieldsData.set(g.file,file(g.file))
 await Promise.all(Object.entries(fields).map(async([k,g])=>{arrays[k]=await fieldsData.get(g.file)}))
 await Promise.all(Object.values(pbr).map(async m=>{
  for(let k of ['base','detail','orm']){
   let n=m[k],t=await loader.loadAsync('./data/'+n)
   if(k==='base')t.colorSpace=T.SRGBColorSpace
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=k==='base'?4:2;images[n]=t
  }
 }))
 return {pbr,stock,small,mixed,proxy,fields,arrays}
}
function levels(description,raw,colored){
 let {vo,io,n,count,lods}=description,stride=colored?10:8
 const verts=new T.InterleavedBuffer(new Float32Array(raw,vo,n*stride),stride)
 function make(offset,num){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.InterleavedBufferAttribute(verts,3,0))
  g.setAttribute('normal',new T.InterleavedBufferAttribute(verts,3,3))
  if(!colored)g.setAttribute('uv',new T.InterleavedBufferAttribute(verts,2,6))
  else g.setAttribute('pigment',new T.InterleavedBufferAttribute(verts,4,6))
  g.setIndex(new T.BufferAttribute(new Uint32Array(raw,offset,num),1))
  g.computeBoundingSphere();return g
 }
 return [make(io,count),...lods.map(row=>make(row[0],row[1]))]
}
export function stockSystem(stockData,world,tanks,names,reader){
 const {proxy,fields,arrays}=stockData
 const fish=manifest(world,fields,tanks)
 const models=new Map()
 for(let entry of fish){
  if(entry.tr===-2)names.set(entry.name,{name:entry.name,w:new T.Matrix4(),scale:new V().setScalar(forkLength(entry.name,entry.scale)),bindings:[]})
  if(!entry.model)continue
  const a=names.get(entry.name)
  a.packed=true
  const key=entry.model+' / '+entry.zone
  if(!models.has(key))models.set(key,{key,entry,list:[]})
  models.get(key).list.push(a)
 }
 const school=makeSchool({fish,tanks,names,proxy,fields,arrays,reader})
 function display(scene,ocean){
  const batches=[],mats={},geometries={},p=new V(),sphere=new T.Sphere()
  for(const {key,entry,list}of models.values()){
   const {model,id,mi,zone}=entry,profile=profiles[model],isSmall=!profile
   const desc=isSmall?stockData.small[id]:stockData.pbr[model]
   if(!desc)throw Error(model)
   const {amp,index}=profile||{amp:mi===79?.104:.082,index:mi===79?10:mi===162?11:9}
   const g=geometries[model]??=levels(desc,isSmall?stockData.mixed:stockData.stock,isSmall)
   const mat=mats[model]??=ocean.material([model,[1,1,1],.37,.09,0,desc.base||null,false],new T.Vector4(-.5,1,amp,3),null,true,model,{index,...desc,colors:isSmall})
   let bins=[]
   for(let k=0;k<3;k++){
    const mesh=new T.InstancedMesh(g[k],mat,list.length)
    mesh.frustumCulled=false;mesh.name='02 • '+key+' @'+k;mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
    // Stable phases survive reorderings between LOD bins. Store phase in
    // its own instanced attribute rather than deriving it from position.
    const gg=new T.BufferGeometry()
    for(const [name,attr]of Object.entries(g[k].attributes))gg.setAttribute(name,attr)
    gg.setIndex(g[k].index);gg.boundingSphere=g[k].boundingSphere
    gg.setAttribute('beat',new T.InstancedBufferAttribute(new Float32Array(list.length),1).setUsage(T.DynamicDrawUsage))
    gg.setAttribute('drive',new T.InstancedBufferAttribute(new Float32Array(list.length*2),2).setUsage(T.DynamicDrawUsage))
    mesh.geometry=gg;mesh.visible=false;scene.add(mesh);bins.push(mesh)
   }
   batches.push({list,bins,zone})
  }
  let visible=0
  function draw(fr,eye){
   visible=0
   for(const {list,bins}of batches){
    for(const mesh of bins)mesh.count=0
    for(const a of list){
     const b=a.school
     p.setFromMatrixPosition(a.w)
     const d=p.distanceToSquared(eye)
     if(d>57*57||!fr.intersectsSphere(sphere.set(p,b.length*.75)))continue
     const span=b.length/Math.sqrt(d+.0001)
     const level=span>(b.lod===0?.104:.126)?0:span>(b.lod===1?.032:.04)?1:2
     const dst=bins[level],i=dst.count++
     dst.setMatrixAt(i,a.w)
     dst.geometry.attributes.beat.setX(i,b.phase/(2*Math.PI))
     dst.geometry.attributes.drive.setXY(i,b.power,b.curve)
     b.lod=level;visible++
    }
    for(let mesh of bins){
     mesh.visible=mesh.count>0
     if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.geometry.attributes.beat.needsUpdate=true;mesh.geometry.attributes.drive.needsUpdate=true}
    }
   }
  }
  return {draw,get visible(){return visible},batches}
 }
 return {school,display,additional:fish.filter(t=>t.tr===-2).length}
}
