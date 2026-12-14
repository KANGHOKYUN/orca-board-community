import {PerspectiveCamera,Vector3} from 'three'
import {frameSubject} from './formation.js'

const clamp=(x,l,h)=>Math.max(l,Math.min(x,h))
// Fraction of the original frame outside the viewport, in world units.
const margin=zoom=>Math.max(0,1-1/zoom)
export function cameraControls(stage,redraw) {
  const camera=new PerspectiveCamera(45,1,1,10000)
  const card=stage.closest('.reef'), output=card.querySelector('.habitat-zoom')
  const river=card.dataset.habitat==='amazon'
  const grove=card.dataset.habitat==='grove'
  const initialPitch=river?.058:0
  const view={yaw:0,pitch:initialPitch,zoom:1,pointer:null}
  const target=new Vector3(), offset=new Vector3(), v=new Vector3()
  const subject=new Vector3(), panOffset=new Vector3()
  const companion=new Vector3(), inverse=camera.quaternion.clone()
  let home=null, selected=null, manualZoom=null, previous=null, autoFit=true
  let w=0,h=0,distance=0
  const points=new Map(),events=new AbortController()
  const on=(el,event,handler,options)=>el.addEventListener(event,handler,{...options,signal:events.signal})

  function position(){
    const b=view.yaw
    // 강둑으로 초점이 내려가도 앞쪽 풀 너머에서 동물을 내려다본다.
    const a=river?Math.min(.8,view.pitch+Math.atan2(Math.max(0,-target.y),distance)):view.pitch
    offset.set(Math.sin(b)*Math.cos(a),Math.sin(a),Math.cos(b)*Math.cos(a))
    camera.position.copy(target).addScaledVector(offset,distance)
    camera.lookAt(target)
    camera.zoom=view.zoom
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    const yaw=String(Math.round(b*180/Math.PI)), pitch=String(Math.round(a*180/Math.PI))
    const percent=Math.round(view.zoom*100)+'%'
    if(stage.dataset.yaw!==yaw)stage.dataset.yaw=yaw
    if(stage.dataset.pitch!==pitch)stage.dataset.pitch=pitch
    if(output.textContent!==percent)output.textContent=percent
  }
  function resize(width,height) {
    if(w&&h){
      // The scene and its saved camera offsets both use stage-relative coordinates.
      v.set(width/w,height/h,Math.max(580,width*.91)/distance)
      target.multiply(v)
      panOffset.multiply(v)
      home?.target.multiply(v)
      previous?.pan.multiply(v)
    }
    w=width;h=height;distance=Math.max(580,w*.91)
    camera.aspect=w/h
    camera.fov=2*Math.atan(h/(2*distance))*180/Math.PI
    camera.far=distance*4
    position()
  }
  // An orbit fitted at yaw zero can still cross the upper/lower edges when
  // viewed at an angle. Ease just those outer arcs in the rotated frame. Use
  // the same 100% frame at all zooms so zooming never moves a swimmer.
  function frameSchool(fish){
    const blend=Math.min(1,Math.hypot(Math.sin(view.yaw/2)*2,view.pitch)*12)
    if(!blend)return
    inverse.copy(camera.quaternion).invert()
    for(const f of fish){
      v.set(f.x,f.y,f.z).applyQuaternion(inverse)
      const size=frameSubject(f,w,h,v)
      v.applyQuaternion(camera.quaternion)
      f.x+=(v.x-f.x)*blend
      f.y+=(v.y-f.y)*blend
      f.z+=(v.z-f.z)*blend
      f.size+=(size-f.size)*blend
    }
  }
  // Keep the original view through A → B selections. The subject, followers and
  // hit targets use this camera in the same frame, even if motion is paused.
  function track(f,dt,overviewZoom=1){
    const key=f?.key??null
    // An activity can temporarily replace a space the user already zoomed or
    // panned. Its camera adjustments belong to that space, even if keys match.
    const entering=f?.inspecting&&!previous
    if(entering)previous={key:selected,manualZoom,pan:panOffset.clone(),yaw:view.yaw,pitch:view.pitch}
    if(key!==selected||entering){
      if(f&&!home)home={target:target.clone(),yaw:view.yaw,pitch:view.pitch,zoom:view.zoom}
      selected=key
      manualZoom=null
      panOffset.set(0,0,0)
    }
    if(previous&&!f?.inspecting){
      if(f&&key===previous.key){
        manualZoom=previous.manualZoom
        panOffset.copy(previous.pan)
        view.yaw=previous.yaw
        view.pitch=previous.pitch
      }
      previous=null
    }
    if(!home){
      if(autoFit && view.zoom!==overviewZoom){
        const diff=overviewZoom-view.zoom
        view.zoom+=dt&&Math.abs(diff)>.001?diff*(1-Math.exp(-dt*3)):diff
        position()
      }
      return
    }
    const k=dt?1-Math.exp(-dt*7):1
    let goal=autoFit?overviewZoom:home.zoom
    if(f){
      subject.set(f.x,f.y+(f.centerHeight||0),f.z)
      // Leave room for the followers and the detail strip below the subject.
      let fit=Math.min(w*.64/f.size,(h-144)*.43/(f.size*f.heightRatio))
      if(f.marker && stage.dataset.renderer==='webgl2'){
        companion.subVectors(f.marker,subject).applyQuaternion(inverse.copy(camera.quaternion).invert())
        fit=Math.min(fit,w*.61/Math.max(1,Math.abs(companion.x)),(h-120)*.58/Math.max(1,Math.abs(companion.y)))
        subject.lerp(f.marker,.31)
      }
      subject.add(panOffset)
      goal=manualZoom?.zoom??clamp(fit,1,2.5)
      // Recompute this weight on every frame so moving subjects cannot pull
      // the overview away from the centre after the user zooms out.
      if(manualZoom)subject.multiplyScalar(Math.min(1,margin(goal)/manualZoom.full))
    }else{
      subject.copy(home.target)
      const angle=home.yaw-view.yaw
      view.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*k
      view.pitch+=(home.pitch-view.pitch)*k
    }
    view.zoom+=(goal-view.zoom)*k
    target.lerp(subject,k)
    if(!f&&target.distanceToSquared(subject)<.01&&Math.abs(view.zoom-goal)<.001&&
       Math.abs(Math.sin((view.yaw-home.yaw)/2))<.001&&Math.abs(view.pitch-home.pitch)<.001){
      target.copy(subject)
      Object.assign(view,{zoom:goal,yaw:home.yaw,pitch:home.pitch})
      home=null
    }
    position()
  }
  function rotate(dx,dy){
    if(selected===null)home=null
    view.yaw=(view.yaw-dx*4.1/w)%(2*Math.PI)
    view.pitch=clamp(view.pitch+dy*3.1/h,river?0:-1.1,river?.8:1.1)
    position();redraw()
  }
  function pan(x,y){
    v.set(x,y,0).applyQuaternion(camera.quaternion)
    if(selected!==null&&home){
      panOffset.add(v).clampLength(0,Math.min(w,h)*.32/view.zoom)
      return
    }
    home=null
    target.add(v)
    target.x=clamp(target.x,-w*.46,w*.46)
    target.y=clamp(target.y,river?-.24*(h-116):-h*.46,h*.46)
    target.z=clamp(target.z,-w*.31,w*.31)
  }
  function zoom(factor,x=w/2,y=h/2){
    const k=view.zoom
    view.zoom=clamp(k*factor,.65,2.5)
    if(selected!==null&&home){
      // Preserve close-up tracking above 2x and the original anchor of
      // smaller subjects, even when their automatic fit changes later.
      manualZoom={zoom:view.zoom,full:manualZoom?.full??margin(clamp(k,1.05,2))}
      if(view.zoom<=1){
        target.set(0,0,0)
        panOffset.set(0,0,0)
        if(previous?.key==null){
          home.target.set(0,0,0)
          home.zoom=Math.min(1,home.zoom)
        }
      }
    }else{
      autoFit=false
      if(view.zoom<k){
        const keep=view.zoom<=1?0:margin(view.zoom)/margin(k)
        target.multiplyScalar(keep)
        home?.target.multiplyScalar(keep)
        if(home)home.zoom=view.zoom
      }else if(!grove){
        const shift=margin(view.zoom)-margin(k)
        pan((x-w/2)*shift,(h/2-y)*shift)
      }else if(home)home.zoom=view.zoom
    }
    position();redraw()
  }
  function command(action){
    if(action==='reset'){
      home=null
      autoFit=true
      target.set(0,0,0)
      Object.assign(view,{zoom:1,yaw:0,pitch:initialPitch})
      position();redraw()
    }else if(action==='expand'){
      const full=card.classList.toggle('habitat-large')
      card.querySelector('.habitat-tools button:last-child').setAttribute('aria-pressed',String(full))
      stage.focus({preventScroll:true})
    }else zoom(action==='in'?1.22:1/1.22)
  }
  function point(e){
    const box=stage.getBoundingClientRect()
    return {x:e.clientX-box.left,y:e.clientY-box.top}
  }
  function pinch(){
    const [a,b]=points.values()
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  let drag=false
  on(stage,'pointerdown',e=>{
    if(e.button!==0)return
    const p=point(e)
    points.set(e.pointerId,{...p,start:p})
    drag=points.size>1
    e.target.setPointerCapture(e.pointerId)
  })
  on(stage,'pointermove',e=>{
    const pt=point(e)
    const prev=points.get(e.pointerId)
    view.pointer=pt
    if(!prev){redraw();return}
    const span=points.size===2?pinch():0
    if(!drag&&Math.hypot(pt.x-prev.start.x,pt.y-prev.start.y)>4)drag=true
    if(!drag)return
    stage.dataset.dragging='true'
    const dx=pt.x-prev.x,dy=pt.y-prev.y
    Object.assign(prev,pt)
    if(span>0){
      const [a,b]=points.values()
      zoom(pinch()/span,(a.x+b.x)/2,(a.y+b.y)/2)
    }else if(e.shiftKey){
      pan(-dx/view.zoom,dy/view.zoom);position();redraw()
    }else rotate(dx,dy)
  })
  function release(e){
    points.delete(e.pointerId)
    if(!points.size)stage.dataset.dragging='false'
    if(e.pointerType==='touch'){view.pointer=null;redraw()}
  }
  on(stage,'pointercancel',release)
  on(stage,'pointerup',release)
  on(stage,'lostpointercapture',release)
  on(stage,'pointerleave',()=>{view.pointer=null;redraw()})
  on(stage,'click',e=>{
    if(drag&&e.detail!==0){e.preventDefault();e.stopPropagation()}
  },{capture:true})
  on(stage,'wheel',e=>{
    const {x,y}=point(e)
    const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode?h:1)
    if(!e.ctrlKey&&((view.zoom===.65&&delta>0)||(view.zoom===2.5&&delta<0)))return
    e.preventDefault()
    zoom(Math.exp(-clamp(delta,-180,180)*.00165),x,y)
  },{passive:false})
  on(stage,'keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    const keys={ArrowLeft:[32,0],ArrowRight:[-32,0],ArrowUp:[0,20],ArrowDown:[0,-20]}
    if(keys[e.key])rotate(...keys[e.key])
    else if(['+','=','-','0'].includes(e.key))command(e.key==='0'?'reset':e.key==='-'?'out':'in')
    else return
    e.preventDefault()
  })
  on(stage.ownerDocument.defaultView,'keydown',e=>{
    if(e.key==='Escape'&&card.classList.contains('habitat-large')){
      command('expand');e.preventDefault()
    }
  })
  return {camera,view,resize,frameSchool,track,command,destroy(){events.abort();card.classList.remove('habitat-large')}}
}
