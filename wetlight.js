// Radiometry evaluated in linear RGB, in metres. Exposure is artistic. The
// transport tables are sampled at the same world point by all gallery views.
export const wetLight=`
uniform sampler2D entryMap,exitMap,detailMap,ormMap;
uniform vec4 benthic;
vec3 twilight(vec2 p){
 // Cabinet dimensions follow Deep Sea / 3600 mm. The same penumbra spans
 // the lining, rim and upper reflection, including the two back corners.
 float u=noise(p*.82)+.37*noise(p*2.3);
 float lamp=exp(-dot((p-vec2(68.7,-12.9))/vec2(2.7,3.5),(p-vec2(68.7,-12.9))/vec2(2.7,3.5)));
 return vec3(.00068,.0032,.014)+vec3(.0016,.012,.026)*lamp*(.56+.4*u);
}
uniform sampler3D fluxMap,slopeMap;
uniform sampler2D reefHeight,openHeight,liveMask;
float softTransit(vec3 xyz){
 vec2 uv=lightUV(xyz);
 vec2 a=textureLod(liveMask,uv,1.65).rg;
 vec2 b=textureLod(liveMask,uv,3.2).rg;
 float dz=16.*b.g/max(.01,b.r)-xyz.z;
 float s=mix(a.r,b.r,smoothstep(.9,5.8,dz));
 return min(.57,.64*s)*smoothstep(.04,.42,dz)*exp(-.078*max(0.,dz));
}
// Half-texel aligned projective depths from the actual reef and rock meshes.
// Separate smooth taps retain penumbrae in small branches at walking height.
float shadeAt(sampler2D heightTex,vec2 uv,float z){
 float h=dot(texture2D(heightTex,uv).rg,vec2(256.,1.))*(255./4096.);
 return smoothstep(.022,.095,h-z);
}
float shelter(sampler2D heightTex,vec2 uv,vec2 d,float z){
 if(max(abs(uv.x-.5),abs(uv.y-.5))>.499)return 0.;
 return .25*(shadeAt(heightTex,uv+vec2(-.19,-.58)*d,z)+shadeAt(heightTex,uv+vec2(.62,-.27)*d,z)
 +shadeAt(heightTex,uv+vec2(-.68,.21)*d,z)+shadeAt(heightTex,uv+vec2(.24,.62)*d,z));
}
uniform float specimen,habitat;
varying vec3 rest;
varying float phase;
float sq(float x){return x*x;}
vec3 fieldUV(vec2 p){
 return vec3(p/6.4+vec2(.003472222),tm*.1+.005208333);
}
vec2 waveSlope(vec2 p){
 vec2 a=(texture(slopeMap,fieldUV(p)).rg-.5)*.39230769;
 vec2 b=(texture(slopeMap,fieldUV(mat2(.8,.6,-.6,.8)*p*1.72+vec2(2.,1.))+.345).gr-.5)*.172;
 return a+b;
}
float irradiance(vec2 p,float layer){
 vec4 f=texture(fluxMap,fieldUV(p))*(255./68.)-1.;
 float a=mix(f.x,f.y,smoothstep(.6,1.85,layer));
 float b=mix(f.z,f.w,smoothstep(4.1,7.6,layer));
 return mix(a,b,smoothstep(1.85,4.1,layer));
}
// Roof openings are broad angular sources in tank coordinates. The analytic
// path integral keeps shafts continuous at oblique angles without a ray march.
float gate(vec2 p,vec2 v,vec2 c,vec2 rad){
 vec2 a=(p-c)/rad,u=v/rad;
 float e=max(.001,dot(u,u)),s=clamp(-dot(a,u)/e,0.,1.);
 vec2 q=a+u*s;
 return exp(-dot(q,q))*inversesqrt(1.+.35*e);
}
float canopy(vec2 p,vec2 v){
 return gate(p,v,vec2(98.4,-10.5),vec2(3.64,5.1))*1.45
       +gate(p,v,vec2(111.4,.1),vec2(5.4,3.4))*.38
       +gate(p,v,vec2(116.2,-12.6),vec2(3.2,4.4))*.73
       +gate(p,v,vec2(105.2,-11.),vec2(2.6,3.4))*.53;
}
// Radiance of the distant waterline where the illuminated surface and
// the lining meet. Use the same path on either side of the boundary.
vec3 farWaterline(vec3 end,float lengthWet,bool pel){
 vec2 uv=end.xy;
 float cloud=.72+.41*noise(uv*.42);
 if(pel){
  float sky=gate(uv,vec2(0.),vec2(100.4,-3.2),vec2(5.8,9.8));
  return vec3(.006,.067,.25)+vec3(.013,.034,.051)*cloud+vec3(.024,.25,.56)*sky*cloud;
 }
 return vec3(.014,.114,.179)+vec3(.024,.146,.217)*cloud;
}
float sideProximity(vec2 p,bool mainPool){
 // Use distance from the top perimeter of the actual basin on BOTH surfaces.
 vec2 halfExt=mainPool?vec2(17.5,13.5):vec2(8.2025,5.155);
 vec2 origin=mainPool?vec2(107.5,-4.5):vec2(52.7025,32.25);
 vec2 d=halfExt-abs(p-origin);
 return 1.-smoothstep(.053,mainPool?3.48:1.68,min(d.x,d.y));
}
vec3 rippledSurface(vec3 ray,vec3 grid,float dist,float style){
 vec2 p=P.xy;bool openSea=style>3.5;
 vec2 slope=waveSlope(p*(openSea?.38:1.));
 float scale=openSea?1.32:P.x>85.?1.:.76;
 vec3 n=normalize(vec3(-slope*scale,1.));
 bool below=ray.z>0.;
 if(below)n=-n;
 float ci=clamp(-dot(ray,n),.0001,1.);
 float eta=below?1.337:1./1.337;
 float st2=eta*eta*(1.-ci*ci),ct=sqrt(max(.0,1.-st2));
 float R=.5*(sq((ci*eta-ct)/(ci*eta+ct))+sq((ci-ct*eta)/(ci+ct*eta)));
 R=clamp(R,0.,1.);
 vec3 r=reflect(ray,n);vec3 g;
 if(below){
  vec4 interface0=texelFetch(entryMap,ivec2(gl_FragCoord.xy),0);
  if(abs(interface0.z-3.)<.5){
   // The deep gallery is covered. It has dim reflected light from the
   // floor and the narrow blue fixtures, no outdoor sky above the tank.
   float veil=.56+.21*noise(r.xy*vec2(7.,11.)+p*.21);
   float light=exp(-sq((p.x-68.1+slope.x*3.7)/2.1)-sq((p.y+13.7+slope.y*2.)/2.75));
   vec3 specular=vec3(.009,.041,.112)*(.15+.85*light);
   vec3 lid=mix(vec3(.0014,.005,.021),specular,veil)+vec3(.001,.006,.014)*clamp(r.z,0.,1.);
   vec2 rim=vec2(5.15,4.)-abs(p-vec2(68.25,-13.192));
   if(P.x>63.&&P.x<73.5&&P.y< -9.&&P.y> -17.3){
    float reflection=.26+.74*smoothstep(-.1,1.61,min(rim.x,rim.y));
    lid=mix(twilight(p),lid,.47*reflection*reflection);
   }
   return colorOut(lid);
  }
  bool mainPool=P.x>87.&&P.y<11.;
  float aperture=mainPool?canopy(p,vec2(0.)):.58+.36*noise(p*.48);
  vec2 uv=p+vec2(.45,.75)*r.xy+slope*2.75;
  float window=mainPool?gate(uv,vec2(0.),vec2(99.8,-4.8),vec2(4.7,6.8))+.61*gate(uv,vec2(0.),vec2(112.,-7.),vec2(5.1,2.6))
   :.72*noise(uv*.5)+.32;
  float shimmer=noise(r.xy*vec2(6.,15.)+p*.16);
  // Total internal reflection looks back at the water and dark gallery edges.
  float highlights=smoothstep(.88,.99,shimmer+.95*max(.0,r.y)*.18);
  vec3 mirror=mix(vec3(.001,.008,.052),vec3(.024,.142,.39),clamp(.13+.57*shimmer+.41*aperture,0.,1.));
  if(!mainPool)mirror=mix(vec3(.003,.013,.017),vec3(.163,.32,.346),shimmer*shimmer+.08);
  vec3 transmitted=vec3(.53,.88,.96)*(.24+aperture*3.15+highlights*1.3);
  g=mix(transmitted,mirror,R);
  g+=vec3(.33,.74,1.)*(.084+aperture*.86)*(highlights+pow(clamp(1.-abs(st2-1.)*6.,0.,1.),4.));
  float spark=smoothstep(.65,.98,noise(uv*vec2(1.4,3.6))+.22*shimmer);
  float travel=1.-exp(-dist*(mainPool?.04:.073));
  vec3 horizon=mainPool?vec3(.012,.099,.46):vec3(.009,.153,.20);
  vec3 glowSky=mainPool?vec3(.19,.68,1.14):vec3(.18,.72,.74);
  g+=glowSky*window*(.32+.34*shimmer+.73*spark+highlights);
  g=mix(g,horizon,travel);
  g+=glowSky*(.17+.84*aperture)*window*exp(-.057*dist);
  float immersed=max(0.,dist-interface0.x);
  if(interface0.w>.5){
   vec3 away=farWaterline(P,immersed,mainPool);
   g=mix(g,away,.76*smoothstep(mainPool?10.:4.,mainPool?29.:12.,immersed));
   if(!mainPool)g+=vec3(.125,.42,.78)*(.54+.5*window)*(.47+.62*spark)*exp(-.1*immersed);
   if(mainPool||abs(interface0.z-5.)<.2){
    float border=sideProximity(P.xy,mainPool)*smoothstep(mainPool?5.:2.,mainPool?10.:4.,immersed);
    g=mix(g,away,border*.952);
   }
  }
  return vec3(colorOut(g));
 }
 float ripple=noise(r.xy*7.+p*.05);
 float glint=pow(max(0.,dot(r,normalize(vec3(-.44,-.22,.87)))),218.);
 vec3 env=mix(vec3(.045,.088,.132),vec3(.62,.8,.9),smoothstep(.14,.97,r.z+.38*ripple));
 if(openSea){
  float shelf=smoothstep(.26,.7,noise(p*.013));
  g=mix(mix(vec3(.008,.089,.22),vec3(.008,.38,.385),shelf),env,R*.65)+glint*1.76;
 }else g=(env*(.22+R*.56)+grid*.175+glint*1.35);
 return colorOut(g);
}
vec3 mappedNormal(vec3 n,vec2 uv,float weight){
 vec3 a=dFdx(P),b=dFdy(P);vec2 u=dFdx(uv),v=dFdy(uv);
 vec3 T=cross(b,n)*u.x+cross(n,a)*v.x;
 vec3 B=cross(b,n)*u.y+cross(n,a)*v.y;
 float d=inversesqrt(max(1.e-14,max(dot(T,T),dot(B,B))));
 vec3 t=texture2D(detailMap,uv).xyz*2.-1.;
 return normalize(n*max(.35,t.z)+(T*t.x+B*t.y)*d*weight);
}
vec3 whaleSkin(vec3 n,vec2 u){
 vec3 dx=dFdx(P),dy=dFdy(P);float h=texture2D(detailMap,u).r;
 vec3 s=cross(dy,n),t=cross(n,dx);float det=dot(dx,s);
 vec3 g=(dFdx(h)*s+dFdy(h)*t)*(1./max(1.e-10,abs(det)))*sign(det);
 float w=1.-smoothstep(.009,.051,max(length(dx),length(dy)));
 return normalize(n-.0057*w*clamp(g,vec3(-14.),vec3(14.)));
}
vec3 waterPath(vec3 dry,vec3 base,vec3 ray,vec3 n,vec3 L,vec3 grid,float dist,float shine){
 ivec2 ij=ivec2(gl_FragCoord.xy);
 vec4 e=texelFetch(entryMap,ij,0),x=texelFetch(exitMap,ij,0);
 // Two-sided shell. The standard visit route stays in air. Also handle
 // starting inside a wet region for inspection in the viewport.
 bool inside=x.w>.5&&(x.x<e.x||e.w<.5);
 if(inside)e=vec4(0.,x.yzw);
 if(e.w<.5||dist<=e.x+.001)return dry;
 float end=abs(e.w-x.w)<.25?max(e.x,x.x):e.x;
 float metres=max(.0,min(dist,end)-e.x);
 if(metres<.001)return dry;
 float layer=max(.0,e.y-P.z);
 float pool=e.z;
 bool pelagic=abs(pool-2.)<.4,abyss=abs(pool-3.)<.4,small=pool>6.5;
 bool shallow=abs(pool-6.)<.4;
 float top=e.y;
 vec3 start=cameraPosition+e.x*ray;
 vec3 middle=start+ray*(metres*.5);
 float midDepth=max(.0,top-middle.z);
 vec2 tilt=pelagic||abs(pool-4.)<.4?vec2(.26,.12):vec2(-.25,.17);
 vec2 lightXY=P.xy-tilt*layer;
 vec2 begin=start.xy-tilt*(top-start.z);
 vec2 span=(ray.xy+tilt*ray.z)*metres;
 vec2 middleXY=begin+.5*span;
 float halo=pelagic?canopy(begin,span):1.;
 float source=pelagic?canopy(lightXY,vec2(0.)):small?.85:shallow?1.:.18+.85*smoothstep(.08,.94,noise(lightXY*.31+1.41));
 float caustic=abyss||small?.0:irradiance(lightXY,layer);
 float visibility=pelagic?1.:small?.21:shallow?.37:.88;
 float shade=0.;
 if(!abyss&&!small){
  if(pelagic||abs(pool-4.)<.4){
   vec2 uv=(P.xy-vec2(.26,.12)*(10.-P.z)-vec2(62.,-21.))/vec2(66.,32.);
   shade=shelter(openHeight,uv,vec2(1./2048.,1./1024.),P.z);
  }else{
   vec2 uv=(P.xy-vec2(-.25,.17)*(11.65-P.z)-vec2(16.,23.))/vec2(49.,16.);
   shade=shelter(reefHeight,uv,vec2(1./2304.,1./768.),P.z);
  }
 }
 if(!abyss&&!small&&!shallow)shade=1.-(1.-shade)*(1.-softTransit(P));
 float ripple=.52+.48*noise(middleXY*vec2(1.04,.33)+tm*.039);
 float exposure=max(0.,source)*(.82+.32*ripple);
 vec3 beam;
 vec3 sigma,scatter;
 if(pelagic){
  // Distinct attenuation vs. in-scattered light. Far walls fade before silver schools.
  sigma=vec3(.152,.091,.075);
  float lit=exp(-.216*midDepth);
  scatter=mix(vec3(.001,.018,.114),vec3(.002,.146,.57),lit);
  scatter+=vec3(.002,.195,.253)*halo*(.26+.83*lit)*ripple;
  beam=vec3(1.82,2.14,2.38)*exp(-vec3(.105,.053,.028)*layer);
 }else if(abyss){
  sigma=vec3(.39,.25,.209);
  scatter=vec3(.0009,.0071,.034);
  beam=vec3(.51,.81,1.25)*exp(-vec3(.19,.125,.09)*layer);
 }else{
  sigma=small?vec3(.38,.24,.18):vec3(.234,.143,.121);
  float upper=exp(-.32*midDepth);
  scatter=mix(vec3(.001,.033,.139),vec3(.009,.235,.53),upper);
  if(pool>3.5&&pool<4.5)scatter*=vec3(.88,1.,1.54);
  beam=vec3(2.27,2.32,2.39)*exp(-vec3(.154,.089,.067)*layer);
 }
 if(dist<=end+.19){
  float facing=max(0.,dot(-ray,n));
  float ndl=max(dot(n,normalize(vec3(-tilt,1.))),0.);
  vec3 reflected=reflect(ray,n);
  float fish=step(.5,specimen);
  float lit=pelagic?.34+exposure*1.24:small?.93:.29+1.24*exposure;
  lit*=1.-shade*.89;
  float hemi=.55+.45*n.z;
  float dapple=1.+clamp(caustic*(pelagic?.82:1.05)*(1.-.88*shade)*exp(-layer*.067),-.64,1.67);
  vec3 ambient=grid*(small?.51:pelagic?.13:.25);
  ambient+=beam*(pelagic?.081:.079)*(.64+.64*hemi);
  ambient*=1.-.35*shade;
  float wrap=(1.-abs(n.z))*.24;
  float fill=fish*((pelagic?.048:abyss?.16:.073)+.124*wrap)*(1.-.62*shade);
  if(fish>.5){
   lit*=pelagic?.735:.76;
   ambient*=pelagic?.66:.76;
   dapple=mix(1.,dapple,.56);
  }
  vec3 water=base*(ambient+beam*(fill+lit*(.105+.96*ndl+wrap)*dapple));
  if(abs(pool-1.)<.1||abs(pool-5.)<.1){
   // Strong natural skylight reaches upward-facing sand; overhangs
   // retain a cool diffuse component rather than flat ambient grey.
   float shelf=exp(-layer*.21),litPatch=smoothstep(.19,.78,exposure);
   float sunlit=(.33+.73*litPatch)*shelf*(1.-shade*.89);
   water+=base*vec3(1.58,2.13,2.94)*sunlit*(.18+.91*ndl)*dapple;
   water+=base*vec3(.022,.063,.132)*(1.-shade*.65);
   if(habitat>2.5){
    water=mix(water,water*vec3(1.79,1.84,1.96)+vec3(.064,.13,.15),smoothstep(.0,.62,n.z)*(1.-.57*shade));
   }else if(habitat>1.5){
    float chroma=dot(water,vec3(.25,.63,.12));
    water=mix(vec3(chroma),water,1.22)*vec3(1.16,1.09,1.02);
   }else if(habitat>.5){
    water*=vec3(.84,.93,1.05)*(.75+.36*litPatch);
   }
  }
  if(abyss){
   float station=gate(P.xy,vec2(0.),vec2(68.12,-13.1),vec2(3.2,2.6));
   float planetarium=step(48.6,P.x)*(1.-step(53.4,P.x))*step(-12.7,P.y)*(1.-step(-8.9,P.y));
   vec3 side=vec3(.67,.48,.42)*(.29+.71*max(.0,dot(n,normalize(vec3(-.47,.54,.74)))));
   water=base*(grid*.48+beam*(.128+.41*ndl)+station*side);
   water*=1.-planetarium*.53;
   if(fish>.5)water+=base*vec3(.375,.225,.197)*(.59+.53*station);
  }
  if(fish<.5&&small)water*=.96;
  float glint=pow(max(0.,dot(reflected,normalize(vec3(-.19,-.18,.97)))),mix(122.,13.,rough));
  float strip=pow(max(.0,reflected.z),7.);
  float f=pow(1.-facing,4.);
  water+=beam*(f*.048+glint*.104)*(1.-.72*rough);
  if(fish>.5){
   float bright=specimen>2.5&&specimen<4.5?.62:specimen>8.5?.432:.285;
   float s=.52+.48*noise(P.xy*.45+P.z);
   float screen=1.-smoothstep(.008,.045,shine);
   float spot=pow(max(.0,dot(reflected,normalize(vec3(.19,.04,.98)))),26.);
   water+=beam*(bright*(.055*f+.19*strip*s+.22*spot)+.012*f)*(1.+.32*screen)*dapple*(abyss?.28:1.);
  }
  if(habitat>1.5&&habitat<2.5)water+=base*beam*(.042+.125*(1.-facing))*hemi*(1.-.48*shade);
  if(pelagic&&fish>.5){
   float flank=smoothstep(-.26,.69,-n.z);
   vec3 upwell=vec3(.79,.94,1.03)*(.42+flank*.58);
   float chalk=specimen==1.||specimen==2.?.69:specimen>=12.?.27:.42;
   water+=upwell*base*(.154+.38*flank)*chalk;
   water+=vec3(.32,.6,.84)*(.14*strip+.042*f)*(.35+.67*lit);
   // Local soft shoulder preserves scales and gill plates in strong shafts.
   float peak=max(water.r,max(water.g,water.b));
   water/=1.+.59*max(peak-.44,0.);
   if(specimen<2.5)water*=1.08;
   if(specimen==1.){
    float roll=smoothstep(-.84,.46,n.z);
    float bounce=noise(P.xy*.51+P.z*.4);
    float lowlight=.68+.23*bounce+.13*clamp(exposure,0.,1.);
    water*=mix(vec3(.52,.59,.68)*lowlight,vec3(.98,1.,1.07),roll);
    water+=vec3(.018,.041,.046)*strip*exp(-.21*layer);
   }
   // A backlit fusilier is dark below its lateral line. Only the upward
   // facing back, bright caudal lobes and grazing glints stay conspicuous.
   if(specimen==12.||specimen==15.){
    float tail=1.-smoothstep(-.41,-.284,rest.x);
    float spine=smoothstep(-.26,.84,n.z);
    float flankLight=.17+.80*spine+.19*strip+.115*f;
    water*=mix(vec3(.61,.89,1.07)*flankLight,vec3(1.12,1.052,.81),tail);
    water+=vec3(.003,.021,.086)*(.24+.76*spine);
   }
  }
  if(!pelagic&&fish>.5){
   float pk=max(water.r,max(water.g,water.b));
   water/=1.+.45*max(pk-.49,0.);
   if(abyss)water+=base*vec3(.123,.079,.071);
  }
  water+=base*glow;
  dry=water;
 }
 vec3 trans=exp(-sigma*metres);
 vec3 color=dry*trans+scatter*(1.-trans);
 // Strong geometric contrast on remote structural panels falls below the
 // blur of a long water path. Keep the daylight from the opposite galleries.
 if(abyss&&start.x>63.&&start.x<73.5&&start.y> -17.3&&start.y< -9.0){
   vec3 last=start+ray*metres;
   vec2 lampFoot=last.xy-vec2(.15,.09)*(top-last.z);
   float lamp=gate(lampFoot,vec2(0.),vec2(68.1,-12.32),vec2(2.18,3.74));
   float spread=gate(begin,span,vec2(68.35,-12.82),vec2(1.4,3.1));
   if(specimen<.5){
    float lining=smoothstep(1.86,3.86,last.z)*smoothstep(end-.38,end-.03,dist);
    vec2 border=vec2(5.15,4.)-abs(last.xy-vec2(68.25,-13.192));
    float rim=1.-smoothstep(.04,1.17,min(border.x,border.y));
    float coving=max(lining,rim*smoothstep(1.75,3.85,last.z)*.945);
    float lid=smoothstep(2.91,3.82,last.z);
    color=mix(color,twilight(last.xy),max(coving,lid*.82));
    color*=mix(.776,1.39,lamp)*(1.-lid*.12);
    // A soft footprint on grit, from the sawshark's current transform.
    float h=benthic.z-P.z;
    if(h>.018&&h<.78&&P.z<.62){
     vec2 axis=vec2(cos(benthic.w),sin(benthic.w));
     vec2 off=P.xy-benthic.xy-vec2(.16,.115)*h;
     vec2 uv=vec2(dot(off,axis),dot(off,vec2(-axis.y,axis.x)));
     vec2 core=uv/(vec2(.413,.086)+h*vec2(.15,.185));
     vec2 outer=uv/(vec2(.438,.139)+h*.41);
     float penumbra=.51*exp(-dot(core,core))+.32*exp(-dot(outer,outer));
     color*=1.-penumbra*(1.-smoothstep(.29,.78,h))*smoothstep(.018,.12,h);
    }
   }else{
    float key=max(0.,dot(n,normalize(vec3(-.31,.41,.87))));
    color*=vec3(.87,.97,.99)*(.76+.21*key+.38*lamp*key);
   }
   color+=vec3(.00032,.011,.022)*spread*(1.-exp(-.34*metres))*(.25+.75*exp(-.45*midDepth));
 }
 if(!small&&!abyss&&!shallow&&habitat<.5&&specimen<.5){
   float through=step(end-.305,dist);
   float farSide=through*smoothstep(pelagic?12.:3.4,pelagic?23.5:8.9,metres);
   float side=1.-smoothstep(.1,.72,abs(n.z));
   color=mix(color,scatter*(.75+.24*exp(-.12*midDepth))+.06*min(dry,vec3(.45))*trans,farSide*(.48+.46*side));
 }
 if(pelagic){
  // Forward-scattered daylight. Integrate the submerged path, so changes
  // of observer do not move the light sources around the animal.
  float sky=gate(begin,span,vec2(100.3,-5.4),vec2(3.8,6.3));
  float broad=gate(begin,span,vec2(108.2,-7.3),vec2(8.5,8.1));
  float upper=exp(-.29*midDepth);
  float grain=.78+.28*noise(middleXY*.46+waveSlope(middleXY)*.32);
  color+=(vec3(.027,.315,.7)*broad+vec3(.26,.83,1.28)*sky)*grain*upper*(1.-exp(-.148*metres));
  float shaft=halo*halo*(.65+.6*ripple);
  shaft*=.72+.53*noise(vec2(middleXY.x*.59+middleXY.y*.22+tm*.038,middleXY.y*.28));
  color+=vec3(.009,.195,.245)*shaft*(1.-exp(-.133*metres))*exp(-.12*midDepth);
  // Sunlight refracted from a strip of skylights: in-scattering only on the
  // segment of water between viewer and the first opaque surface.
  vec2 skew=vec2(-.151,.224);
  vec2 startProj=start.xy-skew*max(0.,top-start.z);
  vec2 rayProj=(ray.xy+skew*ray.z)*metres;
  float sourceA=gate(startProj,rayProj,vec2(103.2,-7.7),vec2(3.82,2.22));
  float sourceB=gate(startProj,rayProj,vec2(108.7,-10.6),vec2(1.68,3.66));
  float sourceC=gate(startProj,rayProj,vec2(114.,-5.82),vec2(3.52,3.88));
  float path=1.-exp(-.147*metres);
  float fogBeam=1.53*sourceA+1.06*sourceB+.54*sourceC;
  vec2 foot=startProj+.52*rayProj;
  float sunlit=gate(startProj,rayProj,vec2(102.6,-7.2),vec2(2.36,1.68))+.73*gate(startProj,rayProj,vec2(107.2,-10.1),vec2(.84,2.23));
  float ribbons=.35+.95*noise(foot*vec2(.6,.84)+.16*waveSlope(foot));
  float sheen=1.-smoothstep(12.5,27.,metres);
  float longScatter=(.24+.76*exp(-.112*midDepth));
  float wave=sin(foot.x*.97+foot.y*.64+tm*.17)+.32*noise(foot*1.7);
  color+=vec3(.022,1.03,1.21)*sunlit*path*longScatter*ribbons*(.86+.14*wave);
  color+=vec3(.002,.19,.39)*ribbons*path*.59*exp(-.24*midDepth);
  if(specimen==12.||specimen==15.)color*=1.-vec3(.32,.415,.29)*sheen*.79;
  float bars=.62+.23*noise(startProj*.92+rayProj*.48+tm*.033)+.37*noise(startProj*.39+rayProj*.113+tm*.041);
  // The light shaft terminates at an opaque animal, never bleaching out
  // its underside when the ray ends close to the control plane.
  float behind=specimen>.5?mix(.09,.83,smoothstep(3.,16.,metres)):1.;
  float shield=specimen>.5?smoothstep(1.,19.,metres):1.;
  color=mix(dry*trans+scatter*(1.-trans)*.72,color,.22+.78*shield);
  vec3 integrated=vec3(.002,1.73,2.13)*fogBeam*bars*path*exp(-.177*midDepth);
  // Under direct shafts light scatters along the visible path. The animal
  // itself terminates the ray and shelters the water just below its body.
  if(specimen==1.||specimen==2.){
    float skyView=smoothstep(-.81,.24,n.z);
    float spanWet=smoothstep(3.,27.,metres);
    vec3 indirect=vec3(.007,.081,.21)*(1.-trans);
    vec3 bodyRadiance=dry*trans+indirect+integrated*(.065+.29*spanWet);
    color=mix(bodyRadiance,color,.13+.19*skyView+.33*spanWet);
  }else color+=integrated*behind;
  color*=vec3(.775,1.06,1.083);
 }else if(!abyss&&!small){
  float upper=exp(-.74*midDepth);
  float net=gate(begin,span,vec2(35.8,29.4),vec2(3.8,3.9))+.7*gate(begin,span,vec2(52.7,29.8),vec2(5.8,3.9));
  color+=(vec3(.002,.081,.14)*visibility*exposure*exp(-.38*layer)+vec3(.05,.58,.73)*upper*(.33+.84*net))*(1.-trans.g);
 }
 if(!small&&!abyss&&!shallow&&specimen<.5&&habitat<.5){
  vec3 edge=start+metres*ray;
  float fade=1.-smoothstep(.07,pelagic?2.86:1.18,top-edge.z);
  fade*=smoothstep(pelagic?10.:4.,pelagic?25.:9.,metres);
  if(pelagic||abs(pool-5.)<.2){
   float border=sideProximity(edge.xy,pelagic);
   float depthFall=1.-smoothstep(.14,pelagic?4.2:1.56,top-edge.z);
   fade=max(fade,border*depthFall*smoothstep(pelagic?5.:2.,pelagic?10.:4.,metres));
  }
  color=mix(color,farWaterline(edge,metres,pelagic),fade*.961);
 }
 return color;
}
`
