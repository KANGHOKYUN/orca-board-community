import {
  CatmullRomCurve3, Float32BufferAttribute, Mesh,
  SphereGeometry, TubeGeometry, Vector3,
} from 'three'
import {ParametricGeometry} from 'three/addons/geometries/ParametricGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {luminousMaterial} from '../habitat/luminous.js'

const {PI,sin,cos,abs,exp}=Math, tau=2*PI

function oval(x,y,z,rx,ry,rz){
  return new SphereGeometry(1,24,14).scale(rx,ry,rz).translate(x,y,z)
}

// One continuous foil across both wings. The chord thickens into the head and
// tapers into the pelvic fins, without seams where the wings start to bend.
function manta(add){
  add(0,new ParametricGeometry((u,v,p)=>{
    const z=(2*u-1)*.71, s=abs(2*u-1), a=v*tau
    const front=.29-.45*s**1.56
    const back=-.16-(1-s)*(.09-.24*s+.16*s**2)
    const h=(.041+.055*exp(-24*s*s))*(1-s**1.24)
    const d=.5+.5*cos(a)
    p.set(back+(front-back)*d, (1-s)*(.012+.006*d)+h*sin(a)*(.64+.61*d), z)
  },76,36))
  // The cephalic lobes are rolled funnels, with a luminous interior lip.
  for(const side of [-1,1]){
    add(1,new ParametricGeometry((u,v,p)=>{
      const bend=sin(PI*u), a=v*tau
      const z=.127-.062*u+.026*bend
      const radius=.055*(1-u**1.8)+.002
      const dy=.018*(1-u)*sin(a)+.033*cos(a)*cos(a)*bend
      p.set(.194+.212*u,.018+.048*u*u-.032*bend+dy,side*(z+radius*cos(a)))
    },24,20))
    add(2,oval(.21,.043,.142*side,.037,.029,.023))
    add(3,oval(.216,.054,.154*side,.016,.017,.016))
  }
  add(4,oval(.286,.006,0,.011,.023,.105))
  add(5,new ParametricGeometry((u,v,p)=>{
    const r=.019*(1-u)**1.8+.003*(1-u**8)
    p.set(-.19-.466*u,-.024*u+.9*r*sin(v*tau),r*cos(v*tau))
  },44,10))
  add(6,new ParametricGeometry((u,v,p)=>{
    const w=(1-u)**1.6
    p.set(-.151-.121*u+.08*w*cos(v*tau),.005+.111*u,.014*w*sin(v*tau))
  },16,14))
}

// Arms leave the web at different depths and finish in distinct, tapering curls.
// Coordinates are in hundredths of a body length, from the crown to the tip.
const arms=[
  [[17,0,4],[24,-10,6],[31,-12,8],[39,-8,7],[42,0,5],[39,3,4],[36,1,4]],
  [[12,0,7],[19,-14,16],[21,-23,19],[26,-31,20],[35,-33,19],[39,-29,18],[37,-26,18]],
  [[7,0,8],[3,-9,18],[-3,-19,23],[-1,-29,26],[-4,-37,24],[-10,-39,22],[-12,-35,20]],
  [[2,0,6],[-8,-8,13],[-18,-8,21],[-29,-14,25],[-33,-23,24],[-29,-28,24],[-24,-25,22],[-26,-21,21]],
  [[2,1,-5],[-11,-3,-9],[-24,0,-12],[-37,0,-14],[-45,6,-14],[-44,12,-12],[-39,12,-11],[-39,9,-11]],
  [[6,0,-8],[-3,-11,-15],[-14,-16,-23],[-27,-15,-23],[-37,-12,-21],[-45,-15,-18],[-44,-20,-16]],
  [[12,0,-7],[10,-13,-16],[4,-22,-22],[0,-30,-24],[-9,-34,-22],[-17,-32,-23],[-18,-27,-22],[-14,-26,-21]],
  [[17,0,-4],[21,-10,-9],[27,-18,-16],[36,-20,-14],[42,-17,-12],[43,-13,-9],[40,-12,-6]],
]
function arm(points,i){
  const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p).multiplyScalar(.01)))
  const steps=56,sides=14
  const tube=new TubeGeometry(curve,steps,1,sides,false)
  const {position,normal,uv}=tube.attributes
  const center=new Vector3(), d=new Vector3()
  // The first pair of suckers faces outwards. Parallel transport along the
  // spine keeps both rows attached as the arm coils around its tip.
  const side=i<4?1:-1
  const angle=Math.atan2(side*tube.binormals[0].z,-side*tube.normals[0].z)
  for(let j=0;j<=steps;j++){
    const u=j/steps
    curve.getPointAt(u,center)
    const r=.053*(1-u)**1.27+.004*(1-u**12)
    for(let k=0;k<=sides;k++){
      const a=j*(sides+1)+k
      d.fromBufferAttribute(normal,a).multiplyScalar(r).add(center)
      position.setXYZ(a,d.x,d.y,d.z)
      uv.setY(a,k/sides-angle/tau+.16*sin(4.9*u+i*1.7))
    }
  }
  return tube
}

