import { Mesh } from 'three'
import { luminousMaterial } from '../habitat/luminous.js'
import { butterflyModel } from './butterflyModels'
export { makeSwarm } from './butterflySwarm'

const vertexShader=`
attribute float part;
uniform float beat;
varying vec2 chart;
varying vec3 viewPoint,bodyNormal;
varying float region;
void main(){
  vec3 p=position;
  bodyNormal=vec3(0.);
  if(part<1.5){
    float a=3.14159265*(uv.x-.5),b=6.28318531*uv.y;
    bodyNormal=normalMatrix*vec3(sin(a)*(part<.5 ? .35 : 1.),cos(a)*sin(b),cos(a)*cos(b));
  }
  if(part>2.5){
    // 뒷날개와 바깥쪽 막은 가슴 가까운 앞날개보다 한 박자 늦게 휜다.
    float hind=part-3.;
    float phase=beat-.36*uv.x-.13*hind-.15*uv.y;
    float angle=.18+.97*sin(phase)+.065*sin(2.*phase);
    float radius=abs(p.z)-.013;
    p.y+=radius*sin(angle);
    p.z=sign(p.z)*(.013+radius*cos(angle));
    p.x-=.025*uv.x*uv.x*cos(phase);
  }
  chart=uv;
  region=part;
  vec4 point=modelViewMatrix*vec4(p,1.);
  viewPoint=point.xyz;
  gl_Position=projectionMatrix*point;
}`

const fragmentShader=`
uniform float seconds,heat,lit,rest;
varying vec2 chart;
varying vec3 viewPoint,bodyNormal;
varying float region;
float line(float d,float w){
  float aa=max(.0001,fwidth(d));
  return (1.-smoothstep(w*.58,w+aa*.73,abs(d)))*min(1.,2.2*w/aa);
}
float grain(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main(){
  vec3 n=normalize(cross(dFdx(viewPoint),dFdy(viewPoint)));
  if(region<1.5)n=normalize(bodyNormal);
  vec3 eye=normalize(-viewPoint);
  float rim=1.-abs(dot(n,eye));
  float glint=pow(max(0.,dot(n,normalize(vec3(-.33,.51,.92)))),9.);
  float r=chart.x,v=chart.y;
  vec3 dark=vec3(.024,.032,.049);
  vec3 gold=vec3(1.,.747,.333),cream=vec3(1.,.952,.748);
  vec3 col;
  float alpha=.67+.33*rim;
  if(region<2.5){
    col=dark+vec3(.32,.47,.53)*(.09+.61*rim)+vec3(.64,.83,.96)*glint;
    if(region<.5)col+=vec3(.092,.162,.198)*line(fract(r*12.+.17*cos(6.28*v))-.5,.044);
    if(region>1.5)col=vec3(.36,.25,.153)+cream*(.21+.31*rim);
  }else{
    float fore=1.-step(3.5,region);
    float bend=.092*sin(5.*r+8.*v)+.22*(1.-r)*sin(7.*v);
    float cell=v*8.+bend;
    float vein=line(fract(cell+.5)-.5,.026);
    float crossbar=.52+.076*sin(v*6.3)+.006*cos(cell*6.2832);
    float disk=smoothstep(1.92,2.08,cell)*(1.-smoothstep(4.92,5.08,cell));
    vein*=1.-disk*(1.-smoothstep(crossbar-.02,crossbar+.02,r));
    vein=max(vein,disk*line(r-crossbar,.007));
    float leading=1.-smoothstep(.028,.05,min(v,1.-v));
    float scallop=.017*cos(cell*6.2832);
    float tip=fore*(1.-smoothstep(.1,.41,v));
    float edge=max(leading,smoothstep(.86,.894,r+scallop+.12*tip));
    float rimLine=max(line(1.-r,.011),line(min(v,1.-v),.01));
    float lustre=.5+.5*sin(7.*r+4.*v+seconds*.59+6.*rim);
    float scales=grain(floor(chart*vec2(160.,96.)));
    float grainLight=.87+.18*scales+.053*cos(269.*r+sin(v*38.));
    #ifdef GLASS
      vec3 film=mix(vec3(.47,.84,.73),vec3(1.,.813,.427),lustre);
      float band=fore*(1.-smoothstep(.28,.45,v))*line(r-.65-.57*v,.06);
      float border=max(edge,smoothstep(.92,.96,r+.29*tip));
      col=mix(film,vec3(.236,.114,.043)+gold*(.3+.42*lustre),border);
      col=mix(col,cream,band);
      col=mix(col,mix(film,gold,.46+glint*.42),vein);
      col+=cream*(rimLine*.72+glint*.4+.56*line(r+scallop-.842,.012));
      alpha=.15+.22*rim+.14*lustre+.24*glint+.63*vein+.62*border+band+rimLine;
    #else
      float blue=clamp(.05+.43*rim+.25*lustre+.25*sin(3.9*r+v*3.)+.21*glint,0.,1.);
      col=mix(vec3(.066,.193,.783),vec3(.018,.942,.987),blue)*grainLight;
      col+=vec3(.45,.68,1.)*(.51*glint+.24*line(r-.76+scallop,.022));
      col*=.71+.28*smoothstep(.015,.34,r)+.08*sin(6.2832*cell);
      col=mix(col,dark+.14*col,edge);
      col*=.76;
      float spot=length(vec2((r-.929+.09*tip)*21.,(fract(cell)-.51)*4.7));
      col=mix(col,mix(vec3(.42,.84,1.),cream,tip),(.46+.54*tip)*(1.-smoothstep(.42,1.,spot)));
      col+=vec3(.52,.84,1.)*(1.17*rimLine+.62*vein+.31*line(r-.87+scallop,.009));
      alpha=.39+.18*lustre+.13*glint+.2*edge+.36*vein+rimLine;
    #endif
    float dust=motes(chart*vec2(24.,15.));
    col+=dust*vec3(.88,.99,1.);
    alpha+=.64*dust;
  }
  col*=1.+.21*lit+.105*heat-.29*rest;
  gl_FragColor=vec4(col,clamp(alpha,0.,1.));
}`

export function makeButterfly(kind){
  const glass=kind===15
  const uniforms={beat:{value:0},seconds:{value:0},heat:{value:0},lit:{value:0},rest:{value:0}}
  const material=luminousMaterial({
    vertexShader,fragmentShader,defines:{GLASS:glass},uniforms,
  })
  const object=new Mesh(butterflyModel(glass),material)
  return {
    object,
    update(f,t){
      uniforms.beat.value=f.beat;uniforms.seconds.value=t
      uniforms.heat.value=f.heat;uniforms.lit.value=f.light;uniforms.rest.value=f.rest
    },
    dispose(){object.geometry.dispose();material.dispose()}
  }
}
