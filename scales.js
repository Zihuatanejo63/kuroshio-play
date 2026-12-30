// Inherited multiple-material fish. Parameterization follows local anatomy,
// so scales and the operculum remain fixed during yaw, banking and tail flexion.
export const scales=`
#if defined(TINT) && BENTHOS == 0
uniform float flankID;
// Anomalops: each individual occludes the light beneath the eye, without
// changing the outline, the eyeball or the exposure of the entire gallery.
vec3 lantern(vec3 lit,vec3 n,vec3 ray,float distanceAir){
 float offset=phase*6.2831853;
 float cycle=tm*(.71+.49*phase)+offset+.057*sin(tm*1.96+offset*1.27);
 float timeOn=.57+.13*sin(floor(cycle)*3.19+offset);
 float lift=smoothstep(.02,.1,fract(cycle))*(1.-smoothstep(timeOn,timeOn+.086,fract(cycle)));
 float slot=floor(tint.a+.5);
 vec3 loc=vec3(rest.x-.360,abs(rest.y)-.091,rest.z+.042);
 float d=length(loc/vec3(.05,.021,.022));
 bool organ=slot>168.5&&slot!=170.;
 if(organ)lit=vec3(.001,.003,.007);
 float incidence=clamp(dot(n,-ray),0.,1.);
 float gain=lift*(organ?.54+.68*incidence:.095*exp(-2.3*d));
 return lit+vec3(.066,1.29,1.22)*gain*exp(-.151*distanceAir);
}
vec3 shoalSkin(vec3 linearColor,vec3 n,vec3 ray){
 float slot=floor(tint.a+.5);
 vec3 b=linearColor;
 vec2 p=rest.xz;
 float reach=length(fwidth(p));
 float detail=1.-smoothstep(.009,.047,reach);
 float flank=clamp(abs(n.y)*.23+.77,0.,1.);
 float grazing=1.-clamp(dot(-ray,n),0.,1.);
 if(slot==58.)return vec3(.0015,.0021,.0031);
 if(slot==59.)return b*vec3(.63,.56,.55);
 if(slot==60.)return vec3(.94,.975,1.);
 if(slot==flankID+2.){
  float vane=atan(p.y,abs(p.x+.30)+.004);
  float ridges=.5+.5*cos(vane*31.);
  b*=.58+.12*ridges*detail+.14*grazing;
  b+=vec3(.016,.024,.03)*smoothstep(.36,.486,-p.x);
  return b;
 }
 if(slot!=flankID&&slot!=flankID+1.&&slot!=66.&&slot!=96.&&slot!=83.)return b;
 float dorsal=smoothstep(-.055,.121,p.y);
 if(flankID==63.){
  // Blue-green chromis. Iridescence is strongest above the lateral line.
  vec3 down=vec3(.36,.58,.55);
  vec3 up=mix(vec3(.023,.29,.43),vec3(.027,.43,.35),phase);
  b=mix(down,up,dorsal);
  b=mix(b,b*vec3(.64,1.085,1.29),smoothstep(.06,.67,grazing));
 }else if(flankID==92.||flankID==101.){
  b*=mix(vec3(.81,.53,.52),vec3(1.07,1.05,.91),phase);
  b=mix(b,vec3(.82,.59,.41),.49*(1.-smoothstep(-.168,-.065,p.y)));
 }else{
  b*=vec3(.86,.9,.93)*(1.08-dorsal*.17);
 }
 float stop=(1.-smoothstep(.218,.367,p.x))*smoothstep(-.353,-.23,p.x);
 // Offset rows with a neutral fallback below the scale Nyquist frequency.
 vec2 coord=(p+vec2(p.y*p.y*.54,.128*p.x*p.x))*vec2(45.,59.);
 coord.x+=.5*mod(floor(coord.y),2.);
 vec2 cell=fract(coord)-.5;
 float rim=(1.-smoothstep(.02,.18,abs(length(cell)-.45)))*(.5+cell.x);
 float band=1.-smoothstep(.006,.024,abs(p.y-.028+.067*p.x*p.x));
 float shimmer=pow(max(.0,dot(reflect(ray,n),normalize(vec3(-.15,.12,1.)))),12.);
 b*=1.+stop*(detail*.19*(rim-.14)+.11*band);
 b+=vec3(.051,.09,.103)*shimmer*stop*flank;
 float lid=.296+2.8*p.y*p.y-.11*p.y;
 float gill=(1.-smoothstep(.002,.008,abs(p.x-lid)))*(1.-smoothstep(.068,.13,abs(p.y)));
 float mouth=(1.-smoothstep(.001,.008,abs(p.y+.011+.243*(.47-p.x))))*smoothstep(.411,.46,p.x);
 b*=1.-(.41*gill+.63*mouth)*detail;
 return b;
}
#endif
`