function octopus(add){
  // A single mantle narrows above the eyes, then flares into the arm web.
  const profile=new CatmullRomCurve3([
    [.103,-.085,0],[.1,-.055,.109],[.09,.025,.153],[.089,.097,.143],
    [.054,.19,.20],[.026,.29,.18],[.015,.364,.126],[.01,.408,.07],[.009,.42,0],
  ].map(p=>new Vector3(...p)))
  const sample=new Vector3()
  add(0,new ParametricGeometry((u,v,p)=>{
    const {x,y,z}=profile.getPoint(u,sample)
    p.set(x+z*cos(tau*v),y,.88*z*sin(tau*v))
  },38,40))
  for(const side of [-1,1]){
    add(1,oval(.16,.074,side*.106,.079,.069,.065))
    add(3,oval(.18,.069,side*.139,.055,.049,.04))
  }
  arms.forEach((points,i)=>add(4+i,arm(points,i)))
}

function model(ray){
  const parts=[]
  function add(id,g){
    const region=new Float32Array(g.attributes.position.count).fill(id)
    g.setAttribute('region',new Float32BufferAttribute(region,1))
    parts.push(g)
  }
  if(ray)manta(add)
  else octopus(add)
  const body=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  return body
}

const vertexShader=`
attribute float region;
uniform float beat,age,heat,seconds,phase,focus;
varying vec3 local,N;
varying vec2 chart;
varying float part;
void main(){
  local=position;
  chart=uv;
  part=region;
  vec3 p=position;
  vec3 n=normal;
#ifdef MANTA
  if(region<.5){
    // Travelling wing flex. The tips lag the base, and sweep back on the upstroke.
    float span=max(0.,abs(p.z)-.14), side=sign(p.z);
    float s=span/.57;
    float wave=.89*beat-1.48*s+1.85*p.x;
    float amp=.51+.11*heat;
    float flex=s*(.077+amp*sin(wave));
    float sweep=1.-.26*(1.-age)-.11*abs(flex);
    float slope=flex+s*(.077+amp*(sin(wave)-1.48*s*cos(wave)));
    p.y+=span*flex;
    p.z+=side*span*(sweep-1.);
    p.x-=.043*s*s*(.45+.55*cos(wave));
    n.z-=side*slope*n.y/sweep;
    n.x-=1.85*span*s*amp*cos(wave)*n.y;
  }else if(region<1.5){
    p.y+=.029*uv.x*uv.x*sin(.74*beat+sign(p.z));
    p.z+=.017*sign(p.z)*uv.x*focus;
  }else if(region>4.5&&region<5.5){
    p.y+=.045*uv.x*sin(.83*beat-3.1*uv.x);
    p.z+=.073*uv.x*sin(.48*beat-4.2*uv.x+phase);
  }
#else
  if(region<.5){
    float pulse=.046*sin(beat-.86*uv.x)*smoothstep(.12,.34,p.y);
    p.xz=(p.xz-vec2(.04,0.))*(1.+pulse)+vec2(.04,0.);
    p.y-=pulse*.46;
  }else if(region>3.5){
    float u=uv.x;
    float wave=beat*.78-4.4*u+phase+region*2.4;
    float stroke=(.046+.019*heat)*u;
    vec3 root=vec3(.10,0.,0.);
    // Keep the tube roots inside the web as the free arms unfurl.
    p=mix(root,p,mix(.69,.83+.17*age+.09*focus,smoothstep(.0,.27,u)));
    p.x+=stroke*(.55*sin(wave)-.5*heat);
    p.y+=stroke*(cos(wave)+.49*sin(.8*seconds+region));
    p.z+=stroke*sin(wave*.82+region);
    p.y+=.03*u*u*sin(beat*.76-7.*u);
  }
#endif
  N=normalMatrix*n;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragmentShader=`
