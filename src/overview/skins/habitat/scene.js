import { Scene, Vector3, WebGLRenderer } from 'three'
import { pins } from '../coral/swim'
import { simpleLayer } from './flat'
import { species } from '../coral/patterns'
import { cameraControls } from './camera'
import { formation, separateSubjects } from './formation'

// The camera projects every label and hit target from the same position as its subject.
// Each habitat uses a single clock, including its background and followers.
export function mountHabitat(stage, back, front, soft, model, habitat){
  const scene=new Scene()
  const bg=habitat.backdrop(back)
  const subjects=new Map()
  const point=new Vector3()
  const focus=new Vector3()
  const workerPoint=new Vector3()
  const workerHalo=stage.querySelector('.habitat-worker')
  const tools=stage.parentElement.querySelector('.habitat-tools')
  let avoid=null
  let renderer=null,school=null,flat=null,landscape=null
  let w=0,h=0,dpr=1,frame=0,last=0,time=0,visible=true,closed=false
  const rig=cameraControls(stage,invalidate)
  const {view,camera}=rig
  function release(){
    for(const e of subjects.values())if(e.body){scene.remove(e.body.object);e.body.dispose();e.body=null}
    school?.dispose();school=null;landscape?.dispose();landscape=null
    renderer?.dispose();renderer=null
  }
  function simplified(){
    release()
    soft.hidden=false;front.hidden=true
    flat=simpleLayer(soft,habitat.id==='amazon')
    if(w)flat.resize(w,h,dpr)
    stage.dataset.renderer='canvas'
  }
  const context=front.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'})
  if(context){
    renderer=new WebGLRenderer({canvas:front,context,alpha:true,antialias:true})
    renderer.setClearColor(0,0)
    school=habitat.followers(scene)
    landscape=habitat.landscape?.(scene)
    stage.dataset.renderer='webgl2'
  }else simplified()
  function lost(e){e.preventDefault();simplified();invalidate()}
  front.addEventListener('webglcontextlost',lost)
  function resize(){
    const W=stage.clientWidth,H=stage.clientHeight
    if(!W||!H||w===W&&h===H)return
    w=W;h=H;dpr=Math.min(1.8,devicePixelRatio||1)
    rig.resize(w,h)
    // Do not put a label or the hover detail under the camera controls.
    avoid={x:tools.offsetLeft-14, y:tools.offsetTop+tools.offsetHeight+15}
    bg.resize(w,h,dpr);flat?.resize(w,h,dpr)
    renderer?.setSize(Math.round(w*dpr),Math.round(h*dpr),false)
    landscape?.resize?.(w,h)
    invalidate()
  }
  function paint(dt){
    const {items,hover,buttons}=model.current
    const pool=h-116
    time+=dt
    for(const [key,entry] of subjects){
      if(!items.some(n=>n.h.key===key)){
        if(entry.body){scene.remove(entry.body.object);entry.body.dispose()}
        subjects.delete(key)
      }
    }
    // Project the light onto the central plane of the habitat for nearby creatures.
    const cursor=view.pointer
    let target=null
    if(cursor&&stage.dataset.dragging!=='true'){
      focus.set(cursor.x*2/w-1,1-cursor.y*2/h,0).unproject(camera).sub(camera.position)
      if(Math.abs(focus.z)>.45*focus.length()){
        target=focus.multiplyScalar(-camera.position.z/focus.z).add(camera.position)
      }
    }
    const swimmers=[],markers=[]
    const focused=items.some(n=>n.selected)
    const distant=items.filter(n=>n.background).length
    let followers=0,working=0,nearLane=0,farLane=0
    items.forEach((node,i)=>{
      const key=node.h.key
      if(!subjects.has(key)){
        const body=renderer?habitat.animal(node.kind):null
        if(body)scene.add(body.object)
        subjects.set(key,{body,state:{key,phase:(i+1)*2.53}})
      }
      const {state}=subjects.get(key)
      const hot=node.i===hover||node.selected
      const pin=node.i===hover&&buttons.get(key)?.matches(':hover')&&stage.dataset.dragging!=='true'
      // History has its own lanes, so it cannot shrink or displace active subjects.
      const lane=node.background?farLane++:nearLane++
      const count=node.background?distant:items.length-distant
      const f=habitat.move(state,node,lane,count,w,pool,dt,time,pin,target)
      f.heightRatio??=node.kind===0?.4:.26
      f.background=node.background&&!node.selected
      f.drift??=state.drift??={x:0,y:0}
      formation(f,state,w,h,dt,pin)
      Object.assign(f,{key,hot,selected:node.selected,kind:node.kind,tint:species[node.kind].base,workers:node.workers,activeWorkers:node.activeWorkers})
      f.dim=(focused||f.background)&&!hot
      if(f.background&&!hot)f.rest=Math.max(f.rest,.78)
      f.inspecting=node.inspecting
      f.light=hot?1:f.dim?-1:0
      f.spot=node.spot
      f.marker=node.spot>=0?workerPoint:null
      swimmers.push(f)
      followers+=node.workers;working+=node.activeWorkers
    })
    if(habitat.arrange)habitat.arrange(swimmers,w,h,dt,view)
    else if(distant||items.length>10){
      // Moving the animals on the riverbank would lift their feet off the ground.
      separateSubjects(swimmers.filter(f=>f.centerHeight==null),w,h,dt)
    }
    if(habitat.id==='deep')rig.frameSchool(swimmers)
    for(const f of swimmers){
      const {body}=subjects.get(f.key)
      if(body){
        body.update(f,time)
        body.object.position.set(f.x,f.y,f.z)
        body.object.scale.setScalar(f.size)
        body.object.rotation.set(f.roll,f.yaw,f.pitch,'ZYX')
      }
    }
    // Each renderer reports the exact position of the selected instance.
    // Frame it alongside the leader before projecting both into screen space.
    school?.update(swimmers,time,dt)
    rig.track(swimmers.find(f=>f.selected),dt,habitat.overviewZoom?.(items.length,followers))
    for(const f of swimmers){
      const el=buttons.get(f.key)
      point.set(f.x,f.y+(f.centerHeight||0),f.z).applyMatrix4(camera.matrixWorldInverse)
      const depth=-point.z
      point.applyMatrix4(camera.projectionMatrix)
      const x=(1+point.x)*w*.5,y=(1-point.y)*h*.5
      const size=f.size*camera.projectionMatrix.elements[5]*h*.5/depth
      const onScreen=point.z<1&&point.z>-1&&x>0&&x<w&&y>0&&y<h-48
      if(el)el.style.visibility=onScreen?'visible':'hidden'
      if(onScreen)markers.push({...f,x,y,z:900-depth,el,size,yaw:f.yaw-view.yaw,
        heightRadius:size*f.heightRatio,widthRadius:f.widthRatio?size*f.widthRatio:undefined})
    }
    if(stage.dataset.followers!==String(followers))stage.dataset.followers=String(followers)
    if(stage.dataset.working!==String(working))stage.dataset.working=String(working)
    bg.draw(time,view)
    if(renderer){
      landscape?.update?.(time,view,swimmers)
      renderer.render(scene,camera)
    }else flat.draw(markers,time)
    const marked=(renderer?swimmers:markers).find(f=>f.marker)
    if(workerHalo){
      workerHalo.hidden=!marked
      if(marked){
        if(renderer){
          point.copy(workerPoint).project(camera)
          workerPoint.set((1+point.x)*w*.5,(1-point.y)*h*.5,0)
        }
        workerHalo.style.transform='translate3d('+workerPoint.x+'px,'+workerPoint.y+'px,0)'
      }
    }
    pins(markers,w,h-56,avoid)
  }
  function tick(ms){
    frame=0
    if(closed||document.hidden||!visible||!w)return
    const still=model.current.reduced
    if(still||ms-last>=20){
      paint(still||!last?0:Math.min(.085,(ms-last)/1000))
      last=still?0:ms
    }
    if(!still)invalidate()
  }
  function invalidate(){
    if(!visible||document.hidden||closed){cancelAnimationFrame(frame);frame=0;last=0;return}
    if(!frame)frame=requestAnimationFrame(tick)
  }
  const box=new ResizeObserver(resize)
  const observing=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;invalidate()})
  box.observe(stage);observing.observe(stage)
  document.addEventListener('visibilitychange',invalidate)
  resize()
  return {update:invalidate,command:rig.command,destroy(){
    closed=true;invalidate();rig.destroy();observing.disconnect();box.disconnect()
    document.removeEventListener('visibilitychange',invalidate)
    front.removeEventListener('webglcontextlost',lost)
    release();bg.dispose();flat?.free()
  }}
}
