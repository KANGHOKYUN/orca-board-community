import * as T from 'three'

const { sin, cos, abs, pow, PI, exp } = Math
const signed = (n, p) => Math.sign(n) * pow(abs(n), p)
const V = (x, y, z) => new T.Vector3(x, y, z)

function fold(x,y,z) {
  const a=x*.050+1.2*sin(y*.038+z*.03)+.48*cos(y*.087-x*.02)+.17*sin(z*.16)
  const b=y*.058+.85*sin(x*.044+z*.021)+.31*cos(y*.061+z*.055)+.14*cos(x*.17)
  const c=z*.051+.92*sin(y*.041+x*.019)+.47*cos(x*.078-z*.03)
  const f=sin(a*1.81+b*.4)+.82*cos(b*1.86-c*.45)+.66*sin(c*2+a*.8)+.23*cos(3*b-a*1.7+c*2)
  return 1-exp(-3.4*f*f)
}

// A common parameterization keeps the translucent shell and its surface dust registered.
function surface(s,side,hind) {
  const x=s.x*side, y=s.y, z=s.z
  if (hind) {
    const pleat=sin(y*35+sin(x*6)+1.1*z)
    return [V(side*(53+52*x),-115+y*46,-44+z*87).addScaledVector(s,1.8*pleat),pleat*.5+.5]
  }
  const u=signed(x,.92), h=signed(y,.82), d=signed(z,.86)
  const width=1-.085*h-.09*d*d
  const medial=pow(1+u,u<0?2.2+.65*h:1)
  const pos=V(side*(4+94*medial*width),
    26+128*h-7*u-9*u*u-8*d*d,154*d*(1-.10*h))
  // Rounded medial wall and a swept horizontal fissure above the temporal lobes.
  const near=1-.84*Math.max(0,-x)**3
  const f=fold(abs(pos.x)+side*5,pos.y+side*3,pos.z)
  const cleft=exp(-((pos.y+13+.21*pos.z+9*cos(.037*pos.x))**2)/96)*Math.max(0,x+.25)
  pos.addScaledVector(s,(15*f-10-16*cleft+3*sin(y*7+z*4+x*3))*near)
  pos.x=side*Math.max(3,abs(pos.x)*(.986+.039*y))
  return [pos,f]
}

const vertex=`
  attribute float fold;
  varying vec3 n, p;
  varying float f;
  void main(){
    p=position; f=fold;
    n=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`
const fragment=`
  varying vec3 n,p;
  varying float f;
  uniform float t;
  void main(){
    vec3 N=normalize(n);
    float side=smoothstep(-130.,120.,p.x+0.4*p.y);
    float z=clamp(.61+p.z*.003, .12,1.);
    float rim=pow(1.-abs(N.z),2.4);
    float glint=pow(max(0.,dot(N,normalize(vec3(-.46,.71,.54)))),13.);
    float light=max(0.,dot(N,normalize(vec3(-.48,.83,.32))));
    float sheen=.5+.5*sin(p.z*.11+p.y*.055+N.y*4.+t*.29);
    vec3 base=mix(vec3(.06,.22,.39),vec3(.21,.12,.37),side);
    vec3 edge=mix(vec3(.23,.87,1.),vec3(.71,.53,1.),side);
    vec3 tint=mix(edge,vec3(.88,.91,1.),sheen*.58);
    float spec=pow(max(0.,dot(N,normalize(vec3(.4,.66,.64)))),40.);
    vec3 color=base*(.25+.35*light+.26*f)+tint*(.14*light+1.05*rim+.5*glint);
    color+=tint*.28*pow(1.-abs(sin(15.*f+N.z*1.3)),8.);
    color+=vec3(.84,.95,1.)*(.64*spec+.14*glint);
    color*=(.28+.78*z)*(.53+.52*f);
    gl_FragColor=vec4(color,.63+.29*rim);
  }`

