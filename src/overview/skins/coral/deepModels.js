import {BufferGeometry,Float32BufferAttribute} from 'three'

const {PI,sin,cos,floor,min,max}=Math,tau=PI*2

// 단면을 잇는 곡선. 좁아지는 꼬리자루와 주둥이에는 단면을 더 촘촘하게 놓는다.
function section(rows,u){
  const t=u*(rows.length-1),i=min(floor(t),rows.length-2),s=t-i
  const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(rows.length-1,i+2)]
  return b.map((v,j)=>{
    const m=(c[j]-a[j])*.5,n=(d[j]-v)*.5
    return v+s*(m+s*(3*(c[j]-v)-2*m-n+s*(2*(v-c[j])+m+n)))
  })
}

function swimmer(surface,whale){
  // x, 척추 높이, 수직 반경, 좌우 반경
  const body=whale?[
    [-.402,0,0,0],[-.37,.003,.022,.027],[-.33,.002,.026,.021],
    [-.26,.004,.043,.031],[-.185,.011,.063,.048],[-.115,.01,.072,.068],
    [.02,.003,.091,.089],[.16,0,.102,.101],[.24,-.003,.099,.099],
    [.304,-.004,.089,.091],[.39,-.012,.063,.076],[.452,-.014,.044,.054],
    [.488,-.01,.028,.031],[.5,-.008,0,0],
  ]:[
    [-.378,.008,0,0],[-.35,.004,.02,.017],[-.301,.001,.021,.018],
    [-.22,0,.037,.03],[-.1,0,.061,.047],[.025,.002,.083,.063],
    [.158,.004,.091,.077],[.25,.001,.083,.071],[.35,.001,.061,.057],
    [.422,.002,.037,.041],[.479,.008,.017,.02],[.5,.011,0,0],
  ]
  surface(0,78,48,(u,a)=>{
    const [x,y,h,w]=section(body,u)
    const v=cos(a),z=sin(a)
    const groove=whale&&v<0?.0018*sin(32*a)*v*sin(PI*max(0,(x-.06)/.44)):0
    return [x,y+v*(h+groove),z*(w+groove),x,v]
  })

  // 각 지느러미를 앞전과 뒷전, 높이, 폭, 두께로 정의한 유선형 단면으로 만든다.
  function blade(part,rows,side=1,vertical=false){
    surface(part,32,16,(u,a)=>{
      const [front,back,y,z,thick]=section(rows,u),v=.5+.5*cos(a)
      const ripple=whale&&part!==3?.003*sin(PI*u)*sin(19*PI*u)*(part===1?v:1-v):0
      const x=back+(front-back)*v+ripple,d=thick*sin(a)
      return [x,y+(vertical?0:d),side*z+(vertical?d:0),u,v]
    })
  }
  for(const side of [-1,1]){
    if(whale){
      blade(1,[
        [.238,.107,-.03,.067,.018],[.212,.117,-.044,.117,.015],
        [.153,.075,-.067,.185,.011],[.084,.015,-.093,.244,.008],
        [-.008,-.054,-.111,.301,.005],[-.08,-.08,-.108,.328,0],
      ],side)
      blade(2,[
        [-.349,-.425,0,0,.012],[-.354,-.448,.003,.034,.011],
        [-.376,-.456,.011,.089,.009],[-.418,-.461,.019,.146,.006],
        [-.469,-.478,.016,.179,.003],[-.5,-.5,.007,.188,0],
      ],side)
    }else{
      blade(1,[
        [.193,.049,-.029,.043,.014],[.158,.045,-.04,.088,.011],
        [.081,.018,-.056,.156,.008],[.013,-.02,-.073,.201,.004],
        [-.053,-.053,-.091,.233,0],
      ],side)
      blade(3,[[-.091,-.174,-.034,.025,.007],[-.137,-.169,-.065,.054,.004],[-.181,-.181,-.08,.071,0]],side)
    }
  }
  if(whale){
    blade(3,[[.001,-.213,.057,0,.018],[-.093,-.187,.088,0,.011],
      [-.146,-.176,.116,0,.005],[-.191,-.191,.126,0,0]],1,true)
  }else{
    blade(3,[[.126,-.092,.069,0,.014],[.057,-.048,.128,0,.011],
      [-.009,-.047,.202,0,.006],[-.068,-.068,.237,0,0]],1,true)
    for(const s of [-1,1]){
      blade(3,[[-.187,-.269,s*.025,0,.007],[-.228,-.251,s*.045,0,.004],
        [-.259,-.259,s*.061,0,0]],1,true)
    }
    blade(2,[[-.486,-.486,-.159,0,0],[-.439,-.46,-.127,0,.005],
      [-.381,-.418,-.062,0,.009],[-.332,-.402,0,0,.014],
      [-.358,-.418,.073,0,.009],[-.427,-.458,.154,0,.006],
      [-.5,-.5,.209,0,0]],1,true)
    // 다섯 쌍의 아가미 덮개를 몸통 단면 위에 겹친다.
    for(const side of [-1,1])for(let i=0;i<5;i++){
      surface(4,16,8,(u,a)=>{
        const r=sin(PI*u),v=cos(a)
        const [x,y,h,w]=section(body,(6.08+.215*i+.123*r+.043*r*v)/10)
        const lat=(u-.55)*(.93+.06*i)
        return [x,y+h*lat,side*(w*Math.sqrt(1-lat*lat)+r*(.0027+.002*sin(a))),u,v]
      })
    }
  }
}

