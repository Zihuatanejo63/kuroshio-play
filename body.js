// Blend the original feeding form into a travelling form before skeletal
// deformation. Displacements apply to the mouth walls as well as the lips.
// Same coordinates and key timing as the editable Resting rostrum shape key.
import * as T from './lib/three.module.js'
const gate=(x,l,h)=>T.MathUtils.smoothstep(x,l,h)
export function resting(x,y,z){
 const flank=Math.abs(y),t=gate(x,-.227,.821)
 const lips=t*(1-.81*gate(flank,.555,1.012))
 const fin=gate(x,.947,1.422)
 const curl=fin*(.75+.25*gate(x,1.33,1.56))
 // Narrow the gape without making either lip cross the other. Preserve the eye sockets.
 let dz=z-.774,relief=Math.sign(dz)*Math.max(0,Math.abs(dz)-.219)
 let lower=.742+dz*.032+relief*.395-.033*flank*flank
 let chin=z+lips*(lower-z)
 let fold=Math.tanh(12*y)
 let yy=y+(fold*.668-y)*curl*.87
 let zz=chin+curl*(.826+.461*(x-1.33)+.55*(z-.65)-chin)
 let xx=x-.192*curl+.111*gate(x,.289,.94)*gate(z,.74,1.185)*(1.-gate(flank,.452,.839))
 const mantle=gate(x,-1.19,-.23)*(1.-gate(x,.13,.868))*(1.-gate(flank,.473,1.42))
 zz+=mantle*(.746-zz)*.424
 return [xx,yy,zz]
}
// Correct the inherited flared head proportions in both forms. Leave the
// wing tips, tail, armature pivot and registration of the dorsal markings intact.
function contour(x,y,z){
 const a=gate(x,-.57,.85)*(1.-gate(Math.abs(y),.95,1.48))
 return [x-.105*a,y*(1.-.342*a),z+(.717-z)*a*.303]
}
export function mouthGeometry(g){
 const p=g.attributes.position
 const closed=new T.BufferAttribute(new Float32Array(p.count*3),3)
 for(let i=0;i<p.count;i++){
  let a=[p.getX(i),p.getY(i),p.getZ(i)]
  closed.setXYZ(i,...contour(...resting(...a)))
  p.setXYZ(i,...contour(...a))
 }
 const tool=new T.BufferGeometry()
 tool.setAttribute('position',closed);tool.setIndex(g.index);tool.computeVertexNormals()
 const n=tool.attributes.normal,a=g.attributes.normal
 const open=new T.BufferGeometry()
 open.setAttribute('position',p);open.setIndex(g.index);open.computeVertexNormals()
 const b=open.attributes.normal
 for(let i=0;i<p.count;i++){
  let j=p.getX(i)
  if(j>-.47&&Math.abs(p.getY(i))<1.37)a.setXYZ(i,b.getX(i),b.getY(i),b.getZ(i))
  if(j<=.055)n.setXYZ(i,a.getX(i),a.getY(i),a.getZ(i))
 }
 g.setAttribute('restingJaw',closed);g.setAttribute('restingNormal',n)
}
export function cruising(t){
 // Separate long glides from short filter-feeding passes, with slow recovery.
 const u=t%197
 const open=Math.max(gate(u,34,38.4)*(1-gate(u,46,51.6)),gate(u,123.5,128.8)*(1-gate(u,142,146.3)))
 return (1-open)*(.992-.006*Math.sin(t*2.06+.51*Math.sin(t*.39)))
}
export const swim=`
 float q=tm*1.54+phase*6.28318;
 if(bend.w>.5){
  float u=clamp((p.x-bend.x)*bend.y,0.,1.);
  float seed=phase*6.2831853;
  if(bend.w>3.5){
   float v=clamp((p.y-bend.x)*bend.y,0.,1.);
   bool saw=bend.w>6.5;
   float omega=saw?2.46:bend.w>5.5?3.69:bend.w>4.5?5.48:specimen==18.?2.62:3.27;
   float glide=sin(tm*(.62+.21*phase)+seed)+.4*sin(.27*tm+seed*3.);
   float wave=tm*omega*(.91+.16*phase)+seed-v*(saw?6.91:4.41)+.47*sin(.8*tm+seed);
   float power=bend.z*mix(saw?.37:.24,1.,smoothstep(-.78,.51,glide));
   float slope=power*bend.y*(2.*v*sin(wave)-v*v*(saw?6.91:4.41)*cos(wave));
   p.x+=power*v*v*sin(wave);
   p.y-=p.x*slope*.59;
   float gill=smoothstep(.13,.32,v)*(1.-smoothstep(.36,.57,v));
   float lateral=abs(p.x)*bend.y;
   float paddle=sin(1.49*wave+.75*sign(p.x)+seed);
   p.x+=sign(p.x)*gill*(.0019*sin(tm*3.1+seed)+.013*paddle*smoothstep(.099,.23,lateral))/bend.y;
   p.z+=gill*paddle*.023*smoothstep(.124,.225,lateral)/bend.y;
   n0.y-=slope*n0.x;
  }else if(bend.w>2.5){
   float rate=specimen==7.?2.81:specimen==3.?4.39:specimen==4.?6.6:specimen==5.?4.63:specimen==13.?5.65:specimen==14.?5.22:specimen==16.?5.01:7.26;
   float t=tm*rate*(.856+.286*phase)+seed;
   float coast=.47+.53*smoothstep(-.72,.52,sin(tm*.87+seed*4.)+.48*sin(.39*tm+seed));
   float turn=0.;
   #ifdef STOCK
   t+=.73*drive.x;
   turn=drive.y;
   coast*=clamp(.67+.32*drive.x,.53,1.14);
   #endif
   float a=t+u*4.93+.57*sin(tm*1.37+seed);
   float r=1.-u;
   float amp=bend.z*r*r*(specimen==13.?smoothstep(.22,.72,r):1.);
   float def=coast*amp*sin(a)+turn*bend.z*r*r*.87;
   float d=coast*bend.z*bend.y*(r*r*4.93*cos(a)-2.*r*sin(a))-turn*bend.z*bend.y*r*1.74;
   p.y+=def;
   p.x-=p.y*d*.53;
   float fin=smoothstep(.076,.161,abs(p.y))*smoothstep(.42,.62,u)*(1.-smoothstep(.74,.84,u));
   p.z+=.017*fin*sin(t*1.22+sign(p.y)*.34);
   p.y+=.011*fin*sign(p.y)*cos(t*1.22+sign(p.y)*.34);
   n0.xy=mat2(1.,d,-d,1.)*n0.xy;
  }else if(bend.w<1.5){
   p.y+=bend.z*pow(1.-u,2.5)*sin(q+u*4.);
  }else{
   float wing=min(1.,abs(p.x)*bend.y);
   float amp=bend.z*(.73+.27*sin(.46*tm+.22));
   float wave=tm*1.83-wing*1.97-p.y*bend.y*1.6+.18*sin(tm*.78);
   p.z+=amp*wing*wing*sin(wave);
   n0.x-=sign(p.x)*amp*bend.y*(wing*2.*sin(wave)-1.97*wing*wing*cos(wave))*n0.z;
  }
 }
`
