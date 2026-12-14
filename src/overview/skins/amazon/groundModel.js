import {BufferGeometry,CatmullRomCurve3,Float32BufferAttribute,Sphere,Vector3} from 'three'

const {PI,sin,cos,floor,min}=Math

export function limbSizes(isFrog,rear){
  return isFrog
    ?rear?[.332,.331,.212,.094]:[.173,.213,.065,.052]
    :rear?[.106,.115,.029,.024]:[.079,.09,.033,.018]
}

// 코끝까지 이어지는 단면의 중심 x, 중심 높이, 세로 반경, 가로 반경.
const gecko=[
  [-.5,.024,0,0],[-.48,.025,.009,.009],[-.398,.03,.015,.016],
  [-.28,.042,.022,.023],[-.145,.054,.029,.032],[-.05,.064,.036,.043],
  [.052,.074,.048,.061],[.146,.074,.055,.074],[.235,.082,.052,.066],
  [.288,.093,.043,.052],[.334,.108,.044,.051],[.388,.119,.059,.079],
  [.432,.121,.056,.072],[.472,.116,.035,.046],[.495,.115,.021,.026],[.5,.114,0,0],
]
const frog=[
  [-.34,.156,0,0],[-.311,.175,.074,.079],[-.216,.198,.115,.143],
  [-.064,.218,.167,.197],[.067,.242,.184,.207],[.169,.277,.173,.188],
  [.256,.322,.167,.226],[.348,.341,.148,.228],[.43,.349,.101,.16],
  [.49,.35,.055,.08],[.501,.35,0,0],
]

export function groundModel(isFrog){
  const xyz=[],uv=[],parts=[],indices=[]
  // 모든 단면의 둘레를 닫아 등과 꼬리, 손가락의 법선이 끊기지 않게 한다.
  function rings(region,bone,steps,sides,point){
    const start=xyz.length/3
    for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
      const [x,y,z,u,v]=point(i/steps,2*PI*j/sides)
      xyz.push(x,y,z);uv.push(u,v);parts.push(region,bone)
      if(i){
        const a=start+i*sides+j,b=start+i*sides+(j+1)%sides
        indices.push(a-sides,b-sides,a,a,b-sides,b)
      }
    }
  }
  const profile=isFrog?frog:gecko
  const curve=new CatmullRomCurve3(profile.map(([x,y,h])=>new Vector3(x,y,h)))
  rings(0,-1,6*(profile.length-1),36,(u,a)=>{
    const {x,y,z:h}=curve.getPoint(u)
    const i=u*(profile.length-1),k=min(floor(i),profile.length-2)
    const w=profile[k][3]+(i-k)*(profile[k+1][3]-profile[k][3])
    return [x,y+h*cos(a),w*sin(a),x,cos(a)]
  })
  function segment(bone,length,radius,slim){
    rings(3,bone,14,12,(u,a)=>{
      const t=.5-.5*cos(PI*u)
      const ankle=bone%4===2
      const w=radius*sin(PI*u)**.64*(1+slim*(.5-t))*(ankle?1-.49*t:1)
      const cap=radius*((ankle?.72:1.45)*t-.72)
      return [t*length+cap,w*cos(a),w*sin(a),t,cos(a)]
    })
  }
  for(const side of [-1,1]){
    // 눈두덩과 각막을 따로 세우고 두 눈을 주둥이 쪽으로 약간 모은다.
    const [x,y,z,r]=isFrog?[.321,.444,.171,.092]:[.423,.145,.059,.023]
    for(const region of [1,2]){
      const orbit=region===1
      rings(region,-1,16,24,(u,a)=>{
        const dx=sin(u*PI)*cos(a),dy=sin(u*PI)*sin(a),dz=cos(u*PI)
        const w=r*(orbit?1.26:1)
        const depth=dz*w*.8+r*(orbit?-.19:.45)
        return [x+w*.94*dx+.34*depth,y+dy*w-(orbit?.27*r:0),
          side*(z+.94*depth-.34*w*dx),dx,dy]
      })
    }
    for(const rear of [false,true]){
      const bone=(side>0?8:0)+(rear?4:0)
      const [upper,lower,wrist,r]=limbSizes(isFrog,rear)
      segment(bone,upper,r,.48)
      segment(bone+1,lower,r*.72,-.22)
      segment(bone+2,wrist,r*.39,.21)
      const toes=isFrog&&!rear?4:5
      const unit=isFrog?rear?.16:.127:.055
      for(let i=0;i<toes;i++){
        const spread=i/(toes-1)-.5,angle=(rear?.63:.46)+spread*2.04
        const length=unit*(1-.95*spread*spread)
        const tx=length*cos(angle),tz=side*length*sin(angle)
        const pad=unit*(isFrog?.145:.137)
        rings(4,bone+3,9,7,(u,a)=>{
          const d=pad*(.49-.2*u),arc=sin(PI*u)
          return [u*tx-d*sin(angle)*sin(a),pad*(.5+.54*arc)+d*cos(a),
            u*tz+side*(spread*unit*.19*arc+d*cos(angle)*sin(a)),u,cos(a)]
        })
        rings(5,bone+3,7,10,(u,a)=>{
          const q=pad*sin(u*PI)
          return [tx+q*cos(a),pad*.45+.45*pad*cos(u*PI),tz+q*sin(a),u,cos(a)]
        })
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setAttribute('part',new Float32BufferAttribute(parts,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // 점프 도중 뒤로 뻗는 발까지 포함한 셰이더 변형 범위.
  geometry.boundingSphere=new Sphere(new Vector3(),isFrog?1.4:.59)
  return geometry
}
