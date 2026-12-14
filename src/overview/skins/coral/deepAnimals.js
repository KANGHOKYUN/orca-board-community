import {Color,DoubleSide,Mesh,ShaderMaterial} from 'three'
import {species} from './patterns.js'
import {deepModel} from './deepModels.js'

const vertexShader=`
attribute float part;
uniform float beat,heat,seconds,phase;
varying float region;
varying vec2 chart;
varying vec3 local,N;
vec2 rotatePair(vec2 point,float a){
  return mat2(cos(a),sin(a),-sin(a),cos(a))*point;
}
void main(){
  vec3 p=position,n=normal;
  float u=uv.x;
#ifdef JELLY
  // The contraction starts at the crown. Each tentacle follows its point on the rim.
  float trail=part>=2.?u:0.;
  float wave=beat-.85*clamp((.5-p.y)/.32,0.,1.)-3.8*trail;
  float squeeze=.5+.5*sin(wave+.34*sin(wave));
  p.xz*=1.07-(.18+.06*heat)*squeeze;
  p.y+=(.052*squeeze-.026)*smoothstep(.13,.5,p.y);
  float drift=phase+.83*seconds-6.*trail+(part==3.?uv.y*4.3:0.);
  p.x+=trail*(.049*sin(drift)+.026*cos(1.7*wave)-.094-.046*heat);
  p.z+=trail*(.047*cos(drift)+.027*sin(1.7*wave));
  p.y+=trail*(.023*sin(wave)+.022*heat);
#else
  // A wave moves from the trunk to the peduncle. The caudal fin pitches with its tangent.
  float w=clamp((.19-p.x)/.56,0.,1.);
  float a=beat-2.7*w;
  float power=.081+.036*heat;
  float slope=-power*w*(2.*sin(a)-2.7*w*cos(a))/.56;
  float bend=power*w*w*sin(a)+min(0.,p.x+.37)*slope;
  if(part==1.){
    float side=sign(p.z);
    float flap=sin(.67*beat-.95*u+.15*side);
    #ifdef WHALE
      float angle=.22*flap+.04;
    #else
      float angle=.076*flap;
    #endif
    p.zy=rotatePair(p.zy-vec2(.067*side,-.03),angle*side)+vec2(.067*side,-.03);
    n.zy=rotatePair(n.zy,angle*side);
    p.x+=.018*u*u*cos(.67*beat-.95*u);
  }
  #ifdef WHALE
    p.xy+=vec2(-p.y*slope,bend);
    n.xy=rotatePair(n.xy,atan(slope));
  #else
    p.xz+=vec2(-p.z*slope,bend);
    n.xz=rotatePair(n.xz,atan(slope));
    if(part==4.) p.z+=sign(p.z)*.004*(.5+.5*sin(beat*1.21))*sin(3.14159*u);
  #endif
#endif
  local=position;N=normalMatrix*n;chart=uv;region=part;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragmentShader=`
