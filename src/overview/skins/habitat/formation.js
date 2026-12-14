// Slow the outer arc before it reaches the edge, without stopping the turn.
function soften(x,limit){
  if(limit<=0)return 0
  const span=limit*.22, start=limit-span
  if(Math.abs(x)<=start)return x
  return Math.sign(x)*(start+span*Math.tanh((Math.abs(x)-start)/span))
}

// Retain each species' local motion while the group circles a common vertical
// axis. The two walking species stay attached to their respective riverbanks.
export function formation(f,state,w,h,dt,pin){
  const distance=Number(!!f.background)
  const retreat=state.retreat=dt&&state.retreat!=null
    ?state.retreat+(distance-state.retreat)*(1-Math.exp(-6*dt))
    :distance
  const goal=((f.rest?.6:.8+.27*f.age)+.04*f.heat)*(1-.34*retreat)
  const growth=state.growth=dt&&state.growth!=null
    ?state.growth+(goal-state.growth)*(1-Math.exp(-5*dt))
    :goal
  f.size*=growth
  if(f.centerHeight!=null){
    f.centerHeight*=growth
    return
  }
  const arc=state.orbit=(state.orbit??0)+(pin?0:dt*(.058+.012*Math.cos(f.phase)+.018*f.heat))
  const cos=Math.cos(arc),sin=Math.sin(arc),depth=.65
  const x=(f.x*cos+f.z/depth*sin)*(1+.17*retreat)
  f.z=f.z*cos-f.x*depth*sin
  // Keep the rear shoal farther from the camera as it circles the axis.
  f.z-=retreat*(.72*f.z+.15*Math.max(580,w*.91))
  f.x=x
  f.y*=1+.17*retreat
  f.yaw+=arc
  f.size=frameSubject(f,w,h)
}

// World units for both the initial orbit and the rotated camera frame.
// Reserve screen space for the toolbar and detail strip near the camera.
export function frameSubject(f,w,h,point=f){
  const distance=Math.max(580,w*.91)
  if(point!==f)point.z=soften(point.z,distance*.85)
  const scale=1-point.z/distance
  const middle=10*scale
  const height=(h-128)*.5*scale
  const size=Math.min(f.size,w*.65*scale,height*.88/f.heightRatio)
  point.x=soften(point.x,w*.482*scale-size*(f.widthRatio||.51))
  point.y=middle+soften(point.y-middle,height-size*f.heightRatio)
  return size
}

// Resolve overlap in projected space without changing depth or the camera.
// A distant subject yields to an active one. The pointed subject stays still.
export function separateSubjects(fish,w,h,dt,swimming=false){
  const {cos,max,min}=Math
  const distance=max(580,w*.91),carry=dt?Math.exp(-dt*2.7):0
  const bounds=fish.map(f=>{
    const drift=f.drift
    const depth=1-f.z/distance
    const length=f.size/depth
    const rx=max(15,length*(f.widthRatio||.23+.27*Math.abs(cos(f.yaw))))
    const ry=max(14,length*f.heightRatio)
    const x=f.x/depth,y=f.y/depth
    const cruising=swimming&&dt>0&&drift.lastX!=null
    const vx=cruising?(x-drift.lastX)/dt:0,vy=cruising?(y-drift.lastY)/dt:0
    if(swimming){
      drift.lastX=x;drift.lastY=y
      drift.caution=0
    }
    const hold=cruising&&f.hot&&!f.selected?1:carry
    return {f,depth,rx,ry,x,y,vx,vy,cruising,u:x+drift.x*hold,v:y+drift.y*hold,
      limitX:max(0,w*.49-rx),limitY:max(0,(h-124)*.5-ry)}
  })
  for(let pass=0;pass<6;pass++){
    for(let i=1;i<bounds.length;i++){
      const a=bounds[i]
      for(let j=0;j<i;j++){
        const b=bounds[j]
        const dx=a.u-b.u||.01,dy=a.v-b.v||.01
        const focus=max(a.f.focus??0,b.f.focus??0)
        const gap=(swimming?9:15)+focus*22
        let width=a.rx+b.rx+gap,height=a.ry+b.ry+gap
        if(swimming){
          // Different depths can cross in projection. Leave a small clear
          // centre for picking, even for subjects far apart on the z axis.
          const layer=min(1,max(0,(Math.abs(a.depth-b.depth)-.08)/.16))*(1-focus)
          width+=(max(50,width*.54)-width)*layer
          height+=(max(48,height*.54)-height)*layer
          if(Math.abs(dx)>width+20||Math.abs(dy)>height+20)continue
          // Only approaching neighbours need braking room. Use the velocity
          // of their own paths, never last frame's collision correction.
          const closing=-((a.vx-b.vx)*dx+(a.vy-b.vy)*dy)/max(1,Math.hypot(dx,dy))
          const margin=min(20,max(0,closing)*.38)*(1-layer)
          width+=margin;height+=margin
          if(margin>0&&dx*dx/(width*width)+dy*dy/(height*height)<1){
            for(const p of [a,b])if(!p.f.hot)p.f.drift.caution=max(p.f.drift.caution,margin/20)
          }
        }
        const r=Math.hypot(dx/width,dy/height)
        if(r>=1)continue
        const push=1/r-1
        const share=a.f.hot!==b.f.hot?Number(!!b.f.hot):
          a.f.background!==b.f.background?Number(!!a.f.background):.5
        a.u+=dx*push*share;a.v+=dy*push*share
        b.u-=dx*push*(1-share);b.v-=dy*push*(1-share)
      }
    }
    for(const p of bounds){
      p.u=max(-p.limitX,min(p.limitX,p.u))
      p.v=max(8-p.limitY,min(8+p.limitY,p.v))
    }
  }
  for(const {f,depth,x,y,u,v,cruising,limitX,limitY} of bounds){
    const d=f.drift
    // Never teleport across a neighbour when the preferred escape side flips.
    const dx=u-x-d.x,dy=v-y-d.y
    const step=cruising?min(1,dt*169/max(.01,Math.hypot(dx,dy))):1
    d.x=max(-limitX-x,min(limitX-x,d.x+dx*step))
    d.y=max(8-limitY-y,min(8+limitY-y,d.y+dy*step))
    f.x=(x+d.x)*depth;f.y=(y+d.y)*depth
  }
}
