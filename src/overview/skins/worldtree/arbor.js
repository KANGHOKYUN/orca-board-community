import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3, Float32BufferAttribute,
  Group, Line, LineBasicMaterial, Mesh, ShaderMaterial, Vector3, Vector4,
} from 'three'
import {luminousMaterial} from '../habitat/luminous.js'

const {sin,cos,sqrt,PI,min,floor}=Math
const tau=2*PI
const v=(...args)=>new Vector3(...args)
const polar=(a,r,y)=>v(r*cos(a),y,r*sin(a))
const path=(...points)=>new CatmullRomCurve3(points)

// Each pair fans out on a different level and at a different depth.
const sites=[
  [-.28,.74,.18],[.30,.71,-.14],[-.71,.56,-.39],[.73,.55,.34],
  [-1.05,.30,.13],[1.06,.27,-.18],[-.51,.25,.61],[.47,.22,-.57],
  [-.85,-.025,-.30],[.82,-.05,.45],
  [-.52,.67,-.56],[.54,.70,.56],[-.94,.47,.48],[.95,.43,-.48],
  [-.30,.42,-.75],[.33,.40,.74],[-.68,.12,-.52],[.71,.10,.57],
  [-.42,-.11,.36],[.40,-.13,-.40],
]

// The mesh stores both the centre line and the grown surface. A single time
// sample can therefore grow or rewind every ring and folded leaf in place.
const vertexShader=`
  attribute vec3 centre, timing, detail;
  uniform vec4 state[${sites.length+1}];
  uniform float canopy;
  varying vec3 grain, facing, local;
  varying vec4 sap;
  void main(){
    vec4 s=state[int(timing.x)];
    float radius=smoothstep(timing.y,timing.y+timing.z,s.x);
    if(timing.x==0. && detail.z<0.)radius*=canopy;
    vec3 p=mix(centre,position,radius);
    local=position;
    grain=detail;
    facing=normalMatrix*normal;
    sap=vec4(timing.y,s.yzw);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`

const fragmentShader=`
  varying vec3 grain, facing, local;
  varying vec4 sap;
  const vec3 mint=vec3(.18,1.,.86), ice=vec3(.46,.85,1.);
  const vec3 lilac=vec3(.68,.48,1.), pearl=vec3(.89,1.,1.);
  float stripe(float k,float width){
    float aa=max(.002,fwidth(k)*.48);
    return (1.-smoothstep(width-aa,width+aa,abs(fract(k)-.5)))*(1.-smoothstep(.22,.65,aa));
  }
  void main(){
    vec3 n=normalize(facing+vec3(.00001));
    float light=.5+.5*dot(n,normalize(vec3(-.34,.83,.46)));
    float rim=pow(1.-min(1.,abs(n.z)),1.87);
    float heat=sap.y, focus=max(0.,sap.z);
    float flow=pow(max(0.,cos(15.*sap.x-sap.w)),5.)*heat;
    float swirl=.5+.5*sin(5.*local.x+3.*local.z+sin(local.y*9.));
    vec3 hue=mix(mint,lilac,smoothstep(.02,1.,.7*swirl+.43*local.y));
    hue=mix(hue,vec3(.99,.72,.39),.33*heat+.6*focus);
    if(grain.z<0.){
      // 접힌 잎의 양옆과 중앙 잎맥은 유리처럼 빛나고 잎 속은 숲을 비춘다.
      float shade=-grain.z, leaf=abs(grain.x), tip=grain.y;
      float edge=leaf/max(.01,min(tip/.43,(1.-tip)/.57));
      float vein=1.-smoothstep(.0,.11+.5*fwidth(leaf),leaf);
      float glint=smoothstep(.65,.97,shade+.17*heat)*smoothstep(.48,.99,tip);
      float ink=(.09+.28*light+.26*vein+.35*smoothstep(.72,1.,edge)+.2*rim);
      ink*=.13+shade*1.07+.38*focus+.24*flow;
      vec3 c=vec3(.006,.024,.104)+hue*ink+mix(ice,pearl,shade)*glint;
      gl_FragColor=vec4(c,clamp(.29+.71*ink+glint,.3,1.));
    }else{
      if(!gl_FrontFacing)discard;
      float u=grain.x, t=grain.y, thick=grain.z;
      float k=3.*u+.14*sin(8.*t+6.283*u)+.046*sin(18.*t-12.566*u);
      float vein=stripe(k,.028+.043*heat);
      float silk=stripe(k*3.+.31*sin(12.*t+6.28*u),.054);
      float dust=motes(vec2(u*22.,t*51.))*smoothstep(.006,.034,thick);
      float root=smoothstep(.19,.68,-local.y);
      vec3 tint=mix(hue,mix(ice,lilac,.42+.26*swirl),root);
      vec3 tracery=tint*(.22*silk+.27*flow+.28*focus+.14*heat);
      tracery+=mix(tint,pearl,.37)*vein*(.52+.84*flow+.43*focus);
      float twig=1.-smoothstep(.001,.009,thick);
      tracery+=twig*tint*(.17+.28*heat+.39*focus);
      gl_FragColor=luminous(tint*(.18+.35*light),tint,tracery,rim*.79,flow,dust,.88+.25*focus);
    }
    if(sap.z<0.)gl_FragColor.a*=.51;
  }`