uniform vec3 hue,edge;
uniform float seconds,beat,age,heat,lit,rest;
varying float region;
varying vec2 chart;
varying vec3 local,N;
const vec3 gold=vec3(1.,.745,.34),cyan=vec3(.32,.86,1.);
float hash(vec2 v){
  vec3 p=fract(v.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float filament(float d,float width){
  float aa=max(.0001,fwidth(d)*.65);
  return 1.-smoothstep(width-aa,width+aa,abs(d));
}
float veins(float d,float width){
  float aa=min(.42,fwidth(d)*.56+.001);
  return (1.-smoothstep(width-aa,width+aa,abs(fract(d+.5)-.5)))*(1.-smoothstep(.45,1.3,fwidth(d)));
}
float sparks(vec2 pos){
  vec2 k=floor(pos),q=fract(pos)-.21-.58*vec2(hash(k),hash(k+41.));
  float rnd=hash(k-27.);
  float r=dot(q,q);
  float flash=.71+.29*sin(2.*seconds+27.*rnd);
  return step(.71,rnd)*flash*(1.55*exp(-112.*r)+.38*exp(-19.*r));
}
void main(){
  vec3 n=normalize(N+vec3(.00001));
  if(n.z<0.)n=-n;
  float rim=pow(1.-min(1.,n.z),2.);
  float spec=pow(max(0.,dot(n,normalize(vec3(-.28,.57,1.)))),34.);
  float u=chart.x,v=chart.y;
  float drift=sin(13.*local.x+23.*local.y+.7*seconds);
  float caustic=sin(29.*local.x+2.*drift+.55*seconds)+cos(35.*local.y+1.4*drift-.35*seconds);
  float light=.74+.19*n.y+.14*drift+.37*smoothstep(1.58,2.,caustic);
  vec3 tint=hue,glint=cyan;
  float skin=.31,lines=0.,dots=0.,alpha=.39,dark=0.;
  float eye=0.,iris=0.;
#ifdef JELLY
  float angle=atan(local.z,local.x)/6.2831853;
  float pulse=.5+.5*sin(beat-u*6.);
  if(region<.5){
    float meridian=angle*16.+.11*sin(8.*u+angle*25.13274);
    float branch=.38*smoothstep(.44,.94,u);
    float canal=veins(meridian,.028);
    float fork=veins(meridian+branch,.014)+veins(meridian-branch,.014);
    lines=(.47*canal+.22*fork*smoothstep(.4,.68,u))*smoothstep(.03,.22,u);
    lines+=.43*filament(u-.935-.009*cos(angle*100.53),.005);
    lines+=.14*veins(u*16.+.23*cos(meridian*6.283),.026)*u;
    float petals=length(vec2((u-.35)*5.2,cos(angle*25.13274)));
    lines+=.32*filament(petals-.59,.064)+.11*veins(meridian*2.+.57*u,.032);
    dots=sparks(vec2(angle*76.,u*20.))*(.68+pulse);
    skin=.24+.1*pulse+.22*exp(-3.4*u);
    tint=mix(hue,vec3(.43,.35,1.),.14+.25*u+.17*drift);
    glint=mix(gold,hue,.52);
    alpha=.23;
  }else if(region<1.5){
    lines=.34+.32*veins(u*1.45,.12)+.5*veins(angle*32.,.087);
    dots=veins(angle*48.,.074);
    tint=mix(hue,edge,pulse);
    glint=gold;
    rim*=.38;
  }else if(region<2.5){
    lines=.29*smoothstep(.59,1.,abs(v))+.26*filament(v,.045);
    lines+=.21*veins(u*25.+.66*v,.06);
    tint=mix(hue,cyan,.06+.19*pulse+.18*drift);
    alpha=.29;rim*=.45;
    dots=sparks(vec2(u*36.,v*3.));
  }else{
    tint=mix(hue,cyan,.29+.29*sin(v*47.));
    lines=.46+.25*pulse+.12*sin(u*31.);
    dots=.55*veins(7.*u+v*31.,.041);
    rim*=.21;
    alpha=.49-.31*u;
  }
#else
  if(region<.5){
    if(!gl_FrontFacing)discard;
    float side=v-.13-.11*sin(7.*u+.44);
    float lower=1.-smoothstep(-.45,-.17,side);
    float lateral=filament(side,.017)+.34*filament(side-.069,.009);
    float flow=v*6.4+.55*sin(10.*u+.5*v)+.175*sin(23.*u+2.*v);
    float thread=veins(flow,.018)+.52*veins(flow*1.87,.016);
    float mouth,extent;
    vec2 socket;
    #ifdef WHALE
      float pleat=atan(-local.y,abs(local.z)+.0001);
      float throat=smoothstep(-.01,.21,u)*(1.-smoothstep(-.39,-.08,v));
      float furrow=veins(pleat*6.7+.27*sin(13.*u)+.58*u,.039);
      lines=.46*lateral+.19*thread+(.19+.56*furrow)*throat;
      skin+=.06;
      tint=mix(edge,hue,clamp(.66+.56*v+.25*drift+.17*rim,0.,1.));
      glint=mix(gold,cyan,step(.64,hash(floor(chart*vec2(48.,8.)))));
      mouth=local.y+.022-.032*sin((u-.255)*8.4);
      extent=smoothstep(.24,.266,u);
      socket=(local.xy-vec2(.257,-.007))/vec2(.007,.005);
      lines+=.36*veins(35.*u,.072)*filament(v-.6,.05)*smoothstep(.29,.42,u);
    #else
      lines=.56*lateral+.18*thread;
      lines+=.14*veins(28.*u-abs(side)*1.7,.035)*(1.-smoothstep(.06,.21,u));
      tint=mix(hue,edge,.22+.33*lower+.19*drift);
      tint=mix(tint,vec3(.9,.98,1.),.53*lower);
      skin+=.17*lower;
      glint=mix(cyan,gold,.59*step(.85,hash(floor(chart*vec2(52.,9.)))));
      mouth=local.y+.025+.008*sin((u-.317)*30.);
      extent=smoothstep(.302,.338,u)*(1.-smoothstep(.412,.428,u));
      socket=(local.xy-vec2(.361,.006))/vec2(.009,.006);
    #endif
    lines+=.48*filament(mouth-.004,.0012)*extent;
    dark=.94*filament(mouth,.0023)*extent;
    lines*=1.-smoothstep(.39,.49,u)*.75;
    dots=sparks(chart*vec2(50.,10.))*(.86+.49*age);
    eye=1.-smoothstep(.67,1.21,length(socket));
    iris=filament(length(socket)-1.11,.131)+.93*(1.-smoothstep(.09,.37,length(socket-vec2(.3,.3))));
    alpha=.49;
  }else if(region<3.5){
    float curve=v*12.+.64*u+.29*sin(7.*u);
    float rays=veins(curve,.025)+.31*veins(1.9*curve,.022);
    lines=.25*rays+.61*smoothstep(.875,.99,abs(2.*v-1.))+.29*smoothstep(.87,1.,u);
    dots=.91*sparks(chart*vec2(25.,7.));
    tint=mix(hue,edge,.24+.64*v);
    glint=gold;rim*=.51;skin=.23;
  }else{
    dark=.93*(1.-smoothstep(-.32,.18,v));
    lines=.84*smoothstep(-.24,.48,v);
    rim*=.14;
  }
#endif
  float energy=(.89+.11*age+.17*heat+.24*lit)*(1.-.42*rest);
  float shine=(skin*light+lines+.98*rim+.41*spec)*energy;
  vec3 col=vec3(.008,.048,.105)+tint*shine;
  col+=vec3(.88,.95,1.)*(.46*spec+.42*rim*rim+.32*lines*lines);
  col+=glint*dots*energy;
  col=mix(col,vec3(.012,.045,.091),max(eye,dark))+iris*vec3(.85,.93,1.);
  col=mix(col,vec3(.039,.18,.33),.32*rest);
  gl_FragColor=vec4(col,clamp(alpha+.56*shine+.47*dots+eye+dark,0.,1.));
}`

export function makeDeepAnimal(kind){
  const p=species[kind]
  const uniforms={
    hue:{value:new Color(p.base).convertLinearToSRGB()},
    edge:{value:new Color(p.edge).convertLinearToSRGB()},
  }
  for(const key of ['seconds','beat','phase','age','heat','lit','rest'])uniforms[key]={value:0}
  const material=new ShaderMaterial({
    vertexShader,fragmentShader,uniforms,defines:{WHALE:kind===8,JELLY:kind===10},
    transparent:true,side:DoubleSide,forceSinglePass:true,
  })
  const object=new Mesh(deepModel(kind),material)
  return {
    object,
    update(f,t){
      uniforms.seconds.value=t;uniforms.beat.value=f.beat;uniforms.phase.value=f.phase
      uniforms.heat.value=f.heat;uniforms.age.value=f.age
      uniforms.lit.value=f.light;uniforms.rest.value=f.rest
    },
    dispose(){object.geometry.dispose();material.dispose()}
  }
}
