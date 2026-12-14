import {BufferGeometry,CatmullRomCurve3,Float32BufferAttribute,Vector3} from 'three'
import {deepModel} from '../coral/deepModels.js'

const {sin,cos,PI}=Math
const mix=(a,b,v)=>a+(b-a)*v
const arc=u=>sin(PI*u)
function curve(rows){
  const spline=new CatmullRomCurve3(rows.map(p=>new Vector3(...p)),false,'catmullrom')
  return u=>spline.getPoint(u).toArray()
}

// Each vertex carries its articulation number through to the luminous lines and stars.
function geometry(points,uv,indices){
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(points.flatMap(p=>p.slice(0,3)),3))
  geo.setAttribute('part',new Float32BufferAttribute(points.map(p=>p[3]??0),1))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  if(indices)geo.setIndex(indices)
  return geo
}

export function starModel(kind){
  const skin=[],uv=[],index=[],lines=[],ink=[],stars=[],corners=[],faces=[]
  function path(points,strength=1){
    for(let i=1;i<points.length;i++){
      lines.push(points[i-1],points[i])
      ink.push(strength,0,strength,0)
    }
  }
  function trace(fn,strength=.42,n=32){
    path(Array.from({length:n+1},(_,i)=>fn(i/n)),strength)
  }
  function star(p,r=1){
    const i=stars.length
    stars.push(p,p,p,p)
    corners.push(-r,-r,r,-r,r,r,-r,r)
    faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  function constellation(nodes,edges,bright=[]){
    for(const route of edges)path(route.map(i=>nodes[i]))
    nodes.forEach((p,i)=>star(p,bright.includes(i)?1.58:1))
  }
  function surface(part,fn,n=36,m=16){
    const point=(u,v)=>[...fn(u,v),part]
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const a=skin.length
      skin.push(point(i/n,j/m));uv.push(i/n,j/m)
      if(i<n&&j<m)index.push(a,a+1,a+m+1,a+1,a+m+2,a+m+1)
    }
    return point
  }
  function body(rows,part=0){
    const axis=curve(rows),radius=curve(rows.map(r=>r.slice(3)))
    return surface(part,(u,v)=>{
      const [x,y,z]=axis(u),[h,w]=radius(u)
      return [x,y+h*cos(v*PI*2),z+w*sin(v*PI*2)]
    },52,24)
  }
  // A bowed membrane bounded by two splines. The veins follow the same curvature.
  function wing(part,side,leading,trailing,bow,scallops=0){
    const front=curve(leading),back=curve(trailing)
    const sheet=surface(part,(u,v)=>{
      const a=front(u),b=back(u)
      const feather=scallops?.022*arc(u)*v**4*sin(PI*u*scallops)**2:0
      return [mix(a[0],b[0],v)+feather,mix(a[1],b[1],v)+bow*arc(v)*arc(u),side*mix(a[2],b[2],v)]
    },scallops?96:40)
    trace(u=>sheet(u,0),.92)
    trace(u=>sheet(u,1),.74,96)
    return sheet
  }

  if(kind===18){
    // The ocean whale's fins and body share one continuous spine in the vertex shader.
    const nodes=[[.489,-.009,0],[.39,.05,0],[.203,.099,0],[-.007,.092,0],[-.21,.046,0],
      [-.33,0,0],[-.406,.002,0],[-.47,.012,.176,2],[-.47,.012,-.176,2],
      [.031,-.036,.08],[.23,-.032,.092],[.39,-.056,.05],[.15,-.061,.19,1],
      [-.066,-.109,.323,1],[.021,-.094,.247,1],[-.17,.119,0,3]]
    constellation(nodes,[[0,1,2,3,4,5,6,7],[6,8],[5,9,10,11,0],[1,10,2,9,3],[10,12,13,14,9],[3,15,4]],[2,6,9,13])
    for(const side of [-1,1]){
      star([.256,-.007,.098*side],.68)
      trace(curve([[.493,-.006,0],[.431,-.022,.043*side],[.327,-.028,.081*side],[.247,-.024,.096*side]]),.76)
    }
  }else if(kind===19){
    body([[-.24,0,0,0,0],[-.155,-.008,0,.034,.036],[-.01,0,0,.066,.062],
      [.106,.006,0,.049,.043],[.194,.018,0,.019,.017],[.26,.035,0,.016,.015],
      [.312,.05,0,.027,.023],[.349,.045,0,.013,.014],[.477,.029,0,0,0]])
    constellation([[.47,.03,0],[.316,.054,0],[.081,.012,0],[-.124,-.011,0]],[[0,1,2,3]],[2])
    for(const s of [-1,1]){
      const feather=wing(1,s,[[.095,.018,.025],[.057,.051,.157],[.014,.067,.295],[-.065,.06,.438],[-.19,.077,.561]],
        [[-.131,0,.02],[-.222,-.004,.142],[-.235,.015,.291],[-.262,.041,.442],[-.19,.077,.561]],.035,13)
      for(let i=1;i<13;i++)trace(t=>feather(i/13*(.62+.38*t),t),i%3?.37:.65)
      const tail=wing(2,s,[[-.115,0,.008],[-.234,.007,.083],[-.415,.032,.139]],
        [[-.115,0,.008],[-.294,-.014,.017],[-.415,.032,.139]],.014)
      constellation([feather(.46,.19),feather(.97,.4),feather(.66,.93),tail(.94,.47)],[[0,1,2,0]],[1])
      path([[.081,.012,0],feather(.46,.19),[-.124,-.011,0],tail(.94,.47)])
      path([[-.124,-.011,0],feather(.66,.93)])
    }
  }else if(kind===20){
    body([[-.225,0,0,0,0],[-.14,.006,0,.014,.014],[.014,0,0,.027,.023],[.105,0,0,.021,.02],[.127,.002,0,0,0]])
    const core=[.025,0,0]
    star(core,1.8)
    for(const s of [-1,1]){
      const fore=wing(1,s,[[.076,0,.01],[.19,.041,.137],[.285,.06,.286],[.352,.064,.456],[.333,.053,.495]],
        [[-.057,0,.009],[-.076,.008,.205],[-.048,.017,.36],[.103,.025,.464],[.333,.053,.495]],.031)
      const hind=wing(2,s,[[.018,0,.004],[.009,.015,.172],[-.04,.024,.32],[-.118,.01,.38],[-.2,.001,.358]],
        [[-.069,0,.005],[-.207,-.021,.104],[-.301,-.038,.234],[-.274,-.024,.31],[-.2,.001,.358]],.02,6)
      for(const sheet of [fore,hind]){
        for(let i=1;i<7;i++)trace(t=>sheet(t,.5+(i/7-.5)*(.72+.28*t)+.08*arc(t)),.34)
      }
      const antenna=curve([[.093,0,.014*s],[.18,.037,.049*s],[.219,.043,.101*s],[.221,.041,.115*s]])
      trace(antenna,.9);star(antenna(1),.52)
      const belt=fore(.54,.87)
      constellation([fore(.46,.24),fore(.89,.28),belt,hind(.79,.36),hind(.48,.82)],[[0,1,2,3,4]],[1,3])
      path([fore(.46,.24),core,belt]);path([core,hind(.48,.82)])
    }
  }else if(kind===21){
    const mast=[-.028,.342,0],foot=[-.028,-.173,0]
    const hull=surface(0,(u,v)=>{
      const beam=.111*arc(.09+.91*u)**.74,depth=arc(v)**1.65
      return [-.431+.88*u+.097*depth*cos(PI*u),-.193+.084*(2*u-1)**2-.137*depth,
        beam*cos(PI*v)]
    })
    for(const v of [0,.14,.3,.5,.7,.86,1])trace(u=>hull(u,v),.72)
    const aft=hull(0,0),bow=hull(1,0)
    constellation([aft,hull(.09,.5),hull(.85,.5),bow,foot,mast,[-.427,-.146,0],[.475,-.064,0]],
      [[0,1,2,3,4,0],[1,4,2],[4,5,7,3],[5,6,0]],[4,5,7])
    for(const s of [-1,1]){
      const sail=surface(1,(u,v)=>{
        const width=s<0?.408:.391
        return [-.028+s*(.015+u*v*width),.301-.449*u+.042*u*v,
          (.026*s+.135*arc(v))*u+.026*arc(u)*v]
      })
      for(const v of [0,.2,.4,.6,.8,1])trace(u=>sail(u,v),v===0||v===1?.89:.33)
      trace(v=>sail(1,v),.94)
      constellation([sail(.56,.84),sail(1,1)],[[0,1]],[1])
      path([mast,sail(.56,.84),foot])
    }
    const flag=surface(2,(u,v)=>[-.028-.173*u,.352-.058*(1-u)*v-.021*u,.029*sin(u*6)],20,4)
    trace(u=>flag(u,0),.83)
  }else{
    body([[-.585,-.05,0,0,0],[-.444,-.041,0,.004,.004],[-.223,0,0,.013,.011],
      [-.094,.014,0,.041,.076],[.07,.027,0,.061,.125],[.196,.021,0,.038,.103],[.232,.01,0,0,0]])
    const root=[.143,.039,0],base=[-.133,0,0]
    constellation([root,base,[-.336,-.023,0],[-.559,-.048,0]],[[0,1,2,3]],[0])
    for(const s of [-1,1]){
      const fin=wing(1,s,[[.208,.011,.024],[.164,.028,.171],[.038,.038,.326],[-.051,.026,.464],[-.134,.012,.536]],
        [[-.198,0,.02],[-.154,-.01,.148],[-.155,.003,.304],[-.173,.002,.434],[-.134,.012,.536]],.058)
      const horn=wing(2,s,[[.129,0,.126],[.245,.011,.107],[.307,.026,.067]],
        [[.141,0,.048],[.235,.008,.061],[.307,.026,.067]],.028)
      constellation([horn(.88,.57),fin(.42,.17),fin(.95,.28),fin(.58,.85)],[[0,1,2,3,1]],[2])
      path([horn(.88,.57),root,fin(.42,.17),base,fin(.58,.85)])
    }
  }
  const shell=kind===18?deepModel(8):geometry(skin,uv,index)
  if(!shell.hasAttribute('normal'))shell.computeVertexNormals()
  return {shell,paths:geometry(lines,ink),stars:geometry(stars,corners,faces)}
}
