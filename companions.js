// Two visitors share world time with the animals. There is deliberately no dependency on
// the user camera mode, shots, guide, zoom or draw count.
import * as T from './lib/three.module.js'
const table=new T.Vector3(127,-2.6,.82)
const clamp=T.MathUtils.clamp,rad=Math.PI/180
function ease(t){t=clamp(t,0,1);return t*t*(3-2*t)}
function windowed(t,open,fade,hold,drop){
 return ease((t-open)/fade)*(1-ease((t-open-fade-hold)/drop))
}
const reserved=new Set(['Oak dining seat.006','Oak dining seat.007'])
function free(model){
 const textures=new Set(),geos=new Set(),materials=new Set(),armatures=new Set()
 model.traverse(o=>{
  if(!o.isMesh)return
  if(o.skeleton)armatures.add(o.skeleton)
  geos.add(o.geometry)
  for(const mat of [o.material].flat()){
   materials.add(mat)
   // Do not dispose the flux map shared with the aquarium.
   for(const key of ['baseMap','bump','orm']){
    const t=mat.uniforms?.[key]?.value;if(t)textures.add(t)
   }
   for(const t of Object.values(mat))if(t?.isTexture)textures.add(t)
  }
 })
 model.removeFromParent()
 for(const x of [...geos,...armatures,...materials])x.dispose()
 for(const m of textures){m.dispose();m.image?.close?.()}
}
function cast(gltf,light,surface){
 const group=new T.Group(),model=gltf.scene
 group.name='04 / Ocean Blue';group.position.copy(table);group.position.z=0;group.rotation.x=Math.PI*.5
 group.add(model)
 const meshes=[],props=[]
 model.traverse(o=>{
  if(o.isMesh){
   o.frustumCulled=false
   surface(o,light)
   if(o.isSkinnedMesh)meshes.push(o);else props.push(o)
  }
 })
 if(meshes.length!==2||!props.length||!gltf.animations[0])throw Error('Incomplete café assets')
 // Resolve constant support tracks once. Keeping them in the glTF preserves its standalone pose.
 const anim=gltf.animations[0],running=[],all=[]
 const val=new Float32Array(4)
 for(const k of anim.tracks){
  const [name,key]=k.name.split('.'),node=model.getObjectByName(name)
  if(!node?.[key])throw Error('Missing joint '+name)
  const curve=k.createInterpolant(val)
  const set=t=>node[key].fromArray(curve.evaluate(t))
  set(1/30);all.push(set)
  const d=k.getValueSize(),v=k.values
  if(v.some((s,i)=>Math.abs(s-v[i%d])>1e-6))running.push(set)
 }
 const people=['L','R'].map((n,i)=>{
  const q=model.getObjectByName('Window_'+n)
  const bone=k=>model.getObjectByName(n+'_'+k)
  if(!q?.skeleton||!bone('Head'))throw Error('Missing head')
  q.morphTargetInfluences[q.morphTargetDictionary.Seat_contact]=1
  // Keep a copy of the authored rest so a stationary pose never accumulates drift.
  const head=bone('Head'),neck=bone('NeckTwist02'),chest=bone('Spine02')
  const joints=[head,neck,chest].map(b=>[b,b.quaternion.clone(),b.scale.clone()])
  return {n,q,i,head,neck,chest,joints}
 })
 group.updateMatrixWorld(true)
 return {group,people,props,running,tracks:all.length,shutter:model.getObjectByName('Shutter')}
}
export function companions(scene,seats,visitor,names,light){
 const pref='kuro-04-visitors'
 let enabled=true
 try{enabled=localStorage.getItem(pref)!=='off'}catch{}
 const toggle=document.querySelector('#people'),status=document.querySelector('#peopleState')
 const seatsHere=seats.filter(s=>reserved.has(s.name))
 if(seatsHere.length!==2)throw Error('Café seating mismatch')
 const state={enabled,mode:'away',visible:false,loads:0,starts:0,updates:0,shots:0,blinks:[0,0],watching:0,arm:0,animated:0}
 let actor=null,owner=null,expires=0,stamp='',previousTime=0,beat=null,photoAt=0,respondAfter=0,nextCue=0,glance=0,raised=false
 const near=[new T.Vector3(),new T.Vector3()],focus=new T.Vector3()
 const whale=names.get('BIO_Main_Whale'),ray=names.get('Tripo_bio_manta_ray.001')
 const blink=[{after:0,start:0,count:0},{after:0,start:0,count:0}]
 function say(reason){
  state.mode=reason
  const msg={away:'Table four',loading:'Loading',near:'Seated',off:'Hidden',hold:'Stand up to show visitors',error:'Unable to load. Toggle to retry.'}[reason]
  if(msg!==stamp){stamp=msg;status.textContent=msg}
 }
 function reserve(b){for(const s of seatsHere)s.reserved=b}
 function detach(){
  if(owner){owner.abort();owner=null}
  if(actor){free(actor.group);actor=null}
  reserve(false)
  state.visible=false;state.animated=0;light.guests.value=0
  state.arm=state.watching=0
 }
 function set(value){
  toggle.checked=enabled=state.enabled=!!value
  try{localStorage.setItem(pref,enabled?'on':'off')}catch{}
  if(!enabled){detach();say('off')}else{delete state.error;say('away')}
 }
 set(enabled);toggle.onchange=()=>set(toggle.checked)
 async function load(){
  const mine=owner=new AbortController();say('loading');state.starts++
  try{
   const [data,{GLTFLoader},{windowSurface}]=await Promise.all([
    fetch('./people/window.glb',{signal:mine.signal}).then(res=>{
     if(!res.ok)throw Error('Café file '+res.status)
     return res.arrayBuffer()
    }),import('./lib/loaders/GLTFLoader.js'),import('./windowLight.js')
   ])
   if(mine!==owner)return
   const gltf=await new GLTFLoader().parseAsync(data,'')
   if(mine!==owner){free(gltf.scene);return}
   try{actor=cast(gltf,light,windowSurface)}catch(e){free(gltf.scene);throw e}
   scene.add(actor.group);actor.group.visible=false
   state.loads++;state.bytes=data.byteLength;state.tracks=actor.tracks;state.animated=actor.running.length
   state.skins=actor.people.map(x=>x.q.skeleton.bones.length)
   beat=null
  }catch(e){
   if(mine!==owner)return
   state.error=String(e);reserve(false);say('error');console.error(e)
  }finally{if(owner===mine)owner=null}
 }
 const q=new T.Quaternion(),inv=new T.Quaternion(),camPos=new T.Vector3()
 const worldZ=new T.Vector3(0,0,1)
 function turn(b,angleX,angleY,angleZ){
  // Use the actual bone's vertical direction and the world up axis, not an assumed rest roll.
  b.parent.getWorldQuaternion(inv).invert()
  q.setFromAxisAngle(worldZ,angleZ*rad).premultiply(inv).multiply(inv.invert())
  b.quaternion.premultiply(q);b.rotateX(angleX*rad);b.rotateZ(angleY*rad)
 }
 function live(t){
  const dt=clamp(t-previousTime,0,.11);previousTime=t
  if(!beat){
   beat={time:t,cycle:0}
   state.exchange=[0,0];state.attention=[0,0];state.blinkPose=[0,0];glance=0
   focus.setFromMatrixPosition(whale.w)
   blink[0].start=blink[1].start=t-2
   blink[0].after=t+1.81;blink[1].after=t+3.17
   nextCue=t+4.15;photoAt=t-50;respondAfter=t+2;raised=false
  }
  const a=t-beat.time
  // Animal-based attention: signs and angular height come from the shared tank, never the player.
  near[0].setFromMatrixPosition(whale.w);near[1].setFromMatrixPosition(ray.w)
  const d=near.map(v=>Math.hypot(125-v.x,.74*(v.y+2.6)))
  const id=d[0]<d[1]*1.23?0:1,passing=d[id]<(id===0?15.7:12.8)&&near[id].x<125
  const periodic=.71*windowed(a,1.15,1.6,2,1.3)+.63*windowed(a%29.6,18,1.32,3.35,1.7)
  const watch=passing?1:periodic
  glance+=(watch-glance)*(1-Math.exp(-dt*(watch>glance?1.7:1.05)))
  focus.lerp(near[id],1-Math.exp(-dt*1.45))
  if((passing&&t>respondAfter&&t-photoAt>26)||t>=nextCue){
   beat.cycle++;photoAt=t;respondAfter=t+29
   nextCue=t+37+15*(.5+.5*Math.sin(2.35*beat.cycle))
   beat.hold=2.33+.95*Math.sin(beat.cycle*1.76)
  }
  const u=t-photoAt
  const raise=2.14+.28*Math.cos(beat.cycle*1.39)
  const lift=windowed(u,0,raise,beat.hold||2.5,2.02)
  if(lift>.96&&!raised){raised=true;state.shots++;state.lastLift=passing?(id?'ray':'whale'):'window'}
  if(lift<.05)raised=false
  const follow=Math.atan2(focus.y-table.y,Math.max(2,table.x-focus.x))/rad
  const rise= Math.atan2(focus.z-1.24,Math.max(3,table.x-focus.x))/rad
  const lightOn=windowed(u,raise+.04,.11,.28,.22)
  for(const prop of actor.props)prop.material.uniforms.focusLed.value=lightOn
  state.release=lightOn
  state.arm=lift;state.watching=glance;state.subject=passing?(id?'ray':'whale'):'window'
  for(const p of actor.people)for(const [b,r,s] of p.joints){b.quaternion.copy(r);b.scale.copy(s)}
  const sample=(1+60*lift)/30
  for(const f of actor.running)f(sample)
  for(const person of actor.people){
   const {i,q:mesh,head,neck,chest}=person
   const b=blink[i],sgn=i?-1:1
   if(t>=b.after){
    b.start=t;b.count++;state.blinks[i]++
    b.after=t+(b.count%7===5?.39:3.96+1.65*Math.sin(5.39*b.count+i*2.08)+.51*Math.cos(4.84*b.count))
   }
   const phase=a*(i?1.29:1.42)+3.45*i
   const inhale=Math.sin(phase+.25*Math.cos(a*.81+i))
   // One guest turns to share the sight; her friend looks up a beat later.
   const mutual=windowed(a%27.43,11.6+.89*i,1.55-.18*i,3.92-1.16*i,1.82+.33*i)*(1.-lift)
   const observe=1.-.64*windowed((a+3.1*i)%31.81,22.55,1.3,2.56,1.97)
   const wave=Math.sin(a*.82+.35*Math.sin(a*.223)+i*2.7)
   const listen=i?1-lift:1
   const move=clamp(glance+(i?0:.52*lift),0,1)*listen*(1.-.94*mutual)*observe
   state.exchange[i]=mutual;state.attention[i]=move
   const towards=sgn*(i?47:52)+clamp(-follow,-16,16)
   const yaw=move*towards+listen*(2.6*wave-6*mutual*sgn)
   const pitch=(i?-15*mutual:2.2*wave)*listen-move*(i?24:9)-move*clamp(rise,-4,9)
   // Chest expansion is sub-centimetre; wrists stay on the camera and legs on the floor.
   chest.scale.x*=1+.006*inhale;chest.scale.z*=1+.009*inhale
   turn(neck,pitch*.32,.7*wave,yaw*.36)
   turn(head,pitch*.68+1.14*inhale+1.88*wave,1.6*wave+1.3*mutual,yaw*.64+1.18*inhale)
   const w=mesh.morphTargetInfluences,ix=mesh.morphTargetDictionary
   w[ix.Blink_L]=windowed(t-b.start,0,.073,.032,.119)
   w[ix.Blink_R]=windowed(t-b.start,.009,.068,.039,.115)
   w[ix.Smile]=.13+.12*wave+.57*mutual+.14*move
   state.blinkPose[i]=w[ix.Blink_L]
  }
  actor.group.updateMatrixWorld(true);actor.shutter.getWorldPosition(camPos)
  state.camera=camPos.toArray()
  state.updates++
 }
 function update(p,t){
  if(!enabled||state.error)return
  const d=p.distanceTo(table)
  if(d>19.5||p.z>6.6){
   if(actor){actor.group.visible=false;light.guests.value=0}
   state.visible=false;reserve(false)
   if((actor||owner)&&t>expires)detach()
   say('away');return
  }
  expires=t+24
  const own=visitor.state().seated
  if(reserved.has(own)){
   if(actor)actor.group.visible=false
   state.visible=false;reserve(false);light.guests.value=0;say('hold');return
  }
  reserve(true)
  if(!actor){if(!owner)load();return}
  actor.group.visible=true;state.visible=true;light.guests.value=1
  say('near');live(t)
 }
 return {update,state,toggle:()=>set(!enabled)}
}