function sculpture(count){
  const positions=[],normals=[],centres=[],timing=[],detail=[],indices=[],tracks=[],stars=[]
  let seed=293,slot=0
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  function vertex(p,n,axis,start,span,a,b,c){
    positions.push(p.x,p.y,p.z)
    normals.push(n.x,n.y,n.z)
    centres.push(axis.x,axis.y,axis.z)
    timing.push(slot,start,span)
    detail.push(a,b,c)
  }

  // Parallel transport keeps the grain continuous even at vertical tangents.
  function stem(curve,base,tip,steps,sides,birth=0,duration=0){
    const phase=random()*tau
    let side=v(1,0,0)
    for(let j=0;j<=steps;j++){
      const t=j/steps,p=curve.getPoint(t),dir=curve.getTangent(t)
      side.addScaledVector(dir,-side.dot(dir)).normalize()
      const cross=v().crossVectors(dir,side)
      const radius=tip+(base-tip)*(1-t)**1.43
      const turn=phase+.53*sin(t*5+phase)+t*1.1
      for(let i=0;i<=sides;i++){
        const angle=tau*i/sides+turn
        const n=side.clone().multiplyScalar(cos(angle)).addScaledVector(cross,sin(angle))
        const r=radius*(1+.065*cos(5*angle+phase+t*4)+.05*sin(3*angle-7*t))
        const k=positions.length/3
        vertex(p.clone().addScaledVector(n,r),n,p,birth+duration*t,min(.04,(1-birth)*.18),i/sides,t,r)
        if(i&&j)indices.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)
      }
    }
  }
  function leaf(p,dir,size,birth,span,lum){
    const axis=v().crossVectors(dir,v(random()-.5,random()-.5,random()-.5)).normalize()
    const n=v().crossVectors(dir,axis)
    const mid=p.clone().addScaledVector(dir,size*.43)
    const k=positions.length/3
    const add=(q,u,t)=>vertex(q,n,p,birth,span,u,t,-lum)
    add(p,0,0)
    add(mid.clone().addScaledVector(axis,-size*.21),-1,.43)
    add(mid.clone().addScaledVector(n,size*.105),0,.43)
    add(mid.clone().addScaledVector(axis,size*.18),1,.43)
    add(p.clone().addScaledVector(dir,size),0,1)
    indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3)
  }
  function spray(p,dir,length,birth,span,shade){
    const bend=polar(random()*tau,length*.18,length*(random()-.4)*.38)
    const mid=p.clone().addScaledVector(dir,length*.51).add(bend)
    const end=p.clone().addScaledVector(dir,length)
    const twig=path(p,mid,end)
    stem(twig,length*.029,.0005,5,4,birth,.30*span)
    for(let j=0;j<15;j++){
      const t=.26+random()*.74
      const d=polar(random()*tau,1,random()*1.6-.63).addScaledVector(dir,.64).normalize()
      const lum=(.23+random()*.75)*shade
      const size=.018+random()*.054
      leaf(twig.getPoint(t),d,size,birth+(.30*t+.11*random())*span,span*.25,lum)
    }
  }
  function crown(curve,duration,shade){
    for(let j=0;j<11;j++){
      const u=.38+.61*j/10
      const fork=curve.getPoint(u)
      const out=curve.getTangent(u)
      const d=polar(j*2.4+random(),.9,random()*1.5-.42).addScaledVector(out,.52).normalize()
      const len=.095+.11*random()
      const elbow=fork.clone().addScaledVector(out,len*.45).addScaledVector(d,len*.32)
      const tip=fork.clone().addScaledVector(d,len)
      const shoot=path(fork,elbow,tip)
      // A fork cannot appear ahead of the growing tip of its parent.
      const start=duration*u,span=min(.28,1-start)
      stem(shoot,.009,.0014,7,6,start,.34*span)
      for(let k=0;k<6;k++){
        const t=.46+.54*random()
        const dir=polar(2.4*k,.92,random()*1.65-.8).add(d).normalize()
        spray(shoot.getPoint(t),dir,.047+.066*random(),start+.34*span*t,span,shade)
      }
    }
  }

  // The roots spread in three dimensions. Long roots skim the surface,
  // shorter roots descend beneath the central knot.
  for(let i=0;i<32;i++){
    const a=i*2.4,r=.16+random()*.98,fall=-.98+.31*r
    const end=polar(a,r,fall)
    const root=path(polar(a-.55,.055,-.33-random()*.16),polar(a+.43,.18,-.56),
      polar(a+.19,.19+r*.26,-.62+.034*sin(a*6)),polar(a-.08,r*.78,fall+.079*random()),end)
    stem(root,.059+.048*random(),.002,27,10)
    for(let j=0;j<6;j++){
      const p=root.getPoint(.38+random()*.44)
      const b=a+(j%2?1:-1)*(.3+.88*random())
      const length=.062+.163*random()
      stem(path(p,p.clone().add(polar(b-.38,length*.5,-.014)),
        p.clone().add(polar(b,length,-.035-random()*.089))),.011,.00065,8,5)
    }
  }
  const core=t=>v(.058*sin(6.3*t-.4),-.61+t*.99,.027*cos(8*t))
  for(let i=0;i<8;i++){
    const a=tau*i/8
    const trunk=path(...Array.from({length:13},(_,j)=>{
      const t=j/12,turn=a+5*t+.36*sin(t*7+a)
      return core(t).add(polar(turn,.159*(1-t)**2+.044+.034*sin(t*5+a),0))
    }))
    stem(trunk,i%2?.059:.095,.007,49,20)
  }
  // Slender crossing roots bind the flare to the upright stems.
  for(let i=0;i<12;i++){
    const a=i*tau/12,side=i%2?1:-1
    const root=path(core(.56).add(polar(a-.81*side,.053,0)),
      core(.29).add(polar(a+.85*side,.13,0)),polar(a,.24,-.53),
      polar(a-.24*side,.41,-.64),polar(a+.035,.71+.11*sin(i),-.72-.09*cos(2*i)))
    stem(root,.021,.001,35,8)
  }
  // 층마다 아래로 휘는 가지를 뻗고, 끝에 가느다란 별빛 꽃송이를 늘어뜨린다.
  for(let i=0;i<19;i++){
    const a=i*2.4,r=i<10?1.04:i<16?.69:.33
    const end=polar(a,r,(i<10?.24:i<16?.49:.65)+random()*.115)
    const bough=path(core(.43+random()*.27),polar(a+.24,r*.35,end.y*.61),
      polar(a-.09,r*.74,end.y+.086),end)
    stem(bough,.041,.0027,22,9)
    crown(bough,0,.86)
    for(let k=0;k<4;k++){
      const start=bough.getPoint(.61+.128*k)
      const drop=.12+random()*.27, sway=polar(a+1.63,.07*random(),0)
      const strand=path(start,start.clone().addScaledVector(sway,.7).add(v(0,-.4*drop,0)),
        start.clone().add(sway).add(v(0,-drop,0)))
      stem(strand,.0022,.0007,9,4)
      for(let j=1;j<=6;j++){
        const d=polar(j*2.4,.36,-1).normalize()
        const p=strand.getPoint(j/6)
        leaf(p,d,.018+.024*random(),0,.1,.68+.32*random())
        if(j===6||j===4)stars.push([p,j===6?.038:.021])
      }
    }
    for(let j=0;j<14;j++){
      const p=bough.getPoint(.42+random()*.58)
      stars.push([p.add(polar(random()*tau,.19*random(),.14*random())),.026+.083*random()**3])
    }
  }
  for(let i=0;i<count;i++){
    slot=i+1
    const end=v(...sites[i]),lane=i>>1,s=i%2?1:-1
    const start=core([.71,.58,.47,.54,.37,.64,.55,.49,.42,.33][lane])
    const curve=path(start,start.clone().add(v(s*.092,.136,end.z*.24)),
      v(end.x*.56,end.y*.42+start.y*.32,end.z*.67),
      v(end.x*.87,end.y-.123,end.z*.89),end)
    tracks.push(curve)
    stem(curve,.062,.009,46,14,0,.96)
    crown(curve,.96,1)
  }
  const geometry=new BufferGeometry()
  for(const [name,data] of Object.entries({position:positions,normal:normals,centre:centres,timing,detail})){
    geometry.setAttribute(name,new Float32BufferAttribute(data,3))
  }
  geometry.setIndex(indices)
  return {geometry,tracks,stars}
}