function layer(positions, attributes, shader, dots=false) {
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  for (const [name, values] of Object.entries(attributes)) geo.setAttribute(name,new T.Float32BufferAttribute(values,1))
  const mat=new T.ShaderMaterial({...shader,depthTest:false,depthWrite:false,transparent:true,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  return dots ? new T.Points(geo,mat) : new T.LineSegments(geo,mat)
}

function dust(points, radii, phase, uniforms) {
  return layer(points,{radius:radii,phase},{
    uniforms,
    vertexShader:`
      attribute float radius,phase;
      varying vec3 color;
      uniform float t,scale;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=max(1.,radius*scale);
        float fade=clamp((p.z+508.)*.004,.12,1.);
        color=mix(vec3(.37,.75,1.),vec3(1.,.79,.56),step(.8,phase))
          *(.73+.27*sin(t*1.1+phase*75.))*fade;
      }`,
    fragmentShader:`
      varying vec3 color;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(color,exp(-18.*r*r));
      }`
  },true)
}

export function brain(group,uniforms,rng) {
  const points=[], radii=[], phase=[]
  const shell=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,transparent:true})
  for (const side of [-1,1]) for (const hind of [false,true]) {
    const geo=new T.SphereGeometry(1,hind?64:192,hind?96:136)
    const p=geo.attributes.position, folds=[]
    for(let i=0;i<p.count;i++) {
      const [pos,f]=surface(new T.Vector3().fromBufferAttribute(p,i),side,hind)
      p.setXYZ(i,pos.x,pos.y,pos.z)
      folds.push(f)
      if (rng()<.16*f) {
        points.push(pos.x,pos.y,pos.z)
        radii.push(.9+pow(rng(),5)*3.1)
        phase.push(rng())
      }
    }
    geo.setAttribute('fold',new T.Float32BufferAttribute(folds,1))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,shell)
    mesh.renderOrder=hind?0:1
    group.add(mesh)
  }
  for(let i=0;i<1800;i++){
    const a=rng()*2*PI, r=.96+rng()*.58
    points.push(205*r*sin(a),154*r*cos(a)+14,rng()*300-180)
    radii.push(.9+2.5*rng()**4)
    phase.push(rng())
  }
  const veil=dust(points,radii,phase,uniforms)
  veil.renderOrder=4
  group.add(veil)
}

export function anchor(i,n) {
  const side=i%2?1:-1
  const count=Math.ceil((n-i%2)/2)
  const j=Math.floor(i/2)
  const k=count===1?0:(j/(count-1)-.5)*2
  return V(side*(137-59*k*k+14*sin(i*4.3)),21-100*k+4*cos(i),89+13*cos(i*3)-29*k*k)
}

