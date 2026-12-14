import {AdditiveBlending,DoubleSide,Group,LineSegments,Mesh,ShaderMaterial,Sphere} from 'three'
import {starModel} from './starModels.js'

// Shared motion keeps the vertices of the glass, the tracery and the star flares in register.
const vertexShader=`
attribute float part;
uniform float beat,heat,phase,seconds;
varying vec2 chart;
varying vec3 local,N;
varying float region;
mat2 turn(float a){
  float s=sin(a),c=cos(a);
  return mat2(c,s,-s,c);
}
void main(){
  vec3 p=position,n=normal;
  float t=beat;
  float span=abs(p.z);
  float side=sign(p.z);
  #if KIND == 18
    float u=clamp((.175-p.x)/.54,0.,1.);
    float wave=t-2.9*u;
    float power=.092+.035*heat;
    float slope=-power*u*(2.*sin(wave)-2.9*u*cos(wave))/.54;
    if(part==1.){
      float a=side*(.26*sin(t*.72-3.4*span+.19*side)+.07);
      vec2 pivot=vec2(.068*side,-.03);
      p.zy=pivot+turn(a)*(p.zy-pivot);
      n.zy=turn(a)*n.zy;
    }
    p.xy+=vec2(-p.y*slope,power*u*u*sin(wave)+min(0.,p.x+.365)*slope);
    p.z+=.036*u*u*cos(.71*t-3.2*u);
    n.xy=turn(atan(slope))*n.xy;
  #elif KIND == 21
    if(part==1.)p.z*=1.+.24*sin(t-6.*p.x+7.*p.y);
    if(part==2.)p.z+=(-.028-p.x)*.23*sin(1.4*t+35.*p.x);
    p.xy=turn(.048*sin(.74*t+phase))*p.xy;
  #else
    if(part==1.||part==2.){
      #if KIND == 19
        float a=part==1.?.12+.72*sin(t-2.1*span+1.3*p.x):.14*cos(t-1.);
      #elif KIND == 20
        float a=.33+.68*sin(t+.21*sin(t)-.92*span+.94*p.x);
      #else
        float a=part==1.?.44*sin(t-3.*span+2.7*p.x):.13*sin(t+.37);
      #endif
      p.zy=turn(side*a)*p.zy;
      n.zy=turn(side*a)*n.zy;
    }
    #if KIND == 22
      float trail=smoothstep(.09,.6,-p.x);
      p.y+=.083*trail*sin(t+7.*p.x);
      p.z+=.064*trail*cos(.84*t+9.*p.x);
    #endif
  #endif
  chart=uv;region=part;local=position;N=normalMatrix*n;
  vec4 view=modelViewMatrix*vec4(p,1.);
  #ifdef FLARE
    chart=sign(uv);
    float pulse=.96+.12*sin(seconds*2.4+phase+37.*p.x+22.*p.z);
    view.xy+=uv*.058*pulse*length(modelViewMatrix[0].xyz);
  #endif
  gl_Position=projectionMatrix*view;
}`

