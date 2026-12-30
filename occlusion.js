import {Box3,Vector3} from './lib/three.module.js'
import {box} from './format.js'

// Only a complete, opaque rectangular wall can hide a whole batch. Validate the
// real transformed triangles, including their shared diagonal, not just the name.
function rectangle(mesh){
 const g=mesh.geometry,idx=g.index.array,pos=g.attributes.position
 if(idx.length!==36||pos.count!==24)return null
 const v=Array.from({length:24},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld))
 const b=new Box3().setFromPoints(v),lo=b.min.toArray(),hi=b.max.toArray()
 const dims=hi.map((x,i)=>x-lo[i])
 const k=dims.indexOf(Math.min(...dims)),u=(k+1)%3,w=(k+2)%3
 if(dims[k]<.03||dims[u]*dims[w]<19||Math.min(dims[u],dims[w])<1.8)return null
 const codes=[]
 for(const p of v){
  let code=0
  for(let j=0;j<3;j++){
   if(Math.abs(p.getComponent(j)-hi[j])<1e-5)code|=1<<j
   else if(Math.abs(p.getComponent(j)-lo[j])>=1e-5)return null
  }
  codes.push(code)
 }
 // Both opposing faces must span their full rectangular outlines.
 for(const plane of [0,1<<k]){
  const faces=[]
  for(let i=0;i<36;i+=3){
   const a=[codes[idx[i]],codes[idx[i+1]],codes[idx[i+2]]]
   if(a.every(c=>(c&(1<<k))===plane)&&new Set(a).size===3)faces.push(a)
  }
  if(faces.length!==2)return null
  const diagonal=faces[0].filter(c=>faces[1].includes(c))
  if(diagonal.length!==2||(diagonal[0]^diagonal[1])!== (7^(1<<k)))return null
 }
 return {mesh,k,u,w,plane:(lo[k]+hi[k])*.5,x:lo[u]+.045,X:hi[u]-.045,y:lo[w]+.045,Y:hi[w]-.045}
}
// For each side of the candidate's projected AABB, both extrema occur on
// one of the two depth planes. Require strict containment even at the edges.
function behind(p,b,s){
 const d=s.plane-p[s.k],a=b[s.k]-p[s.k],z=b[s.k+3]-p[s.k]
 if(d>0?a<=d+.04:z>=d-.04)return false
 const f=d/a,h=d/z,r=p[s.u],t=p[s.w]
 let l=b[s.u]-r,j=b[s.u+3]-r
 if(r+Math.min(l*f,l*h)<=s.x||r+Math.max(j*f,j*h)>=s.X)return false
 l=b[s.w]-t;j=b[s.w+3]-t
 return t+Math.min(l*f,l*h)>s.y&&t+Math.max(j*f,j*h)<s.Y
}
export function galleryCover(){
 const panels=[],solids=[],near=[],eye=[0,0,0],skipped=[]
 function register(mesh,entries,meta,material){
  if(mesh.material.transparent||!mesh.material.depthWrite)return
  if(!mesh.isInstancedMesh&&!material[5]&&/wall|return|closure|soffit|slab|mural|embankment|pier|header/i.test(mesh.name)){
   const shield=rectangle(mesh)
   if(shield){panels.push(shield);return}
  }
  // Static reef meshes only. Skinned animals, moving corals, glass and
  // the physical geometry shared with the collision solver are never touched.
  if(!/^(Karst|Corymbose|Foliate|Rodin table coral|Reef cliff|Massive|Reef \/|Cave \/|Drop-off wall|Submerged tuff)/.test(mesh.name))return
  const b=new Box3()
  for(const entry of entries)b.union(box(meta,entry.w))
  b.expandByScalar(.018)
  solids.push({mesh,bounds:[...b.min.toArray(),...b.max.toArray()]})
 }
 function apply(p){
  p.toArray(eye);near.length=skipped.length=0
  for(const s of panels)if(s.mesh.visible&&Math.abs(s.plane-eye[s.k])>.35)near.push(s)
  for(const {mesh,bounds} of solids){
   if(!mesh.visible)continue
   for(const panel of near)if(behind(eye,bounds,panel)){
    mesh.visible=false;skipped.push(mesh);break
   }
  }
 }
 return {register,apply,skipped}
}
