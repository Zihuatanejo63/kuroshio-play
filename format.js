import * as T from './lib/three.module.js'
export const V=T.Vector3
export function transform(q){
 return new T.Matrix4().set(...q,0,0,0,1)
}
const half=Float32Array.from({length:65536},(_,i)=>T.DataUtils.fromHalfFloat(i))
export function geometry(m,b){
 const [part,off,count,len,lo,span,uv]=m
 const raw=new Uint16Array(b,off,8*count), sn=new Int16Array(b,off,8*count)
 const p=new Float32Array(count*3),n=new Int16Array(count*3),st=new Float32Array(count*2)
 for(let i=0;i<count;i++){
  for(let j=0;j<3;j++){p[i*3+j]=lo[j]+raw[i*8+j]*(span[j]/65535);n[i*3+j]=sn[i*8+j+3]}
  st[i*2]=half[raw[i*8+6]];st[i*2+1]=half[raw[i*8+7]]
 }
 const indices=new (count<65536?Uint16Array:Uint32Array)(b,off+16*count,len)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3,true));g.setAttribute('uv',new T.BufferAttribute(st,2));g.setIndex(new T.BufferAttribute(indices,1))
 return g
}
export function kind(n){
 if(/^3A \| (Reef|Case|Pelagic|Abyss)$/.test(n))return 1
 if(/PMMA|glazing|vitrine.glass|^Glass$|Clear glass|plate glass|cabinet glass|Lucite|safety glass/i.test(n))return 2
 if(/Free surface|open sea|Meniscus/i.test(n))return 3
 return 0
}
export function box(m,w){
 const a=new V(...m[4]),b=a.clone().add(new V(...m[5]))
 return new T.Box3(a,b).applyMatrix4(w)
}
