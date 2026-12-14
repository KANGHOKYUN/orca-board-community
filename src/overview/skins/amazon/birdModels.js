import {BufferGeometry,CatmullRomCurve3,Float32BufferAttribute,Vector3} from 'three'

const {PI,sin,cos,hypot,max,abs}=Math

// 몸통에서 정수리까지의 단면과 부리의 윗조각, 아랫조각. 각 점은 x, y, 반경이다.
const forms={
  11:{
    body:[[-.145,.003,.002],[-.056,.006,.057],[.09,.004,.092],[.189,.011,.1],
      [.248,.038,.089],[.304,.065,.092],[.346,.076,.094],[.397,.074,.075],[.433,.066,.023],[.438,.067,0]],
    upper:[[.388,.084,.042],[.42,.088,.055],[.462,.077,.047],[.493,.044,.027],[.5,.016,.012],[.491,-.004,0]],
    lower:[[.379,.029,.026],[.425,.024,.035],[.454,.021,.023],[.484,.037,0]],
    eye:[.346,.086,.08,.011],shoulder:.173,span:.555,
  },
  12:{
    body:[[-.317,.003,0],[-.232,0,.062],[-.097,-.008,.102],[-.018,-.005,.113],
      [.026,.031,.109],[.057,.06,.101],[.114,.06,.082],[.155,.057,.034],[.166,.05,0]],
    upper:[[.107,.066,.066],[.162,.071,.078],[.284,.081,.069],[.406,.081,.043],[.476,.057,.024],[.5,.025,0]],
    lower:[[.115,.008,.039],[.18,.001,.041],[.326,.002,.026],[.447,.022,.013],[.491,.036,0]],
    eye:[.057,.079,.084,.015],shoulder:-.044,span:.525,
  },
  13:{
    body:[[-.351,-.043,0],[-.253,-.033,.065],[-.089,-.018,.115],[-.008,.004,.112],
      [.065,.052,.087],[.104,.065,.083],[.168,.072,.065],[.203,.069,.018],[.213,.069,0]],
    upper:[[.164,.07,.022],[.216,.072,.013],[.371,.068,.008],[.5,.055,.001]],
    eye:[.104,.082,.069,.016],shoulder:-.016,span:.574,
  },
}

// 날개 끝에서 몸 쪽으로 이어지는 첫째날개깃과 둘째날개깃의 끝점
const fan=[
  [.012,.885],[-.045,.97],[-.107,1],[-.17,.982],[-.23,.95],[-.28,.89],
  [-.315,.819],[-.332,.747],[-.338,.674],[-.339,.604],[-.336,.531],
  [-.329,.46],[-.319,.388],[-.302,.316],[-.28,.244],[-.25,.172],[-.223,.1],
]

export function birdModel(kind){
  const form=forms[kind],bee=kind===13,macaw=kind===11
  const xyz=[],charts=[],parts=[],indices=[]
  function sheet(id,rows,cols,point,tone=0){
    const start=xyz.length/3
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const u=i/rows,v=j/cols
      const [x,y,z,s=u,t=v]=point(u,v)
      xyz.push(x,y,z);charts.push(s,t);parts.push(id,tone)
      if(i>0&&j>0){
        const a=start+i*(cols+1)+j,b=a-cols-1
        indices.push(b-1,b,a-1,a-1,b,a)
      }
    }
  }
  function loft(id,profile,aspect){
    const curve=new CatmullRomCurve3(profile.map(p=>new Vector3(...p)))
    sheet(id,profile.length*5,32,(u,v)=>{
      const {x,y,z:r}=curve.getPoint(u),a=v*PI*2
      return [x,y+r*cos(a),r*aspect*sin(a),u,cos(a)]
    })
  }
  loft(0,form.body,.85)
  loft(1,form.upper,bee?.96:.84)
  if(form.lower)loft(2,form.lower,.95)

  // 한 깃축을 따라 폭과 굽힘을 따로 조절해 깃마다 다른 방향과 끝 모양을 만든다.
  function feather(id,side,root,tip,width,tone,lift){
    const dx=tip[0]-root[0],dz=tip[1]-root[1],len=hypot(dx,dz)
    sheet(id,16,6,(u,v)=>{
      const t=2*v-1,bow=sin(PI*u),taper=bow**.43
      const web=width*taper*(1+.15*t)
      const lateral=web*t+(id===5?0:.018*bow)
      const x=root[0]+dx*u+lateral*dz/len,z=root[1]+dz*u-lateral*dx/len
      const y=(id===5?-.014-.036*u:.041+.014*bow-.035*u*u)+lift+taper*(.005*(1-t*t)-.005*u*t)
      return [x,y,side*z,u,t]
    },tone)
  }
  for(const side of [-1,1]){
    const [x,y,z,r]=form.eye
    sheet(6,12,16,(u,v)=>{
      const a=u*PI,b=v*PI*2
      return [x+r*sin(a)*cos(b),y+r*sin(a)*sin(b),side*(z+r*.71*cos(a)),sin(a)*cos(b),sin(a)*sin(b)]
    })
    const {shoulder,span}=form
    // 앞전의 두께와 둥근 어깨를 잇는 날개막
    sheet(3,26,20,(u,v)=>{
      const a=v*PI*2,arc=sin(PI*u)
      const w=(bee?.074:.102)*(.89+.22*arc)*(1-u**4)
      return [shoulder+.033*arc-.089*u*u+w*(cos(a)-.47),.043+(.026-.021*u)*sin(a)+.018*arc,
        side*(.035+span*.808*u),u,.5-.5*cos(a)]
    })
    for(let i=0;i<fan.length;i++){
      const [dx,dz]=fan[i],t=i/(fan.length-1)
      const root=[shoulder+.006-.03*t,.055+span*(.57-.55*t)]
      const tip=[shoulder+dx*(bee?.67:1)-(bee?.159*dz:0),.035+span*dz]
      feather(4,side,root,tip,bee?.046:.045,t,.002*t)
      if(!bee){
        const covert=[root[0]+.66*(tip[0]-root[0]),root[1]+.66*(tip[1]-root[1])]
        feather(7,side,root,covert,.035,t,.013+.002*t)
      }
    }
    const count=bee?4:5
    for(let i=0;i<count;i++){
      const t=i/(count-1),shorten=macaw?.19*t:bee?.153*(1-t):.061*t*t
      const root=[macaw?.004:bee?-.202:-.174,.006+.023*t]
      const tip=[-.5+shorten,.013+(bee?.128:macaw?.092:.107)*t]
      feather(5,side,root,tip,macaw?.021:.029,t,.004*(1-t))
    }
    // 비행 시 배 아래로 접히는 발가락
    for(let i=0;i<3;i++){
      sheet(8,10,6,(u,v)=>{
        const a=v*PI*2,w=.007*(1-.83*u)
        return [shoulder-.149-.081*u,-.034-.036*sin(PI*(u*.74+.12))+.008*i+w*cos(a),
          side*(.034+.011*u*i)+w*sin(a)]
      })
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(charts,2))
  geometry.setAttribute('plume',new Float32BufferAttribute(parts,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
