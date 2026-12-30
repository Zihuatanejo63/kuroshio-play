import * as T from './lib/three.module.js'
// Use the same moving irradiance field and scene-to-display curve as the glass room.
// A cool, broad opening to the west, a softer bounce from the counter, and shadow at contact.
const vert=`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 P,N;
varying vec2 st;
void main(){
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.);
  P=w.xyz;
  N=transpose(inverse(mat3(modelMatrix)))*objectNormal;
  st=uv;gl_Position=projectionMatrix*viewMatrix*w;
}`
const frag=`
precision highp sampler3D;
uniform sampler3D fluxMap;
uniform float tm,metal,rough,focusLed;
uniform vec3 tint;
uniform sampler2D baseMap,bump,orm;
varying vec3 P,N;
varying vec2 st;
void main(){
  vec3 n=normalize(N);
  vec3 albedo=tint;
  float r=rough,m=metal;
  #ifdef CLOTH
    albedo*=texture2D(baseMap,st).rgb;
    vec3 packedMap=texture2D(orm,st).rgb;
    r=clamp(.30+.45*packedMap.g,.47,.77);m=0.;
    vec3 x=dFdx(P),y=dFdy(P);
    vec2 a=dFdx(st),b=dFdy(st);
    vec3 u=cross(y,n),v=cross(n,x),s=u*a.x+v*b.x,t=u*a.y+v*b.y;
    vec3 d=texture2D(bump,st).xyz*2.-1.;
    n=normalize(n+.22*(d.x*s+d.y*t)*inversesqrt(max(1.e-16,max(dot(s,s),dot(t,t)))));
  #endif
  vec3 eye=normalize(cameraPosition-P);
  vec3 L=normalize(vec3(-1.,.03,.59));
  vec3 K=normalize(vec3(.6,-.31,.91));
  vec2 shaft=vec2(P.y+.13*P.x,P.z+.36*P.x);
  vec4 flux=texture(fluxMap,vec3(shaft*(2.415/6.4)+.003472222,tm*.1+.00520833))*(255./68.)-1.;
  float radiance=clamp(mix(flux.x,flux.y,smoothstep(.6,1.85,1.13)),-.40,.80);
  float f=pow(1.-max(0.,dot(n,eye)),3.);
  float side=smoothstep(-.24,.84,dot(n,L));
  float zenith=.5+.5*n.z;
  float illumination=mix(.55,1.,smoothstep(.28,.76,P.z));
  float bounce=mix(.65,1.,smoothstep(.63,1.07,P.z));
  vec3 light=vec3(.167,.193,.236)*(.72+.38*zenith);
  light+=vec3(.69,.481,.336)*(.235+.765*max(0.,dot(K,n)))*bounce;
  light+=vec3(.14,.52,.925)*(.08+.92*side)*max(.36,.99+1.37*radiance);
  // Brighter moving lines from the glass skim the hair, shoulders and hands.
  float skim=smoothstep(.085,.49,radiance)*smoothstep(.04,.84,side);
  light+=vec3(.36,1.13,1.28)*skim;
  #ifdef CLOTH
   // Small warm wrap for the shadow side of warm diffuse surfaces.
   float skin=smoothstep(.016,.14,albedo.r-albedo.b)*smoothstep(.08,.40,albedo.r);
   light+=skin*vec3(.23,.069,.036)*(.71+.29*n.z);
  #endif
  float hair=1.-smoothstep(.016,.093,dot(albedo,vec3(.26,.61,.13)));
  float spec=pow(max(0.,dot(normalize(eye+L),n)),mix(74.,20.,r));
  float warm=pow(max(0.,dot(normalize(eye+K),n)),mix(113.,26.,r));
  vec3 rgb=light*albedo;
  rgb+=vec3(.24,.64,1.)*(spec*(.014+.041*hair+.15*m)+f*(.013+.105*side))*(1.+.89*radiance)*(.66+.47*zenith);
  rgb+=vec3(1.,.84,.63)*warm*(.011+.072*m);
  rgb+=vec3(.12,.38,.57)*skim*(.13+.45*hair)*smoothstep(.55,1.05,P.z);
  #ifdef AF_LED
   rgb+=vec3(.08,.81,.42)*focusLed;
  #endif
  rgb*=illumination*(.88+.12*smoothstep(.495,.567,P.z));
  gl_FragColor=vec4(pow(max(vec3(0.),1.-exp(-rgb)),vec3(.48)),1.);
}`
export function windowSurface(mesh,lighting){
 const m=mesh.material,skin=mesh.isSkinnedMesh
 if(skin&&(!m.map||!m.normalMap||!m.roughnessMap))throw Error('Window materials missing')
 if(m.map)m.map.anisotropy=4
 mesh.material=new T.ShaderMaterial({
  name:'04 / '+mesh.name,vertexShader:vert,fragmentShader:frag,
  defines:skin?{CLOTH:1}:m.name==='Focus lamp'?{AF_LED:1}:{},uniforms:{
   focusLed:{value:0},
   fluxMap:lighting.fluxMap,tm:lighting.tm,tint:{value:m.color},metal:{value:m.metalness},rough:{value:m.roughness},
   baseMap:{value:m.map},bump:{value:m.normalMap},orm:{value:m.roughnessMap}
  }
 })
 m.dispose()
}