function jellyfish(surface){
  // 네 가닥의 구완은 가장자리가 주름진 나선형의 얇은 막이다.
  for(let i=0;i<4;i++){
    surface(2,76,12,(u,a)=>{
      const theta=i*PI*.5+u*3.4,twist=theta+u*10,v=cos(a)
      const r=.047+.032*sin(PI*u),width=(.041+.014*sin(45*u+i))*(1-u**3)
      const fold=.012*sin(58*u+i+v*2)*v*v+.003*sin(a)
      return [cos(theta)*r+cos(twist)*width*v-sin(twist)*fold,
        .32-u*(.62+.053*sin(4*i)),sin(theta)*r+sin(twist)*width*v+cos(twist)*fold,u,v]
    })
  }
  const hem=a=>[.307+.007*cos(16*a),.176-.009*cos(16*a)]
  for(let i=0;i<24;i++){
    const a=i*tau/24,[radius,y]=hem(a)
    const length=i===0?.667:.34+.292*(.5+.5*sin(i*2.4))
    surface(3,38,5,(u,b)=>{
      const r=radius*(1-.45*u)+.019*sin(u*15+a*3)*u
      const w=(i%3===0?.0046:.0029)*(1-.78*u)
      return [r*cos(a)+w*cos(b),y-length*u,r*sin(a)+w*sin(b),u,i/24]
    })
  }
  // 16개 엽을 가진 갓과 안쪽으로 말려 들어간 유리 같은 가장자리
  surface(0,34,128,(u,a)=>{
    const [radius,y]=hem(a),arc=PI*.5*u
    const r=(.318+(radius-.318)*u**6)*sin(arc)
    return [r*cos(a),.5-(.5-y)*(1-cos(arc)),r*sin(a),u,a/tau]
  })
  surface(1,10,128,(u,a)=>{
    const [radius,y]=hem(a),arc=PI*u
    const r=radius-.012*(1-cos(arc))
    return [r*cos(a),y-.012*sin(arc),r*sin(a),u,a/tau]
  })
}

export function deepModel(kind){
  const xyz=[],uv=[],parts=[],indices=[]
  // 모든 표면은 고리들의 연속이다. 마지막 정점과 처음 정점을 공유해 이음매를 없앤다.
  function surface(part,steps,sides,point){
    const base=parts.length
    for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
      const [x,y,z,s,t]=point(i/steps,tau*j/sides)
      xyz.push(x,y,z);uv.push(s,t);parts.push(part)
      if(i<steps){
        const a=base+i*sides+j,b=base+i*sides+(j+1)%sides
        indices.push(a,b,a+sides,b,b+sides,a+sides)
      }
    }
  }
  if(kind===10)jellyfish(surface)
  else swimmer(surface,kind===8)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setAttribute('part',new Float32BufferAttribute(parts,1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
