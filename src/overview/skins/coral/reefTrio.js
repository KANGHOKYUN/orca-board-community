import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3,
  Float32BufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three'
import {luminousMaterial} from '../habitat/luminous.js'

const {PI, sin, cos, sqrt, abs, max, min} = Math
const tau = 2 * PI
const SKIN=0, FIN=1, EYE=2, SPINE=3, LIP=4, CAVITY=5, FANG=6, ANTENNA=7, BULB=8, PEARL=9

// Pack the skin and its details into a single indexed surface. Author both
// poses together so the eyes, mouth, fins and spines follow the same motion.
function anatomy() {
  const base=[], pose=[], tags=[], uv=[], index=[]
  function patch(part,rows,cols,sample,wrap=true) {
    const start=tags.length, stride=wrap?cols:cols+1
    for(let i=0;i<=rows;i++)for(let j=0;j<stride;j++){
      const u=i/rows, v=j/cols
      const [x,y,z,s=u,t=v]=sample(u,v,0)
      const [a,b,c]=sample(u,v,1)
      base.push(x,y,z);pose.push(a,b,c);tags.push(part);uv.push(s,t)
      if(i===rows||j===cols)continue
      const k=start+i*stride+j,l=start+i*stride+(j+1)%stride
      index.push(k,l,k+stride,l,l+stride,k+stride)
    }
  }
  function orb(part,center,radius,side=1) {
    const n=part===EYE?20:10
    patch(part,n,n*2,(u,v,p)=>{
      const [x,y,z]=center(p), r=radius(p)
      const h=-cos(PI*u), w=sin(PI*u), a=w*cos(tau*v),b=w*sin(tau*v)
      // A forward tilt keeps a little of the iris visible from the front.
      return [x+r*a,y+r*h,z+r*b,a*.91-b*side*.41,h]
    })
  }
  function tube(part,knots,steps,sides,radius) {
    const curves=[0,1].map(p=>new CatmullRomCurve3(knots(p).map(pt=>new Vector3(...pt))))
    let ring
    patch(part,steps,sides,(u,v,p)=>{
      if(!v&&!p)ring=curves.map(c=>[c.getPoint(u),c.getTangent(u)])
      const [center,d]=ring[p],r=radius(u,p,v), h=r*cos(tau*v)
      return [center.x-d.y*h,center.y+d.x*h,center.z+r*sin(tau*v),u,cos(tau*v)]
    })
  }
  // A fan is swept from its root to the scalloped trailing edge.
  function fan(root,tip) {
    patch(FIN,12,36,(u,v,p)=>{
      const [x,y,z]=root(v,p),[a,b,c]=tip(v,p)
      const r=u*(1-.034*u*u*(1-cos(v*tau*9)))
      return [x+(a-x)*r,y+(b-y)*r,z+(c-z)*r+.005*u*sin(v*tau*9)]
    },false)
  }
  function geometry() {
    const g=new BufferGeometry()
    g.setIndex(index)
    g.setAttribute('position',new Float32BufferAttribute(pose,3))
    g.computeVertexNormals()
    g.setAttribute('other',g.getAttribute('position'))
    g.setAttribute('otherNormal',g.getAttribute('normal'))
    g.deleteAttribute('normal')
    g.setAttribute('position',new Float32BufferAttribute(base,3))
    g.setAttribute('part',new Float32BufferAttribute(tags,1))
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    g.boundingSphere.radius+=.22
    return g
  }
  return {patch,orb,tube,fan,geometry}
}

