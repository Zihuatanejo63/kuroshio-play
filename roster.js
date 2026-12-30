// All lengths are metres. A name inherited from a collection is not a taxon.
// Resolve V1 animals by material, not by old scene labels such as "reef_schooler".
export function seedFor(name){
 let k=2166136261
 for(const ch of name)k=Math.imul(k^ch.codePointAt(0),16777619)>>>0
 return ()=>{k=(Math.imul(1664525,k)+1013904223)>>>0;return k/4294967296}
}
// Keep a conservative clearance around smaller individuals. This size
// gradient follows each animal across all windows, regardless of the camera.
const cohorts={inshore:[.685,.31],shoal:[.805,.185],thread:[.73,.235],twin:[.885,.115]}
export function forkLength(name,envelope){
 if(!name.startsWith('03 •'))return envelope
 const range=cohorts[name.split(' / ')[1]]
 if(!range)return envelope
 const u=seedFor('length/'+name)()
 return envelope*(range[0]+range[1]*u*u)
}
export const schools={
 // Centre, elliptical cruising radii, heave, angular speed, starting phase,
 // in-plane spread and depth spread. Each corridor deforms continuously.
 crest:[107.2,-7.9,7.64,9,5.65,.71,.108,-1.81,2.28,.71],
 wall:[106.4,-10.1,3.86,8.1,4.2,.68,-.113,-.89,1.43,.66],
 outcrop:[106.6,-8.4,2.27,7.6,5.2,.56,.092,4.37,1.22,.65],
 pelagic:[109.4,-3.3,5.84,9.35,5.55,1.22,-.101,-1.12,2.02,1.21],
 strait:[107.2,-10.48,5.63,8.24,4.63,1.16,.139,4.5,1.46,.72],
 jack:[107.8,-9.15,4.3,9.91,6.05,1.32,.094,4.74,1.32,1.44],
 outer:[108.3,-5.15,5.8,10.97,7.61,1.74,-.101,3.87,1.18,1.7],
 kasA:[52.4,30.14,9.22,4.8,1.42,.78,.089,4.1,.74,.48],
 kasB:[53.95,28.51,8.69,3.64,.738,.164,-.113,1.62,.359,.24],
 velC:[35.4,29.25,9.91,5.2,1.1,.42,.082,4.51,1.4,.42],
 velT:[51.2,30.81,8.86,4.6,1.31,.84,-.09,5.15,1.3,.61],
 benT:[52.4,30.56,9.51,5.46,1.2,.47,-.077,3.9,1.25,.34],
 coralA:[35.22,29.21,10.06,2.7,.59,.29,.138,5.12,.75,.36],
 coralB:[35.46,30.02,10.53,3.86,1.05,.37,-.104,3.64,.92,.42],
 chromis:[36.24,29.82,9.82,3.26,.71,.27,.097,5.71,.66,.41],
 pair:[21.56,27.32,8.735,2.87,.64,.018,.098,4.15,.34,.018],
 grouper:[52.83,31.125,8.55,4.22,1.7,.61,.068,-1.93,.16,.14],
 lantern:[69.64,36.12,5.795,.31,.344,.143,.58,1.91,.208,.188],
 red:[69.61,34.15,5.745,.294,.362,.16,-.43,2.14,.175,.24]
}
export const profiles={
 teres:{index:12,amp:.093},pelamis:{index:13,amp:.083},runner:{index:14,amp:.084},
 double:{index:15,amp:.096},bigeye:{index:16,amp:.088},gold:{index:17,amp:.085},
 trevally:{index:3,amp:.095},kasmira:{index:4,amp:.092},velifer:{index:5,amp:.061},bennetti:{index:6,amp:.062},grouper:{index:7,amp:.071}
}
export function manifest(world,fields,tanks,linear=false){
 const fish=[]
 const list=world.objects.filter(a=>a[4]>=0),geo=world.geometry,materials=world.materials
 const inside=(t,x,y,z)=>x>t.min.x&&x<t.max.x&&y>t.min.y&&y<t.max.y&&z>t.min.z&&z<t.max.z
 const which=([x,y,z])=>{
  const tank=tanks.find(t=>inside(t.rect,x,y,z))
  if(tank) return Object.keys(fields).find(k=>fields[k].name===tank.name)||tank.name
 }
 for(const [name,,m,g,tr,scale]of world.objects){
  let [id,mi]=g[0]
  if(mi===298&&name==='Pristiophorus japonicus'){
   fish.push({name,tr,zone:'deep',mi,id,group:'saw',origin:[m[3],m[7],m[11]],length:geo[id][5][1]*scale[0],taxa:name,scale:scale[0],model:null,headY:true,speed:.142})
   continue
  }
  if([1,20,302].includes(mi)){
   const pos=[m[3],m[7],m[11]],zone=which(pos)
   if(zone==='deep'||zone==='Deep water.002'||zone==='Deep water.004'){
    const length=scale[0]*geo[id][5][1]
    fish.push({name,tr,zone,mi,id,group:zone==='deep'?(mi===302?'ruby':'ember'):null,origin:pos,length,taxa:mi===302?'Etelis coruscans':mi===1?'Monocentris japonica':'Deep water / 3C',scale:scale[0],model:null,headY:true,speed:mi===1?.034:mi===302?.222:.212})
   }
   continue
  }
  if(tr<0&&mi!==151)continue
  if(![52,55,63,67,71,79,88,92,97,101,151,162,166].includes(mi))continue
  let pos=[m[3],m[7],m[11]],zone=which(pos)
  if(!zone)continue
  let group=mi===79?(/morning/.test(name)?'crest':/near wall/.test(name)?'wall':/approaching/.test(name)?'outcrop':'pelagic'):null
  const length=scale[0]*(mi===52?1.98:1)
  fish.push({name,tr,zone,mi,id,group,origin:pos,length,taxa:materials[mi][0],scale:scale[0],model:mi===52?null:'small'+id})
 }
 function cohort(zone,group,tag,count,mn,mx,mi=null,all=false){
  const rnd=seedFor(group),prototypes=list.filter(x=>x[3][0][1]===mi)
  for(let i=0;i<count;i++){
   const length=mn+(mx-mn)*rnd(),donor=mi?prototypes[i%Math.min(3,prototypes.length)]:null
   const name=(profiles[tag]?.index>=12?'03':'02')+' • '+tag+' / '+group+' / '+String(i+1).padStart(3,'0')
   const id=donor?.[3][0][0]??-1
   fish.push({name,tr:-2,zone,mi,id,donor:donor?.[0],group,length,taxa:tag,scale:length,model:mi?'small'+id:tag,frac:all?(i+.18*rnd())/count:null})
  }
 }
 // Coordinated near- and far-water streams. The length ranges represent
 // individual size cohorts, not the inventory of a specific day.
 cohort('pelagic','inshore','teres',103,.244,.349)
 cohort('pelagic','shoal','teres',84,.22,.342)
 cohort('pelagic','thread','double',76,.225,.311)
 cohort('pelagic','twin','double',48,.218,.333)
 cohort('pelagic','racing','pelamis',19,.58,.895)
 cohort('pelagic','runner','runner',24,.416,.698)
 cohort('pelagic','silver','bigeye',37,.342,.56)
 cohort('pelagic','gleam','gold',23,.167,.294)
 cohort('pelagic','jack','trevally',11,.65,1.05,null,true)
 cohort('pelagic','outer','trevally',9,.72,1.15,null,true)
 cohort('pelagic','strait','Rastrelliger kanagurta',43,.295,.399,79)
 cohort('tropic','kasA','kasmira',37,.178,.255)
 cohort('tropic','kasB','kasmira',31,.158,.235)
 cohort('coral','velC','velifer',8,.164,.257,null,true)
 cohort('tropic','velT','velifer',6,.196,.281,null,true)
 cohort('tropic','benT','bennetti',9,.139,.194,null,true)
 cohort('inoh','pair','bennetti',2,.106,.121,null,true)
 cohort('tropic','grouper','grouper',1,1.14,1.14)
 cohort('coral','coralA','Pseudanthias cf.',29,.064,.112,92)
 cohort('coral','coralB','Pseudanthias cf.',25,.067,.108,92)
 cohort('coral','chromis','Chromis viridis',32,.05,.098,63)
 // Small galleries have separate water and no shared steering with the next case.
 cohort('Reef.004','red','Pseudanthias cf.',27,.061,.095,92)
 return fish
}
