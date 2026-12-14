import {
  DoubleSide, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh,
  Object3D, Quaternion, ShaderMaterial
} from 'three'
import { fireflyModel } from './butterflyModels.js'

const {cos,sin,PI,sqrt}=Math
const goldenAngle=PI*(3-sqrt(5))

const vertexShader=`
attribute float part;
attribute vec3 flash;
uniform float seconds;
varying vec2 chart;
varying vec3 glow;
varying float region,light;
void main(){
  region=part;
  chart=uv;
  float seed=flash.x,busy=flash.y;
  float pulse=.5+.5*sin(seed+seconds*(2.22+busy*1.9)+sin(seed+seconds*.74));
  light=.39+.42*pow(pulse,2.)+.28*busy+.17*flash.z;
  glow=mix(vec3(.59,.99,.42),vec3(1.,.62,.105),busy);
  vec3 p=position;
  if(part>2.5){
    float flap=.42+.68*sin(seconds*25.+seed-uv.x*.66);
    float reach=abs(p.z)-.034;
    p.y+=reach*sin(flap);
    p.z=sign(p.z)*(.034+reach*cos(flap));
  }
  vec4 point=modelViewMatrix*instanceMatrix*vec4(p,1.);
  if(part<.5){
    point=modelViewMatrix*instanceMatrix*vec4(-.2,-.04,0.,1.);
    point.xy+=(uv-.5)*length(instanceMatrix[0].xyz)*1.94;
  }
  gl_Position=projectionMatrix*point;
}`

const fragmentShader=`
varying vec2 chart;
varying vec3 glow;
varying float region,light;
void main(){
  if(region<.5){
    float r=length(chart-.5)*2.;
    gl_FragColor=vec4(glow,.37*light*(1.-smoothstep(.01,1.,r))*exp(-3.8*r*r));
  }else if(region<1.5){
    float tip=1.-smoothstep(.39,.87,chart.x);
    vec3 color=glow*(.32+.68*tip)+vec3(.32,.42,.21)*pow(tip,4.);
    gl_FragColor=vec4(color*(.57+.63*light),.96);
  }else if(region<2.5){
    gl_FragColor=vec4(vec3(.138,.146,.097)+glow*.15*light,.94);
  }else{
    float vein=smoothstep(.21,.47,abs(chart.y-.5));
    vec3 silk=mix(vec3(.77,.94,.88),glow,.2);
    gl_FragColor=vec4(silk,.31+.31*vein+.18*light);
  }
}`

function flies(capacity){
  const geometry=fireflyModel()
  const flash=new InstancedBufferAttribute(new Float32Array(capacity*3),3)
  geometry.setAttribute('flash',flash.setUsage(DynamicDrawUsage))
  const material=new ShaderMaterial({
    vertexShader,fragmentShader,uniforms:{seconds:{value:0}},
    side:DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false
  })
  const mesh=new InstancedMesh(geometry,material,capacity)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.count=0
  return mesh
}

export function makeSwarm(scene){
  const turns=new Map(),pose=new Object3D(),angles=new Euler(),leader=new Quaternion()
  let mesh=flies(256)
  scene.add(mesh)
  function release(){
    scene.remove(mesh)
    mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()
  }
  function update(fish,t,dt){
    const count=fish.reduce((sum,f)=>sum+f.workers,0)
    if(count>mesh.instanceMatrix.count){
      release()
      mesh=flies(2**Math.ceil(Math.log2(count)))
      scene.add(mesh)
    }
    for(const key of turns.keys())if(!fish.some(f=>f.key===key&&f.workers))turns.delete(key)
    const flash=mesh.geometry.attributes.flash
    mesh.material.uniforms.seconds.value=t
    let slot=0
    for(const f of fish){
      if(!f.workers)continue
      // 큰 날개의 기울기는 일부만 따라가야 무리가 옆으로 누워 한 줄로 겹치지 않는다.
      leader.setFromEuler(angles.set(.36*f.roll,f.yaw,f.pitch,'ZYX'))
      if(!turns.has(f.key))turns.set(f.key,leader.clone())
      const turn=turns.get(f.key).slerp(leader,1-Math.exp(-4.2*dt))
      const unit=Math.min(14,9+.017*f.size),radius=sqrt(f.workers)
      const walking=f.kind===16||f.kind===17
      const tail=(walking?.24:f.kind>=14?.34:.53)*f.size
      for(let i=0;i<f.workers;i++){
        const a=i*goldenAngle+.26*f.phase,r=sqrt(i),seed=f.phase+5.39*i
        const drift=sin(t*.93+seed)
        const x=walking?unit*(r*cos(a)+.8*drift)-tail:-tail-unit*(.98+.79*(radius+r*cos(a))+.45*drift)
        const y=unit*(.66*r*sin(a)+.53*cos(t*1.54+seed)+.42*sin(t*1.89+f.phase+.26*r))
        const z=unit*((1+.34*r)*cos(2.11*seed+.47*t)+.51*drift)
        pose.position.set(x,y,z).applyQuaternion(turn)
        pose.position.x+=f.x;pose.position.y+=f.y+(walking?f.size*.4+unit*(.43*radius+1):0);pose.position.z+=f.z
        pose.rotation.set(.51+.39*drift,.46*sin(t+seed),.17+.29*cos(.82*t+seed),'ZYX')
        pose.quaternion.premultiply(turn)
        const marked=i===f.spot
        if(marked)f.marker?.copy(pose.position)
        pose.scale.setScalar(unit*(marked?1.48:.96+.135*cos(seed)))
        pose.updateMatrix()
        mesh.setMatrixAt(slot,pose.matrix)
        flash.setXYZ(slot,seed,Number(i<f.activeWorkers),marked?5:f.dim||f.spot>=0?-1.6:+f.hot)
        slot++
      }
    }
    mesh.count=slot
    mesh.visible=slot>0
    if(slot){mesh.instanceMatrix.needsUpdate=true;flash.needsUpdate=true}
  }
  return {update,dispose(){turns.clear();release()}}
}