function puffer({patch,orb,fan,tube}) {
  function shell(x,y,z,p){
    return [.056+(.333+.017*p)*x, (.207+.126*p)*y, (.192+.14*p)*z]
  }
  patch(SKIN,50,56,(u,v,p)=>{
    const a=PI*u,b=tau*v
    return shell(-cos(a),sin(a)*cos(b),sin(a)*sin(b),p)
  })
  // The spines tilt backwards when folded. A Fibonacci lattice avoids
  // clumping at the poles, leaving clear patches for the face and flippers.
  for(let i=0;i<208;i++){
    const x=(i+.5)/104-1, r=sqrt(1-x*x), a=i*2.399963
    const y=r*cos(a),z=r*sin(a)
    if(x>.62||x<-.96||(x>.38&&y>.02&&y<.64&&abs(z)>.48)||
      (x>-.48&&x<.16&&abs(y+.06)<.23&&abs(z)>.75)) continue
    const length=.067+.021*sin(7*a)
    patch(SPINE,4,7,(u,v,p)=>{
      const [cx,cy,cz]=shell(x,y,z,p)
      const s=tau*v, w=(.012+.007*p)*(1-u),h=length*(.31+.69*p)*u-.005
      const along=w*cos(s),across=w*sin(s)
      const radial=h*r-along*x
      return [cx+x*h+r*along-.023*u*(1-p),cy+radial*cos(a)-across*sin(a),
        cz+radial*sin(a)+across*cos(a)]
    })
  }
  for(const side of [-1,1]){
    orb(EYE,p=>shell(.668,.293,.697*side,p),p=>.064+.006*p,side)
    fan((v,p)=>[.053,.012-.054*v,side*(.175+.14*p)],
      (v,p)=>[-.107+.043*cos(PI*v),.043-.143*v,side*(.285+.15*p+.03*sin(PI*v))])
  }
  for(const side of [-1,1])fan((v,p)=>[-.20+.122*v,side*(.125+.104*p),0],
    (v,p)=>[-.306+.126*v,side*(.205+.11*p+.04*sin(PI*v)),0])
  tube(SKIN,p=>[[-.197,0,0],[-.277-.016*p,0,0],[-.385-.018*p,0,0]],12,16,u=>(.067-.047*u)*(1-u**10))
  fan((v,p)=>[-.344-.023*p,.033-.066*v,0],
    (v,p)=>[-.481-.029*p-.05*sin(PI*v),.14-.28*v,0])
  // The mouth opening stays just outside the shell even when inflated.
  patch(CAVITY,1,36,(u,v,p)=>[.391+.017*p,-.024-.017*p+.018*u*sin(tau*v),.037*u*cos(tau*v)])
  patch(LIP,12,36,(u,v,p)=>{
    const a=tau*v,b=tau*u
    return [.388+.016*p+.016*sin(b),-.024-.017*p+(.022+.011*cos(b))*sin(a),(.041+.015*cos(b))*cos(a)]
  })
}

function seahorse({patch,tube,orb,fan}) {
  // The coronet, snout, neck, armoured belly and spiral form one continuous
  // centre line. The second pose opens the end of the tail from its base.
  const crown=[
    [.271,.241,0],[.227,.256,0],[.141,.29,0],[.095,.312,0],[.045,.326,0],
    [-.032,.314,0],[-.09,.243,0],[-.088,.177,0],[-.047,.119,0],[.006,.028,0],
    [.018,-.058,0],[.001,-.135,0],[-.058,-.195,0],[-.127,-.23,0],
  ]
  const curled=[[-.169,-.278,0],[-.165,-.351,0],[-.119,-.414,0],[-.048,-.427,0],
    [.009,-.394,0],[.019,-.338,0],[-.016,-.301,0],[-.064,-.302,0],[-.086,-.338,0],
    [-.069,-.366,0],[-.044,-.362,0],[-.039,-.341,0]]
  const loose=[[-.17,-.284,0],[-.144,-.366,0],[-.065,-.41,0],[.033,-.424,0],
    [.112,-.402,0],[.158,-.358,0],[.173,-.314,0],[.16,-.277,0],[.136,-.26,0],
    [.101,-.258,0],[.077,-.28,0],[.079,-.302,0]]
  const radii=[.022,.019,.025,.058,.076,.083,.069,.061,.075,.102,.096,.076,.051,.039,
    .034,.028,.021,.019,.016,.015,.014,.014,.011,.009,.008,0]
  tube(SKIN,p=>[...crown,...(p?loose:curled)],175,30,(u,p,v)=>{
    const t=u*(radii.length-1),i=Math.floor(t),r=radii[i]+(t-i)*((radii[i+1]??0)-radii[i])
    return u<.22?r:r*(1+.04*cos(7*tau*v)+.052*cos(tau*(u-.22)*43))
  })
  for(const side of [-1,1]){
    orb(EYE,()=>[.057,.336,.067*side],()=>.036,side)
    fan(v=>[-.007,.277-.048*v,.065*side],
      v=>[-.09,.322-.113*v,side*(.113+.027*sin(PI*v))])
  }
  for(let i=0;i<6;i++){
    const x=.055-.027*i,y=.381-max(0,i-3)*.017
    tube(SPINE,()=>[[x,y-.028,0],[x-.018,y+.024,0],[x-.032,y+.047+.038*sin(i*.8),0]],9,10,u=>.026*(1-u))
  }
  for(const [x,y] of [[-.154,.285],[-.16,.232],[-.145,.183],[-.126,.137],[-.105,.093],
    [-.096,.047],[-.084,.0],[-.076,-.043],[-.075,-.085],[-.079,-.124]]){
    tube(SPINE,()=>[[x+.016,y,0],[x-.006,y,0],[x-.029,y+.02,0]],5,7,u=>.016*(1-u))
  }
  fan(v=>[-.080,.084-.178*v,0],v=>[-.187-.058*sin(v*PI),.102-.235*v,0])
  patch(CAVITY,1,22,(u,v)=>[.269,.242+.02*u*sin(v*tau),.02*u*cos(v*tau)])
  patch(LIP,10,22,(u,v)=>[.267+.007*sin(u*tau),.242+(.021+.005*cos(u*tau))*sin(v*tau),(.021+.005*cos(u*tau))*cos(v*tau)])
}

