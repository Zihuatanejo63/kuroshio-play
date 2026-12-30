import * as T from './lib/three.module.js'
// One cached sun depth map for the forecourt. Never changes with the player's yaw.
export function daylight(renderer,scene,lighting){
 const size=2048,spot=new T.OrthographicCamera(-23,23,23,-23,.5,90)
 const ground=new T.Vector3(8,2,13)
 spot.up.set(0,0,1);spot.position.set(-.45,-.2,.87).multiplyScalar(42).add(ground);spot.lookAt(ground)
 spot.updateMatrixWorld()
 const map=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)})
 const mat=new T.MeshDepthMaterial({side:T.DoubleSide})
 scene.overrideMaterial=mat
 let hidden=[]
 for(let m of scene.children){
  let sphere=m.isInstancedMesh?m.boundingSphere:m.geometry.boundingSphere?.clone().applyMatrix4(m.matrixWorld)
  if(!sphere||m.renderOrder<0||sphere.center.z+sphere.radius<12||sphere.center.distanceTo(ground)>31+sphere.radius||m.material.transparent||/Motobu|^Coast/.test(m.name)){
   m.visible=false;hidden.push(m)
  }
 }
 renderer.setRenderTarget(map);renderer.render(scene,spot);renderer.setRenderTarget(null)
 for(let m of hidden)m.visible=true
 scene.overrideMaterial=null;mat.dispose()
 lighting.sun.value=map.depthTexture;lighting.sunMatrix.value.multiplyMatrices(spot.projectionMatrix,spot.matrixWorldInverse)
 return map
}
// Aligned depth, water and dry-face passes. Only the nearest visible
// face of a real PMMA shell is eligible for two-interface refraction.
import {filmPass}from'./photography.js'
export function lens(renderer,camera,wet){
 const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:2})
 const glass=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 const acrylic=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:`
 attribute float thickness;
 varying vec3 V,N;varying float mm;
 void main(){
  mat4 M=modelMatrix;
  #ifdef USE_INSTANCING
  M=M*instanceMatrix;
  #endif
  V=(viewMatrix*M*vec4(position,1.)).xyz;
  N=transpose(inverse(mat3(viewMatrix*M)))*normal;
  mm=thickness;gl_Position=projectionMatrix*vec4(V,1.);
 }`,fragmentShader:`
 varying vec3 V,N;varying float mm;
 void main(){
  vec3 n=normalize(N);
  gl_FragColor=vec4((dot(n,V)>0.?-n:n)*mm,-V.z);
 }`})
 const quad=new T.Scene(),v=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const fx=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:{film:{value:false},glassMap:{value:glass.texture},entryMap:{value:wet.enter.texture},col:{value:target.texture},dep:{value:target.depthTexture},pixel:{value:new T.Vector2()},clip:{value:new T.Vector2(camera.near,camera.far)},angle:{value:new T.Vector2()}},
 vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 p;uniform bool film;uniform sampler2D col,dep,glassMap,entryMap;uniform vec2 pixel,clip,angle;
 float depth(vec2 u){float z=texture2D(dep,u).r;return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));}
 vec3 point(vec2 u){float z=depth(u);return vec3((u-.5)*angle*z,-z);}
 void main(){
  vec4 face=texture2D(glassMap,p);
  vec2 o=vec2(0.);
  vec3 center=point(p);
  float w=length(face.xyz),gap=-center.z-face.w;
  float reflectance=0.;
  if(w>.01&&gap>.006){
    vec3 n=face.xyz/w,d=normalize(center);
    float ci=clamp(-dot(n,d),0.,1.);
    vec3 hit=d*(face.w/max(.001,-d.z));
    vec3 acrylic=refract(d,n,1./1.49);
    vec3 wetRay=refract(acrylic,n,1.49/1.337);
    vec3 back=hit+acrylic*(w/max(.32,-dot(acrylic,n)));
    float cg=max(.001,-dot(acrylic,n));
    float rs=(ci-1.49*cg)/(ci+1.49*cg),rp=(1.49*ci-cg)/(1.49*ci+cg);
    reflectance=(rs*rs+rp*rp)*.5;
    // Re-intersect the opaque depth plane. At a screen edge or occlusion we
    // fall back continuously, avoiding duplicate silhouettes on a dry jamb.
    vec3 dst=back+wetRay*max(0.,(-center.z+back.z)/max(.16,-wetRay.z));
    vec2 warp=dst.xy/max(.01,-dst.z)/angle+.5-p;
    vec2 margin=min(p,1.-p);
    float fade=smoothstep(.0,.095,min(margin.x,margin.y))*smoothstep(.04,.27,ci);
    vec4 basin=texture2D(entryMap,p);
    float activeWater=step(.01,basin.a)*(1.-smoothstep(.2,1.15,abs(basin.r-length(back))));
    o=warp/(1.+length(warp)*10.5)*fade*smoothstep(.0,.35+w,gap)*activeWater;
    vec4 nearby=texture2D(glassMap,p+o);
    float valid=step(.01,nearby.w)*step(.018,depth(p+o)-nearby.w);
    valid*=smoothstep(.74,.98,dot(n,nearby.xyz/max(.001,length(nearby.xyz))));
    valid*=1.-smoothstep(.009,.052,abs(length(nearby.xyz)-w));
    vec4 wetB=texture2D(entryMap,p+o);
    valid*=1.-step(.5,abs(basin.w-wetB.w));
    o*=valid;
  }
  vec2 uv=p+o;
  vec3 c=texture2D(col,uv).rgb;
  // Work on the original depth grid. Derivatives taken through refraction
  // can jump by a full texel, drawing a line across an otherwise flat wall.
  vec2 src=(floor(uv/pixel)+.5)*pixel;
  center=point(src);
  vec2 xAxis=vec2(pixel.x,0.),yAxis=vec2(0.,pixel.y);
  vec3 ax=point(src+xAxis)-center,bx=center-point(src-xAxis);
  vec3 ay=point(src+yAxis)-center,by=center-point(src-yAxis);
  vec3 dx=abs(ax.z)<abs(bx.z)?ax:bx,dy=abs(ay.z)<abs(by.z)?ay:by;
  vec3 normal=cross(dx,dy);
  vec3 N=normal*inversesqrt(max(1.e-25,dot(normal,normal)));
  float shade=0.;
  vec3 bloom=vec3(0.);
  float r=clamp(-.27/center.z,pixel.y*3.,.085);
  vec2 u=vec2(.924,.383);
  for(int i=0;i<12;i++){
   vec2 d=u*(.13+.078*float(i))*vec2(pixel.x/pixel.y,1.);
   vec3 diff=point(src+floor(d*r/pixel+.5)*pixel)-center;
   float dist=length(diff);
   shade+=max(0.,dot(N,diff)/max(dist,.001)-.14)*max(0.,1.-dist*2.);
   bloom+=max(vec3(0.),texture2D(col,uv+d*.016).rgb-.71);
   u=mat2(-.73737,.67549,-.67549,-.73737)*u;
  }
  float factor=1.-smoothstep(8.,22.,-center.z);
  c*=1.-min(.31,shade*.128*factor);c+=bloom*.036;
  c*=1.-reflectance*.23;
  c=(c-.32)*1.07+.32;
  c*=1.-.27*dot(p-.5,p-.5);
  gl_FragColor=vec4(c,film?clamp((log2(max(.058,-center.z))+4.2)/13.,0.,1.):1.);
 }`})
 quad.add(new T.Mesh(new T.PlaneGeometry(2,2),fx))
 const film=filmPass(renderer,quad,v,fx)
 const paint=(scene,shot=null)=>{
  const {width:w,height:h}=renderer.domElement
  if(target.width!==w||target.height!==h){
   target.setSize(w,h);glass.setSize(w,h);fx.uniforms.pixel.value.set(1/w,1/h)
  }
  const k=2*Math.tan(Math.PI/360*camera.fov);fx.uniforms.angle.value.set(k*camera.aspect,k)
  wet.draw(renderer,camera,w,h)
  camera.layers.set(1);scene.overrideMaterial=acrylic
  renderer.setClearColor(0,0);renderer.setRenderTarget(glass);renderer.render(scene,camera)
  camera.layers.set(0);scene.overrideMaterial=null
  renderer.setRenderTarget(target);renderer.render(scene,camera)
  film(shot,w,h)
 }
 paint.glass=glass
 if(location.search.includes('qa')){paint.pass=fx;paint.target=target}
 return paint
}
