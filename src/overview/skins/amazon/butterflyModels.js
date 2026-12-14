import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from 'three'

const {sin,cos,PI}=Math
const tau=2*PI

// 각 부위의 표면 좌표는 날갯짓 중에도 날개맥과 무늬가 함께 움직이도록 고정한다.
function insect(){
  const xyz=[],uv=[],part=[],index=[]
  function patch(id,rows,cols,sample){
    const start=part.length
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const u=i/rows,v=j/cols
      xyz.push(...sample(u,v));uv.push(u,v);part.push(id)
      if(i<rows&&j<cols){
        const a=start+i*(cols+1)+j,b=a+cols+1
        index.push(a,b,a+1,a+1,b,b+1)
      }
    }
  }
  function oval(id,x,y,z,dx,dy,dz,steps=10){
    patch(id,steps,steps,(u,v)=>{
      const a=PI*(u-.5),b=tau*v
      return [x+dx*sin(a),y+dy*cos(a)*sin(b),z+dz*cos(a)*cos(b)]
    })
  }
  function build(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.setAttribute('part',new Float32BufferAttribute(part,1))
    g.setIndex(index)
    return g
  }
  return {patch,oval,build}
}

// 앞날개 꼭지부터 안쪽 모서리까지의 외곽. 긴 유리날개와 둥글고 넓은 모르포를 구분한다.
const morpho=[
  [[.302,.417],[.295,.468],[.261,.5],[.18,.484],[.104,.446],[.032,.397],[-.036,.333],[-.092,.244],[-.127,.143]],
  [[.008,.344],[-.062,.394],[-.135,.402],[-.215,.382],[-.278,.335],[-.317,.268],[-.329,.193],[-.303,.118],[-.231,.056]]
]
const glasswing=[
  [[.251,.447],[.233,.487],[.19,.499],[.14,.485],[.085,.44],[.032,.368],[-.013,.292],[-.053,.206],[-.078,.13]],
  [[-.006,.293],[-.039,.345],[-.099,.358],[-.159,.335],[-.211,.285],[-.235,.219],[-.237,.158],[-.213,.101],[-.166,.045]]
]

export function butterflyModel(glass){
  const {patch,oval,build}=insect()
  oval(0,-.114,-.007,0,.14,.021,.019,14)
  oval(0,.022,0,0,.067,.036,.032,14)
  oval(0,.1,.008,0,.031,.027,.028)
  for(const side of [-1,1]){
    oval(1,.113,.01,.023*side,.015,.018,.011)
    // 더듬이와 다리는 굵기가 다른 가느다란 관이다.
    patch(2,18,5,(u,v)=>[
      .115+.226*u,.023+.124*u-.055*u*u+.0026*cos(tau*v),
      side*(.012+.136*u*u)+.0026*sin(tau*v)
    ])
    oval(2,.341,.092,side*.148,.013,.005,.006,6)
    for(let leg=0;leg<3;leg++)patch(2,8,4,(u,v)=>[
      .069-.041*leg+(.092-.112*leg)*u+.0024*cos(tau*v),
      -.019-.097*u+.032*sin(PI*2*u),side*(.012+.04*u)+.0024*sin(tau*v)
    ])
  }
  for(const side of [-1,1])for(const hind of [1,0]){
    const contour=(glass?glasswing:morpho)[hind]
    const edge=new CatmullRomCurve3(contour.map(([x,z])=>new Vector3(x,0,z)))
    const outline=Array.from({length:65},(_,i)=>edge.getPoint(i/64))
    patch(3+hind,20,64,(u,v)=>{
      const tip=outline[v*64],root=hind?-.006-.045*v:.071-.081*v
      const scallop=1-(glass?.006:.019)*u**5*sin(8*PI*v)**2
      const x=root+(tip.x*scallop-root)*u+.019*sin(PI*u)*(1-2*v)
      const y=(hind?-.008:.011)+.026*sin(PI*u)*sin(PI*v)+.004*u*sin(v*16*PI)
      const z=.013+(tip.z*scallop-.013)*u
      return [x,y,side*z]
    })
  }
  return build()
}

export function fireflyModel(){
  const {patch,oval,build}=insect()
  // 반딧불이의 배 뒤쪽에만 옅은 광륜을 한 겹 둔다.
  patch(0,1,1,(u,v)=>[u-.5,v-.5,0])
  oval(1,-.155,-.039,0,.24,.135,.113,5)
  oval(2,.134,.042,0,.137,.112,.111,4)
  for(const side of [-1,1])patch(3,5,2,(u,v)=>{
    const w=.134*(2*v-1)*sin(PI*u)**.69
    return [.099-.33*u+w,.06+.073*u,side*(.034+.429*u+.34*w)]
  })
  return build()
}
