import {
  AdditiveBlending, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh,
  Object3D, PlaneGeometry, Quaternion, ShaderMaterial
} from 'three'

// Keep the spark round at any camera angle. Project the leader's heading into the
// view plane and draw the tapered tail along that direction in the same quad.
const vertexShader=`
attribute vec3 motion;
varying vec3 trail;
varying vec3 glow;
void main(){
  mat4 pose=modelViewMatrix*instanceMatrix;
  vec2 dir=pose[0].xy;
  float unit=length(pose[0].xyz);
  vec2 right=length(dir)>.001?normalize(dir):vec2(1.,0.);
  vec2 up=vec2(-right.y,right.x);
  float tail=1.+(1.56+motion.y*2.34)*length(dir)/unit;
  vec4 center=pose[3];
  trail=vec3(mix(-tail,1.,uv.x),uv.y*2.-1.,tail);
  center.xy+=unit*(right*trail.x+up*trail.y);
  glow=motion;
  gl_Position=projectionMatrix*center;
}`

const fragmentShader=`
varying vec3 trail;
varying vec3 glow;
void main(){
  vec2 p=vec2(trail.x/trail.z,trail.y);
  float r=length(trail.xy);
  float core=1.-smoothstep(.02,.21,r);
  float y=p.y+.155*p.x*sin(glow.z+3.*p.x);
  float tail=(.87*exp(-abs(y)*18.)+.21*exp(-abs(y)*6.))*
    pow(max(0.,1.+min(0.,p.x)),1.49)*(1.-smoothstep(-.12,.06,p.x));
  float rays=exp(-43.*min(abs(trail.x),abs(trail.y)))*(1.-smoothstep(.05,.72,r));
  vec3 hue=mix(vec3(.42,.72,1.),vec3(1.,.73,.31),glow.y);
  vec3 c=(vec3(core+.37*rays)+hue*(tail+.81*exp(-4.6*r)))*glow.x;
  gl_FragColor=vec4(c,clamp(max(c.r,c.b),0.,1.));
}`

function field(capacity){
  const geometry=new PlaneGeometry()
  const motion=new InstancedBufferAttribute(new Float32Array(capacity*3),3)
  geometry.setAttribute('motion',motion.setUsage(DynamicDrawUsage))
  const material=new ShaderMaterial({vertexShader,fragmentShader,transparent:true,
    depthWrite:false,blending:AdditiveBlending,premultipliedAlpha:true})
  const mesh=new InstancedMesh(geometry,material,capacity)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.count=0
  return mesh
}

export function makeComets(scene){
  let mesh=field(64)
  scene.add(mesh)
  const pose=new Object3D(),angles=new Euler(),heading=new Quaternion()
  const groups=new Map()
  function release(){
    scene.remove(mesh)
    mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()
  }
  function update(swimmers,t,dt){
    const total=swimmers.reduce((n,f)=>n+f.workers,0)
    if(total>mesh.instanceMatrix.count){
      release()
      mesh=field(2**Math.ceil(Math.log2(total)))
      scene.add(mesh)
    }
    for(const key of groups.keys())if(!swimmers.some(f=>f.key===key&&f.workers))groups.delete(key)
    const motion=mesh.geometry.attributes.motion
    let slot=0
    for(const f of swimmers){
      if(!f.workers)continue
      heading.setFromEuler(angles.set(f.roll,f.yaw,f.pitch,'ZYX'))
      const group=groups.get(f.key)||[]
      groups.set(f.key,group)
      group.length=f.workers
      const unit=Math.min(11,4+f.size*.029),radius=Math.sqrt(f.workers)
      const tail=f.size*(f.kind===20?.39:f.kind===22?.63:.54)
      for(let i=0;i<f.workers;i++){
        const active=Number(i<f.activeWorkers)
        const a=i*2.39996+f.phase,r=Math.sqrt(i)
        const lag=1+.76*(radius+r*Math.cos(a))
        const k=group[i]??={turn:heading.clone(),clock:a}
        if(dt){
          k.turn.slerp(heading,1-Math.exp(-dt*7/(1+.26*lag)))
          k.clock+=dt*(1.2+2.45*active)
        }
        const flow=t*1.14+f.phase-.45*lag
        pose.position.set(-tail-unit*(lag+.33*Math.cos(k.clock)),
          unit*(.63*r*Math.sin(a)+1.05*Math.sin(flow)+.48*Math.cos(k.clock)),
          unit*((1+.49*r)*Math.sin(a*3+flow)+.54*Math.sin(k.clock)))
        pose.position.applyQuaternion(k.turn)
        pose.position.x+=f.x;pose.position.y+=f.y;pose.position.z+=f.z
        pose.quaternion.copy(k.turn)
        const marked=i===f.spot
        if(marked)f.marker?.copy(pose.position)
        pose.scale.setScalar(unit*(marked?1.55:.8+.26*active))
        pose.updateMatrix()
        mesh.setMatrixAt(slot,pose.matrix)
        const light=marked?2.3:f.dim||f.spot>=0?.53:f.hot?1.22:1
        motion.setXYZ(slot,(.69+.38*active+.19*Math.cos(2*k.clock))*light,active,k.clock)
        slot++
      }
    }
    mesh.visible=slot>0
    mesh.count=slot
    if(slot){mesh.instanceMatrix.needsUpdate=true;motion.needsUpdate=true}
  }
  return {update,dispose(){groups.clear();release()}}
}
