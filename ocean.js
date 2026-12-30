import {surface,finish}from './finish.js'
import {swim,cruising}from'./body.js'
import {scales}from './scales.js'
import {sunProjection}from './sun.js'
import {wetLight}from'./wetlight.js'
import * as T from './lib/three.module.js'
import {kind,V}from'./format.js'
const vert=`
${sunProjection}
#ifdef STOCK
attribute float beat;
attribute vec2 drive;
#endif
#ifdef TINT
attribute vec4 pigment;
varying vec4 tint;
#endif
#ifdef ROSTRUM
attribute vec3 restingJaw,restingNormal;
uniform float cruise;
#endif
uniform float identity;
varying vec3 P,N;varying vec2 st;
uniform float tm;uniform vec4 bend;
varying vec3 rest;varying float phase;
uniform float specimen,habitat;
#ifdef JOINTS
attribute vec4 joint,influence;
uniform mat4 palette[JOINTS];
#endif
void main(){
 vec3 p=position,n0=normal;
 #ifdef ROSTRUM
 p=mix(p,restingJaw,cruise);n0=normalize(mix(n0,restingNormal,cruise));
 #endif
 #ifdef JOINTS
 mat4 skin=palette[int(joint.x)]*influence.x+palette[int(joint.y)]*influence.y+palette[int(joint.z)]*influence.z+palette[int(joint.w)]*influence.w;
 p=(skin*vec4(p,1.)).xyz;n0=mat3(skin)*n0;
 #endif
 mat4 M=modelMatrix;
 #ifdef USE_INSTANCING
 M=M*instanceMatrix;
 #endif
 rest=position;
 #ifdef TINT
 tint=pigment;
 #endif
 #ifdef STOCK
 phase=beat;
 #elif defined(USE_INSTANCING)
 phase=fract(float(gl_InstanceID+1)*.618033989);
 #else
 phase=identity;
 #endif
 #if BENTHOS == 2
 float squeeze=sin(150.796447*tm/(67.+floor(phase*3.))+phase);
 p.xy*=1.-squeeze*.135*clamp(.8-p.z*2.2,.25,1.);
 p.x+=squeeze*.083*pow(clamp(-p.z*2.4,0.,1.),1.5);
 p.z+=squeeze*.12*clamp(p.z,0.,.37);
 #elif BENTHOS == 3
 float sway=sin(150.796447*tm/(127.+floor(phase*5.))+phase);
 p.xy+=vec2(.017,.008)*pow(abs(p.z/.21),2.)*sway;
 #elif BENTHOS == 4
 float sweep=sin(150.796447*tm/(82.+floor(phase*3.))+phase);
 p.yz+=vec2(.0095,.0072)*pow(clamp((p.x-.026)/.054,0.,1.),2.)*sweep;
 #endif
${swim}
 P=(M*vec4(p,1.)).xyz;
 #if BENTHOS == 2
 float drift=tm*.62831853+phase;
 P+=vec3(.012*cos(drift),.004*sin(drift),.017*sin(drift));
 #endif
 #ifdef EEL
 // Curve all visible body parts in common tank space, including the eyes.
 float reach=clamp((P.z-5.129)/.28,0.,1.2),flow=tm*1.16+P.x*5.7+P.y*7.63;
 P.xy+=reach*reach*vec2(.016*sin(flow)+.003*cos(.73*tm+flow),.008*cos(.68*flow+P.y));
 #endif
 #ifdef TENTACLE
 float high=clamp((p.z-.009)*8.35,0.,1.);
 P.xy+=vec2(.008*sin(tm*1.97+P.x*14.+P.z*9.),.006*cos(tm*1.21+P.y*21.))*high*high;
 #endif
 mat3 A=mat3(M);
 N=normalize(A*(n0/max(vec3(dot(A[0],A[0]),dot(A[1],A[1]),dot(A[2],A[2])),vec3(.00000000001))));
 st=uv;
 #ifdef SUN_CAST
 gl_Position=vec4(lightUV(P)*2.-1.,1.-P.z*.125,1.);
 #else
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 #endif
}`
const frag=`
${sunProjection}
#ifdef TINT
varying vec4 tint;
#endif
precision highp sampler3D;
varying vec3 P,N;varying vec2 st;
uniform vec3 dye;uniform float rough,met,glow,tm,style,cabLevel,guests,storm;
uniform sampler2D sun;
uniform mat4 sunMatrix;
uniform sampler2D image;uniform sampler3D lum;

float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
vec3 colorOut(vec3 c){return pow(max(vec3(0.),1.-exp(-max(c,vec3(0.)))),vec3(.48));}
${wetLight}
${finish}
${scales}
void main(){
 vec3 d=P-cameraPosition;float dist=length(d);vec3 ray=d/max(.001,dist);
 vec3 n=normalize(N);if(dot(ray,n)>0.)n=-n;
 float facing=max(0.,dot(n,-ray));float fres=pow(1.-facing,4.);
 vec3 refl=reflect(ray,n);
 vec3 grid=texture(lum,(P+n*.16+vec3(48.5,50.5,1.5))/vec3(200.,112.,21.)).rgb;
 grid=grid*grid*4.;
 vec3 L=normalize(vec3(-.45,-.2,.87));
 float outside=max(smoothstep(12.,13.5,P.z)*(1.-smoothstep(65.,78.,P.x)),1.-smoothstep(-19.,-11.,P.x));
 if(style>1.5){
  if(style>2.5){
   float a=ray.z>0.||style>3.5?1.:.175+.65*fres;
   gl_FragColor=vec4(rippledSurface(ray,grid,dist,style),a);return;
  }
  float a=.016+fres*.31;
  vec3 g=vec3(.067,.12,.16)+grid*.046;
  float strip=pow(max(0.,refl.z),34.);
  g+=strip*vec3(.26,.36,.45)+vec3(.4,.47,.54)*smoothstep(.978,1.,noise(refl.xy*8.2+P.z*.013));
  gl_FragColor=vec4(colorOut(g),a);return;
 }
 vec3 base=dye;
 #ifdef TINT
 base=tint.rgb;
 #if BENTHOS == 0
 base=shoalSkin(base,n,ray);
 #endif
 #if BENTHOS == 2
 float glancing=pow(1.-facing,1.85);
 vec3 rim=vec3(.37,.82,1.23)*glancing;
 vec3 b=base*vec3(1.05,1.68,1.93)+rim+vec3(.042,.047,.14)*smoothstep(.02,.22,rest.z);
 gl_FragColor=vec4(colorOut(b),clamp(tint.a+glancing*.47,.09,.94));return;
 #endif
 if(specimen==10.||specimen==11.){
  // Mackerel countershading and fine, interrupted dorsal stripes.
  float dorsal=smoothstep(-.045,.126,rest.z);
  if((tint.a>78.5&&tint.a<80.5)||(tint.a>161.5&&tint.a<163.5)){
   float pin=smoothstep(.68,.9,cos(210.*(rest.z+.064*rest.x*rest.x)+.32*sin(19.*rest.x)));
   float side=smoothstep(-.09,-.026,rest.z)*(1.-smoothstep(.005,.052,rest.z));
   base=mix(base,vec3(.81,.87,.87),side*.62);
   base*=mix(vec3(1.46,1.42,1.38),vec3(1.25,1.46,1.18),dorsal)*(1.-pin*.28*dorsal);
  }
 }
 #endif
 #ifdef ALBEDO
 vec2 texUV=st;
 #ifdef BOXPROJ
 vec3 k=abs(n);texUV=(k.z>max(k.x,k.y)?P.xy:(k.x>k.y?P.yz:P.xz))*.68;
 #endif
 vec4 smp=texture2D(image,texUV);if(smp.a<.41)discard;base=smp.rgb;
 #endif
 float sizePX=max(length(dFdx(P)),length(dFdy(P)));
 if(specimen>.5){
  if(specimen<1.5){
    n=whaleSkin(n,st);
    float roughMap=texture2D(detailMap,st).r;
    // Filter the highest contrast pigment against a local, wider footprint.
    // Leave the fine dermal relief on the normal rather than baking it white.
    vec3 under=texture2D(image,st,2.2).rgb;
    float ivory=smoothstep(.19,.6,dot(base,vec3(.24,.64,.12)));
    float marbling=noise(rest.xy*3.15+rest.z*2.6);
    base=mix(base,under,.11+.21*ivory)*(.89+.16*marbling)*(1.-.22*ivory);
    float detail=noise(rest.xy*250.+rest.z*74.);
    base*=vec3(1.49,1.21,1.06)*(.91+.24*roughMap+.164*(detail-.5)*(1.-smoothstep(.002,.012,sizePX)));
  }else if(specimen<7.5||(specimen>11.5&&specimen<17.5)){
    n=mappedNormal(n,st,specimen==2.?.42:.67);
    vec3 orm=texture2D(ormMap,st).rgb;
    base*=.72+.28*orm.r;
    if(specimen==2.){
     float value=dot(base,vec3(.27,.59,.14));
     base=mix(base,vec3(value),.85)*vec3(1.33,1.23,1.19);
    }
    if(specimen==3.)base*=vec3(.78,.83,.86);
    if(specimen>=12.){
      float side=smoothstep(.11,.74,abs(n.z));
      float pearl=clamp(1.-abs(dot(n,-ray)),0.,1.);
      float iris=pow(1.-max(0.,dot(-ray,n)),2.);
      float fin=1.-smoothstep(-.442,-.31,rest.x);
      float blue=step(.05,base.b-base.r);
      base*=mix(vec3(.81,.86,.88),vec3(.405,.49,.58),side);
      if(specimen==12.||specimen==15.){
       base=mix(base,base*vec3(.19,.55,.96),blue*.88*(1.-fin));
       base*=mix(vec3(.77,.87,1.),vec3(1.43,1.26,.92),fin);
      }
      float edge=sin(189.*rest.z+2.7*rest.x+phase*1.72);
      float sheen=(.029+.04*iris)*(1.-fin)*blue;
      base+=vec3(.08,.48,.92)*sheen*(.64+.36*edge*(1.-smoothstep(.009,.035,sizePX)));
    }
    if(specimen==4.){
     float gold=smoothstep(-.11,.122,rest.z+.046)*smoothstep(.015,.19,base.r-base.b);
     base*=mix(vec3(1.23,1.15,1.),vec3(1.17,.73,.11),gold);
    }
    if(specimen==5.)base*=vec3(1.36,1.19,1.);
    if(specimen==6.){
     float d=length(rest.xz-vec2(.345,.05));
     base=mix(base,vec3(.53,.365,.108),1.-smoothstep(.031,.038,d));
     base=mix(base,vec3(.002,.004,.009),1.-smoothstep(.024,.028,d));
     base+=vec3(.7,.82,.95)*(1.-smoothstep(.002,.006,length(rest.xz-vec2(.354,.062))));
    }
    if(specimen==7.)base*=vec3(.95,.91,.84);
  }
  if(specimen==18.)base*=vec3(.77,.84,.78);
  base*=.885+.18*phase;
 }else if(habitat>.5){
   vec2 uv=P.xy+P.z*vec2(.37,.73);
   float mottle=noise(uv*11.36)+.54*noise(uv*42.2);
   float fine=1.-smoothstep(.005,.028,sizePX);
   float micro=noise(vec2(uv.x*177.,uv.y*182.));
   if(habitat<1.5){
    base=base*mix(vec3(.61,.66,.57),vec3(1.33,1.19,1.06),noise(uv*1.5))*(.78+.39*mottle+.28*(micro-.5)*fine);
   }else if(habitat<2.5){
    vec3 c=mix(vec3(.78,.65,.62),vec3(1.46,1.22,1.11),phase);
    c=mix(c,vec3(1.46,.82,1.08),smoothstep(.69,.99,noise(floor(P.xy*1.56)*.25)));
    float polyp=pow(clamp(micro,0.,1.),3.);
    base*=c*vec3(1.29,.92,.84)*(.79+.3*mottle+fine*(polyp-.23)*.66);
    base+=vec3(.034,.019,.013)*max(0.,n.z);
   }else{
    base*=vec3(1.6,1.56,1.46)*(.89+.14*mottle+.27*(micro-.5)*fine);
   }
 }
 float direct=outside*(1.-.84*storm);
 if(outside>.01){
  vec3 sunUV=(sunMatrix*vec4(P+n*.026,1.)).xyz*.5+.5;
  float edge=max(abs(sunUV.x-.5),abs(sunUV.y-.5));
  if(edge<.5){
   float shadow=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
     shadow+=step(sunUV.z-.00036,texture2D(sun,sunUV.xy+vec2(float(i),float(j))*.00055).x);
   direct*=mix(.045+.955*shadow/9.,1.,smoothstep(.445,.5,edge));
  }
 }
 float ndl=max(0.,dot(n,L));float hemi=.64+.36*n.z;
 vec3 rgb=base*(vec3(.16,.235,.33)*hemi+grid*(.88+.32*hemi)+vec3(.52,.68,.92)*outside*hemi+vec3(1.32,1.23,1.025)*direct*(.32+ndl));
 float spec=pow(max(0.,dot(L,refl)),mix(98.,6.,rough));
 rgb+=((.02+fres*.46)*(.38+met)+spec*.46)*(1.-rough*.76)*(grid+vec3(.17,.27,.33)+outside*.54);
 rgb+=base*glow;
 if(glow>2.&&P.x>79.21&&P.x<79.23&&abs(P.y+35.403)<.065){
  vec2 q=vec2(P.y+35.403,mod(P.z,12.96)-2.831);
  bool four=cabLevel>.5;
  bool on=q.x>.04||(four&&((abs(q.y)<.013)||(q.y>.018&&q.x<-.038)));
  rgb=on?vec3(2.,1.11,.37):vec3(.014,.011,.009);
 }
 if(specimen<.5)rgb=roomFinish(rgb,base,n,ray,refl,sizePX,dist);
 if(guests>.5 && abs(P.x-127.)<1.35 && abs(P.y+2.6)<1.95 && P.z<1.14){
    vec2 g=P.xy-vec2(127.,-2.6);
    float occl=0.;
    if(P.z<.145){
     vec2 off=vec2(g.x-.018,abs(g.y)-.74);
     occl=.46*exp(-sq(off.x*2.55)-sq(off.y*2.58))
        +.43*exp(-sq((g.x+.146)*4.3)-sq((abs(g.y)-.49)*6.1));
    }else if(P.z<.56){
     occl=.65*exp(-sq((g.x+.09)*3.55)-sq((abs(g.y)-.807)*3.86));
    }else if(length(g)<.58 && P.z<.84){
     occl=.27*exp(-sq((g.x+.214)*8.4)-sq((g.y+.459)*9.45))+.10*exp(-sq((g.y-.42)*5.));
    }
    vec2 uv=vec2(P.y+.13*P.x,P.z+.36*P.x);
    float spill=clamp(irradiance(uv*2.415,1.13),-.44,1.06);
    rgb=rgb*(1.-min(.84,occl))+base*vec3(.012,.074,.108)*(.82+.54*spill)*max(0.,dot(n,vec3(-.86,0.,.51)));
 }
 rgb=waterPath(rgb,base,ray,n,L,grid,dist,sizePX);
 #if defined(TINT) && BENTHOS == 0
 if(flankID==166.)rgb=lantern(rgb,n,ray,dist);
 #endif
 rgb=mix(rgb,mix(vec3(.33,.60,.78),vec3(.47,.57,.64),storm),smoothstep(40.,125.,dist)*outside);
 if(storm*outside>.001){
  float wet=storm*outside*smoothstep(.77,.97,n.z)*smoothstep(.22,.79,rough);
  rgb*=1.-.25*wet;
  rgb+=vec3(.32,.46,.51)*wet*(.018+.23*pow(1.-clamp(dot(n,-ray),0.,1.),4.));
  rgb=mix(rgb,vec3(.38,.49,.57),.52*storm*outside*smoothstep(13.,84.,dist));
 }
 float grain=(hash(gl_FragCoord.xy)-.5)*.006;
 gl_FragColor=vec4(colorOut(rgb)+grain,1.);
}`
export function ocean(grid,images,wet,field){
 let data=new Uint8Array(200*112*21*4)
 for(let i=0,j=0;i<grid.length;i+=3){data[j++]=grid[i];data[j++]=grid[i+1];data[j++]=grid[i+2];data[j++]=255}
 let tex=new T.Data3DTexture(data,200,112,21);tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 const shared={storm:{value:0},guests:{value:0},benthic:{value:new T.Vector4()},cabLevel:{value:0},cruise:{value:1},sun:{value:null},sunMatrix:{value:new T.Matrix4()},...wet.uniforms,reefHeight:{value:field.reef},openHeight:{value:field.open},fluxMap:{value:field.flux},slopeMap:{value:field.slope},lum:{value:tex},tm:{value:0}}
 function material([name,c,r,m,g,img,box],bend,rig,live=false,who='',maps=null){
  const type=maps?.index||(/^Tripo_bio_humphead/.test(who)?18:img==='tex014.webp'?1:img==='tex017.webp'?2:live?9:0)
  const detail=type===1?'whale04.webp':type===2?'manta06.webp':maps?.detail
  const orm=type===2?'manta04.webp':maps?.orm
  const habitat=type!==0?0:/Acropora|Growing tip|^model\.004|^default\.00[234]|V2 Branch/i.test(name)?2:/Submerged tuff|Reef limestone|underlay|limestone reef/i.test(name)?1:/Reef grit|coral sand|case grit/i.test(name)?3:0
  let style=kind(name);if(/open sea/i.test(name))style=4
  if(who.startsWith('Etelis coruscans')||who==='Aetobatus ocellatus')g=0
  if(/Indigo liner/i.test(name))c=[.006,.025,.049]
  if(/PMMA|glazing/i.test(name))r=.046
  let translucent=style===2||style===3||maps?.fx===2
  const defines={BENTHOS:maps?.fx||0};if(/^Heteroconger hassi|^Eel (?:iris|pupil|ocellus)/.test(who))defines.EEL=1;if(/^Heteractis crispa/.test(who))defines.TENTACLE=1;if(maps)defines.STOCK=1;if(maps?.colors)defines.TINT=1;if(rig)defines.JOINTS=rig.n;if(rig?.n===12)defines.ROSTRUM=1;if(img){defines.ALBEDO=1;if(box)defines.BOXPROJ=1}
  return new T.ShaderMaterial({defines,uniforms:{...shared,finishID:{value:live?0:surface(name)},identity:{value:Array.from(who).reduce((h,c)=>(h*31+c.charCodeAt(0))%16777213,23)/16777213},flankID:{value:maps?.mi||0},specimen:{value:type},habitat:{value:habitat},detailMap:{value:images[detail]||null},ormMap:{value:images[orm]||null},palette:{value:rig?.pose||null},style:{value:style},image:{value:images[img]||null},bend:{value:bend||new T.Vector4(0,0,0,0)},dye:{value:new V(...c)},rough:{value:r},met:{value:m},glow:{value:live&&g<=1.?0:Math.min(g,6)}},vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,transparent:translucent,forceSinglePass:true,depthWrite:!translucent})
 }
 function update(p,tm,tanks,lift){
  shared.cabLevel.value=lift.h/12.96;
  shared.tm.value=tm;shared.cruise.value=cruising(tm)
  for(let t of tanks)t.dist=t.rect.distanceToPoint(p)
  tanks.sort((a,b)=>a.dist-b.dist)
 }
 return {update,material,lighting:shared,wet}
}
// The dome is also a light path. Rays missing distant geometry still pass
// through both PMMA faces and the same measured submerged interval.
export function sky(wet,storm){
 const mesh=new T.Mesh(new T.SphereGeometry(215,32,16),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{storm,entryMap:wet.uniforms.entryMap,exitMap:wet.uniforms.exitMap},
  vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
  fragmentShader:`varying vec3 dir;uniform float storm;uniform sampler2D entryMap,exitMap;
  void main(){
   vec3 d=normalize(dir);float h=max(d.z,0.);
   vec3 sky=mix(vec3(.87,.947,.985),vec3(.20,.58,.84),pow(h,.52))+pow(max(0.,dot(d,normalize(vec3(-.48,-.29,.86)))),18.)*.26;
   sky=mix(sky,mix(vec3(.79,.852,.86),vec3(.40,.51,.58),sqrt(h)),storm);
   ivec2 px=ivec2(gl_FragCoord.xy);
   vec4 front=texelFetch(entryMap,px,0);
   if(front.w>.5){
    vec4 back=texelFetch(exitMap,px,0);
    if(back.w==front.w&&back.x>front.x){
     float m=back.x-front.x;
     bool mainSea=abs(front.z-2.)<.45;
     float z=max(0.,front.y-cameraPosition.z-.5*(front.x+back.x)*d.z);
     vec3 fog=mainSea?mix(vec3(.057,.206,.396),vec3(.122,.592,.79),exp(-.24*z)):vec3(.067,.243,.302);
     vec3 absorb=mainSea?vec3(.152,.091,.075):vec3(.25,.165,.138);
     sky=mix(fog,sky,exp(-1.65*absorb*m));
    }
   }
   gl_FragColor=vec4(sky,1.);
  }`
 }))
 mesh.frustumCulled=false;mesh.renderOrder=-100;return mesh
}