const lamp=[.396,.223,.012], drift=[.046,.032,.046]
const lantern=p=>lamp.map((v,i)=>v+drift[i]*p)

function angler({patch,orb,fan,tube}) {
  // The last body ring doubles as the perimeter of the open jaws.
  function jaw(a){
    const h=cos(a)
    return [.125+.236*abs(h)**1.8-.035*h,-.115+.124*h+.051*h*h,.183*sin(a)]
  }
  patch(SKIN,38,56,(u,v)=>{
    const b=cos(v*tau),s=sin(v*tau),a=u*PI*.5
    const r=(.102+.898*sin(a)**1.9)*(1-(1-u)**30)
    return [-.365+.458*u,-.083+.042*(1-u)+b*r*.24,s*r*.202,u*.7,b]
  })
  patch(SKIN,24,56,(u,v)=>{
    const a=v*tau, h=cos(a),s=sin(a), [x,y,z]=jaw(a)
    const k=1-cos(u*PI*.5), bulge=.014*sin(PI*u)
    return [.093+sin(u*PI*.5)*(x-.093),(-.083+.24*h)*(1-k)+k*y+bulge*h,
      .202*s*(1-k)+z*k+bulge*s,.7+.3*u,h]
  })
  patch(CAVITY,12,56,(u,v)=>{
    const [x,y,z]=jaw(v*tau)
    return [x*(1-u),-.109+(y+.109)*(1-u),z*(1-u)]
  })
  patch(LIP,12,64,(u,v)=>{
    const a=tau*v, [x,y,z]=jaw(a),r=.014+.006*(1-cos(a))
    return [x+r*sin(u*tau),y+r*cos(u*tau)*cos(a),z+r*cos(u*tau)*sin(a)]
  })
  for(const side of [-1,1]){
    for(let i=-8;i<=8;i++){
      const a=i*.145+(side===1?0:PI), [x,y,z]=jaw(a)
      const len=(.075+.029*cos(5*i))*(1-.072*abs(i))
      tube(FANG,()=>[[x,y,z],[x-.015,y-side*len*.59,z*.971],[x-.04,y-side*len,z*.91]],6,7,u=>.008*(1-u))
    }
    orb(EYE,()=>[.189,.068,.139*side],()=>.056,side)
    fan(v=>[-.007,-.086-.096*v,.175*side],v=>[-.203-.056*sin(v*PI),-.033-.24*v,.248*side])
    for(let j=0;j<6;j++){
      const u=.84-j*.102, r=.102+.898*sin(u*PI*.5)**1.9
      orb(PEARL,()=>[-.365+.458*u,-.083+.042*(1-u),r*.202*side],()=>.011-.0008*j)
    }
  }
  fan(v=>[-.337,-.025-.039*v,0],v=>[-.475-.05*sin(PI*v),.095-.294*v,0])
  fan(v=>[-.231+.243*v,-.011+.112*v,0],v=>[-.32+.328*v,.06+.133*v+.046*sin(PI*v),0])
  tube(ANTENNA,p=>[[.048,.134,0],[.062,.23,0],[.124,.352,0],[.239+.016*p,.406,0],
    [.343+.035*p,.365+.018*p,.011],lantern(p)],38,12,u=>.007+.016*(1-u)**4)
  orb(BULB,lantern,()=>.04)
}
const vertexShader=`
attribute vec3 other,otherNormal;
attribute float part;
uniform float morph,beat,heat,age;
uniform vec3 beacon;
varying vec3 P,N;
varying vec2 chart;
varying float region;
void main(){
  vec3 p=mix(position,other,morph);
  vec3 n=mix(normal,otherNormal,morph);
  if(part==1.){
    float flap=sin(2.4*beat-2.8*uv.x+.9*uv.y)*uv.x;
    if(abs(position.z)>.035){
      p.y+=.049*flap;
      p.z+=sign(p.z)*.023*flap;
    }else p.z+=.023*flap;
  }
#ifdef HORSE
  p.z+=.018*sin(1.6*beat+p.y*13.)*(1.-smoothstep(-.35,-.13,p.y));
#else
  float t=clamp((.02-p.x)/.55,0.,1.);
  float a=beat-2.5*t;
  float amp=.066+.042*heat;
  float slope=-amp*t*(2.*sin(a)-2.5*t*cos(a))/.55;
  p.xz+=vec2(-p.z*slope,amp*t*t*sin(a));
  n.xz+=vec2(-n.z*slope,n.x*slope);
#ifdef ANGLER
  if(part==8.)p=beacon+(p-beacon)*(.72+.72*age+.08*sin(beat*1.6));
#endif
#endif
  N=normalMatrix*n;
  P=p;chart=uv;region=part;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragmentShader=`
