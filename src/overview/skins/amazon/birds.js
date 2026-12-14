import {Mesh} from 'three'
import {luminousMaterial} from '../habitat/luminous.js'
import {birdModel} from './birdModels.js'

const vertexShader=`
uniform float beat,heat,seconds,phase,effort;
attribute vec2 plume;
varying vec2 part,chart;
varying vec3 local,N;
vec2 turn(vec2 p,float a){
  return mat2(cos(a),sin(a),-sin(a),cos(a))*p;
}
vec2 direction(float a){
  return vec2(cos(a),sin(a));
}
void main(){
  vec3 p=position,n=normal;
  if(plume.x==3.||plume.x==4.||plume.x==7.){
    float side=sign(p.z),r=max(0.,abs(p.z)-.035),h=p.y-.041;
    float stroke=beat+side*.035*sin(seconds+phase);
    #ifdef HUMMER
      // 손목이 뒤집히며 날개 끝이 8자를 그린다.
      float a=.3+.69*sin(stroke-.46*r);
      float sweep=.72*cos(stroke)-.16;
      vec2 span=turn(vec2(.035+r*cos(a),0.),sweep);
      p.x+=span.y;
      p.zy=vec2(side*span.x,.041+r*sin(a)+h+(p.x+.04)*.11*sin(2.*stroke));
      n.zy=turn(n.zy,side*a);
      n.zx=turn(n.zx,side*sweep);
    #else
      // 어깨, 팔꿈치, 손목의 각도와 위상차를 따로 두고 각 뼈 길이는 유지한다.
      float upstroke=max(0.,cos(stroke-.22))*effort;
      float power=(.87+.12*heat)*effort;
      float shoulder=.19+power*sin(stroke);
      float elbow=.13+1.14*power*sin(stroke-.34);
      float wrist=.11+1.23*power*sin(stroke-.78)-.43*upstroke;
      vec2 wing=direction(shoulder)*min(r,.137)
        +direction(elbow)*clamp(r-.137,0.,.152)
        +direction(wrist)*max(r-.289,0.);
      float a=mix(shoulder,elbow,smoothstep(.085,.197,r));
      a=mix(a,wrist,smoothstep(.22,.364,r));
      float lag=(.032-p.x)*r*.32*cos(stroke-.42);
      wing+=turn(vec2(0.,h-lag),a);
      p.zy=vec2(side*(.035+wing.x),.041+wing.y);
      p.x-=max(r-.16,0.)*(.08+.39*upstroke);
      n.zy=turn(n.zy,side*a);
    #endif
  }else if(plume.x==5.){
    float fan=sin(.57*seconds+phase);
    p.z*=1.+uv.x*(.22*fan+.28*heat);
    p.y+=uv.x*uv.x*(.042*sin(.63*beat-1.24*uv.x)-.027*fan);
  }
  local=position;chart=uv;part=plume;N=normalMatrix*n;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragmentShader=`
