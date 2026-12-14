import {shoal} from './animals'
import {seabed,fallback} from './reef'
const {min,max,abs,sin,cos,PI,sqrt}=Math
const clamp=(x,l,h)=>max(l,min(x,h))
const approach=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt))
export const thresholds=[1,3,10,30,60]
export function level(n){return thresholds.filter(x=>n>=x).length}
export function growth(n){
  const i=level(n)-1
  if(i<0)return 0
  const next=thresholds[i+1]||100
  return min(1,(i+.75*clamp((n-thresholds[i])/(next-thresholds[i]),0,1))/4.48)
}
// 빈 곳으로 헤엄칠 수 있는 수심 범위. 매번 같은 공간은 같은 무늬로 나타난다.
const slots=[[.295,.36,1],[.766,.16,-1],[.725,.56,-1],[.29,.803,1],[.133,.13,1],[.49,.135,1],[.907,.346,-1],[.094,.604,1],[.866,.868,-1],[.575,.759,-1]]
const short={1:[[.5,.48,1]],2:[[.32,.32,1],[.695,.67,-1]],3:[[.27,.49,1],[.72,.22,-1],[.69,.752,-1]]}
const life=n=>n.a.run?1:n.coord?.34:0
export function swims(n,k,count,w,h){
  const [X,Y,d]=(short[count]||slots)[k],age=growth(n.mass)
  return {key:n.h.key,x:w*X,y:h*Y,base:Y,level:level(n.mass),age,flash:0,z:0,
    phase:(1+n.i)*2.53,d,yaw:d<0?-PI+.14:-.19,beat:1+n.i*.79,roll:0,pitch:0,
    turn:0,cooldown:1,heat:life(n),hot:false,py:0,drift:0,kind:n.kind,bubbles:[],emit:0,speed:0}
}
export function evolve(f,n,dt,t,crowd,scale){
  const age=growth(n.mass),stage=level(n.mass)
  if(stage>f.level)f.flash=1
  f.level=stage;f.flash=max(0,f.flash-dt*.74)
  f.heat=approach(f.heat,life(n),3.2,dt);f.age=approach(f.age,age,3.4,dt)
  f.rest=approach(f.rest??Number(n.mass===0),Number(n.mass===0),3,dt)
  const s=sin(.42*t+f.phase)
  f.z=s*21+f.age*21
  f.size=(47+86*sqrt(f.age)+.5*f.level)*(f.kind===0?1.24:1)*scale*crowd*(1+.057*s+.04*f.flash)
}
export function stroke(f,all,dt,t,w,h,scale){
  const turtle=f.kind===0, active=f.heat
  // 가속한 뒤 물살을 타고 미끄러지며 꼬리 움직임에 맞춰 속도를 바꾼다.
  const run=max(0,sin(t*1.43+f.phase))**3
  const effort=turtle?max(0,sin(f.beat-.23))**2:sin(f.beat*.5)**2
  const pace=scale*(turtle?14:20)*(1.1-.23*f.age+.44*effort+.26*sin(.89*t+f.phase)+active*(1.9+1.1*run))
  f.speed=approach(f.speed,pace*(f.pin?.055:1),f.pin?12:3,dt)
  f.beat+=dt*(turtle?2.3:4.7)*(1+.15*cos(t*.93+f.phase)+active*(.97+.52*run))*(f.pin?.65:1)
  const pad=f.size*.58+7
  f.cooldown-=dt
  let push=0
  for(const other of all){
    if(other===f)continue
    const dx=f.x-other.x,dy=f.y-other.y
    const dist=(f.size+other.size)
    const sx=dist*.53+10,sy=dist*(f.kind===0||other.kind===0?.305:.285)+16
    const forecast=dx+.78*(cos(f.yaw)*f.speed-cos(other.yaw)*other.speed)
    const closest=dx*forecast<0?0:min(abs(dx),abs(forecast))
    if(closest>=sx||abs(dy)>=sy)continue
    const follow=clamp(1-closest/sx,0,1)**.65
    push+=(dy>0||(!dy&&f.base>other.base)?1:-1)*follow*(sy-abs(dy))*(f.hot?.03:other.hot?2:f.size<other.size?1.47:.89)
  }
  if(!f.turn&&f.cooldown<=0&&((f.d===1?w-f.x:f.x)<pad+f.speed*.27)){
    f.turn=.001;f.from=f.yaw;f.d*=-1;f.to=f.d>0?-.09:-PI+.09
  }
  if(f.turn){
    f.turn=min(1,f.turn+dt/(1.32-.55*active))
    const u=f.turn
    f.yaw=f.from+(f.to-f.from)*u*u*(3-2*u)
    if(f.turn>=1){f.turn=0;f.cooldown=1.2}
  }else f.yaw=approach(f.yaw,(f.d>0?0:-PI)+.245*sin(.82*t+f.phase)-f.d*.094,3,dt)
  const slope=(sin(t*.55+f.phase)*.057+sin(t*.27+f.phase*1.7)*.044+active*.072*cos(1.15*t+f.phase))
  const limit=min(h*.33,max(26,f.size*(turtle?.415:.3)))
  const aimY=clamp((f.base+slope)*h,limit,h-limit)
  const target=clamp((aimY-f.y)*.63+push*3.9,-f.speed*.84,f.speed*.84)
  f.py=approach(f.py,target*(f.pin?.1:1),2.2,dt)
  f.y=clamp(f.y+f.py*dt,limit,h-limit)
  f.x=clamp(f.x+cos(f.yaw)*f.speed*dt,pad-6,w-pad+6)
  f.pitch=approach(f.pitch,(-clamp(Math.atan2(f.py,max(22,f.speed)),-.38,.38)+.049*sin(f.beat+.2))*cos(f.yaw),3,dt)
  f.roll=(turtle?.78:.071)+.103*sin(f.beat*.63)+.032*sin(f.phase+t)+.18*sin(f.turn*PI)
  f.emit+=dt*(active>0.05?active*11+.41:.38)
  if(dt>0&&(f.emit>1||f.flash>.91)){
    f.emit%=1
    const r=1+Math.random()*1.7
    f.bubbles.push({x:f.x-(.40+Math.random()*.1)*f.size*cos(f.yaw),y:f.y+(Math.random()-.5)*13,r,
      ttl:.84+Math.random()*.91,dx:-.22*f.speed*cos(f.yaw),dy:16+Math.random()*29})
  }
  for(const m of f.bubbles){
    m.x+=(m.dx+sin(m.ttl*7)*4.7)*dt;m.y-=dt*m.dy;m.ttl-=dt
  }
  f.bubbles=f.bubbles.filter(m=>m.ttl>0&&m.y>0)
}
export function pins(fish,w,h,avoid){
  const placed=[]
  for(const f of [...fish].sort((a,b)=>(b.hot-a.hot)||b.heat-a.heat||b.size-a.size)){
    const el=f.el
    if(!el)continue
    const size=f.size,dx=cos(f.yaw)
    const wide=max(15,f.widthRadius??size*(.22+.26*abs(dx))),high=max(17,f.heightRadius??size*(f.kind===0?.41:.27))
    const choices=[[-dx*.26,-1],[dx*.29,-1],[-dx*.34,1],[dx*.29,1],[.58,0],[-.58,0]]
    let best=Infinity,px,py
    choices.forEach(([sx,sy],i)=>{
      const x=clamp(f.x+sx*size,14,w-14)
      const y=clamp(f.y+sy*(high+8),avoid&&x>avoid.x?avoid.y:14,h-7)
      let cost=i*2+(abs(f.y-y)<high*.67&&i<4?50:0)
      for(const m of placed)cost+=max(0,30-Math.hypot(m.x-x,m.y-y))*15
      for(const k of fish)if(k!==f)cost+=max(0,1.14-Math.hypot((x-k.x)/(.53*k.size),(y-k.y)/(.31*k.size)))*38
      if(cost<best){best=cost;px=x;py=y}
    })
    placed.push({x:px,y:py})
    if(f.hot&&el.children[1]){
      const X=clamp(px+((px<w*.5)?20:-214),8,w-202)
      const Y=clamp(py-26,avoid&&X+196>avoid.x?avoid.y-6:7,h-56)
      el.children[1].style.transform='translate('+(X-f.x+wide).toFixed(1)+'px,'+(Y-f.y+high).toFixed(1)+'px)'
    }
    el.style.width=Math.round(2*wide)+'px';el.style.height=Math.round(2*high)+'px'
    el.style.transform='translate3d('+(f.x-wide).toFixed(1)+'px,'+(f.y-high).toFixed(1)+'px,0)'
    el.style.zIndex=f.hot?'101':String(clamp(35+Math.round(f.z*.13),3,95))
    el.firstElementChild.style.transform='translate('+(px-f.x+wide-10).toFixed(1)+'px,'+(py-f.y+high-10).toFixed(1)+'px)'
  }
}
export function dive(stage,bg,front,soft,model){
  const water=seabed(bg)
  const field=bg.getContext('2d'),glow=document.createElement('canvas'),glowCtx=glow.getContext('2d')
  let aquarium
  try{aquarium=shoal(front)}catch{aquarium=null}
  let w=0,h=0,hpool=0,frame=0,fish=[],last=0,t=0
  const useBackup=()=>{
    aquarium?.free();aquarium=fallback(soft);front.hidden=true;soft.hidden=false
    if(w)aquarium.resize(w,h,Math.min(2,devicePixelRatio))
  }
  if(!aquarium)useBackup()
  const lost=e=>{e.preventDefault();useBackup()}
  front.addEventListener('webglcontextlost',lost)
  function resize(){
    const W=stage.clientWidth,H=stage.clientHeight
    if(!W||!H)return
    const dpr=min(1.85,devicePixelRatio||1)
    for(const f of fish){f.x*=W/w;f.y*=H/h}
    w=W;h=H;hpool=h-(w<400?65:72)
    glow.width=Math.max(1,Math.round(w*.41));glow.height=Math.max(1,Math.round(h*.41))
    bg.width=Math.round(w*dpr);bg.height=Math.round(h*dpr)
    aquarium.resize(w,h,dpr)
    if(model.current.reduced)paint(0)
  }
  function paint(dt){
    if(!w)return
    const {items,hover,buttons,reduced}=model.current
    const scale=clamp(Math.min(w/490,hpool/305),.57,1.54)
    const crowd=items.filter(n=>n.mass>=10).length>5?.78:items.length<=2?1.23:1
    t+=dt
    const prev=new Map(fish.map(f=>[f.key,f]))
    fish=items.map((n,k)=>{
      const f=prev.get(n.h.key)||swims(n,k,items.length,w,hpool)
      f.base=(short[items.length]||slots)[k][1]
      f.hot=n.i===hover;f.el=buttons.get(n.h.key)
      f.pin=f.hot&&f.el?.matches(':hover')
      if(reduced){f.age=growth(n.mass);f.heat=life(n);f.flash=0}
      evolve(f,n,dt,t,crowd,scale)
      return f
    })
    for(const f of fish)stroke(f,fish,dt,t,w,hpool,scale)
    water(fish,t,w,h)
    aquarium.draw(fish,t)
    if(!front.hidden){
      glowCtx.clearRect(0,0,glow.width,glow.height)
      glowCtx.drawImage(front,0,0,glow.width,glow.height)
      field.save()
      field.globalCompositeOperation='screen'
      field.filter='blur('+Math.round(bg.width/w*5)+'px)'
      field.globalAlpha=.55
      field.drawImage(glow,0,0,w,h)
      field.restore()
    }
    pins(fish,w,hpool)
  }
  const step=ms=>{
    frame=0
    if(document.hidden||model.current.reduced)return
    if(ms-last>=1000/60-1.5){
      const dt=last?min(.095,(ms-last)/1000):1/45
      last=ms;paint(dt)
    }
    frame=requestAnimationFrame(step)
  }
  function update(){
    if(document.hidden||model.current.reduced){
      cancelAnimationFrame(frame);frame=0;last=0
      if(!document.hidden)paint(0)
    }else if(!frame)frame=requestAnimationFrame(step)
  }
  const observer=new ResizeObserver(resize)
  observer.observe(stage);resize();update()
  document.addEventListener('visibilitychange',update)
  return {update,destroy(){
    cancelAnimationFrame(frame);observer.disconnect()
    document.removeEventListener('visibilitychange',update)
    front.removeEventListener('webglcontextlost',lost);aquarium.free()
  }}
}