uniform float age,light,heat,rest,seconds,phase;
uniform vec3 beacon;
varying vec3 P,N;
varying vec2 chart;
varying float region;
const vec3 sea=vec3(.3,.94,1.);
#ifdef PUFFER
const vec3 base=vec3(1.,.58,.07), edge=vec3(1.,.93,.52);
#elif defined(HORSE)
const vec3 base=vec3(1.,.276,.205), edge=vec3(1.,.836,.385);
#else
const vec3 base=vec3(.29,.177,.678), edge=vec3(.364,.902,1.);
#endif
float fleck(vec3 q){
  float d=length(fract(q+.076*sin(q.zxy*2.))-.5);
  float pixel=clamp(.4*fwidth(d),.01,.15);
  return 1.-smoothstep(.23-pixel,.23+pixel,d);
}
void main(){
  vec3 n=normalize(N+vec3(.0001));
  if(n.z<0.)n=-n;
  vec3 sun=normalize(vec3(-.36,.83,.4));
  float rim=pow(max(0.,1.-n.z),2.);
  float lambert=.72+.36*dot(n,sun);
  float gloss=pow(max(0.,dot(n,normalize(sun+vec3(.0,.0,1.)))),27.);
  float u=chart.x, v=chart.y;
  vec3 tint=base, emit=vec3(0.);
  if(region==0.){
#ifdef PUFFER
    float belly=1.-smoothstep(-.061,-.035,P.y+.015*sin(P.x*21.));
    tint=mix(base,vec3(1.,.95,.725),belly);
    float spot=fleck(P*14.);
    tint=mix(tint,vec3(.401,.176,.102),spot*smoothstep(-.081,.03,P.y));
    emit+=edge*.64*fleck(P*28.)*(1.-belly);
#elif defined(HORSE)
    float rib=pow(.5+.5*cos(270.177*(u-.22)),6.);
    float seam=smoothstep(.83,1.,abs(v));
    tint=mix(base,edge,.49*seam+.34*rib);
    emit=edge*(.56*rib*seam+.61*fleck(P*28.));
    tint+=vec3(.11,.11,.07)*sin(u*45.);
#else
    tint=mix(base,vec3(.146,.41,.63),.4+.37*sin(P.x*25.+.7*sin(P.y*71.)));
    emit+=.53*sea*fleck(P*26.)+.37*base*fleck(P*48.);
#endif
    float drift=.74*seconds+phase;
    float tide=sin(P.x*26.+sin(17.*P.z+drift))+sin(P.y*34.-drift+.76*cos(P.x*29.));
    emit+=.36*edge*smoothstep(1.33,2.,tide);
  }else if(region==1.){
    float rib=pow(.5+.5*cos(56.55*v),5.);
    tint=mix(base,edge,.22+.5*u);
    emit=edge*(.56*rib+.61*smoothstep(.87,.96,u));
  }else if(region==2.){
    float r=length(chart);
    float aa=clamp(fwidth(r)*.6,.012,.111);
    vec3 iris=mix(edge,sea,.42+.4*sin(atan(v,u)*28.));
    tint=mix(vec3(.005,.018,.039),iris,smoothstep(.52-aa,.52+aa,r)*(1.-smoothstep(.81-aa,.81+aa,r)));
    emit+=vec3(1.)*(1.-smoothstep(.097,.185,length(chart-vec2(.16,.242))));
    emit+=sea*.69*(1.-smoothstep(.057,.096,length(chart+vec2(.145,.185))));
    gloss*=1.42;
    rim*=.16;
  }else if(region==3.){
    tint=mix(base,edge,u);
    emit=edge*pow(u,3.)*.61;
  }else if(region==4.){
    tint=mix(base,vec3(1.,.43,.305),.54);
  }else if(region==5.){
    tint=vec3(.052,.014,.117);
    rim=0.;gloss=0.;
  }else if(region==6.){
    tint=vec3(.864,.954,1.);
    emit=sea*.23;
  }else if(region==7.){
    tint=mix(base,sea,u);
    emit=sea*(.32+u*.41);
  }else{
    tint=sea;
    emit=(region==8.?vec3(.94,1.,1.):sea*.73);
  }
#ifdef ANGLER
  float distanceToLamp=length(P-beacon);
  emit+=vec3(.07,.75,.94)*exp(-distanceToLamp/(.078+.081*age))*(1.+.15*sin(seconds*2.6));
#endif
  float intensity=(.96+.072*heat+.175*light)*(1.-.38*rest);
  float dust=motes(chart*vec2(39.,13.));
  if(region==0.)emit+=edge*.17*thread(7.*v+.58*sin(15.*u));
  vec4 glass=luminous(tint*lambert,mix(edge,sea,.18),emit*.81,rim,gloss,dust,intensity);
  if(region==2.||region==5.||region==8.){
    glass=vec4((tint*lambert+.34*gloss+emit)*intensity,1.);
  }
  gl_FragColor=vec4(mix(glass.rgb,vec3(.067,.19,.32),.21*rest),glass.a);
}`

// The halo is a camera-facing quad sharing the bulb's local centre. Reproject
// it on every draw so camera roll and swimming never separate it from the lamp.
function glow(uniforms){
  const material=new ShaderMaterial({
    uniforms, transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
    uniform vec3 beacon;
    uniform float age;
    varying vec2 coord;
    void main(){
      vec4 c=modelViewMatrix*vec4(beacon,1.);
      c.xy+=position.xy*length(modelViewMatrix[0].xyz)*(.37+.35*age);
      coord=position.xy*2.;
      gl_Position=projectionMatrix*c;
    }`,
    fragmentShader:`
    uniform float age,heat,seconds;
    varying vec2 coord;
    void main(){
      float r=length(coord);
      float power=exp(-5.3*r)*(1.-smoothstep(.65,1.,r));
      gl_FragColor=vec4(vec3(.29,1.,.97),power*(.88+.53*age+.29*heat+.19*sin(seconds*2.6)));
    }`,
  })
  const halo=new Mesh(new PlaneGeometry(1,1),material)
  halo.frustumCulled=false
  return halo
}

