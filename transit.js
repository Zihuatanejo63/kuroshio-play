// Visitor fixtures read their world transforms from the Blender export.
// W/A/S/D always release a seat to the last safe standing position.
import {V,box,transform} from './format.js'
const eye=1.604,deck=12.96,run=.55,pi=Math.PI
const clamp=(a,lo=0,hi=1)=>Math.min(hi,Math.max(lo,a))
const ease=u=>u*u*(3-2*u)
const near=(a,b,r)=>Math.abs(a-b)<r
const lanes=[{x:5.68,dir:1,y:3.52,h:deck,exit:18.3,to:'3F Tide Pool'},{x:12.32,dir:-1,y:17.28,h:8,exit:2.5,to:'4F Uminchu Gate'}]
const profile=y=>deck-clamp((y-4)/12.8)*4.96
export function steps(names){
 const list=[]
 for(let a of names.values())if(/^(?:03 \/ Step )?(?:Moving tread|Parallel comb|Comb safety edge)/.test(a.name)){
  a.motor=true
  const [x,y,z]=a.initial.elements.slice(12,15)
  list.push({a,y,z,row:4.2+Math.round((y-4.2)/.4)*.4,dir:x<9?1:-1})
 }
 return function pose(t,bind){
  // One pitch replaces exactly one row under the landing plates.
  const dy=(run*t+.2)%.4-.2
  for(let {a,y,z,row,dir} of list){
   const d=dy*dir
   a.w.elements[13]=y+d
   a.w.elements[14]=z+profile(row+d+.2)-(deck-(row-3.8)*.3875)
   bind(a)
  }
 }
}
export function furniture({objects,geometry}){
 let seats=[]
 for(let [name,,mat,parts]of objects){
  const base=name.split('.')[0]
  if(!['Seat','Gallery seat','Oak dining seat','Bench','Bench top','Admittance bench','Visitor stool'].includes(base))continue
  const [id,mi]=parts[0],bounds=box(geometry[id],transform(mat))
  const [x,y,z]=bounds.getCenter(new V()).toArray()
  const theatre=mi===243,main=base==='Gallery seat',cafe=base==='Oak dining seat',corridor=base==='Bench'&&mi===217
  const lab=base==='Visitor stool'
  const flip=theatre||(cafe&&Number(name.split('.')[1]||0)%2)||(base==='Bench'&&mi===147&&mat[0]>0)||base==='Admittance bench'
  const yaw=lab?-pi/2:(flip?pi:0)+(cafe?(flip?-.55:.55):0)
  const label=lab?'Aqua Lab':theatre?'Theater':main?'Kuroshio Sea':cafe?'Ocean Blue':base==='Bench top'?'Coral Sea':'Gallery bench'
  const seat=base==='Admittance bench'?13.432:bounds.max.z
  const half=theatre||cafe?0:Math.max(0,(bounds.max.x-bounds.min.x)*.5-.22)
  seats.push({name,x,y,z:seat+(lab?.742:.708),yaw,pitch:lab?1.266:main?1.804:theatre?1.625:cafe?1.581:1.56,label,half,main,theatre,cafe,lab,back:theatre||main||mi===147||base==='Admittance bench',flex:mi===86||corridor||base==='Seat'&&mi===251})
 }
 for(let a of seats)if(a.main||a.theatre){
  for(let [k,d]of [['left',-1],['right',1]]){
   const b=seats.find(b=>Math.abs(b.y-a.y)<.01&&Math.abs(b.x-a.x-d*(a.main?1.186:-.553))<.05)
   a[k]=b
  }
 }
 return seats
}
function closest(seats,p,yaw){
 let best=null,min=1.49
 for(let s of seats){
  if(s.reserved||!near(p.y,s.y,1.46)||!near(p.z,s.z+.36,.52))continue
  const dx=p.x-s.x,dy=p.y-s.y,d=Math.hypot(Math.max(0,Math.abs(dx)-s.half),dy)
  if((s.back&&dy*Math.cos(s.yaw)<-.28)||d>1.46)continue
  if(s.cafe&&Math.abs(dy)>.84||s.lab&&dx>.38)continue
  const dot=(dx*Math.sin(yaw)-dy*Math.cos(yaw))/Math.max(.03,Math.hypot(dx,dy))
  if(d>.91&&dot<.26)continue
  const score=d-.27*dot
  if(score<min){min=score;best=s}
 }
 return best
}
export function transit(seats,env,p,lift,feedback=()=>{}){
 let lane=null,seat=null,tween=null,previous=null,choice=null,boarding=false,requested=false,inside=false,nearby=false,floor=0,landing=null
 const reset=(z,first=false)=>{
  seat=tween=lane=choice=previous=landing=null
  boarding=requested=nearby=inside=false
  if(first)lift.h=z>12?deck:0
  lift.open=0;lift.riding=lift.call=false;lift.age=0
 }
 const seatAt=(s,view,side=false)=>{
  if(!seat)previous=p.clone()
  seat=s
  const dir=s.flex&&previous.y<s.y?pi:s.yaw
  const x=clamp(p.x,s.x-s.half,s.x+s.half)
  tween={from:p.clone(),to:new V(x,s.y+.017*Math.cos(dir),s.z),dir:side?view.yaw:dir,pitch:side?view.pitch:s.pitch,age:0,total:side?.46:.67,type:'sit'}
 }
 function stand(){
  if(!seat||tween?.type==='stand')return
  // The stairs only meet each bank at the aisles. Get up into the gap
  // in front of this seat, follow that row, then step back onto the
  // verified landing. A distant seat must never fling the eye to the aisle.
  const distance=p.distanceTo(previous)
  if((seat.main||seat.theatre)&&distance>1.39){
   const y=seat.y+(seat.main?.354:-.31),z=seat.z+.345
   const entry=new V(p.x,y,z),exit=new V(previous.x,y,z)
   const run=Math.abs(entry.x-exit.x)/1.47
   const end=Math.max(.37,exit.distanceTo(previous)*.45)
   tween={from:p.clone(),to:previous,entry,exit,run,end,age:0,total:.39+run+end,type:'stand'}
  }else tween={from:p.clone(),to:previous,age:0,total:Math.max(.46,.421*distance),type:'stand'}
 }
 function liftGo(call){
  lift.from=lift.h;lift.age=0;lift.call=call;lift.riding=!call
  if(lift.open>.2)feedback('close')
 }
 function action(view){
  if(seat){stand();return}
  if(lift.riding||lift.call||lane||tween)return
  if(nearby){
   if(inside){
    if(lift.open>.89){liftGo(false);requested=false;boarding=false}
   }else if(lift.h!==floor){liftGo(true);requested=true}
   else if(lift.open<.9)requested=true
   else boarding=!boarding
  }else if(landing)lane=landing
  else if(choice&&!choice.reserved)seatAt(choice,view)
 }
 function moveOver(dir,view){
  if(!tween&&seat?.[dir]&&!seat[dir].reserved)seatAt(seat[dir],view,true)
 }
 function update(dt,view,dx,dy){
  let prompt='',locked=false,exact=false
  const z=p.z-eye
  floor=z>7?deck:0
  const towardBench=p.x>79.58&&p.y< -36.74&&Math.cos(view.yaw)<-.4
  nearby=p.x>75.6&&p.x<83.74&&near(p.y,-36.4,1.465)&&near(z,floor,.32)&&!towardBench
  inside=nearby&&p.x<(boarding?77.74:78.32)&&p.x>76.05
  if(!nearby)requested=boarding=false
  if(lift.riding||lift.call){
   lift.age+=dt
   const u=clamp((lift.age-.84)/5.2)
   lift.open=lift.call?0:1-ease(clamp(lift.age/.76))
   lift.h=lift.from+(deck-lift.from*2)*ease(u)
   if(lift.riding){p.z=eye+lift.h;locked=exact=true;prompt='To '+(lift.from?'1F':'4F')+'  ·  In motion'}
   else if(nearby)prompt='Lift arriving'
   if(u>=1){lift.h=lift.from?0:deck;lift.riding=lift.call=false}
  }else{
   const close=nearby&&(p.x<82.18||requested)
   if(close&&lift.h!==floor&&!lift.open)liftGo(true)
   const open=close&&lift.h===floor
   if(open&&!lift.open)feedback('open')
   if(!open&&lift.open===1)feedback('close')
   lift.open=clamp(lift.open+(open?1:-1)*dt*1.26)
   if(nearby){
    if(inside){boarding=false;prompt=lift.open<.89?'Doors opening':'E  To '+(floor?'1F Whale Sharks & Rays':'4F Kuroshio Exploration')}
    else if(!open)prompt='E  Call lift'
    else if(lift.open<.89)prompt='Doors opening'
    else prompt=boarding?'Boarding  ·  Move to cancel':'E  Board · E again to ride'
   }
   if(boarding){
    if(dx||dy||lift.open<.88)boarding=false
    else{
     const a=77.61-p.x,b=-36.4-p.y,t=dt*1.37,oldX=p.x,oldY=p.y
     if(Math.abs(b)>.045)env.move(p,0,clamp(b,-t,t))
     else env.move(p,clamp(a,-t,t),0)
     feedback('walk',Math.hypot(p.x-oldX,p.y-oldY))
     locked=true
    }
   }
  }
  if(seat){
   if(dx||dy)stand()
   if(tween){
    const u=ease(clamp((tween.age+=dt)/tween.total))
    if(tween.entry){
     const {age,entry,exit,run,end}=tween
     if(age<.39)p.lerpVectors(tween.from,entry,ease(age/.39))
     else if(age<.39+run){
      const t=(age-.39)/run,k=Math.min(.18,.16/run)
      const d=t<k?t*t/(2*k):t>1-k?1-k-(1-t)*(1-t)/(2*k):t-.5*k
      p.lerpVectors(entry,exit,d/(1-k))
     }else p.lerpVectors(exit,tween.to,ease(clamp((age-.39-run)/end)))
    }else p.lerpVectors(tween.from,tween.to,u)
    if(tween.type==='sit'){
     const f=1-Math.exp(-9.2*dt)
     const a=tween.dir-view.yaw
     view.yaw+=f*Math.atan2(Math.sin(a),Math.cos(a))
     view.pitch+=f*(tween.pitch-view.pitch)
    }
    if(u===1){
     if(tween.type==='stand'){seat=previous=null}
     tween=null
    }
   }
   if(seat)prompt=tween?.type==='stand'?(tween.entry?'Returning to the aisle':'Standing up'):'E  Stand up'+(seat.left||seat.right?'  ·  ← → Change seat':'')
   locked=exact=true
  }
  landing=lanes.find(l=>near(p.x,l.x,.355)&&near(z,l.h,.25)&&(p.y-l.y)*l.dir>=-1.47&&(p.y-l.y)*l.dir<.3)
  if(!lane&&!locked&&landing){
   prompt='E  Ride to '+landing.to
   if((p.y-landing.y)*landing.dir>-.028&&dy*landing.dir>0)lane=landing
  }
  if(lane){
   const {x,dir,exit,to}=lane
   // Use the same velocity as the treads. Walking adds to the belt velocity.
   const next=p.y+dir*(run*dt+Math.max(0,dy*dir))
   p.x+=(x-p.x)*(1-Math.exp(-6*dt))
   p.y=next;p.z=profile(p.y)+eye
   locked=exact=true;prompt='To '+to+'  ·  W Speed up'
   if((p.y-exit)*dir>=0){lane=null;env.tryStep(p,p.x,p.y)}
  }
  if(!locked&&Math.abs(dx)+Math.abs(dy)){
   if(lift.open<.85&&near(p.x+dx,78.78,.36)&&near(p.y+dy,-36.4,1.1))dx=0
   for(let m of lanes)if(near(p.x+dx,m.x,.46)&&(p.y+dy-m.exit)*m.dir>-.92&&dy*m.dir<0&&near(p.z-eye,(m.h===8?deck:8),.27)){
    if((p.y+dy-m.exit)*m.dir<-.42){dy=0;prompt='Other direction  ·  Use the opposite side'}
   }
   const x=p.x,y=p.y
   env.move(p,dx,dy)
   feedback('walk',Math.hypot(p.x-x,p.y-y))
  }
  choice=null
  if(!locked&&!prompt&&!landing){
   choice=closest(seats,p,view.yaw)
   if(choice)prompt='E  Sit  ·  '+choice.label
  }
  return {prompt,exact,disabled:!!(lane||lift.riding||lift.call||boarding||nearby&&inside&&lift.open<.89)}
 }
 return {reset,action,update,moveOver,state:()=>({seated:seat?.name||null,stepping:lane?.to||null,boarding,pending:choice?.name||null,inside})}
}
