import {growth} from '../coral/swim'
import {rng} from '../coral/patterns'
import {followPointer} from '../habitat/pointer'
import {starscape} from '../whale/sky'
export {makeComets} from './cosmosComets.js'

const {cos,sin,sqrt,max,min,exp,PI}=Math
const smooth=(a,b,k,dt)=>a+(b-a)*(1-exp(-k*dt))
// Roll, angular velocity, wingbeat, span and projected half-height.
const forms={
  18:[.60,.158,1.86,1.35,.267],
  19:[.76,.216,2.91,.96,.44],
  20:[1.18,.271,4.19,.87,.46],
  21:[.23,.133,1.74,.98,.34],
  22:[.97,.189,2.16,.99,.45],
}
// Stagger the long crossings of the whale and the sailboat. The smaller
// companions have room to climb and bank at the other end of each crossing.
const courses=[
  [[.5,.48,.294,1]],
  [[.265,.305,.134,1],[.749,.627,.144,-1]],
  [[.345,.3,.173,1],[.771,.238,.113,-1],[.52,.744,.307,1]],
  [[.343,.265,.174,1],[.784,.318,.112,-1],[.206,.712,.115,1],[.648,.776,.204,-1]]
]

export function drift(state,node,i,count,w,h,dt,t,pin,target){
  const [bank,turn,flap,span,heightRatio]=forms[node.kind]
  const phase=state.phase
  const activity=node.activeWorkers?1:node.a.run?.69:node.coord?.26:0
  const age=growth(node.mass)
  const heat=state.heat=dt?smooth(state.heat??activity,activity,3,dt):activity
  state.age=dt?smooth(state.age??age,age,3,dt):age
  state.speed=smooth(state.speed??1,pin?.02:1+1.34*heat,7,dt)
  state.beat=(state.beat??phase-(node.kind===20?1.66:0))+dt*flap*(1+.83*heat)*(pin?.42:1)
  const u=state.u=(state.u??.24*sin(phase))+dt*turn*state.speed

  // Spread the ellipses across the visible plane, leaving room for a full turn
  // in depth. On a narrow card put fewer orbits beside one another.
  const columns=count<=4?(count===1?1:2):min(4,Math.ceil(sqrt(count*(w/h>2?1.25:.78))))
  const rows=Math.ceil(count/columns),row=Math.floor(i/columns)
  const across=min(columns,count-row*columns),col=i%columns
  const cell=w/across,level=h/rows
  const [cx,cy,radius,dir]=(w>h*1.54&&courses[count-1]?.[i])||
    [(col+.5)/across,(row+.5)/rows,.203/across,(col+row)%2?-1:1]
  const size=min(cell*.64,level*(count===2?.735:.97),330)*span*(.76+.24*sqrt(state.age))
  const rz=min(cell*.18,level*.42)
  const depth=rz*(.81*cos(u)*dir+.16*sin(1.4*u+phase))
  const z=depth+.085*rz*cos(phase)
  const distance=max(580,w*.91)
  const scale=1-z/distance
  // Account for the camera's perspective before choosing both ends of the arc,
  // so a big whale turns continuously instead of stopping at the edge.
  const edge=max(0,w*.486-size*.51/scale)
  const left=max(-edge,(cx-.5-radius)*w),right=min(edge,(cx-.5+radius)*w)
  const x0=(left+right+(right-left)*sin(u)*dir)*.5*scale
  const lift=u*(node.kind===20?2.3:1.67)+phase
  const baseline=(.5-cy)*h+8,amplitude=level*(count===2?.112:.183)
  const radiusY=size*heightRatio/scale
  const top=min(h*.5+48-radiusY,baseline+amplitude)
  const bottom=max(-h*.5-6+radiusY,baseline-amplitude)
  const y0=(top+bottom+(top-bottom)*(.79*sin(lift)+.21*sin(phase+2.7*u)))*.5*scale

  // Pull nearby travellers gently into the light without piling them onto the cursor.
  const dx=target?target.x-x0:0,dy=target?target.y-y0:0
  const reach=min(w*.37,max(140,size*1.37))
  const pull=target&&!pin?.42*max(0,1-Math.hypot(dx,dy)/reach):0
  state.dx=smooth(state.dx??0,dx*pull,3.3,dt)
  state.dy=smooth(state.dy??0,dy*pull,3.3,dt)
  const yaw=Math.atan2(.38*sin(u)*dir,cos(u)*dir)
  const pitch=(.164*cos(lift)+.042*sin(state.beat)+state.dy/reach)*cos(yaw)
  const roll=bank+.127*sin(.51*state.beat+phase)+.082*sin(u)
  return {x:x0+state.dx,y:y0+state.dy,z,yaw,pitch,roll,phase,heat,size,heightRatio,
    beat:state.beat,age:state.age,rest:node.mass?0:1}
}

export function makeCosmos(canvas){
  const ctx=canvas.getContext('2d',{alpha:false})
  const sky=document.createElement('canvas')
  starscape(sky)
  const rand=rng(118)
  const stars=Array.from({length:214},()=>[rand(),rand(),rand()**3,rand()*PI*2])
  let w=0,h=0,spot=null
  function resize(width,height,dpr){
    w=width;h=height
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
  }
  function draw(t,{yaw,pitch,zoom,pointer}){
    spot=followPointer(spot,pointer,t)
    const x=sin(yaw),y=sin(pitch),pad=.076+.053*(zoom-1)
    ctx.fillStyle='#050920'
    ctx.fillRect(0,0,w,h)
    ctx.globalAlpha=.73
    ctx.drawImage(sky,(-pad+.047*x)*w,(-pad+.045*y)*h,w*(1+2*pad),h*(1+2*pad))
    ctx.fillStyle='#d7edff'
    for(const [u,v,z,phase] of stars){
      const px=((1+u+x*(.072+z*.099))%1)*w
      const py=((1+v+y*(.074+z*.085))%1)*h
      const s=.7+1.18*z
      ctx.globalAlpha=.52+.36*cos(t*(.66+z)+phase)
      ctx.fillRect(px-s*.5,py-s*.5,s,s)
      if(z>.82){
        ctx.globalAlpha*=.52
        ctx.fillRect(px-.4,py-4,.8,8);ctx.fillRect(px-3,py-.4,6,.8)
      }
    }
    ctx.globalAlpha=1
    if(spot){
      const {x,y}=spot
      const light=ctx.createRadialGradient(x,y,0,x,y,139)
      light.addColorStop(0,'#c7f6ff5a');light.addColorStop(.18,'#8facff31')
      light.addColorStop(1,'#6457ff00')
      ctx.fillStyle=light;ctx.fillRect(x-139,y-139,278,278)
    }
  }
  return {resize,draw,dispose(){canvas.width=canvas.height=sky.width=sky.height=0}}
}
