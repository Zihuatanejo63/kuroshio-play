// All distances are in the same metre / Z-up space as the Blender export.
// Only air-side equipment, filtered working water, doors and the coast are audible.
import {Vector3}from './lib/three.module.js'
const $=s=>document.querySelector(s),btn=$('#sound'),panel=$('#mix'),tone=$('#levels')
const settings={room:47,actions:42,music:18,ambienceOff:false,musicOff:false,score:'bluehour',rain:false}
const clamp=(t,max=1)=>Math.max(0,Math.min(max,t))
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
const pref='kuro-04-mix'
try{
 const saved=JSON.parse(localStorage.getItem(pref)||localStorage.getItem('kuro-03-sound'))
 if(saved){
  for(const k of ['room','actions','music'])if(Number.isFinite(saved[k]))settings[k]=clamp(saved[k],100)
  for(const k of ['rain','ambienceOff','musicOff'])settings[k]=saved[k]===true
  if(saved.score==='tide')settings.score='tide'
 }
}catch{}
function store(){try{localStorage.setItem(pref,JSON.stringify(settings))}catch{}}
export const audio={enabled:false,armed:false,loaded:0,peak:0,rms:0,settings,footfalls:0,doors:0,sources:0,coast:0,water:0,engine:0,filtered:0}
let prepared,ctx,master,music,air,fx,analyser,scope,foot,slide,bed,door
let last=0,since=.43,step=0,nextRay=0
const forward=new Vector3(),up=new Vector3(),ear=new Vector3(),desk=new Vector3(78.8,-36.4,1.35)
const lastEar=new Vector3(Infinity,0,0),stationary=[]
const beds=new Map(),scores=new Map(),sounds=new Map()
const gain=(out,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(out);return g}
const target=(n,v,t=.18)=>n.gain.setTargetAtTime(v,ctx.currentTime,t)
const sweep=(n,v,t=.24)=>n.frequency.setTargetAtTime(v,ctx.currentTime,t)
const low=(out,hz)=>{const node=ctx.createBiquadFilter();node.type='lowpass';node.frequency.value=hz;node.Q.value=-3;node.connect(out);return node}
function place(n,p){
 if(n.positionX){
  n.positionX.value=p.x;n.positionY.value=p.y;n.positionZ.value=p.z
 }else n.setPosition(p.x,p.y,p.z)
}
function spatial(pos,out){
 const n=ctx.createPanner()
 n.distanceModel='inverse';n.rolloffFactor=0 // the radius curves below include shielding
 n.panningModel='equalpower';place(n,pos);n.connect(out);return n
}
export function prepareAudio(){
 if(ctx||prepared||document.hidden||!globalThis.AudioContext)return
 try{prepared=new AudioContext();if(prepared.state==='running')prepared.suspend().catch(()=>{})}catch{prepared=undefined}
}
async function read(file){
 const res=await fetch(file+'.mp3')
 if(!res.ok)throw Error('Missing audio '+file)
 const b=await ctx.decodeAudioData(await res.arrayBuffer())
 audio.loaded++;return b
}
// Overlap the last fraction with the lead-in once, then use the audio clock's
// gapless native loop instead of a timer which can drift on inactive tabs.
function seamless(b){
 const n=Math.floor(b.sampleRate*Math.min(1.6,.104*b.duration)),len=b.length-n
 const loop=ctx.createBuffer(b.numberOfChannels,len,b.sampleRate)
 for(let c=0;c<b.numberOfChannels;c++){
  const src=b.getChannelData(c),out=loop.getChannelData(c)
  out.set(src.subarray(n))
  for(let i=0;i<n;i++){
   const w=i/(n-1)*Math.PI*.5
   out[len-n+i]=src[len+i]*Math.cos(w)+src[i]*Math.sin(w)
  }
 }
 return loop
}
function play(b,dest,rate=1,offset=0){
 const n=ctx.createBufferSource()
 n.buffer=b;n.loop=true;n.playbackRate.value=rate;n.connect(dest)
 n.start(0,(offset%1)*b.duration);return n
}
function selectScore(){
 if(!ctx)return
 const selected=settings.score
 if(!scores.has(selected)&&!settings.musicOff&&settings.music){
  const vol=gain(music);scores.set(selected,vol)
  read(selected).then(b=>{
   const z=ctx.createBuffer(b.numberOfChannels,b.length+Math.round(b.sampleRate*(selected==='bluehour'?18:11)),b.sampleRate)
   for(let ch=0;ch<b.numberOfChannels;ch++){
    const v=z.getChannelData(ch);v.set(b.getChannelData(ch))
    const end=Math.round(.16*b.sampleRate)
    for(let j=0;j<end;j++)v[b.length-j-1]*=j/end
   }
   play(z,vol)
  }).catch(failed)
 }
 for(const [id,vol]of scores)target(vol,id===selected?1:0,.45)
 audio.track=selected
}
// A source within a closed tank is reduced and low-passed even when the
// collision shell only models its rim. Delivery from an open raceway differs.
const fixtures=[
 // kind, x,y,z, useful radius, level, enclosure (0 open, 1 glass, 2 service, 3 outdoors, 4 lift)
 ['shore',-11,-26,11.4,58,.82,3],['shore',31,26,10,52,.70,3],['shore',-47,7,1,29,.57,3],
 ['palm',5.1,-8.1,17.1,35,.35,3],['palm',18.8,14.7,18,32,.41,3],['palm',-33,-4,5,24,.31,3],
 ['rain',-5,-7,18,34,.72,3],['rain',22.1,10,16,36,.77,3],['rain',-42,-10,6,26,.51,3],
 ['filter',20.2,26.4,9.06,13,.42,0],['pump',24.1,26.2,8.86,8,.245,0],
 ['filter',34.5,27.2,11.1,16,.37,1],['pump',40.1,26.8,9.3,10,.25,1],
 ['filter',47.3,27.9,10.7,16,.36,1],['pump',56.6,36.9,6.35,10,.25,1],
 ['pump',51.7,47.62,5.55,9,.26,1],['filter',58.8,47.66,5.8,8,.25,1],
 ['pump',69.4,38.6,5.92,9,.24,1],['filter',77.6,30.5,5.72,12,.30,1],
 ['filter',78.7,-2.3,6.8,15,.28,1],['pump',72.8,.92,6.1,12,.19,1],
 ['filter',97.3,-17.5,4.2,18,.31,1],['filter',115.8,-17.3,2.6,17,.27,1],
 ['filter',124.66,-1.5,2.17,14,.26,1],['pump',124.8,-6.6,1.5,11,.18,1],
 ['filter',91.6,-8.8,3.1,10,.26,1],['filter',95,-1.2,10.2,19,.52,0],
 ['pump',107.5,-8.6,10.12,15,.38,0],['filter',118,-6.4,10.2,20,.56,0],
 ['filter',65.5,-9.8,2.4,11,.24,1],['pump',51,-10.1,1.8,9,.17,1],
 ['pump',48.1,2.18,1.41,7,.21,1],['filter',24,-4.6,1.1,10,.23,1],
 ['filter',30,-7,2.9,10,.22,2],['filter',78.2,-36.38,2.34,9,.71,4]
]
function addFixture(spec,i){
 const [id,x,y,z,radius,intensity,zone]=spec
 const pos=new Vector3(x,y,z),vol=gain(zone===4?fx:air)
 const filter=low(vol,630),pan=spatial(pos,filter)
 const speed=zone===4?.67:.954+.082*((i*.3377)%1)
 stationary.push({id,pos,vol,filter,pan,radius,intensity,zone,node:null,speed,offset:i*.1723,screened:false})
}
function install(){
 master=gain(ctx.destination);air=gain(master);music=gain(master);fx=gain(master)
 analyser=ctx.createAnalyser();analyser.fftSize=2048;scope=new Float32Array(analyser.fftSize)
 master.connect(analyser)
 bed=gain(air)
 door=spatial(desk,fx)
 fixtures.forEach(addFixture)
 for(const id of ['shore','palm','rain','pump','filter']){
  read('field/'+id).then(b=>{
   const room=seamless(b);sounds.set(id,room)
   // Neutral low-frequency air handling; no crowd recording under the mix.
   if(id==='filter')play(room,low(bed,347),.765,.64)
   if(id==='shore'||id==='palm'||id==='rain'){
    const out=gain(air),filter=low(out,600)
    play(room,filter,id==='rain'?.98:1.03,.11)
    beds.set(id,{out,filter})
   }
  }).catch(failed)
 }
 read('steps').then(b=>foot=b).catch(failed)
 read('slide').then(b=>slide=b).catch(failed)
 levels()
}
function failed(e){audio.error=String(e.message||e)}
function one(buffer,start,len,rate,amp,pan,output=fx){
 const src=ctx.createBufferSource(),vol=gain(output),st=ctx.createStereoPanner(),now=ctx.currentTime
 src.buffer=buffer;src.playbackRate.value=rate
 vol.gain.setValueAtTime(0,now)
 vol.gain.linearRampToValueAtTime(amp,now+.025);vol.gain.setValueAtTime(amp,now+len/rate*.58)
 vol.gain.linearRampToValueAtTime(0,now+len/rate)
 st.pan.value=pan;src.connect(st);st.connect(vol);src.start(now,start,len)
}
audio.event=(kind,distance)=>{
 if(!audio.enabled||!ctx||settings.ambienceOff||!settings.actions||document.hidden)return
 if(kind==='walk'){
  since+=distance
  if(!foot||!distance||since<.695||ctx.currentTime-last<.24)return
  since%=.695;last=ctx.currentTime
  const [a,v]=[[.504,.59],[2.199,.72],[3.858,.58],[4.655,1.07]][step%4]
  one(foot,a,.482,1.012+.047*Math.sin(2.4*step),v*(audio.indoor?.98:.85),step%2?.128:-.128)
  step++;audio.footfalls++
 }else if(slide&&audio.atLift){
  const open=kind==='open'
  one(slide,open?.146:.015,open?.955:1.121,open?1.07:.98,(open?.98:.78)/Math.max(1,.5*desk.distanceTo(ear)),0,door)
  audio.doors++
 }
}
function levels(){
 const on=!settings.ambienceOff,scoreOn=!settings.musicOff
 $('#roomMute').setAttribute('aria-pressed',String(!on))
 $('#musicMute').setAttribute('aria-pressed',String(!scoreOn))
 $('#roomMute').textContent=on?'Ambience · On':'Ambience · Off'
 $('#musicMute').textContent=scoreOn?'Music · On':'Music · Off'
 if(!ctx)return
 target(air,on?settings.room*.01:0,.12)
 target(fx,on?settings.actions*.01:0,.09)
 target(music,scoreOn?settings.music*.0076:0,.22)
 selectScore()
}
function masterMute(){
 if(!ctx)return
 const active=audio.enabled&&!document.hidden
 target(master,active?.94:0,.049)
 if(active)ctx.resume().catch(failed)
 else setTimeout(()=>{if(!audio.enabled||document.hidden)ctx.suspend().catch(failed)},410)
}
document.addEventListener('visibilitychange',masterMute)
export function sound(enabled){
 audio.armed=true
 if(!ctx){
  if(!globalThis.AudioContext){failed('AudioContext unavailable');return}
  ctx=prepared||new AudioContext();prepared=undefined;install()
 }
 audio.enabled=enabled;btn.classList.toggle('audible',enabled);btn.setAttribute('aria-pressed',String(enabled));masterMute()
}
export function showMix(show){
 panel.hidden=!show;tone.setAttribute('aria-expanded',String(show))
 if(show&&document.pointerLockElement)document.exitPointerLock()
}
btn.onclick=()=>sound(!audio.enabled)
tone.onclick=()=>showMix(panel.hidden)
$('#mixClose').onclick=()=>showMix(false)
for(const el of panel.querySelectorAll('input[type=range]')){
 const key=el.name
 const show=()=>{el.value=settings[key];el.nextElementSibling.textContent=el.value>0?el.value+'%':'Off'}
 show()
 el.oninput=()=>{
  settings[key]=clamp(+el.value,100)
  if(+el.value>0){
   settings[key==='music'?'musicOff':'ambienceOff']=false
   if(!audio.armed)sound(true)
  }
  levels();show();store()
 }
}
for(const [key,id] of [['musicOff','musicMute'],['ambienceOff','roomMute']]){
 $('#'+id).onclick=()=>{
  settings[key]=!settings[key]
  if(!settings[key]&&!audio.armed)sound(true)
  levels();store()
 }
}
$('#score').value=settings.score;$('#rain').checked=settings.rain
$('#score').onchange=()=>{settings.score=$('#score').value;settings.musicOff=false;if(!audio.armed)sound(true);levels();store()}
$('#rain').onchange=()=>{settings.rain=$('#rain').checked;store();if(!audio.armed)sound(true)}
levels()

