import {useSigns} from './signs.js'
import * as T from './lib/three.module.js'
import {weather}from './shower.js'
import {photographer}from './photography.js'
import {companions}from './companions.js'
import {observations}from'./observations.js'
import {daylight,lens}from'./light.js'
import {transit} from './transit.js'
import {build}from'./world.js'
import {audio,sound,acoustics,showMix,prepareAudio}from'./sound.js'
const $=q=>document.querySelector(q)
const canvas=$('#sea'),panel=$('aside'),dest=$('#dest'),liftBtn=$('#lift'),keys=new Set()
const english=["Open air", "Sun deck", "Down to the reef", "Life in the shallows", "A sunlit reef", "Shallows to drop-off", "Below the reef", "A closer look", "Screening room", "Inside a shark", "Photo identification", "Main window", "Window tables", "The main tank", "Beneath the dome", "Deep waters", "Living light", "Research gallery", "Fresh water", "Whales of Okinawa", "Return to the park", "Observation lift", "Observation lift", "Observation deck"]
let xPad=0,yPad=0,start=performance.now()
const progress=(n,text)=>{$('progress').value=n;$('#progress').textContent=text+'  ·  '+n+'%'}
async function launch(){
 const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1,.058,271)
 scene.matrixWorldAutoUpdate=false
 prepareAudio()
 const {guide,env,oceanFX,seats,names,tanks,update,stats}=await build(scene,progress,renderer)
 const caption=useSigns(names,env,T)
 const {places}=guide
 const lightmap=daylight(renderer,scene,oceanFX.lighting),paint=lens(renderer,camera,oceanFX.wet);renderer.info.autoReset=false;const p=new T.Vector3(),buttons=[],lift={h:0,open:0,riding:false}
 let yaw=0,pitch=0,current=-1,dz=0,tm=0,stairDisplay=""
 const visitor=transit(seats,env,p,lift,(kind,dist)=>audio.event?.(kind,dist))
 const breeze=weather(scene,oceanFX.lighting)
 const guests=companions(scene,seats,visitor,names,oceanFX.lighting)
 let saveStill=null
 const photo=photographer(done=>{saveStill=done},()=>menu(false)),shot=photo.settings
 let quality=1,spare=0,resizePending=false
 function resize(){
  const ratio=location.search==='?qaHD'?1:Math.min(devicePixelRatio,Math.sqrt(1450000/(innerWidth*innerHeight)))*quality
  renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false)
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 }
 // Writing canvas.width clears the buffer. Apply both viewport and adaptive
 // changes before painting, so Chrome never presents an empty frame.
 window.addEventListener('resize',()=>{resizePending=true});resize()
 function menu(show){
  keys.clear();xPad=yPad=0
  showMix(false);panel.hidden=!show
  if(show){
   if(document.pointerLockElement)document.exitPointerLock()
   $('article').scrollTop=0
   if(!$('#levelPage').hidden)buttons[current]?.scrollIntoView({block:'nearest'})
  }
 }
 function place(i){
  const [,,x,y,z,rx,,rz]=places[i];arrive(x,y,z,rx,rz)
 }
 function arrive(x,y,z,rx,rz){
  menu(false);visitor.reset(z,current<0);p.set(x,y,z);env.tryStep(p,x,y)
  yaw=rz;pitch=rx;dz=p.z
  identify()
 }
 function identify(){
  let best=Infinity,where=0
  for(let i=0;i<places.length;i++){
   let q=places[i],r=(p.x-q[2])**2+(p.y-q[3])**2+6*(p.z-q[4])**2
   if(r<best){best=r;where=i}
  }
  if(p.z>8.9&&p.z<12.15&&p.y>16.77&&p.y<23.6&&p.x>3.3&&p.x<14.9)where=3
  if(p.z>=12.15&&p.x>4.45&&p.x<13.57&&p.y>=1.25&&p.y<=10.4)where=2
  if(p.z<3.22&&p.x>79&&p.x<98&&p.y>-10&&p.y<-2.5)where=14
  if(p.z<3.22&&p.x>98&&p.x<117&&p.y>-30&&p.y<-23.3)where=11
  // The upper landing overlaps the exploration lift on plan, but is one storey higher.
  const west=p.x>=74.14&&p.y>=-32.58&&p.y<=-16.8
  const landing=west&&(p.x<79.04||(p.z>5.34&&p.x<84.73&&p.y<=-29.11)||(p.z<1.86&&p.x<83.28&&p.y>-20.4))
  const label=landing?(p.z>5.46?'2F':p.z<1.74?'1F':'2F ↔ 1F'):''
  if(landing)where=p.z>3.6?9:11
  if(where===current&&label===stairDisplay)return
  stairDisplay=label
  if(current>=0)buttons[current].classList.remove('on')
  current=where;buttons[current].classList.add('on')
  $('#level').textContent=label||places[current][0]+'F'
  $('#location').textContent=landing?'Side Stairs':places[current][1];$('#english').textContent=landing?'TO THE KUROSHIO SEA':english[current].toUpperCase()
 }
 for(let f=4;f;f--){
  const label=document.createElement('label');label.textContent=f+'F';dest.append(label)
  places.forEach(([level,name],i)=>{
   if(Number(level)!==f)return
   const b=document.createElement('button');buttons[i]=b;b.textContent=name;b.dataset.site=i;b.onclick=()=>place(i);dest.append(b)
  })
 }
 const showFish=enabled=>{
  $('#levelPage').hidden=enabled;$('#fishPage').hidden=!enabled
  $('#fishView').setAttribute('aria-pressed',String(enabled))
  $('#floorView').setAttribute('aria-pressed',String(!enabled))
  $('#levelPage').scrollTop=$('#fishPage').scrollTop=0
 }
 $('#fishView').onclick=()=>showFish(true)
 $('#floorView').onclick=()=>showFish(false)
 observations.forEach(([floor,title,detail,...pose],i)=>{
  const b=document.createElement('button')
  b.dataset.look=i;b.onclick=()=>arrive(...pose)
  for(const [el,copy]of [['span',floor],['strong',title],['small',detail]]){
   const sub=document.createElement(el);sub.textContent=copy;b.append(sub)
  }
  $('#observations').append(b)
 })
 place(0)
 $('#map').onclick=()=>menu(panel.hidden);$('#close').onclick=()=>menu(false)
 panel.onclick=e=>{if(e.target===panel)menu(false)}
 function ride(){visitor.action({yaw,pitch});keys.clear();xPad=yPad=0}
 liftBtn.onclick=ride
 window.addEventListener('keydown',e=>{
  const k=e.code
  if(k==='Escape'){
   if(panel.hidden&&$('#mix').hidden&&shot.on)photo.toggle()
   else menu(false)
   return
  }
  if(e.target.matches('input[type=range],select')&&k.startsWith('Arrow'))return
  if(e.target.matches('select')&&(k==='Space'||k==='Enter'))return
  if(k==='Tab'){e.preventDefault();if(!e.repeat)menu(panel.hidden);return}
  if(k==='KeyN'&&!e.repeat)guests.toggle()
  if(k==='KeyM'&&!e.repeat)sound(!audio.enabled)
  if(!panel.hidden)return
  if(k==='KeyP'){if(!e.repeat)photo.toggle();return}
  if(shot.on&&(k==='Space'||k==='KeyF')){
   e.preventDefault()
   if(!e.repeat){if(k==='Space')photo.take();else photo.autofocus()}
   return
  }
  if(!audio.armed&&['KeyW','KeyD','KeyS','KeyA','KeyE'].includes(k))sound(true)
  if(k==='KeyE'&&!e.repeat)ride()
  if(visitor.state().seated&&(k==='ArrowLeft'||k==='ArrowRight')){
   if(!e.repeat)visitor.moveOver(k==='ArrowLeft'?'left':'right',{yaw,pitch})
   e.preventDefault();return
  }
  if(k==='KeyH'&&!e.repeat){showMix(false);$('main').hidden=!$('main').hidden;document.activeElement?.blur?.()}
  keys.add(k)
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 window.addEventListener('blur',()=>{keys.clear();xPad=yPad=0})
 let drag
 canvas.addEventListener('pointerdown',e=>{
  document.activeElement?.blur?.();showMix(false);if(!audio.armed)sound(true)
  if(document.pointerLockElement)return
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,n:0};canvas.setPointerCapture(e.pointerId)
 })
 function look(dx,dy){
  const gain=.00285*(camera.fov/65)
  yaw-=dx*gain;pitch=T.MathUtils.clamp(pitch-dy*gain,.055,Math.PI-.055)
 }
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)look(e.movementX,e.movementY)})
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||document.pointerLockElement)return
  let a=e.clientX-drag.x,b=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.n+=Math.abs(a)+Math.abs(b);look(a,b)
 }
 canvas.onpointercancel=()=>drag=null
 canvas.onpointerup=e=>{
  if(!shot.on&&drag&&drag.n<4&&e.pointerType==='mouse'&&!document.pointerLockElement)canvas.requestPointerLock?.()?.catch(()=>{})
  drag=null
 }
 const stick=$('#stick')
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);if(!audio.armed)sound(true)}
 stick.onpointermove=e=>{
  if(!stick.hasPointerCapture(e.pointerId))return
  const r=stick.getBoundingClientRect(),u=e.clientX-r.left-54,v=e.clientY-r.top-54,k=Math.max(40,Math.hypot(u,v))
  xPad=u/k;yPad=-v/k;stick.firstChild.style.transform='translate('+xPad*36+'px,'+ -yPad*36+'px)'
 }
 stick.onlostpointercapture=()=>{xPad=yPad=0;stick.firstChild.style.transform=''}
 const press=(a,b)=>+(keys.has(a)||keys.has(b))
 function walk(dt){
  const x=xPad+press('KeyD','ArrowRight')-press('KeyA','ArrowLeft')
  const y=yPad+press('KeyW','ArrowUp')-press('KeyS','ArrowDown')
  let v=dt*(press('ShiftLeft','ShiftRight')?2.57:1.43)/Math.max(1,Math.hypot(x,y)),dx=v*(Math.cos(yaw)*x-Math.sin(yaw)*y),dy=v*(Math.sin(yaw)*x+Math.cos(yaw)*y)
  const view={pitch,yaw}
  const {prompt,disabled,exact}=visitor.update(dt,view,dx,dy)
  yaw=view.yaw;pitch=view.pitch
  if(exact)dz=p.z
  if(liftBtn.textContent!==prompt){
   liftBtn.style.display=prompt?'flex':'none'
   liftBtn.textContent=prompt
  }
  if(liftBtn.disabled!==disabled)liftBtn.disabled=disabled
 }
 const info=renderer.info,gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
 let then=performance.now(),frames=0,begin=then,fps=0,count=0
 const state=()=>({...stats,photo:photo.state(),guests:{...guests.state},texturesLive:renderer.info.memory.textures,meshesLive:renderer.info.memory.geometries,visible:oceanFX.stock.visible,simSteps:oceanFX.school.report.steps,time:tm,fov:camera.fov,site:current,p:p.toArray(),yaw,pitch,visitor:visitor.state(),lift:{...lift},audio:{...audio},calls:info.render.calls,triangles:info.render.triangles,fps,frames:count,load:stats.load,heap:performance.memory?.usedJSHeapSize,buffer:[canvas.width,canvas.height],gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unknown',whale:names.get('BIO_Main_Whale').w.elements.slice(12,15),manta:names.get('Tripo_bio_manta_ray.001').w.elements.slice(12,15)})
 window.kuroshio={state}
 if(location.search.includes('qa'))window.testSpace={paint,env,p,look,place,seats,visitor,lift,oceanFX,tanks,scene,camera,renderer,names,pose(x,y,z,ox,oy){visitor.reset(z,true);p.set(x,y,z);dz=z;pitch=ox;yaw=oy;identify()}}
 function draw(now){
  if(resizePending){resizePending=false;resize()}
  let dt=Math.min(.11,Math.max(0,(now-then)/1000));then=now;tm+=dt
  walk(dt)
  // Focus changes only the lens. It cannot move the visitor through a pane.
  const angle=shot.on?photo.fov(camera.aspect):keys.has('KeyZ')?32:65
  if(angle!==camera.fov){
   camera.fov=shot.on||Math.abs(angle-camera.fov)<.025?angle:T.MathUtils.lerp(camera.fov,angle,1.-Math.exp(-15*dt))
   camera.updateProjectionMatrix()
  }
  dz+=(p.z-dz)*(1-Math.exp(-17*dt))
  camera.position.set(p.x,p.y,dz+(shot.on?shot.height:0));camera.rotation.set(pitch,0,yaw,'ZXY');camera.updateMatrixWorld()
  const rainfall=breeze(audio.settings.rain,p,dt)
  update(camera,tm,lift);guests.update(p,tm)
  identify()
  if(!(count%5))caption(camera,shot.on||!panel.hidden)
  if(!(count%4)){acoustics(Math.exp(-.34*tanks[0].dist),p,current,camera,env,lift,rainfall)}
  // A still reuses this exact simulation step. Never tick people or fish twice.
  renderer.info.reset()
  if(saveStill){
   const finished=saveStill;saveStill=null
   if(shot.on){
    const s=2560/Math.max(innerWidth,innerHeight)
    shot.width=Math.round(innerWidth*s);shot.heightPx=Math.round(innerHeight*s)
    try{
     renderer.setPixelRatio(1);renderer.setSize(shot.width,shot.heightPx,false)
     paint(scene,shot)
     canvas.toBlob(finished,'image/png')
    }catch(e){console.error(e);finished(null)}
    finally{resize();renderer.info.reset()}
   }else finished(null)
  }
  paint(scene,shot.on?shot:null);frames++;count++
  if(now-begin>=1000){
   fps=Math.round(1000*frames/(now-begin));frames=0;begin=now
   spare=fps>49?spare+1:0
   if(count>40&&fps<24&&quality>.76){quality=Math.max(.76,quality-.08);resizePending=true}
   else if(quality<1&&spare>=3){spare=0;quality=Math.min(1,quality+.08);resizePending=true}
  }
  if(count===2){
   stats.load=Math.round(performance.now()-start)
   $('#loading').style.opacity=0;setTimeout(()=>$('#loading').remove(),480)
  }
  requestAnimationFrame(draw)
 }
 progress(98,'Lighting the galleries');requestAnimationFrame(draw)
}
launch().catch(e=>{console.error(e);$('#progress').textContent='Unable to load · '+e.message})
