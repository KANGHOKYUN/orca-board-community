import {
  BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Euler,Float32BufferAttribute,
  InstancedBufferAttribute,InstancedMesh,Object3D,Quaternion,ShaderMaterial
} from 'three'
import {marine} from './patterns.js'
import {schoolScale} from './schoolScale.js'

const {cos,sin,sqrt,PI}=Math
const goldenAngle=PI*(3-sqrt(5))
// 등딱지와 짧은 꼬리 뒤에는 편대를 가깝게 붙이고 열대어의 긴 꼬리에는 여유를 둔다.
const tailLength={
  0:.46,8:.54,9:.54,10:.4,[marine.manta]:.64,[marine.octopus]:.52,
  [marine.orca]:.56,[marine.whaleShark]:.56,[marine.dolphin]:.56,[marine.beluga]:.56,
  [marine.puffer]:.48,[marine.seahorse]:.29,[marine.angler]:.53,[marine.marlin]:.54,
}

// 몸통은 타원 단면을 잇고, 얇은 지느러미와 갈라진 꼬리까지 같은 메시로 그린다.
function minnow(){
  const positions=[],index=[],fins=[]
  const rings=[
    [-.27,.027],[-.17,.058],[-.045,.102],[.09,.123],[.19,.115],
    [.29,.083],[.36,.037],[.395,0]
  ]
  const sides=10
  for(let i=0;i<rings.length;i++){
    const [x,r]=rings[i]
    for(let j=0;j<sides;j++){
      const a=2*PI*j/sides
      positions.push(x,r*sin(a),r*.65*cos(a))
      fins.push(0)
      if(i){
        const p=(i-1)*sides+j,q=(i-1)*sides+(j+1)%sides
        index.push(p,p+sides,q,q,p+sides,q+sides)
      }
    }
  }
  function fin(...points){
    const base=fins.length
    for(const point of points){positions.push(...point);fins.push(1)}
    for(let i=2;i<points.length;i++)index.push(base,base+i-1,base+i)
  }
  for(const side of [-1,1]){
    fin([-.24,0,0],[-.26,side*.033,0],[-.42,side*.125,0],
      [-.575,side*.173,0],[-.44,side*.048,0],[-.42,0,0])
    fin([.145,.008,side*.066],[.059,-.044,side*.067],[-.072,-.09,side*.151])
  }
  fin([.097,.1,0],[-.038,.196,0],[-.178,.113,0],[-.197,.04,0])
  fin([.018,-.085,0],[-.125,-.143,0],[-.19,-.043,0])
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('fin',new Float32BufferAttribute(fins,1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// A low-poly, double-sided disc, paired cephalic fins and whip tail. Use the
// same instance slots as the ordinary school so the worker marker still fits.
function youngRay(){
  const points=[],indices=[]
  const sections=[[0,.34,-.29],[.12,.34,-.27],[.23,.27,-.21],[.4,.14,-.12],[.61,-.07,-.08]]
  for(const d of [-1,1]){
    for(const [i,[z,front,back]] of sections.entries()){
      const base=points.length/3
      points.push(front,0,d*z,(front+back)*.5,.098*(1-z/.61),d*z,back,0,d*z)
      if(i)for(let k=base;k<base+2;k++)indices.push(k-3,k,k+1,k-3,k+1,k-2)
    }
    const j=points.length/3
    points.push(.29,0,d*.06,.46,.022,d*.16,.29,0,d*.16)
    indices.push(j,j+1,j+2)
  }
  const j=points.length/3
  points.push(-.21,0,-.032,-.21,0,.032,-.69,.024,0)
  indices.push(j,j+1,j+2)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const vertexShader=`
#ifndef RAY
attribute float fin;
#endif
attribute vec3 motion;
varying vec3 local,N,hue;
varying float membrane,energy;
void main(){
  vec3 p=position;
#ifdef RAY
  float wing=abs(p.z);
  p.y+=wing*wing*.73*sin(motion.x-2.2*wing);
  p.z+=pow(max(0.,-p.x-.29),2.)*.4*sin(motion.x);
  membrane=smoothstep(.26,.55,wing);
#else
  float u=clamp((.24-p.x)*1.23,0.,1.);
  float wave=motion.x-4.6*u;
  float bend=u*u*sin(wave)*(.19+.09*motion.y);
  p.z+=bend;
  p.x+=abs(bend)*.36;
  p.y+=u*u*.025*cos(wave);
  membrane=fin;
#endif
  local=position;
  N=normalMatrix*mat3(instanceMatrix)*normal;
  hue=instanceColor;
  energy=.59+.35*motion.y+.14*motion.z+.065*sin(.4*motion.x);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
}`

const fragmentShader=`
varying vec3 local,N,hue;
varying float membrane,energy;
void main(){
  vec3 n=normalize(N+vec3(.0001));
  if(n.z<0.)n=-n;
  float rim=pow(1.-clamp(n.z,0.,1.),1.5);
  float stripe=1.-smoothstep(.006,.036,abs(local.y-.017*cos(8.*local.x)));
  float gleam=pow(max(0.,dot(n,normalize(vec3(-.24,.52,1.)))),13.);
  float ink=.61+.28*n.y+.73*rim+.45*stripe;
  vec3 pearl=mix(hue,vec3(.87,1.,1.),.69);
  vec3 col=hue*ink+pearl*(.32*stripe+.62*gleam);
#ifdef RAY
  col=mix(hue,pearl,.22+.72*membrane)*(.78+.33*rim+.28*gleam);
#else
  if(membrane>.5){
    col=mix(hue,pearl,smoothstep(.08,.18,abs(local.y)))*.97;
  }else{
    float eye=length(local.xy-vec2(.267,.031));
    col=mix(col,pearl,1.-smoothstep(.033,.042,eye));
    col*=.09+.91*smoothstep(.019,.028,eye);
  }
#endif
  gl_FragColor=vec4(vec3(.008,.039,.083)+col*energy,.89-.17*membrane);
}`

function school(capacity,ray){
  const geometry=ray?youngRay():minnow()
  const motion=new InstancedBufferAttribute(new Float32Array(3*capacity),3)
  geometry.setAttribute('motion',motion.setUsage(DynamicDrawUsage))
  const material=new ShaderMaterial({vertexShader,fragmentShader,defines:{RAY:ray},side:DoubleSide,transparent:true,forceSinglePass:true})
  const mesh=new InstancedMesh(geometry,material,capacity)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.instanceColor=new InstancedBufferAttribute(new Float32Array(3*capacity),3).setUsage(DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.count=0
  return mesh
}

function makeSchool(scene,ray){
  const groups=new Map(),pose=new Object3D(),color=new Color(),angles=new Euler(),leader=new Quaternion()
  let mesh=school(256,ray)
  scene.add(mesh)
  function release(){
    scene.remove(mesh)
    mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()
  }
  function update(fish,t,dt){
    const count=fish.reduce((sum,f)=>sum+f.workers,0)
    if(count>mesh.instanceMatrix.count){
      release()
      mesh=school(2**Math.ceil(Math.log2(count)),ray)
      scene.add(mesh)
    }
    for(const key of groups.keys())if(!fish.some(f=>f.key===key&&f.workers))groups.delete(key)
    const motion=mesh.geometry.attributes.motion
    let slot=0
    for(const f of fish){
      if(!f.workers)continue
      const group=groups.get(f.key)||[]
      groups.set(f.key,group)
      group.length=f.workers
      leader.setFromEuler(angles.set(f.roll,f.yaw,f.pitch,'ZYX'))
      color.set(f.tint).convertLinearToSRGB()
      const unit=Math.min(19,9+.06*f.size)*schoolScale(f),radius=sqrt(f.workers)
      const tail=f.size*(tailLength[f.kind]??.67)
      for(let i=0;i<f.workers;i++){
        // 황금각으로 타원을 채워 마릿수가 바뀌어도 기존 물고기의 상대 순서는 유지한다.
        const a=goldenAngle*i+.28*f.phase,r=sqrt(i),seed=f.phase+5.73*i
        const behind=.68*(radius+r*cos(a))
        const active=Number(i<f.activeWorkers)
        const state=group[i]??={turn:leader.clone(),beat:seed}
        // 멀리 있는 개체일수록 대장의 회전에 늦게 반응한다.
        state.turn.slerp(leader,1-Math.exp(-dt*9/(1+.19*behind)))
        state.beat+=dt*(ray?2.9+1.7*active+.52*sin(seed):7.7+5.8*active+1.4*sin(seed)+1.1*sin(1.8*t+seed))
        const flow=t*1.17+f.phase-.51*behind
        const bob=sin(t*1.56+seed)
        const x=-tail-unit*(.68+behind+.16*bob)
        const y=unit*(.46*r*sin(a)+.32*sin(flow)+.14*cos(t*1.43+seed))
        const z=unit*((.43+.2*r)*sin(seed*2.1+.46*t)+.51*cos(flow))
        pose.position.set(x,y,z).applyQuaternion(state.turn)
        pose.position.x+=f.x;pose.position.y+=f.y;pose.position.z+=f.z
        pose.rotation.set(.17*bob,.17*sin(flow)+.13*cos(seed+t),.11*cos(flow)-.08*bob,'ZYX')
        pose.quaternion.premultiply(state.turn)
        const marked=i===f.spot
        if(marked)f.marker?.copy(pose.position)
        pose.scale.setScalar(unit*(marked?1.48:.89+.09*cos(seed)+.07*active))
        pose.updateMatrix()
        mesh.setMatrixAt(slot,pose.matrix)
        mesh.setColorAt(slot,color)
        motion.setXYZ(slot,state.beat,active,marked?5:f.dim||f.spot>=0?-1.6:+f.hot)
        slot++
      }
    }
    mesh.count=slot
    mesh.visible=slot>0
    if(slot){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor.needsUpdate=true
      motion.needsUpdate=true
    }
  }
  return {update,dispose(){groups.clear();release()}}
}

export function makeFollowers(scene){
  const school=makeSchool(scene,false)
  let rays=null
  return {
    update(fish,t,dt){
      if(!fish.some(f=>f.kind===marine.manta&&f.workers)){
        if(rays){rays.dispose();rays=null}
        school.update(fish,t,dt)
        return
      }
      rays??=makeSchool(scene,true)
      school.update(fish.filter(f=>f.kind!==marine.manta),t,dt)
      rays.update(fish.filter(f=>f.kind===marine.manta),t,dt)
    },
    dispose(){school.dispose();rays?.dispose()},
  }
}
