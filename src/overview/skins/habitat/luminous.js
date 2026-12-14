import { DoubleSide, ShaderMaterial } from 'three'

// 무늬는 각 동물의 변형 전 좌표에 붙인다. 화면에서 너무 작아지는 무늬는
// 평균 밝기로 보내 날갯짓이나 줌 중에 점과 선이 깜빡이지 않게 한다.
const light = `
float thread(float p){
  float w=max(.008,fwidth(p));
  return (1.-smoothstep(.012,.031+.62*w,abs(fract(p+.5)-.5)))*min(1.,.22/w);
}
float motes(vec2 uv){
  vec3 seed=fract(floor(uv).xyx*vec3(.1031,.103,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 h=fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 d=fract(uv)-.2-.6*h.xy;
  float w=clamp(.45*length(fwidth(uv)),.01,.6);
  float radius=.065+.055*h.z;
  float point=1.-smoothstep(radius-w,radius+w,length(d));
  return step(.68,h.z)*(.32*exp(-18.*dot(d,d))+1.24*point*min(1.,.17/w));
}

// 몸통 안쪽은 빛을 투과하고, 비스듬히 본 가장자리와 발광 무늬에 빛이 모인다.
vec4 luminous(vec3 pigment,vec3 edge,vec3 pattern,float rim,float glint,float dust,float energy){
  vec3 pearl=mix(edge,vec3(.91,1.,1.),.74);
  vec3 base=pigment*.38+edge*.046;
  vec3 emission=pattern+edge*rim*1.12+pearl*(.54*rim*rim+.32*glint+dust);
  vec3 color=vec3(.006,.027,.069)+(base+emission)*energy;
  float ink=max(emission.r,max(emission.g,emission.b));
  float density=.45+.12*energy+.59*ink*energy;
  return vec4(color,clamp(density,.32,1.));
}`

export function luminousMaterial({fragmentShader,...options}){
  return new ShaderMaterial({
    ...options,fragmentShader:light+fragmentShader,
    side:DoubleSide,transparent:true,forceSinglePass:true,
  })
}
