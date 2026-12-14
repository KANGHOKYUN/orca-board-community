import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three'
import { rng } from '../coral/patterns.js'

const { PI, cos, sin, max } = Math
const turn = 2*PI

// 잎과 꽃의 접힌 단면, 잎맥, 끝에 닿는 달빛을 같은 메시 안에 담는다.
export function riverGarden(shore, time) {
  const random = rng(94538)
  const positions = [], colors = [], uv = [], faces = []
  function point(x,y,z, tint, light, u=0,v=0) {
    positions.push(x,y,z)
    colors.push((tint>>16)*light/255, ((tint>>8)&255)*light/255, (tint&255)*light/255)
    uv.push(u,v)
    return positions.length/3-1
  }
  function connect(k,width) {
    faces.push(k-width-1,k-width,k, k,k-1,k-width-1)
  }
  function blade(x,y,z, angle, reach,rise,bow,width, tint, steps=6) {
    const dx=cos(angle), dz=sin(angle)
    const tilt=(random()-.5)*1.3
    const light=.69+.34*random()
    for(let i=0;i<=steps;i++) {
      const t=i/steps, arc=sin(t*PI)
      const r=width*arc**.78
      for(let j=-1;j<=1;j++) {
        const shade=light*(.41+.52*t+.16*arc)*(1+j*.21)
        const k=point(x+dx*reach*t-dz*j*r, y+rise*t+bow*arc+r*j*(tilt-.32*j),
          z+dz*reach*t+dx*j*r, tint,shade, j,t)
        if(i && j>-1)connect(k,3)
      }
    }
  }
  function bromeliad(x,y,z,size,bloom) {
    const leaves=[0x08575a,0x095648,0x0c384f,0x13836a]
    for(let i=0;i<13;i++) {
      const r=size*(.66+.48*random())
      blade(x,y,z,i*2.4,r*(1-i*.044),r*(.13+i*.065),r*.28,r*.119,leaves[i%4])
    }
    if(bloom)for(let i=0;i<8;i++) {
      const r=size*(.78+random()*.4)
      blade(x,y+size*.26,z,i*2.4,r*(.42-i*.048),r*(.32+i*.057),-.08*r,r*.075,
        [0xb73398,0xff6495,0xffad9f][i%3])
    }
  }
  function fern(x,y,z,angle,size) {
    const dx=cos(angle),dz=sin(angle)
    const tint=random()<.5?0x1e7367:0x1a8963
    blade(x,y,z,angle,size,size*.32,size*.34,size*.013,tint,12)
    for(let i=2;i<13;i++) {
      const t=i/13, arc=sin(t*PI)
      for(const side of [-1,1]){
        const length=size*(.057+.22*arc)*(1-.46*t)
        blade(x+dx*t*size,y+size*(.32*t+.34*arc),z+dz*t*size,angle+side*(1.21-.51*t),
          length,length*(.62-t),length*.16,length*.15,tint,3)
      }
    }
  }
  function rock(x,y,z,r) {
    const h=r*(.43+random()*.43)
    const tint=random()<.5?0x2f5265:0x263a57
    for(let i=0;i<=5;i++){
      const t=i*PI/8
      for(let j=0;j<10;j++){
        const a=turn*j/9
        const d=r*sin(t)*(1+.22*sin(3*a+x*991+i*.5))
        const light=.27+.53*max(0,cos(t))+.16*cos(a+1.3)+.15*random()
        const k=point(x+d*cos(a),y+h*cos(t),z+d*sin(a)*.81,tint,light)
        if(i&&j)connect(k,10)
      }
    }
  }
  function lily(x,z,r,bloom) {
    const y=-.0174+random()*.0007, direction=random()*turn
    const center=point(x,y,z,0x0a5558,.7)
    for(let i=0;i<=28;i++){
      const a=direction+i*(turn-.22)/28
      const b=r*(1+.036*sin(5*a))
      const k=point(x+b*cos(a),y+r*(.083+.048*cos(3*a)),z+b*sin(a),0x2ab084,.88+.13*(i%2))
      if(i)faces.push(center,k-1,k)
    }
    if(bloom)for(let i=0;i<13;i++) {
      blade(x,y,z,i*2.4,r*(.77-.04*i),r*(.25+.044*i),-.088*r,.138*r,
        i<6?0xff98aa:i<11?0xfff2c7:0xffba40,4)
    }
  }
  for(const side of [-1,1]) {
    // 높은 식생은 이동 경로 바깥과 뒤편에만 둔다.
    for(let i=0;i<16;i++){
      const x=side*(.106+.028*i+.016*random())
      const z=-.109+.046*random()
      const r=.023+.054*random()
      rock(x,-.003,z+r*.52,r*.31)
      bromeliad(x,-.001,z,r,i===1 || i===11)
      if(i%3===0)fern(x,0,z,random()*PI,r*1.48)
    }
    for(let i=0;i<18;i++){
      const z=-.088+.39*random(), x=shore(z,side)
      const r=.004+.014*random()
      rock(x,-.014,z,r)
      if(i%3===0)bromeliad(x+side*.011,-.006,z,.009+.012*random(),false)
    }
    for(let i=0;i<20;i++){
      const x=side*(.112+.358*random())
      const z=.239+.076*random()
      const r=.014+.025*random()
      rock(x,0,z-r*.48,r*.44)
      bromeliad(x,0,z,r,i===4 || i===14)
      if(i%4===0)fern(x,0,z,random()*turn,r*1.34)
    }
    for(let i=0;i<12;i++) {
      const x=side*(.494+random()*.037),z=.19*random()-.05
      bromeliad(x,0,z,.034+random()*.074,i===2)
      if(i%3===0)fern(x,0,z,side<0?.51:2.55,.077)
    }
    // 물을 머금은 낙엽과 잔돌은 발목보다 낮게 둔다.
    for(let i=0;i<260;i++) {
      const x=side*(.091+.355*random()), z=-.035+.226*random()
      const r=.001+.008*random()**3
      const tint=[0x196652,0x37557b,0x1f7b81,0x70bfb6,0x115153][i%5]
      if(i%4)blade(x,.0003,z,random()*turn,r,.0005,.12*r,.18*r,tint,3)
      else rock(x,-.2*r,z,r*.58)
    }
  }
  for(const [x,z,r,flower] of [
    [-.032,-.105,.012],[-.019,-.13,.017,true],[.033,-.022,.011],
    [.018,.089,.009],[.033,.105,.012,true],[-.023,.157,.018],
    [-.036,.184,.01],[-.019,.212,.015,true],[.036,.263,.014],
  ]) lily(x,z,r,flower)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('tint',new Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setIndex(faces)
  const material = new ShaderMaterial({
    uniforms:{time},side:DoubleSide,
    vertexShader:`
      uniform float time;
      attribute vec3 tint;
      varying vec3 shade;
      varying vec2 leaf;
      void main(){
        vec3 p=position;
        p.x+=max(0.,p.y)*.039*uv.y*sin(1.42*time+37.*p.x+21.*p.z);
        leaf=uv;
        shade=tint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 shade;
      varying vec2 leaf;
      void main(){
        vec3 c=shade;
        if(leaf.y>0.){
          float u=abs(leaf.x);
          float vein=1.-smoothstep(.01,.057,u);
          float stripe=sin(leaf.y*56.-u*5.);
          c*=1.+.07*stripe;
          vec3 edge=shade.r>shade.g?vec3(1.,.42,.37):vec3(.22,1.,.83);
          c+=edge*(.26*vein+.18*smoothstep(.84,1.,u)+.32*pow(leaf.y,7.));
        }
        gl_FragColor=vec4(c,1.);
      }`,
  })
  return new Mesh(geometry,material)
}
