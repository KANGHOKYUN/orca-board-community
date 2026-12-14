import * as T from 'three'
import { brain, anchor, nerves } from './tissue'
import { transition } from '../organic'

export function mount(frame, count) {
  let seed=12087
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const canvas=frame.querySelector('canvas')
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
  const renderer=context && new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
  const scene=new T.Scene(), group=new T.Group()
  scene.add(group)
  const camera=new T.OrthographicCamera(-1,1,1,-1,1,900)
  camera.position.set(0,-13,460)
  const uniforms={t:{value:1.8},focus:{value:-2},scale:{value:1}}
  const anchors=Array.from({length:count},(_,i)=>anchor(i,count))
  if(renderer) brain(group,uniforms,rng)
  const bundles=renderer && nerves(group,anchors,uniforms,rng)
  const dots=frame.querySelectorAll('.nm8-core'),lines=frame.querySelectorAll('path.nm8-wire')
  const labels=frame.querySelectorAll('[data-space-index]')
  let time=1.8,last=0,request=0,visible=true,reduced=false,active='',focus=-1
  let width,height,zoom,edges=[],pointer=null,yaw=0,pitch=0,x=0,y=0
  const projected=new T.Vector3()
  const weights=anchors.map(()=>0)
  const rotations=anchors.map(()=>new T.Quaternion())
  const turn=new T.Quaternion()
  let pinned=-1,dragged=false,bloom=''
  const host=canvas.parentElement

  function orient(){
    const drift=reduced?0:Math.sin(time*.27)*.145
    group.rotation.set(.13+pitch+(reduced?0:.055*Math.sin(time*.37)),yaw+drift,-.025,'YXZ')
  }
  function draw(dt=0) {
    if(!width || !height) return
    orient()
    // Rotate the chosen hemisphere towards us before moving the camera. A straight
    // pan to an outer synapse would crop most of the opposite hemisphere.
    const move=transition(dt,reduced)
    for(let i=0;i<anchors.length;i++){
      const weight=move(weights[i],Number(pinned===i))
      weights[i]=weight
      if(weight)group.quaternion.multiply(turn.identity().slerp(rotations[i],weight))
    }
    group.updateMatrixWorld()
    camera.position.set(0,-13,460)
    let amount=0
    for(let i=0;i<anchors.length;i++){
      if(!weights[i])continue
      projected.copy(anchors[i]).applyMatrix4(group.matrixWorld)
      camera.position.x+=projected.x*weights[i]
      camera.position.y+=(projected.y+13)*weights[i]
      amount+=weights[i]
    }
    camera.zoom=1+amount*.13
    const halfWidth=Math.max(1,width*(width<590 ? .5 : .3)-24)
    const halfHeight=Math.max(1,height/2-24)
    for(const anchor of anchors){
      projected.copy(anchor).applyMatrix4(group.matrixWorld).sub(camera.position)
      camera.zoom=Math.min(camera.zoom,halfWidth/(zoom*Math.abs(projected.x)),halfHeight/(zoom*Math.abs(projected.y)))
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    uniforms.scale.value=zoom*camera.zoom*(renderer?.getPixelRatio() ?? 1)
    uniforms.t.value=time
    bundles?.advance(time)
    renderer?.render(scene,camera)
    for(let i=0;i<anchors.length;i++){
      const pos=projected.copy(anchors[i]).applyMatrix4(group.matrixWorld).project(camera)
      const cx=width*(1+pos.x)/2,cy=height*(1-pos.y)/2
      dots[i].style.opacity=String(1-.66*(amount-weights[i]))
      dots[i].style.transform='translate('+cx+'px,'+cy+'px) scale('+(1+2.2*weights[i])+')'
      const {a,b}=edges[i]
      const elbow=a+(cx-a)*.4
      lines[i].setAttribute('d',`M${a} ${b}H${elbow}L${cx} ${cy}`)
    }
  }
  function wake(){
    if(!request && visible && !document.hidden && !reduced) request=requestAnimationFrame(step)
  }
  function step(now){
    request=0
    if(!visible || document.hidden || reduced)return
    const elapsed=now-last
    if(elapsed>=(pointer || active.includes('1') ? 24 : 40)){
      last=now
      const dt=Math.min(.08,elapsed*.001)
      time+=dt
      draw(dt)
    }
    wake()
  }
  function layout(){
    const rect=host.getBoundingClientRect()
    width=rect.width
    height=rect.height
    if(!width || !height) return
    const mobile=frame.clientWidth<590
    zoom=Math.min(height/391,width/(mobile?444:698))
    const pixelRatio=Math.max(1.35,Math.min(2,devicePixelRatio))
    if(renderer && (renderer.getPixelRatio()!==pixelRatio || canvas.width!==Math.floor(width*pixelRatio) || canvas.height!==Math.floor(height*pixelRatio))) {
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(width,height,false)
    }
    camera.left=-width/(2*zoom)
    camera.right=-camera.left
    camera.top=height/(2*zoom)
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    edges=Array.from(labels,(el,i)=>{
      const r=el.getBoundingClientRect()
      return {a:(i%2?r.left:r.right)-rect.left,b:r.top-rect.top+r.height/2}
    })
    draw()
  }
  function down(e){
    if(e.button!==0)return
    dragged=false
    pointer=e.pointerId
    x=e.clientX;y=e.clientY
    canvas.setPointerCapture(e.pointerId)
  }
  function move(e){
    if(pointer!==e.pointerId)return
    if(!dragged && Math.hypot(e.clientX-x,e.clientY-y)<=4)return
    dragged=true
    yaw=T.MathUtils.clamp(yaw+(e.clientX-x)*.009,-1.3,1.3)
    pitch=T.MathUtils.clamp(pitch+(e.clientY-y)*.008,-.54,.54)
    x=e.clientX;y=e.clientY
    draw()
  }
  function up(){pointer=null}
  function click(e){if(dragged)e.stopPropagation()}
  function reset(){yaw=pitch=0;draw()}
  function visibility(){
    if(!visible || document.hidden) {
      cancelAnimationFrame(request)
      request=0
    } else wake()
  }
  const resize=new ResizeObserver(layout)
  resize.observe(host)
  labels.forEach(label=>resize.observe(label))
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;visibility()})
  viewport.observe(frame)
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointermove',move)
  canvas.addEventListener('lostpointercapture',up)
  canvas.addEventListener('click',click)
  canvas.addEventListener('dblclick',reset)
  document.addEventListener('visibilitychange',visibility)
  layout()
  return {
    reset,
    update(runs,hover,still,selected,buds){
      const next=runs.join('')
      const grown=buds.join(',')
      if(active===next && bloom===grown && hover===focus && reduced===still && selected===pinned)return
      if(active!==next || bloom!==grown)bundles?.setRun(runs,buds)
      bloom=grown
      active=next
      focus=hover
      reduced=still
      if(selected!==pinned && anchors[selected]){
        orient()
        const front=projected.set(0,0,1).applyQuaternion(turn.copy(group.quaternion).invert())
        rotations[selected].setFromUnitVectors(anchors[selected].clone().normalize(),front)
      }
      pinned=selected
      uniforms.focus.value=pinned>=0?pinned:focus<0?-2:focus
      if(reduced){cancelAnimationFrame(request);request=0}
      draw()
      wake()
    },
    dispose(){
      cancelAnimationFrame(request)
      viewport.disconnect()
      resize.disconnect()
      canvas.removeEventListener('pointerdown',down)
      canvas.removeEventListener('pointermove',move)
      canvas.removeEventListener('lostpointercapture',up)
      canvas.removeEventListener('click',click)
      canvas.removeEventListener('dblclick',reset)
      document.removeEventListener('visibilitychange',visibility)
      const materials=new Set()
      group.children.forEach(mesh=>{mesh.geometry.dispose();materials.add(mesh.material)})
      materials.forEach(m=>m.dispose())
      renderer?.dispose()
      renderer?.forceContextLoss()
    }
  }
}