uniform float seconds,heat,lit,age,rest;
varying vec2 part,chart;
varying vec3 local,N;
const vec3 amber=vec3(1.,.67,.15),scarlet=vec3(.96,.09,.057);
const vec3 black=vec3(.036,.053,.082),opal=vec3(.13,.84,.69);
float hash(vec2 v){
  vec3 p=fract(v.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float pinstripe(float d,float w){
  float aa=.001+min(.42,.55*fwidth(d));
  return 1.-smoothstep(w-aa,w+aa,abs(fract(d+.5)-.5));
}
float spot(vec2 d,vec2 radius){
  float r=length(d/radius);
  return 1.-smoothstep(.89,1.03,r);
}
void main(){
  vec3 n=normalize(N+vec3(.00001));
  if(n.z<0.)n=-n;
  float rim=pow(1.-clamp(n.z,0.,1.),2.45);
  float u=chart.x,v=chart.y;
  float x=local.x,y=local.y;
  float sheen=.5+.5*sin(8.*n.y+3.*n.x+.69*seconds);
  float glint=pow(max(0.,dot(n,normalize(vec3(-.35,.53,1.)))),17.);
  vec3 c=black;
  float region=floor(part.x+.5);
  float gloss=.12,gold=.12,filigree=0.;
  if(region<.5){
    // 가슴과 등은 방향이 조금씩 다른 겹깃으로 덮인다.
    vec2 q=vec2(x*47.-.74*v*v,10.*v+.73*sin(x*11.));
    float d=q.x-.30*cos(6.283*q.y);
    float filaments=pinstripe(q.y*3.+q.x*.32,.037);
    float edge=pinstripe(d,.05)*(1.-smoothstep(.58,1.3,fwidth(d)));
    float fleck=.5+.46*sin(7.7*d+sin(q.y*3.7))*sin(6.28*q.y);
    #ifdef MACAW
      c=mix(vec3(.66,.012,.079),vec3(1.,.18,.058),.54+.34*v+.12*fleck);
      float cheek=spot(vec2(x-.365,y-.076+.17*(x-.36)),vec2(.064,.049+(.36-x)*.24));
      float hair=pinstripe(74.*y+64.*(x-.366)*(x-.366),.061);
      c=mix(c,vec3(1.,.902,.783)-hair*vec3(.11,.27,.25),cheek);
      c=mix(c,black,spot(local.xy-vec2(.346,.086),vec2(.014,.014))*.69);
    #elif defined(TOUCAN)
      float throat=x-.074*v+.009*sin(8.*v);
      c=mix(black,vec3(.096,.155,.202),.28+.44*sheen);
      c=mix(c,scarlet,smoothstep(-.057,-.045,throat)*(1.-smoothstep(-.27,-.02,v)));
      c=mix(c,vec3(.996,.928,.755),smoothstep(-.029,-.017,throat)*(1.-smoothstep(.03,.18,v)));
      vec2 orbit=local.xy-vec2(.057,.079);
      orbit.y+=orbit.x*.27;
      c=mix(c,amber,spot(orbit,vec2(.043,max(.018,.034+.18*orbit.x))));
      c=mix(c,vec3(.086,.61,.8),spot(orbit,vec2(.029,max(.014,.024+.17*orbit.x))));
    #else
      c=mix(vec3(.036,.31,.18),vec3(.176,.887,.5),.29+.34*sheen+.32*fleck);
      c=mix(c,vec3(.79,.91,.64),.9*(1.-smoothstep(-.83,-.42,v))*(1.-smoothstep(-.068,.024,x)));
      float throat=smoothstep(-.04,.045,x)*(1.-smoothstep(-.22,.23,v));
      c=mix(c,mix(vec3(.054,.37,.52),opal,.44*fleck+.56*sheen),throat);
      c=mix(c,vec3(.97,.98,.77),spot(local.xy-vec2(.063,.068),vec2(.019,.009)));
      gold=.29;gloss=.33;
    #endif
    c*=.912+.103*fleck+.094*filaments-.115*edge;
    c+=gold*amber*edge*.53;
    filigree=.17*edge+.11*filaments+.19*thread(6.*v+.59*cos(14.*x));
  }else if(region<2.5){
    #ifdef MACAW
      c=region<1.5?mix(vec3(.76,.55,.39),vec3(1.,.91,.77),.59+.41*v):black;
      c=mix(c,black,smoothstep(.55,.76,u));
      c=mix(c,black,.79*spot(local.xy-vec2(.429,.116),vec2(.006,.003)));
    #elif defined(TOUCAN)
      c=mix(vec3(.95,.28,.023),vec3(1.,.86,.21),.38+.51*v+.11*sin(8.*x));
      if(region>1.5)c*=vec3(.93,.71,.46);
      float end=spot(local.xy-vec2(.474,.062),vec2(.066,.072));
      c=mix(c,black,max(end,1.-smoothstep(.139,.152,x)));
      c+=.045*pinstripe(31.*x+.34*v,.025);
    #else
      c=mix(black,vec3(.073,.56,.54),.48+.34*v);
    #endif
    c*=.76+.24*smoothstep(-.75,-.42,v);
    filigree=.18*thread(4.*v+.22*u)+.31*smoothstep(.86,.99,abs(v));
    gloss=.27;
  }else if(region==6.){
    float r=length(chart);
    c=mix(vec3(.013,.019,.029),amber*.74,smoothstep(.52,.69,r)*(1.-smoothstep(.77,.91,r)));
    c+=vec3(.94,.96,.93)*spot(chart-vec2(.24,.31),vec2(.181));
    gloss=.25;rim=0.;
  }else if(region==8.){
    c=vec3(.23,.21,.19);
  }else{
    bool leading=region==3.,tail=region==5.,cover=region==7.;
    #ifdef MACAW
      c=mix(vec3(.013,.18,.51),vec3(.02,.61,.83),.44+.4*sheen+.16*part.y);
      if(leading)c=mix(scarlet,vec3(.65,.018,.096),v*.78);
      if(cover)c=mix(vec3(1.,.77,.072),scarlet,1.-smoothstep(.31,.51,u));
      if(tail&&part.y<.52)c=mix(scarlet,vec3(.58,.012,.095),.69*u);
      if(!leading&&!tail&&!cover)c=mix(mix(scarlet,amber,smoothstep(.18,.36,u)),c,smoothstep(.48,.62,u));
    #elif defined(TOUCAN)
      c=mix(black,vec3(.13,.255,.328),.26+.27*sheen+.16*part.y);
      if(tail)c=mix(scarlet,c,smoothstep(.11,.29,u));
      if(cover)c+=vec3(.02,.035,.042);
    #else
      c=mix(vec3(.026,.165,.23),vec3(.18,.78,.57),.14+.24*sheen+.56*(1.-u));
      if(leading)c=mix(opal,vec3(.078,.31,.23),v);
      if(tail)c=mix(c,opal,smoothstep(.78,.98,u));
      gold=.29;gloss=.23;
    #endif
    if(leading){
      float feather=v*4.5+.33*cos(6.283*13.*u);
      c*=.93+.07*pinstripe(u*32.-.59*cos(6.28*v),.06)-.11*pinstripe(feather,.052);
      c+=amber*.064*pinstripe(feather-.1,.055);
      filigree=.26*pinstripe(feather,.035)+.4*smoothstep(.9,1.,abs(v));
    }else{
      float shaft=1.-smoothstep(.026,.087+min(.16,fwidth(v)),abs(v));
      float barb=pinstripe(u*35.-2.17*abs(v)-.28*v,.049);
      c*=1.04-.36*pow(abs(v),3.)+.12*barb;
      c+=shaft*(.056+.091*u)*vec3(1.,.886,.51);
      c+=.056*amber*smoothstep(.91,1.,abs(v));
      filigree=.47*shaft+.17*barb+.53*smoothstep(.84,.99,abs(v))+.37*smoothstep(.87,.99,u);
    }
  }
  float light=.74+.38*dot(n,normalize(vec3(-.24,.78,.54)));
  float energy=(.92+.1*age+.1*heat+.18*lit)*(1.-.39*rest);
  vec3 hue=c/max(.24,max(c.r,max(c.g,c.b)));
  vec3 edge=mix(hue,vec3(.41,.88,1.),.25+.12*sheen);
  vec2 field=region<2.5?chart*vec2(47.,6.):chart*vec2(19.,3.);
  vec3 lines=mix(edge,vec3(1.,.94,.77),.29)*filigree;
  vec4 glass=luminous(c*light,edge,lines,rim,glint*(.49+gloss),motes(field),energy);
  if(region==6.)glass=vec4((c+glint*gloss)*energy,1.);
  gl_FragColor=glass;
}`

export function makeBird(kind){
  const uniforms={}
  for(const key of ['beat','phase','age','heat','lit','rest','seconds','effort'])uniforms[key]={value:0}
  const material=luminousMaterial({
    uniforms,vertexShader,fragmentShader,
    defines:{MACAW:kind===11,TOUCAN:kind===12,HUMMER:kind===13},
  })
  const object=new Mesh(birdModel(kind),material)
  return {
    object,
    update(f,t){
      uniforms.seconds.value=t;uniforms.beat.value=f.beat;uniforms.phase.value=f.phase
      uniforms.effort.value=f.effort??1;uniforms.age.value=f.age;uniforms.heat.value=f.heat
      uniforms.lit.value=f.light;uniforms.rest.value=f.rest
    },
    dispose(){object.geometry.dispose();material.dispose()}
  }
}