export function makeReefTrio(kind){
  const model=anatomy()
  if(kind===30)puffer(model)
  else if(kind===31)seahorse(model)
  else angler(model)
  const uniforms={beacon:{value:new Vector3(...lamp)}}
  for(const key of ['age','heat','light','rest','seconds','beat','phase','morph'])uniforms[key]={value:0}
  const material=luminousMaterial({
    vertexShader,fragmentShader,uniforms,
    defines:{PUFFER:kind===30,HORSE:kind===31,ANGLER:kind===32},
  })
  const object=new Mesh(model.geometry(),material)
  const halo=kind===32?glow(uniforms):null
  if(halo)object.add(halo)
  return {
    object,
    update(f,t){
      const beat=f.beat,phase=f.phase
      uniforms.seconds.value=t
      uniforms.beat.value=beat
      uniforms.phase.value=phase
      uniforms.heat.value=f.heat
      uniforms.light.value=f.light
      uniforms.rest.value=f.rest
      uniforms.age.value=f.age
      const morph=kind===30 ? (f.focus??Number(!!f.selected))
        : kind===31 ? .5+.5*sin(.52*beat+phase)
        : .5+.5*cos(.69*beat+.24*phase)
      uniforms.morph.value=morph
      if(halo)uniforms.beacon.value.set(
        lamp[0]+drift[0]*morph,lamp[1]+drift[1]*morph,lamp[2]+drift[2]*morph)
    },
    dispose(){
      object.geometry.dispose();material.dispose()
      if(halo){halo.geometry.dispose();halo.material.dispose()}
    },
  }
}
