import * as T from './lib/three.module.js'
const V=T.Vector3, tau=2*Math.PI, s=Math.sin
// Centre lines live in the original tank (metres). Arc length rather than
// angular velocity keeps the shoal moving through the short ends of a turn.
function ribbon(points){
 const spline=new T.CatmullRomCurve3(points.map(p=>new V(...p)),true,'centripetal')
 const n=768
 spline.arcLengthDivisions=1024
 const length=spline.getLength(),samples=spline.getSpacedPoints(n)
 const cross=samples.map((p,i)=>{let a=samples[(i+n-2)%n],b=samples[(i+2)%n];return new V(a.y-b.y,b.x-a.x,0).normalize()})
 return function(dist,lateral,z,out){
  const u=dist/length,i=n*(u-Math.floor(u)),j=Math.floor(i),t=i-j
  out.lerpVectors(samples[j],samples[j+1],t)
  out.x+=lateral*(cross[j].x*(1-t)+cross[j+1].x*t)
  out.y+=lateral*(cross[j].y*(1-t)+cross[j+1].y*t)
  out.z+=z
  return out
 }
}
// Recess at the front of the reef. The wrasse's inherited pivot is at its belly.
const front=ribbon([[52.37,28.25,9.27],[50.5,28.23,9.04],[48.9,28.28,9.28],[47.75,28.92,9.72],[48.34,29.8,10.13],[50.9,29.95,10.09],[52.64,30.08,10.18],[53.29,29.31,9.91],[53.06,28.57,9.53]])
const rocky=ribbon([[56.94,30.15,10.25],[58.3,29.81,9.63],[58.48,28.66,9.31],[57.44,28.15,9.14],[55.4,28.09,9.02],[54.75,28.26,9.23],[54.39,28.96,9.66],[54.82,29.55,10.18],[55.8,29.84,10.29]])
const bed=ribbon([[68.11,-10.28,.729],[69.84,-10.52,.761],[70.45,-11.32,.782],[70.13,-12.64,.83],[69.06,-13.45,.748],[67.7,-13.43,.801],[66.94,-12.38,.864],[66.88,-11.1,.78],[67.23,-10.52,.74]])
const snappers=ribbon([[67.6,-10.53,1.72],[69.1,-10.63,1.55],[70.46,-11.39,1.82],[70.2,-13.8,2.33],[68.69,-14.62,2.58],[66.77,-14.36,2.56],[66.01,-13.08,2.35],[66.5,-11.49,2.04]])
const current=ribbon([[98.68,-6.2,2.48],[99.72,-10.76,2.93],[102.18,-15.3,3.44],[107.48,-17.14,2.98],[114.72,-16.18,3.57],[118.07,-11.4,6.02],[118.74,-5.3,6.44],[115.74,-.45,6.29],[109.46,1.18,5.36],[103.68,.07,4.34],[100.29,-2.43,3.22]])
const rise=ribbon([[99.48,-7.1,5.7],[102.6,-12.72,6.4],[109.74,-14.35,6.9],[117.54,-10.82,7.14],[119.84,-4.24,6.24],[116.23,1.25,4.87],[110.52,2.8,3.69],[104.85,1.52,3.77],[100.25,-2.72,4.39]])
const bank=ribbon([[100.51,-6.66,1.92],[101.4,-11.25,1.74],[105.12,-14.6,1.77],[110.14,-14.42,2.1],[115.78,-12.14,2.25],[118.74,-7.13,2.84],[117.89,-3.41,3.44],[113.44,-.78,2.83],[105.78,-.95,1.93],[101.86,-2.84,1.47]])
export const flows={
 // Path, mean m/s, longitudinal phase in metres, length, half width and height.
 inshore:[current,.78,-2.5,12.1,.91,.546],
 shoal:[current,.78,13.55,10.72,1.21,.88],
 thread:[current,.78,36,12.6,1.5,.88],
 racing:[rise,-1.26,8.8,18,2.08,.94],
 silver:[bank,-.68,1.8,12.55,1.5,.77],
 gleam:[bank,-.68,25,11.93,1.02,.75],
 twin:[rise,.83,-1.6,13.9,1.13,.90],
 runner:[rise,.91,30.6,20,1.91,.93],
 ruby:[snappers,.22,1.74,10.93,.37,.213],
 ember:[snappers,.219,8.1,9.9,.373,.29]
}
export function central(a,t,q){
 const {phase:f,group:k}=a
 if(k==='grouper')return rocky(.234*t+.18*s(.142*t)+.034*s(.51*t),.046*s(t*.32),.064*s(t*.42),q)
 if(k==='saw')return bed(.142*t+.183*s(.186*t)+.067*s(.287*t),.052*s(.29*t),.023*s(t*.55),q)
 let [path,speed,shift,extent,width,height]=flows[k]
 const rhythm=speed*t+shift+speed*(.54*s(.19*t+shift)+.11*s(.59*t+shift))
 const along=a.slot*extent+rhythm+Math.abs(speed)*(.34*s(f+t*(.24+.013*a.rand))+.13*s(1.51*f+.62*t))
 const y=width*(a.lateral+.17*s(.41*t+f)+.17*s(along*.88+t*.235))
 const z=height*(a.height+.22*s(.38*t+1.2*f)+.24*s(along*.98+.33*t))
 return path(along,y,z,q)
}
const p=new V(),v=new V(),dir=new V(),quat=new T.Quaternion(),euler=new T.Euler()
export function wrasse(a,t){
 const d=.354*t+.192*s(t*.37)+.13*s(t*.213)
 front(d,.041*s(t*.32),.056*s(t*.36),p)
 front(d-.115,.041*s(t*.32-.103),.056*s(t*.36-.12),v)
 front(d+.115,.041*s(t*.32+.103),.056*s(t*.36+.12),dir)
 dir.sub(v).normalize()
 const yaw=Math.atan2(dir.y,dir.x),pitch=Math.asin(dir.z)
 euler.set(-pitch,.031*s(.79*t),yaw+Math.PI*.5,'ZXY')
 quat.setFromEuler(euler)
 p.sub(v.set(0,0,.342).applyQuaternion(quat))
 a.w.compose(p,quat,a.scale)
}
