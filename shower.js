// A single world-anchored shower. Ground height and the two roof footprints
// are from the entry mesh. No screen-space rain over the interior or the tanks.
import * as T from './lib/three.module.js'
function drops(light){
 const count=21500,q=new Float32Array(count*6)
 let seed=1129
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<count;i++){
  const k=i*6
  q[k]=q[k+3]=random();q[k+1]=q[k+4]=random()
  q[k+2]=0;q[k+5]=1
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(q,3))
 const mat=new T.ShaderMaterial({
  depthWrite:false,transparent:true,uniforms:{storm:light.storm,time:light.tm},
  vertexShader:`
   uniform float storm,time;
   varying float amount;
   void main(){
    float speed=mix(5.8,8.7,fract(position.x*83.62));
    float h=fract(position.y*67.83-time*speed/11.);
    vec2 xy=fract(position.xy+vec2(-1.,.3)*(h-.5)*.067);
    xy=(xy-.5)*32.;
    xy=cameraPosition.xy+mod(xy-cameraPosition.xy+16.,32.)-16.;
    bool west=xy.x< -19.;
    bool roof=xy.x>=-3.6&&xy.x<=21.65&&xy.y>1.8&&xy.y<20.2;
    bool plaza=xy.x<38.&&xy.y<22.;
    float bottom=west?0.06:(roof?18.57:13.);
    if(!west&&!plaza)bottom=26.;
    float z=bottom+h*11.;
    vec3 p=vec3(xy,z)+vec3(.020,-.006,-.104)*position.z;
    float d=length(p-cameraPosition);
    // Taper before wrapping past the ends of the tile or the ground.
    amount=storm*mix(.056,.226,fract(position.y*52.))*
     smoothstep(.65,2.45,d)*(1.-smoothstep(8.,15.,d))*
     smoothstep(.0,.023,h)*(1.-smoothstep(.9,1.,h));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`varying float amount;void main(){gl_FragColor=vec4(.81,.92,.97,amount);}`})
 const rain=new T.LineSegments(geo,mat)
 rain.name='04 / Passing shower';rain.frustumCulled=false
 return rain
}
export function weather(scene,light){
 let rain
 return (enabled,p,dt)=>{
  const storm=light.storm
  storm.value+=(+enabled-storm.value)*(1-Math.exp(-.92*dt))
  if(Math.abs(storm.value-enabled)<.002)storm.value=+enabled
  const show=storm.value>.002&&((p.x<45&&p.z>10.4&&p.y<24)||p.x< -12)
  if(show&&!rain){rain=drops(light);scene.add(rain)}
  if(rain)rain.visible=show
  return storm.value
 }
}
