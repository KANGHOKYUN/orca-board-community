import {
  BufferGeometry, DataTexture, Float32BufferAttribute, Group, LinearFilter, LinearMipmapLinearFilter,
  Mesh, RedFormat, RepeatWrapping, ShaderMaterial, Vector4,
} from 'three'
import { rng } from '../coral/patterns.js'
import { forestFloor } from './motion.js'
import { riverGarden } from './terrainPlants.js'

const { abs, cos, max, min, sin } = Math

// 지형의 한 단위는 무대 너비다. 동물이 밟는 구간에서는 강의 굽이를 줄인다.
function shore(z, side) {
  const turn = min(1, max(0, abs(z - .06) - .14) * 5)
  const bend = .009 * sin(20*z) + turn * .088 * sin(11*z)
  return bend + side * (.054 + .005 * sin(39*z + side) + .002 * sin(102*z) + turn * .04)
}

// 물과 흙이 만나는 선을 공유해 카메라를 돌려도 틈이 생기지 않는다.
function riverbed() {
  const xyz = [], distances = [], faces = []
  const profile = [[0, -.018],[.003, -.015],[.008, -.007],[.016, -.002],[.024, 0]]
  const columns = 2 * (profile.length + 22)
  for (let row = 0; row <= 240; row++) {
    const z = row / 150 - .8
    for (const side of [-1, 1]) {
      const edge = shore(z, side)
      for (let j = 0; j < columns/2; j++) {
        const i = side < 0 ? columns/2 - 1 - j : j
        const [d, base] = profile[i] || [.024 + (i - profile.length + 1) * .038, 0]
        const x = edge + side*d
        // 한 칸의 폭만큼 여유를 두어 경계의 삼각형도 보행면을 침범하지 않게 한다.
        const rise = min(1, max(0, abs(z - .055) - .165, abs(x) - .5) * 7, d * 9)
        const height = base + rise * (.009 + .009*sin(26*x + 13*z) + .004*cos(62*z - 33*x) + .004*sin(x*122-z*87))
        const k = distances.length
        xyz.push(x, height, z)
        distances.push(d)
        if (row && k % columns) faces.push(k-columns-1,k-1,k, k,k-columns,k-columns-1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('bank', new Float32BufferAttribute(distances, 1))
  geometry.setIndex(faces)
  return geometry
}

function grain() {
  const random = rng(403)
  const data = Uint8Array.from({length:256*256}, () => random()*256)
  const map = new DataTexture(data, 256, 256, RedFormat)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

const vertexShader = `
attribute float bank;
varying vec2 point;
varying float inland;
void main(){
  point=position.xz;
  inland=bank;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const fragmentShader = `
uniform sampler2D grain;
uniform float time,lift;
uniform vec4 gecko,frog;
varying vec2 point;
varying float inland;
float noiseAt(vec2 p){return texture2D(grain,p).r;}
float oval(vec2 p,vec2 size){
  p/=size;
  return exp(-dot(p,p));
}
float shadow(vec4 pose,bool jumping){
  if(pose.z==0.)return 0.;
  vec2 p=point-pose.xy;
  float s=sin(pose.w),c=cos(pose.w);
  p=mat2(c,s,-s,c)*p/pose.z;
  vec2 q=jumping?p:p-vec2(.116,0.);
  vec2 r=jumping?vec2(.44,.26):vec2(.37,.104);
  float height=jumping?lift:0.;
  float shade=.53*oval(q,r*(1.+.35*height))+.32*oval(q,r*1.6);
  if(!jumping)shade+=.4*oval(p+vec2(.265,0.),vec2(.185,.051));
  vec2 foot=vec2(p.x,abs(p.y));
  vec2 front=jumping?vec2(.32,.3):vec2(.37,.156);
  vec2 rear=jumping?vec2(-.2,.243):vec2(-.03,.165);
  float contact=oval(foot-front,vec2(.099,.049))+oval(foot-rear,vec2(.131,.056));
  return min(.92,shade*(1.-.73*height)+.47*contact*(1.-height));
}
vec3 water(vec2 p){
  vec2 flow=p*vec2(.42,2.35)-vec2(.002,.045)*time;
  float swell=noiseAt(flow*.41);
  float wave=textureLod(grain,flow+vec2(swell*.013,.003*sin(p.x*88.+time)),0.).r;
  float fleck=noiseAt(flow*vec2(.49,.53)+vec2(.017*time,.016*time));
  float shimmer=smoothstep(.62,.89,wave*.64+fleck*.36);
  float moon=exp(-pow(abs(p.x-.018+.009*sin(16.*p.y)+.022*(swell-.5))/.027,2.));
  vec3 pond=mix(vec3(.012,.062,.172),vec3(.034,.43,.517),.37*wave+.46*swell);
  return pond+vec3(.12,.51,.55)*moon*(.16+.68*fleck)
    +mix(vec3(.18,.62,.76),vec3(.77,1.,.92),moon)*shimmer;
}
void main(){
  vec2 p=point;
  float feather=1.-smoothstep(.405,.72,length(p*vec2(.86,1.)));
  if(feather==0.)discard;
  vec3 color;
  if(inland<.00001){
    color=water(p);
  }else{
    float leaf=noiseAt(p*.079);
    float soil=noiseAt(p*.28);
    float grit=noiseAt(p*1.63);
    float patches=.52*leaf+.28*soil+.2*grit;
    float light=smoothstep(.36,.78,.53*noiseAt(p*.032)+.47*patches);
    float clearing=1.-smoothstep(.024,.137,abs(p.y-.058+.024*sin(22.*p.x))+.04*(soil-.5));
    float moss=smoothstep(.17,.53,patches-.188*clearing);
    vec3 earth=mix(vec3(.036,.053,.134),vec3(.112,.223,.308),patches);
    vec3 c=mix(earth,mix(vec3(.004,.074,.13),vec3(.026,.281,.223),patches),moss);
    c*=.65+.37*grit+.24*soil;
    c+=vec3(.007,.113,.086)*light;
    c*=.61+.39*max(clearing,light);
    c+=vec3(.054,.084,.11)*smoothstep(.39,.7,noiseAt(p*.049)+.18*grit)*clearing;
    color=mix(vec3(.027,.094,.155),c,smoothstep(.002,.018,inland));
    color+=vec3(.03,.37,.39)*exp(-410.*inland)*(.35+.65*leaf);
    color*=1.-max(shadow(gecko,false),shadow(frog,true));
  }
  gl_FragColor=vec4(color,feather);
}`

export function makeTerrain(scene) {
  const root = new Group()
  const uniforms = {
    time:{value:0}, lift:{value:0}, grain:{value:grain()},
    gecko:{value:new Vector4()}, frog:{value:new Vector4()},
  }
  const bed = new Mesh(riverbed(), new ShaderMaterial({uniforms, vertexShader, fragmentShader, transparent:true}))
  const garden = riverGarden(shore, uniforms.time)
  root.add(bed, garden)
  scene.add(root)

  function resize(w, h) {
    root.position.y = forestFloor(h - 116)
    root.scale.set(w, min(w,h*1.4), w)
  }
  function update(time, view, swimmers) {
    uniforms.time.value = time
    uniforms.gecko.value.z = uniforms.frog.value.z = 0
    const w = root.scale.x
    for (const f of swimmers) {
      if (f.kind !== 16 && f.kind !== 17) continue
      const pose = f.kind === 16 ? uniforms.gecko : uniforms.frog
      pose.value.set(f.x/w, f.z/w, f.size/w, f.yaw)
      if (f.kind === 17) uniforms.lift.value = min(1, max(f.jump || 0, (f.y - root.position.y) / f.size))
    }
  }
  function dispose() {
    scene.remove(root)
    bed.geometry.dispose()
    bed.material.dispose()
    garden.geometry.dispose()
    garden.material.dispose()
    uniforms.grain.value.dispose()
  }
  return {resize, update, dispose}
}
