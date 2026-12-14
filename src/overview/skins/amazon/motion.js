const {PI,cos,sin,atan2,hypot,exp,sqrt,min,max}=Math
const turn=2*PI
const mix=(a,b,k)=>a+(b-a)*k
const clamp=(v,l=0,r=1)=>max(l,min(r,v))
const ease=u=>u*u*(3-2*u)
const smooth=(a,b,dt,k=4)=>a==null||dt===0?b:mix(a,b,1-exp(-k*dt))

export function forestFloor(h) {return -.33*h-10}

// Each bank has a walkable patch around x = ±.26w. Leave room for the river.
function ground(state,kind,w,h,dt,t,pin,aim){
  const frog=kind===17
  const {phase,age,heat}=state
  const size=min(w*(frog?.148:.224), (frog?63+42*sqrt(age):114+77*sqrt(age))*min(1.3,max(.6,w/880),h/370))
  const center=(frog?.26:-.26)*w
  const nearby=aim&&hypot(aim.x-center,aim.y-forestFloor(h))<w*.18
  const pace=pin?.04:1+.67*heat+(nearby?.22:0)
  state.pace=smooth(state.pace,pace,dt,6)
  state.elapsed=(state.elapsed??(frog?1.3:0))+dt*state.pace
  const clock=state.elapsed
  let x,z,yaw,stride,beat,jump=0,jumpPhase=0
  if(frog){
    // A short jump, a held landing and a pivot in the direction of the next jump.
    const cycle=3.85, step=Math.floor(clock/cycle)
    const direction=step%2?1:-1
    const local=clock%cycle
    jumpPhase=local<1.13 ? local/1.13 : 0
    const u=clamp((local/1.13-.2)/.58)
    jump=4*u*(1-u)
    const face=ease(clamp((local-cycle+1.1)/.87))
    const start=direction<0?-PI+.35:-.27
    const end=direction<0?-.27:-PI+.35
    yaw=mix(start,end,face)+.055*sin(t*1.4)
    x=center+direction*(2*ease(u)-1)*min(.086*w,.97*size)
    z=w*(.053+.022*jump)
    stride=0;beat=t*1.5+phase
  }else{
    // Slow to examine the bank, then stride round the end of the log. Feet
    // move with distance travelled so pauses stop the gait without a reset.
    const speed=.51+.49*cos(1.56*clock+.32)
    const gait=ease(clamp((speed-.07)/.72))
    const before=state.path??-.71
    const arc=before+(.012+gait*.83)*dt*state.pace
    state.path=arc
    const rx=min(w*.089,size*.59),rz=min(w*.046,h*.092)
    x=center+rx*sin(arc)
    z=.061*w+rz*cos(arc)
    yaw=atan2(rz*sin(arc),rx*cos(arc))+.048*cos(3*clock)
    stride=gait
    state.feet=(state.feet||0)+turn*hypot(rx*(sin(arc)-sin(before)),rz*(cos(arc)-cos(before)))/(.25*size)
    beat=state.feet
  }
  return {x,y:forestFloor(h)+jump*min(h*.235,size*1.16),z,roll:0,yaw,pitch:0,beat,size,stride,jump,jumpPhase,
    centerHeight:size*(frog?.26:.097),heightRatio:frog?.33:.175,widthRatio:frog?.46:.49}
}

// Coordinates are in the same camera space as the two riverbanks. Wingbeats,
// changes in altitude and the bank into a turn are coupled to the flight.
const paths=[
  [-.23,.203,.163,1,.019],[.24,.263,.123,-1,-.031],
  null,null,[-.31,-.027,.1,1,.031],[.228,.001,.116,-1,.044],
  [.355,.064,.074,-1,-.08],[.014,.35,.072,1,-.1],
  [.007,.004,.089,-1,-.046],[-.394,.332,.047,1,-.08]
]
function flight(state,kind,i,count,w,h,dt,t,pin,aim){
  const parrot=kind===11,toucan=kind===12,bee=kind===13,butterfly=kind>=14
  const {phase,age,heat}=state
  const scale=clamp(min(w/860,h/415),.49,1.33)
  const size=min(w*(parrot?.39:toucan?.305:.185),scale*(
    parrot?134+78*sqrt(age):toucan?101+62*sqrt(age):bee?60+37*sqrt(age):48+45*sqrt(age)))
  const [cx,cy,rx,dir,layer]=count===1?[0,.12,.28,1,0]:
    (paths[i]||[(i%5-2)*.185,.28-.125*Math.floor(i/5),.082,i%2?1:-1,-.08])
  state.speed=smooth(state.speed,pin?.065:1+.91*heat,dt,5)
  const rate=bee?.61:butterfly?.4:parrot?.28:.327
  const u=state.arc=(state.arc??0)+dt*rate*state.speed
  const radius=min(w*rx,max(w*.028,w*(.479-Math.abs(cx))-size*.32))
  const depth=min(h*(bee?.127:butterfly?.111:.245),radius*.85)
  const sway=bee?.057:butterfly?.042:.045
  const glide=clamp(.45+.56*cos(u*5.37+phase)+.23*sin(8.68*u+.6))
  const effort=bee||butterfly?1:mix(.08,1,ease(glide))
  const flaps=bee?25.2:butterfly?6.3+2.3*sin(5*u+phase):toucan?10.6:8.4
  state.beat=(state.beat??phase)+dt*flaps*(.37+.63*effort)*(1+.29*heat)
  function pos(a){
    const dart=bee?.016*sin(a*9+phase):0
    return [
      (cx+dart)*w+radius*dir*sin(a),
      (cy+sway*sin(a*2.09+phase)+.027*cos(a*3.57+phase*.41))*h,
      layer*w+dir*depth*(cos(a)-.23)+.11*depth*sin(a*3.63+phase)]
  }
  const [x,y,z]=pos(u),[nx,ny,nz]=pos(u+.032)
  // The bird banks into the turn, not in the direction in which its sprite was facing.
  const yaw=atan2(z-nz,nx-x)
  const climb=atan2(ny-y,hypot(nx-x,nz-z))
  const roll=(butterfly?.88:bee?.39:.22)+(.32*sin(u+.25))+.13*cos(u*2.7+phase)
  const pitch=clamp(climb,-.48,.48)*cos(yaw)*.66+(bee?.27:.07)*cos(yaw)
  const bob=sin(state.beat-.8)*effort*(bee?.58:butterfly?2.2:1.7)*scale
  const dx=aim?aim.x-x:0,dy=aim?aim.y-y:0
  const near=aim&&!pin?exp(-((dx*dx+dy*dy)/(size*size*1.25))):0
  const pull=near*(butterfly?.5:bee?.35:.11)
  state.focusX=dt?smooth(state.focusX??0,dx*pull,dt,3):state.focusX??0
  state.focusY=dt?smooth(state.focusY??0,dy*pull,dt,3):state.focusY??0
  return {
    x:x+state.focusX,y:y+bob+state.focusY,z,size,roll,yaw,pitch,effort,beat:state.beat,
    widthRatio:butterfly?.4:0,heightRatio:butterfly?.42:bee?.29:.34,
  }
}

export function locomotion(state,kind,i,count,w,h,dt,t,pin,aim,age,energy,waiting){
  state.age=smooth(state.age,age,dt)
  state.heat=smooth(state.heat,energy,dt)
  const pose=kind===16||kind===17
    ?ground(state,kind,w,h,dt,t,pin,aim)
    :flight(state,kind,i,count,w,h,dt,t,pin,aim)
  return {...pose,phase:state.phase,age:state.age,heat:state.heat,rest:waiting?1:0}
}
