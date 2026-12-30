import * as T from './lib/three.module.js'
// An orthographic atlas in metres. Moving occluders use the same skeleton and
// transforms as the main view, including those behind the visitor.
export const sunProjection=`
vec2 lightUV(vec3 xyz){
 bool reef=xyz.y>17.;
 vec2 tilt=reef?vec2(-.25,.17):vec2(.26,.12);
 vec2 uv=xyz.xy-tilt*((reef?11.65:10.)-xyz.z);
 if(reef)uv=(uv-vec2(16.,23.))/vec2(49.,16.);
 else uv=(uv-vec2(62.,-21.))/vec2(66.,32.);
 uv.y=reef?(uv.y+2.)/3.:uv.y*(2./3.);
 return uv;
}
`
export function movingShade(){
 const target=new T.WebGLRenderTarget(1024,768,{minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true})
 const pass=new T.Scene(),casters=[]
 let empty=false
 function add(g,surface,actor){
  const mat=new T.ShaderMaterial({
   uniforms:surface.uniforms,side:T.DoubleSide,defines:{...surface.defines,SUN_CAST:1},
   vertexShader:surface.vertexShader,fragmentShader:`varying vec3 P;
   void main(){gl_FragColor=vec4(1.,clamp(P.z*.0625,0.,1.),0.,1.);}`
  })
  const m=new T.Mesh(g,mat)
  m.name='Sun / '+actor.name
  m.matrixAutoUpdate=m.matrixWorldAutoUpdate=m.frustumCulled=false
  m.matrix=m.matrixWorld=actor.w
  pass.add(m);casters.push(m)
 }
 const p=new T.Vector3()
 function draw(renderer,camera){
  let visible=0
  for(const m of casters){
   p.setFromMatrixPosition(m.matrixWorld)
   m.visible=camera.position.distanceToSquared(p)<48*48
   if(m.visible)visible++
  }
  if(!visible&&empty)return
  empty=!visible
  renderer.setClearColor(0,0);renderer.setRenderTarget(target)
  renderer.render(pass,camera)
 }
 return {target,casters,add,draw}
}
