// Film gate on the longest edge: focal lengths in millimetres, focus in metres.
// One depth-aware pass only while composing. Use the surface actually sampled
// through the curved panes, rather than focusing on the front of the acrylic.
import * as T from './lib/three.module.js'

export function filmPass(renderer,quad,camera,display){
 const frame=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false})
 const uniforms={image:{value:frame.texture},texel:{value:new T.Vector2()},settings:{value:new T.Vector4()}}
 const optical=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
  vertexShader:display.vertexShader,
  fragmentShader:`
   varying vec2 p;
   uniform sampler2D image;
   uniform vec2 texel;
   uniform vec4 settings; // object distance, pupil factor, exposure, radius cap
   float coc(float a){
    float z=exp2(a*13.-4.2);
    return clamp(settings.y*(z-settings.x)/z,-settings.w,settings.w);
   }
   void main(){
    vec4 c=texture2D(image,p);
    float focus=coc(c.a),radius=abs(focus);
    vec3 sum=c.rgb*c.rgb;
    float weight=1.;
    if(radius>.56){
     // Low-discrepancy disc. Reject sharp foregrounds seen from behind
     // and avoid smearing the tank over nearer silhouettes.
     vec2 dir=vec2(1.,0.);
     mat2 spin=mat2(-.7373689,.6754903,-.6754903,-.7373689);
     for(int i=0;i<32;i++){
      float d=sqrt((float(i)+.5)/32.)*radius;
      vec4 v=texture2D(image,p+dir*texel*d);
      float r=coc(v.a);
      float k=1.-smoothstep(.75,2.25,abs(focus-r));
      float mask=mix(1.-smoothstep(max(abs(r)-.75,0.),abs(r)+.91,d),1.,k);
      mask*=1.-smoothstep(.3,3.,r-focus)*smoothstep(.4,1.6,-focus);
      sum+=v.rgb*v.rgb*mask;weight+=mask;
      dir=spin*dir;
     }
    }
    vec3 col=sum/weight*settings.z;
    // Leave the existing aquarium transfer curve alone at zero compensation.
    if(settings.z>1.) col=mix(col,1.-exp(-col*1.2),clamp((settings.z-1.)*.52,0.,1.)*smoothstep(.64,1.55,col));
    gl_FragColor=vec4(sqrt(max(col,vec3(0.))),1.);
   }`})
 const stage=new T.Scene()
 stage.add(new T.Mesh(quad.children[0].geometry,optical))
 const buf=new Uint8Array(4)
 let live=false
 function render(config,w,h){
  display.uniforms.film.value=!!config
  if(!config){
   if(live){frame.dispose();live=false}
   renderer.setRenderTarget(null);renderer.render(quad,camera);return
  }
  live=true
  frame.setSize(w,h)
  renderer.setRenderTarget(frame);renderer.render(quad,camera)
  if(config.requestFocus){
   const {x,y}=config.requestFocus
   renderer.readRenderTargetPixels(frame,T.MathUtils.clamp(Math.floor(w*x),0,w-1),T.MathUtils.clamp(Math.floor(h*(1-y)),0,h-1),1,1,buf)
   config.resolveFocus(2**(buf[3]/255*13-4.2))
   config.requestFocus=null
  }
  const {mm,fstop,distance,ev}=config
  const factor=mm*mm/(fstop*(distance*1000-mm))*Math.max(w,h)/72
  uniforms.settings.value.set(distance,factor,2**ev,Math.max(9,Math.max(w,h)*.012))
  uniforms.texel.value.set(1/w,1/h)
  renderer.setRenderTarget(null);renderer.render(stage,camera)
 }
 return render
}
const $=id=>document.getElementById(id)
const fields=[
 ['mm','Lens',18,105,1,32,x=>x+' mm'],
 ['stop','Aperture',0,9,1,3,x=>'f/'+[1.4,1.8,2,2.8,4,5.6,8,11,16,22][x]],
 ['log','Focus',-1.32,6.9,.005,2,x=>metric(2**x)],
 ['ev','Exposure',-2,2,.1,0,x=>(x>0?'+':'')+x.toFixed(1)+' EV'],
 ['height','Height',-.62,.17,.01,0,x=>(x>0?'+':'')+Math.round(x*100)+' cm']
]
const metric=v=>v>110?'∞':v.toFixed(v<10?2:1)+' m'
const $main=()=>document.querySelector('main')
export function photographer(save,closeMenu){
 const box=$('photoUI'),button=$('photo'),shutter=$('expose'),msg=$('photoMessage')
 const sliders={},readouts={}
 let hiddenBefore=false,timeout,serial=0
 const settings={on:false,busy:false,saved:0,requestFocus:null,width:0,heightPx:0,
  get distance(){return 2**this.log},
  get fstop(){return [1.4,1.8,2,2.8,4,5.6,8,11,16,22][this.stop]},
  resolveFocus(d){sliders.log.value=Math.log2(Math.min(119,Math.max(.401,d)));sliders.log.oninput();notice('In focus  '+metric(settings.distance))}
 }
 function notice(text){
  msg.textContent=text;clearTimeout(timeout)
  timeout=setTimeout(()=>msg.textContent='',2350)
 }
 for(const [name,label,lo,hi,step,value,format] of fields){
  const el=document.createElement('label'),caption=document.createElement('span')
  caption.textContent=label
  const input=sliders[name]=document.createElement('input'),out=readouts[name]=document.createElement('output')
  Object.assign(input,{type:'range',min:lo,max:hi,step,value,id:'photo-'+name})
  input.setAttribute('aria-label',label);out.setAttribute('for',input.id)
  input.oninput=()=>{settings[name]=input.valueAsNumber;out.textContent=format(settings[name]);input.setAttribute('aria-valuetext',out.textContent)}
  input.oninput()
  el.append(caption,out,input);$('exposureBar').append(el)
 }
 const autofocus=(x=.5,y=.5)=>{if(settings.on)settings.requestFocus={x,y}}
 function toggle(){
  const visible=settings.on=!settings.on
  if(visible){
   hiddenBefore=$main().hidden
   closeMenu()
   if(document.pointerLockElement)document.exitPointerLock()
   $main().hidden=false
  }else{
   $main().hidden=hiddenBefore;settings.requestFocus=null
  }
  box.hidden=!visible
  $main().classList.toggle('framing',visible)
  button.setAttribute('aria-pressed',String(visible))
  button.title=visible?'Leave camera · P':'Photo mode · P'
  msg.textContent=''
  document.activeElement?.blur?.()
 }
 function take(){
  if(settings.busy||!settings.on)return
  settings.busy=true;shutter.disabled=true
  save(blob=>{
   settings.busy=false;shutter.disabled=false
   if(!blob){notice('Could not save. Try again.');return}
   const link=document.createElement('a'),url=URL.createObjectURL(blob)
   const stamp=new Date().toISOString().slice(0,19).replace(/[:-]/g,'')
   link.download='KUROSHIO-'+stamp+'-'+(++serial)+'.png';link.href=url;link.click()
   setTimeout(()=>URL.revokeObjectURL(url),15000)
   settings.saved++
   notice('Saved  '+settings.width+' × '+settings.heightPx)
  })
 }
 button.onclick=toggle;shutter.onclick=take
 $('autoFocus').onclick=()=>autofocus()
 $('restoreLens').onclick=()=>{
  for(const [id,,,,,v]of fields){sliders[id].value=v;sliders[id].oninput()}
  notice('Lens reset')
 }
 $('photoHide').onclick=()=>{$main().hidden=true}
 $('sea').addEventListener('dblclick',e=>{
  if(settings.on&&!document.pointerLockElement)autofocus(e.clientX/innerWidth,e.clientY/innerHeight)
 })
 return {settings,toggle,take,autofocus,
  fov:(aspect)=>2*Math.atan(18/(settings.mm*Math.max(1,aspect)))*180/Math.PI,
  state:()=>({enabled:settings.on,mm:settings.mm,aperture:settings.fstop,focus:settings.distance,ev:settings.ev,height:settings.height,busy:settings.busy,saved:settings.saved,output:[settings.width,settings.heightPx]})}
}