const fragmentShader=`
uniform float seconds,phase,light;
varying vec2 chart;
varying vec3 local,N;
varying float region;
const vec3 gold=vec3(1.,.762,.429),ice=vec3(.53,.926,1.);
float thread(float x,float width){
  float aa=.52*fwidth(x)+.0001;
  return (1.-smoothstep(width-aa,width+aa,abs(fract(x+.5)-.5)))*(1.-smoothstep(.3,.69,aa));
}
float dust(vec2 p){
  vec3 a=fract(floor(p).xyx*vec3(.119,.133,.174));
  a+=dot(a,a.yzx+31.32);
  vec3 h=fract((a.xxy+a.yzz)*a.zyx);
  vec2 d=fract(p)-.16-.68*h.xy;
  return step(.64,h.z)*exp(-118.*dot(d,d))*(.79+.21*sin(seconds*2.+h.z*83.));
}
void main(){
  #ifdef FLARE
    vec2 p=abs(chart);
    float r=length(p);
    float halo=(.54*exp(-4.8*r)+.72*exp(-15.*r))*(1.-smoothstep(.76,1.,r));
    float rays=exp(-54.*min(p.x,p.y))*(1.-smoothstep(.0,.95,r));
    float core=1.-smoothstep(.032,.127,r);
    vec3 flare=(gold*halo+vec3(1.,.96,.84)*(core+rays))*light;
    gl_FragColor=vec4(flare,min(1.,flare.r));
  #elif defined(INK)
    float twinkle=.84+.16*cos(seconds*1.5+phase-19.*local.x);
    vec3 line=mix(ice,gold,smoothstep(.55,.98,chart.x));
    gl_FragColor=vec4(line,.91*twinkle*chart.x*light);
  #else
    vec3 n=normalize(N+vec3(.00001));
    if(n.z<0.)n=-n;
    float rim=pow(1.-min(n.z,1.),2.1);
    float spec=pow(max(0.,dot(n,normalize(vec3(-.42,.73,1.)))),23.);
    float u=chart.x,v=chart.y;
    float drift=sin(12.*local.x+14.*local.z+9.*local.y+seconds*.56+phase);
    float veil=sin(27.*local.y+18.*local.z+1.41*drift-.62*seconds);
    float ribs=.19*thread(u*13.+.17*drift,.034)+.24*thread(v*7.+.23*sin(4.*u),.034);
    float specks=dust(chart*vec2(26.,14.));
    float gilt=0.;
    #if KIND == 18
      if(region<.5){
        float a=atan(-local.y,abs(local.z)+.0001);
        float throat=smoothstep(-.03,.24,u)*smoothstep(.17,.6,a);
        ribs=.16*thread(43.*u,.031)+.22*thread(a*6.+.13*sin(9.*u),.048);
        gilt=.52*thread(7.*a+.36*sin(11.*u),.063)*throat;
        specks=dust(vec2(u*56.,a*7.));
      }else{
        ribs=.27*thread(12.*v+.33*sin(u*5.),.04)+.12*thread(24.*u,.035);
        gilt=.53*smoothstep(.85,.997,abs(2.*v-1.));
      }
    #elif KIND == 20
      if(region>.5){
        float spot=length((chart-vec2(.63,.43))*vec2(1.84,1.05));
        gilt=.66*thread(spot*4.3,.049)*(1.-smoothstep(.25,.37,spot));
        ribs+=.26*thread(u*8.+.36*cos(v*5.),.051)*smoothstep(.48,.77,u);
      }
    #elif KIND == 21
      if(region<.5)gilt=.46*thread(v*7.,.094);
      else ribs+=.14+.08*cos(9.*v+drift);
    #endif
    vec3 hue=mix(vec3(.38,.27,.91),vec3(.127,.68,1.),.49+.33*drift+.18*veil);
    #if KIND == 19
      hue=mix(hue,vec3(.66,.69,1.),.41);
    #elif KIND == 20
      hue=mix(hue,vec3(.94,.33,.94),.31+.28*u);
    #elif KIND == 21
      hue=mix(hue,vec3(1.,.64,.31),.19+.36*u);
    #elif KIND == 22
      hue=mix(hue,vec3(.17,.93,.88),.36);
    #endif
    vec3 color=hue*(.61+.2*n.y+.17*veil)+ice*(.85*rim+.5*spec+ribs)+gold*(gilt+specks);
    color+=vec3(.67,.89,1.)*rim*rim;
    float alpha=.31+.43*rim+.29*spec+.51*ribs+.41*gilt+.64*specks;
    gl_FragColor=vec4(color*light,min(.94,alpha));
  #endif
}`

export function makeStarAnimal(kind){
  const {shell,paths,stars}=starModel(kind)
  // Use one sorting center so a turn never puts the glass in front of its own stars.
  for(const geometry of [shell,paths,stars]){
    geometry.boundingSphere=new Sphere()
    geometry.boundingSphere.radius=.8
  }
  const object=new Group()
  const uniforms={beat:{value:0},heat:{value:0},phase:{value:0},seconds:{value:0},light:{value:1}}
  function material(extra={}){
    return new ShaderMaterial({
      vertexShader,fragmentShader,uniforms,defines:{KIND:kind,...extra},
      transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
      ...(extra.FLARE||extra.INK?{blending:AdditiveBlending,premultipliedAlpha:!!extra.FLARE}:{})
    })
  }
  object.add(new Mesh(shell,material()),new LineSegments(paths,material({INK:true})),new Mesh(stars,material({FLARE:true})))
  return {
    object,
    update(f,time){
      uniforms.seconds.value=time;uniforms.beat.value=f.beat;uniforms.phase.value=f.phase
      uniforms.heat.value=f.heat
      uniforms.light.value=(1+.12*f.age+.15*f.heat+.24*f.light)*(1-.27*f.rest)
    },
    dispose(){
      for(const child of object.children){child.geometry.dispose();child.material.dispose()}
    }
  }
}
