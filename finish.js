// Metre-scale textures for dry building surfaces. Coordinates stay fixed to
// the building. Only the brushed handrail and elevator use local motion.
export function surface(name){
 if(/Satin stainless|Black nickel|alumini|BrushedAlum|Anodised champagne|\bsteel\b/i.test(name))return 4
 if(/Cinema moquette|Cobalt worsted|tufted aisle|rubber base|ribbed rubber/i.test(name))return 5
 if(/Local oak|Fumed timber|HoneyOak|Ash\.00|teak/i.test(name))return 3
 if(/basalt|terrazzo|Pitted andesite|porcelain$|limestonecoping|promenade limestone/i.test(name))return /andesite|coping/i.test(name)?6:2
 if(/Acoustic|Black gallery plaster|Abyss blue lining|Coralline aggregate|Warm ceiling plaster|Panel\.003|^Sand limestone|Interpretation navy/i.test(name))return 1
 return 0
}
export const finish=`
uniform float finishID;
float softJoint(vec2 uv,float width,float px){
 vec2 edge=.5-abs(fract(uv)-.5);
 float l=min(edge.x,edge.y);
 return (1.-smoothstep(-px,px,l-width))*min(1.,(width+.001)/px);
}
vec3 roomFinish(vec3 col,vec3 base,vec3 n,vec3 ray,vec3 reflected,float sizePX,float dist){
 if(finishID<.5)return col;
 // Filter details at a grazing angle so that grout and grain don't crawl.
 vec3 an=abs(n);bool plane=an.z>max(an.x,an.y);
 vec2 p=plane?P.xy:an.y>an.x?P.xz:P.yz;
 float px=clamp(.62*sizePX,.0001,.12);
 float micro=1.-smoothstep(.002,.013,px);
 float medium=1.-smoothstep(.009,.042,px);
 float cloud=noise(1.7*p+.43);
 float tooth=micro*(noise(237.*p)-.5);
 float grit=medium*(noise(p*67.47)-.5);
 float graze=pow(1.-clamp(-dot(n,ray),0.,1.),3.);
 float viewLight=clamp(.24+reflected.z*.76,0.,1.);
 float dry=step(0.,P.z); // avoid screen-space effects on underwater skins
 float gallery=exp(-sq((P.x-106.)/14.)-sq((P.y+22.4)/4.2)-sq(P.z/2.2));
 float portal=exp(-sq((P.x-89.54)/5.17)-sq((P.y+5.56)/4.21)-sq((P.z-.56)/2.16));
 float cafe=exp(-sq((P.x-126.72)/2.8)-sq((P.y+6.5)/10.)-sq((P.z-.58)/1.82));
 float daylight=exp(-sq((P.x-8.92)/5.84)-sq((P.y-10.3)/7.7)-sq((P.z-11.16)/4.1));
 float pane=smoothstep(-.4,1.,.2+reflected.z+reflected.y*.47);
 float reach=(gallery+portal+cafe)*(.85+.21*noise(p*vec2(.71,2.1)+vec2(tm*.042,.15)));
 if(finishID==1.){
  // Mantle plaster, mineral flecks and warm dust close to the finished base.
  col*=.931+.118*cloud+.127*tooth+.108*grit;
  if(P.z>0.&&P.z<.36)col*=.63+.37*smoothstep(.012,.31,P.z);
  if(P.y< -2.98&&P.y> -3.32&&P.x>79.&&P.x<90.&&P.z<4.){
   float xx=abs(P.x-84.49);
   float dd=length(max(vec2(0.),vec2(xx,abs(P.z-1.65))-vec2(2.07,.391)));
   float panel=step(-3.025,P.y);
   col*=1.-.63*exp(-7.8*dd)*panel;
   col+=vec3(.003,.045,.061)*exp(-sq((P.z-1.266)/.081)-pow(xx*.558,6.))*panel;
   float s=mod(P.x-80.22+1.42,2.84)-1.42;
   col+=vec3(.056,.048,.029)*exp(-sq(s/.34)-sq((P.z-.21)/.118))*panel;
   float a=exp(-sq(xx/1.3)-sq((P.z-2.28)/1.3));
   col+=vec3(.025,.027,.024)*a;
  }
 }else if(finishID==2.||finishID==6.){
  vec2 grout=(p+vec2(.124,.63))/vec2(1.017,.818);
  float seam=finishID==6.?0.:softJoint(grout,.00191,px);
  float vein=sin(19.1*p.x+22.3*p.y+33.*cloud);
  float chips=smoothstep(.723,.95,noise(p*129.7))*micro;
  col*=.882+.134*cloud+.045*vein*medium+.112*grit+.218*tooth+.37*chips;
  if(finishID==2.)col*=.942+.116*hash(floor(grout));
  col+=vec3(.025,.034,.043)*graze*(.45+.43*cloud);
  col*=1.-.54*seam;
  if(plane){
   col+=vec3(.011,.088,.152)*reach*(.112+1.22*graze+.35*pane)*(.88+.26*grit);
   col+=vec3(.062,.067,.084)*daylight*(.49+graze);
   if(P.z<.13&&P.x>79.&&P.x<90.&&P.y< -3.){
    vec2 l=vec2(mod(P.x-80.22+1.42,2.84)-1.42,P.y+3.17);
    col+=vec3(.089,.071,.048)*exp(-dot(l,l*vec2(3.1,2.28)));
    col*=.55+.45*smoothstep(.03,.28,-3.-P.y);
   }
  }
 }else if(finishID==3.){
  // Modulated long, nested pores and end grain. Vertical cut for booth and car.
  vec2 a=plane?p.yx:p;
  if(!plane&&P.x>75.6&&P.x<78.8&&abs(P.y+36.4)<1.6)a.y-=12.96*cabLevel;
  float cut=a.x+.018*noise(vec2(a.x*3.5,a.y*.82))+.004*noise(vec2(a.x*11.,a.y*2.3));
  float v=sin(cut*231.5+3.1*noise(a*vec2(19.,2.3)));
  float pores=noise(vec2(cut*226.,a.y*4.));
  float veneer=hash(vec2(floor(cut/.24),2.));
  col*=vec3(1.11,.996,.951)*(.76+.21*veneer+.185*cloud+.086*grit+.14*v*medium+.215*micro*(pores-.42));
  col+=vec3(.082,.047,.028)*pow(viewLight,7.)*(.47+.8*graze);
 }else if(finishID==4.){
  float brush=noise(vec2(12.7*p.x,456.*p.y));
  float dark=clamp(base.g*3.4,.039,1.);
  float broad=exp(-sq((reflected.z-.47)/.23))+.28*exp(-sq((reflected.z+.23)/.174));
  float spec=exp(-sq((reflected.z-.51)/.063));
  col*=.79+.36*broad+.36*micro*(brush-.51)+.081*grit;
  col+=vec3(.235,.28,.34)*dark*(broad*.54+spec*.45+.64*graze)*(.58+.78*daylight+.28*cloud);
  col+=vec3(.047,.145,.233)*dark*reach*(.24+graze);
 }else{
  // Woven upholstery and dense loop pile have a soft grazing sheen.
  vec2 yarn=p*vec2(825.,905.);
  float nap=sin(yarn.x)*sin(yarn.y)*micro;
  col*=.831+.187*cloud+.15*nap+.11*grit+.237*tooth;
  col+=vec3(.031,.051,.079)*graze*(.45+.43*cloud);
 }
 col+=vec3(.004,.026,.051)*reach*(.18+.7*graze+.49*pane)*dry;
 // Raised inner shell, reflected ceiling panel and remaining light in the lift.
 if(P.x>75.8&&P.x<79.25&&abs(P.y+36.4)<2.16){
  float h=P.z-cabLevel*12.96;
  float lamp=exp(-sq((P.x-77.4)/1.8)-sq((P.y+36.4)/1.61)-sq((h-2.32)/1.28));
  col+=(base*.34+vec3(.049,.046,.037))*lamp;
 }
 return col;
}
`