// Camera-facing lights travel up the actual curved branches. Each halo and
// its tiny bright centre share one quad, regardless of the display density.
const buds=[.26,.46,.63,.78,.88,.95]
const lightsPerBranch=4+buds.length
function lights(count,stars){
  const geometry=new BufferGeometry()
  const fixed=1+lightsPerBranch*count
  const data=new Float32BufferAttribute(new Float32Array((fixed+stars.length)*4*4),4)
  const corners=[],indices=[]
  for(let i=0;i<fixed+stars.length;i++){
    const phase=i>=fixed?i*2.4:0
    corners.push(-1,-1,phase,1,-1,phase,1,1,phase,-1,1,phase)
    const n=4*i
    indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(corners,3))
  geometry.setAttribute('bulb',data)
  geometry.setIndex(indices)
  const material=new ShaderMaterial({
    uniforms:{seconds:{value:0}},
    transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
      attribute vec4 bulb;
      uniform float seconds;
      varying vec2 disc;
      varying vec3 hue;
      void main(){
        disc=position.xy;
        vec4 p=modelViewMatrix*vec4(bulb.xyz,1.);
        float radius=bulb.w*length(modelViewMatrix[0].xyz);
        float phase=position.z;
        hue=vec3(1.,.64,.27);
        if(phase>0.){
          radius*=.84+.16*sin(seconds*1.6+phase);
          hue=mix(vec3(.21,.92,1.),vec3(.93,.44,1.),.5+.5*cos(phase));
        }
        p.xy+=disc*radius;
        p.z+=radius*.48;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 disc;
      varying vec3 hue;
      void main(){
        float r=length(disc);
        float spark=1.-smoothstep(.026,.12,r);
        float rays=.57*exp(-28.*sqrt(abs(disc.x*disc.y)))*(1.-smoothstep(.02,.83,r));
        gl_FragColor=vec4(hue+spark*.74,spark+rays+.63*pow(max(0.,1.-r),3.));
      }`,
  })
  const mesh=new Mesh(geometry,material)
  mesh.frustumCulled=false
  function place(index,p,r){
    for(let j=0;j<4;j++)data.setXYZW(index*4+j,p.x,p.y,p.z,r)
  }
  place(0,v(.067,-.39,.175),.21)
  stars.forEach(([p,r],i)=>place(fixed+i,p,r))
  // 잎 주변의 고정된 빛은 첫 프레임에만 전송한다.
  function update(time){
    material.uniforms.seconds.value=time
    data.clearUpdateRanges()
    data.addUpdateRange(0,fixed*16)
    data.needsUpdate=true
  }
  return {mesh,place,update}
}

export function makeArbor(count){
  const object=new Group()
  const {geometry,tracks,stars}=sculpture(count)
  const state=Array.from({length:sites.length+1},()=>new Vector4(1,0,0,0))
  const canopy={value:0}
  const material=luminousMaterial({
    vertexShader,fragmentShader,uniforms:{state:{value:state},canopy},
  })
  const glow=lights(count,stars)
  glow.mesh.renderOrder=1
  // 잎 뒤에 가려지는 가지도 선택하면 줄기부터 현재 끝까지 보이게 한다.
  const samples=96
  const trace=new Line(
    new BufferGeometry().setFromPoints(tracks.flatMap(track=>track.getPoints(samples))),
    new LineBasicMaterial({color:0xffdb86,transparent:true,opacity:.88,depthTest:false,depthWrite:false}),
  )
  trace.renderOrder=2
  object.add(new Mesh(geometry,material),glow.mesh,trace)
  const tips=tracks.map(()=>v()),point=v()
  function update(rows,time){
    let volume=0
    trace.visible=false
    for(let i=0;i<count;i++){
      const {growth,active,hot,selected,phase,background}=rows[i]
      const distant=background&&!selected&&!hot
      volume+=growth
      const g=sqrt(growth),heat=active?min(1,.55+active*.12):0
      const beat=time*(.32+.14*heat)+phase,focus=selected?1:hot?.62:0
      state[i+1].set(g,heat,distant?-1:focus,beat*3*tau)
      tracks[i].getPoint(g,tips[i])
      if(selected&&g>0){
        trace.visible=true
        trace.geometry.setDrawRange(i*(samples+1),floor(g*samples)+1)
      }
      const start=i*lightsPerBranch+1
      glow.place(start,tips[i],min(1,g*6)*(distant?.047:.084+.038*heat+.055*focus))
      for(let j=0;j<3;j++){
        const u=beat+j/3,t=u-floor(u)
        tracks[i].getPoint(t*g,point)
        glow.place(start+j+1,point,g*(.092*heat+.062*focus))
      }
      // Each new bud unfolds around this branch's moving tip, including on rewind.
      for(let j=0;j<buds.length;j++){
        const opened=min(1,Math.max(0,(growth-buds[j])/.07))
        const a=j*2.4+phase*tau+time*(.19+.08*heat),r=(.105+.019*(j%3))*opened
        point.set(r*cos(a),r*sin(a),.057*cos(a*.9)).add(tips[i])
        glow.place(start+j+4,point,opened*(distant?.021:.043+.018*heat+.026*focus))
      }
    }
    canopy.value=.55+.45*min(1,sqrt(volume/4))
    glow.update(time)
    return tips
  }
  function dispose(){
    geometry.dispose()
    material.dispose()
    glow.mesh.geometry.dispose()
    glow.mesh.material.dispose()
    trace.geometry.dispose()
    trace.material.dispose()
  }
  return {object,update,dispose}
}