uniform float beat,age,heat,lit,rest,seconds,focus;
varying vec3 local,N;
varying vec2 chart;
varying float part;
const float tau=6.2831853;
const vec3 gold=vec3(1.,.82,.39);
float line(float d,float width){
  float aa=.001+.65*fwidth(d);
  return 1.-smoothstep(width-aa,width+aa,abs(d));
}
float pattern(vec2 st,float amount){
  vec2 cell=floor(st);
  vec3 k=fract(cell.xyx*vec3(.103,.113,.127));
  k+=dot(k,k.zxy+31.41);
  vec3 hash=fract((k.xxy+k.yzz)*k.zyx);
  vec2 dp=fract(st)-.2-.6*hash.xy;
  float d=dot(dp,dp);
  return step(hash.z,amount)*(.85*exp(-66.*d)+.33*exp(-16.*d));
}
void main(){
  vec3 n=normalize(N+vec3(.00001));
  if(n.z<0.)n=-n;
  float rim=pow(1.-min(1.,n.z),1.9);
  float spec=pow(max(0.,dot(n,normalize(vec3(-.32,.46,1.)))),29.);
  float drift=sin(dot(local,vec3(14.,8.,19.))-.88*seconds);
  float wave=sin(33.*local.x+1.7*drift+.57*seconds)+cos(30.*(local.y-local.z)-.43*seconds);
  float light=.79+.18*n.y+.12*drift+.23*smoothstep(1.48,2.,wave);
  float energy=(1.+.10*age+.09*heat+.17*lit)*(1.-.41*rest);
  vec3 skin,glow=vec3(0.);
#ifdef MANTA
  float z=abs(local.z);
  vec3 mint=vec3(.26,1.,.94),purple=vec3(.54,.45,1.);
  skin=vec3(.085,.32,.56);
  if(part<.5){
    float belly=1.-smoothstep(-.055,.12,sin(tau*chart.y));
    float side=smoothstep(.02,.62,z);
    float chord=.5+.5*cos(tau*chart.y);
    float stripe=local.x+.34*z-.166-.018*sin(z*12.);
    float saddle=line(stripe,.034+.026*z)*smoothstep(.045,.15,z)*(1.-smoothstep(.27,.54,z));
    skin=mix(vec3(.035,.118,.28),vec3(.09,.57,.74),.18+.64*chord+.1*drift);
    skin+=.23*purple*side;
    skin=mix(skin,mint,.72*saddle);
    skin=mix(skin,vec3(.7,.96,1.),.82*belly);
    float gills=local.x+.036*sin(z*21.);
    float vents=line(fract(gills*34.+.5)-.5,.12)*step(.018,gills)*step(gills,.157)
      *smoothstep(.012,.058,z)*(1.-smoothstep(.089,.145,z));
    skin*=1.-belly*vents*.81;
    float edge=line(sin(tau*chart.y),.18);
    float rib=sin(z*128.+chord*2.3+3.*sin(z*9.));
    float flow=line(chord-.33-.073*sin(15.*z),.021);
    float dots=pattern(vec2(local.x,z)*vec2(26.,32.),.14+.61*age);
    vec3 tint=mix(mint,purple,side);
    glow=tint*(.46*edge+.38*flow+.12*side*pow(.5+.5*rib,4.));
    rim*=.64;
    glow+=vec3(.78,.98,1.)*dots*(.44+.62*age+.42*focus)*(1.-.8*belly);
  }else if(part<1.5){
    skin=mix(skin,mint,.36+.33*cos(tau*chart.y));
    glow=mint*(.43*line(sin(tau*chart.y),.14)+.34*chart.x);
  }else if(part>3.5&&part<4.5){
    skin=vec3(.009,.034,.06);
    rim*=.19;
  }else if(part>4.5){
    glow=mix(mint,purple,chart.x)*(.38+.24*sin(beat-14.*chart.x));
  }
  vec3 edgeTint=mix(mint,purple,.45+.32*drift);
  vec2 field=vec2(local.x,z)*63.;
  glow+=edgeTint*.23*thread(10.*local.x+z*6.+.62*sin(13.*z));
#else
  // Chromatophores warm from plum to coral, and carry a pulse out to the arms.
  float pulse=.5+.5*sin(beat*.65-16.*local.y+drift);
  float blush=.49+.29*drift+.16*heat+.15*focus;
  float speckles=pattern((local.xy+local.z*vec2(.43,-.76))*32.,.78);
  skin=mix(vec3(.54,.14,.48),vec3(1.,.39,.22),blush);
  skin+=vec3(.19,.11,.01)*pulse;
  skin*=.82+.22*speckles;
  if(part<.5){
    vec2 grid=vec2(chart.x*11.,chart.y*20.);
    float embers=pattern(grid,.32+.46*age);
    glow+=gold*(.21*speckles+embers*(.31+.44*pulse))*smoothstep(.10,.22,local.y);
    skin+=.09*vec3(1.,.48,.28)*wave;
  }else if(part>3.5){
    float u=chart.x, a=chart.y*tau;
    float arc=sin(a);
    float underside=smoothstep(.3,.72,cos(a));
    float s=9.6*u+5.4*u*u+.2*arc;
    float d=length(vec2(fract(s)-.5,(abs(arc)-.38)*.85));
    float ring=line(d-.201,.076)*underside;
    float cups=ring*(1.-smoothstep(.76,.99,u));
    float lumen=.43+.56*age+.39*focus+.24*sin(.91*beat-11.*u+part);
    skin=mix(skin,vec3(.99,.59,.43),.41*underside);
    skin*=1.-.7*(1.-smoothstep(.063,.153,d))*underside;
    glow+=gold*(lumen*cups+.29*line(1.-u,.064));
    glow+=vec3(.48,.17,.34)*line(abs(arc)-.86,.073)*underside;
  }
  vec3 edgeTint=mix(vec3(1.,.34,.69),gold,.17+.46*pulse);
  vec2 field=part<.5?chart*vec2(21.,48.):chart*vec2(36.,6.);
  glow+=edgeTint*.19*thread(chart.y*(part<.5?17.:6.)+.56*sin(9.*chart.x));
#endif
  vec4 glass=luminous(skin*light,edgeTint,glow*.79,rim,spec,motes(field),energy);
  if(part>2.5&&part<3.5){
    // The paired eyes face slightly forward. Keep the pupil horizontal.
#ifdef MANTA
    vec3 eye=(vec3(local.xy,abs(local.z))-vec3(.216,.054,.154))/.016;
    float pupil=length(vec2(eye.x*.91-eye.z*.43,eye.y));
#else
    vec3 eye=(vec3(local.xy,abs(local.z))-vec3(.18,.069,.139))/vec3(.055,.049,.04);
    float pupil=length(vec2(eye.x*.94-eye.z*.342,eye.y*(2.76-.49*focus)));
#endif
    vec2 d=vec2(eye.x*.94-eye.z*.342,eye.y);
    float r=length(d);
    vec3 ink=vec3(.04,.016,.114);
    vec3 iris=mix(vec3(.91,.32,.08),gold,.5+.48*sin(31.*atan(d.y,d.x)+9.*r));
    vec3 col=mix(ink,iris,1.-smoothstep(.73,.86,r));
    col+=gold*.76*line(r-.754,.05);
    col=mix(col,ink,1.-smoothstep(.52,.61,pupil));
    col+=vec3(.84,1.,1.)*(spec+.85*line(length(d-vec2(.14,.16)),.13));
    glass=vec4(col,1.);
  }
  gl_FragColor=vec4(mix(glass.rgb,vec3(.039,.18,.33),.28*rest),glass.a);
}`

export function makeRayOctopus(kind){
  const ray=kind===24
  const uniforms={}
  for(const key of ['seconds','beat','phase','age','heat','lit','rest','focus'])uniforms[key]={value:0}
  const material=luminousMaterial({
    vertexShader,fragmentShader,uniforms,defines:{MANTA:ray},
  })
  const object=new Mesh(model(ray),material)
  return {
    object,
    update(f,t){
      uniforms.seconds.value=t
      uniforms.beat.value=f.beat
      uniforms.phase.value=f.phase
      uniforms.age.value=f.age
      uniforms.heat.value=f.heat
      uniforms.lit.value=f.light
      uniforms.rest.value=f.rest
      uniforms.focus.value=f.focus??Number(!!f.selected)
    },
    dispose(){object.geometry.dispose();material.dispose()}
  }
}