// Multiple splines fan out from a central commissure. Each space owns a bundle.
export function nerves(group,anchors,uniforms,rng) {
  const points=[], coord=[], owner=[], strength=[], seed=[], hue=[], rails=[], threshold=[]
  function strand(path,index,power,gold,phase,steps=52,bud=0) {
    const curve=new T.CatmullRomCurve3(path)
    if (steps===52 && index>=0 && (rails[index]?.length||0)<6) {
      ;(rails[index]??=[]).push({curve,phase})
    }
    for(let j=0;j<steps;j++) {
      for(const k of [j,j+1]){
        const u=k/steps, p=curve.getPoint(u)
        points.push(p.x,p.y,p.z)
        coord.push(u)
        seed.push(phase)
        owner.push(index)
        strength.push(power)
        threshold.push(bud)
        hue.push(gold)
      }
    }
  }
  const rand=()=>rng()*2-1
  for(let j=0;j<110;j++){
    const s=rand(),x=s*34,z=rand()*25
    strand([V(x*2.8,15,36+z),V(x*.91,-66,15+z),V(.7*x,-112,23+z),V(.48*x,-149,19+z*.65),V(.32*x+5,-198,22+z*.5)],-1,.16+.12*rng(),rng()>.67?1:0,rng())
  }
  for(let j=0;j<110;j++){
    const h=rand()*36, y=5+h, z=rand()*60
    strand([V(-141,y-25,60+z),V(-78,y+28,z+30),V(0,20+h*.55,z*.7+30),V(78,y+28,z+30),V(141,y-25,60+z)],-1,.075,rng()>.75?1:0,rng())
  }
  anchors.forEach((a,i)=>{
    const sign=Math.sign(a.x)
    // Build a fixed pool of fibres. Reveal more tips without rebuilding the camera.
    const n=Math.ceil(36*Math.min(1,14/anchors.length))
    for(let j=0;j<n;j++){
      const x=rand()*18,y=rand()*22,z=rand()*31
      const gold=rng()>.54
      strand([V(-sign*(54+x),y-47,z),V(-sign*14,4+y*.4,z+17),
        V(sign*(38+x*.58),a.y*.32+29+y*.62,z+47),
        V(a.x*.72+x,a.y*.81+18+y,z+66),a.clone().add(V(x*.18,y*.18,z*.18))],
        i,(.065+.14*rng())*(gold?.82:1),gold?1:0,rng())
      const b=rand()*PI, len=20+rng()*53
      const end=V(sign*Math.max(19,Math.min(162,abs(a.x)+len*sin(b))), Math.min(127,Math.max(-82,a.y+len*cos(b))),a.z+rand()*37)
      strand([a,V(a.x*.65+end.x*.35+x*.34,a.y*.65+end.y*.35+y*.32,a.z+12),end],
        i,.09+rng()*.17,gold?1:0,rng(),22,Math.floor(14*j/n))
    }
  })
  const fibers=layer(points,{u:coord,owner,strength,seed,hue},{
    uniforms,
    vertexShader:`
      attribute float u,owner,strength,seed,hue,running;
      uniform float t,focus;
      varying vec3 rgb;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        float selected=1.-step(.5,abs(focus-owner));
        float idle=step(focus,-1.5);
        float alive=running;
        float x=fract(u+seed-t*(.066+.037*seed+alive*.47));
        float pulse=exp(-850.*(x-.54)*(x-.54));
        float glow=exp(-55.*(x-.57)*(x-.57));
        vec3 cold=mix(vec3(.13,.55,.91),vec3(.58,.37,.9),smoothstep(-90.,90.,position.x));
        vec3 col=mix(cold,vec3(1.,.49,.23),hue);
        col=mix(col,vec3(1.,.66,.24),max(selected,alive)*.84);
        float z=clamp((p.z+555.)*.005,.28,1.);
        float fade=smoothstep(0.,.16,u)*(1.-smoothstep(.79,1.,u));
        float power=strength*(.67+glow*.78+pulse*(2.4+alive*4.))+alive*.055;
        rgb=col*(power+selected*.14)*fade*z*mix(.43,1.,max(max(idle,selected),alive))*step(.001,strength);
      }`,
    fragmentShader:`varying vec3 rgb; void main(){ gl_FragColor=vec4(rgb,1.); }`
  })
  const attr=new T.BufferAttribute(new Float32Array(owner.length),1)
  fibers.geometry.setAttribute('running',attr)
  fibers.renderOrder=3
  group.add(fibers)
  const packets=rails.flat()
  const sparks=layer(new Float32Array(3*packets.length),{energy:new Float32Array(packets.length)},{
    uniforms,
    vertexShader:`
      attribute float energy;
      uniform float scale;
      varying float intensity;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        intensity=energy;
        gl_PointSize=(10.+10.*energy)*scale;
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float q=dot(d,d);
        vec3 color=mix(vec3(.34,.83,1.),vec3(1.,.52,.17),smoothstep(.42,.6,intensity));
        gl_FragColor=vec4(color*.43*exp(-19.*q)+vec3(1.,.92,.74)*exp(-270.*q),intensity);
      }`
  },true)
  sparks.renderOrder=5
  sparks.frustumCulled=false
  group.add(sparks)
  const {position,energy}=sparks.geometry.attributes
  const point=V(0,0,0)
  let activity=[]
  return {
    setRun(states,buds) {
      activity=states
      const visible=fibers.geometry.attributes.strength
      for(let k=0;k<owner.length;k++) {
        attr.array[k]=states[owner[k]]?1:0
        visible.array[k]=threshold[k]>buds[owner[k]]?0:strength[k]
      }
      attr.needsUpdate=visible.needsUpdate=true
    },
    advance(time) {
      let cursor=0
      rails.forEach((paths,i)=>{
        const hot=activity[i]
        const focused=uniforms.focus.value===i
        paths.forEach(({curve,phase},j)=>{
          const speed=hot?.48:focused?.26:.073
          const u=(phase+time*speed*(.88+.04*j))%1
          const bright=hot?1.42:focused?.92:j===0?.42:0
          if(bright) {
            curve.getPoint(u,point)
            position.setXYZ(cursor,point.x,point.y,point.z)
          }
          energy.setX(cursor++,bright*Math.min(1,u*6,(1-u)*8))
        })
      })
      energy.needsUpdate=position.needsUpdate=true
    }
  }
}