function follow(camera){
 ear.copy(camera.position);camera.getWorldDirection(forward);up.set(0,1,0).applyQuaternion(camera.quaternion)
 const l=ctx.listener
 if(l.forwardX){
  place(l,ear)
  for(const k of ['X','Y','Z']){
   const key=k.toLowerCase()
   l['forward'+k].value=forward[key];l['up'+k].value=up[key]
  }
 }else{
  l.setPosition(ear.x,ear.y,ear.z);l.setOrientation(forward.x,forward.y,forward.z,up.x,up.y,up.z)
 }
}
function outdoors(p){
 const gate=(1-smooth((p.x-31)/15))*smooth((p.z-10)/4)*smooth((22-p.y)/14)
 const west=smooth((-p.x-12)/14)
 return Math.max(gate,west)
}
export function acoustics(proximity,p,site,camera,env,lift,rain){
 if(!ctx)return
 const t=ctx.currentTime
 follow(camera)
 const open=outdoors(p)
 const quiet=[8,15,16,17,18].includes(site)
 const cabin=lift.riding||p.x<78.72&&Math.abs(p.y+36.4)<1.06&&p.x>76.5
 desk.z=lift.h+1.41;place(door,desk)
 audio.atLift=p.x>75&&p.x<86&&Math.abs(p.y+36.4)<4
 audio.indoor=open<.5;audio.exterior=open;audio.rain=rain
 const cover=cabin?.14:1
 target(bed,(quiet?.128:.185)*(1-open)*cover*(.76+.28*proximity),.42)
 for(const [id,{out,filter}]of beds){
  const volume=id==='palm'?.197:id==='rain'?.54*rain:.49
  target(out,volume*open*cover,.47);sweep(filter,430+10000*open,.46)
 }
 const probe=t>=nextRay&&ear.distanceToSquared(lastEar)>.04
 if(probe){nextRay=t+.187;lastEar.copy(ear)}
 let count=0,sealed=0,wet=0,coast=0,engine=0,closest=Infinity,bearing=0
 for(const q of stationary){
  const {zone,id,pos,vol}=q
  if(zone===4){pos.z=lift.h+2.34;place(q.pan,pos)}
  const dist=ear.distanceTo(pos)
  if(dist>q.radius+1||!sounds.has(id)){
   if(q.node){
    target(vol,0,.12)
    if(vol.gain.value<.00003){q.node.stop();q.node.disconnect();q.node=null}
   }
   continue
  }
  if(!q.node)q.node=play(sounds.get(id),q.pan,q.speed,q.offset+t*q.speed/sounds.get(id).duration)
  if(probe&&zone<3)q.screened=env.blocked(ear,pos)
  const shade=q.screened?.55:1
  const falloff=(1-smooth((dist/q.radius-.12)/.88))/(1+dist/(q.radius*.61))
  const role=zone===3?open*(id==='rain'?rain:1):zone===4?((lift.riding||lift.call)&&lift.age>.78?.98:.038):zone===1?.47:zone===2?.60:1
  const factor=(zone!==4?cover:1)*q.intensity*falloff*shade*role
  const hz=zone===4?221:zone===3?610+open*10700:zone===2?442:zone===1?1250:6970
  sweep(q.filter,hz*shade*(1-.3*dist/q.radius))
  target(vol,factor,zone===4?.19:.29)
  if(q.screened||zone===1)sealed++
  if(zone===3)coast+=vol.gain.value
  else if(zone===4)engine+=vol.gain.value
  else wet+=vol.gain.value
  if(dist<closest&&factor>.0001){
   closest=dist
   bearing=(forward.y*(pos.x-ear.x)-forward.x*(pos.y-ear.y))/Math.max(.01,dist)
  }
  count++
 }
 analyser.getFloatTimeDomainData(scope)
 let power=0,mx=0
 for(const x of scope){power+=x*x;mx=Math.max(mx,Math.abs(x))}
 audio.state=ctx.state;audio.peak=Math.max(audio.peak,mx);audio.nowPeak=mx
 audio.rms=Math.sqrt(power/scope.length);audio.bgm=music.gain.value
 audio.sources=count;audio.filtered=sealed;audio.wet=wet*air.gain.value;audio.coast=coast*air.gain.value
 audio.engine=engine*fx.gain.value;audio.environment=air.gain.value;audio.bearing=bearing
}
