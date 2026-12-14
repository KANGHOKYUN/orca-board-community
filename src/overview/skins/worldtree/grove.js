import {Scene, Vector3, WebGLRenderer} from 'three'
import {cameraControls} from '../habitat/camera.js'
import {makeArbor} from './arbor.js'
import {moonLake} from './grove-lake.js'

// Sample the last visible value before changing direction on a timeline seek.
function branches(){
  const stems=new Map()
  return (items,time,reduced,pinned)=>{
    for(const key of stems.keys())if(!items.some(item=>item.key===key))stems.delete(key)
    return items.map((item,i)=>{
      const {key,growth}=item
      let row=stems.get(key)
      if(!row){
        row={key,growth:0,from:0,to:growth,start:time+i*.032,span:1.26}
        stems.set(key,row)
      }else if(row.to!==growth){
        row.start=time
        row.from=row.growth
        row.to=growth
        row.span=.32+Math.abs(row.to-row.from)*.53
      }
      if(reduced)row.from=growth
      const t=Math.min(1,Math.max(0,(time-row.start)/row.span))
      row.growth=row.from+(growth-row.from)*t*t*(3-2*t)
      row.hot=item.hot
      row.selected=item.i===pinned
      row.active=item.active
      row.background=item.background
      row.phase=item.phase
      return row
    })
  }
}

function placeNumbers(rows,buttons,tips,tree,camera,w,h,tools){
  const pins=[],point=new Vector3()
  tips.forEach((tip,i)=>{
    const item=rows[i],button=buttons.get(item.key)
    if(!button)return
    point.copy(tip).applyMatrix4(tree.matrixWorld).project(camera)
    const x=w*(1+point.x)/2,y=h*(1-point.y)/2
    // Let the branch leave the trunk before bringing in the numbered fruit.
    const emerged=item.to>0&&item.growth>=Math.min(.07,item.to)
    const show=emerged&&Math.abs(point.z)<1&&x>0&&x<w&&y>0&&y<h
    button.style.visibility=show?'visible':'hidden'
    if(show)pins.push({x,y,button})
  })
  // Keep the fruit attached to its tip unless targets overlap in projection.
  for(let pass=0;pass<10;pass++){
    let settled=true
    for(let i=0;i<pins.length;i++){
      const p=pins[i]
      for(let j=0;j<i;j++){
        const q=pins[j]
        const dx=p.x-q.x||.001,dy=p.y-q.y,d=Math.hypot(dx,dy)
        if(d>=31)continue
        settled=false
        const shift=(31.2-d)/(2*d)
        p.x+=dx*shift;p.y+=dy*shift
        q.x-=dx*shift;q.y-=dy*shift
      }
    }
    for(const p of pins){
      p.x=Math.min(w-16,Math.max(16,p.x))
      p.y=Math.min(h-tools.caption,Math.max(p.x>tools.left?tools.bottom:16,p.y))
    }
    if(settled)break
  }
  for(const {x,y,button} of pins){
    button.style.transform=`translate3d(${x-13}px,${y-13}px,0)`
  }
}

export function mountGrove(stage,back,front,model,unavailable){
  const ctx=back.getContext('2d',{alpha:false})
  const context=front.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if(!ctx||!context){unavailable();return}
  let renderer
  try{
    renderer=new WebGLRenderer({canvas:front,context,alpha:true,antialias:true})
  }catch{
    unavailable()
    return
  }
  renderer.setClearColor(0,0)
  stage.dataset.renderer='webgl2'
  const rig=cameraControls(stage,invalidate)
  const scene=new Scene(),lake=moonLake(ctx),sample=branches(),root=new Vector3()
  const controls=stage.closest('.reef').querySelector('.habitat-tools')
  let tree,count=-1,w=0,h=0,tools,scale
  let frame=0,last=0,time=0,visible=true,closed=false
  function resize(){
    w=stage.clientWidth;h=stage.clientHeight
    if(!w||!h)return
    const dpr=Math.min(2,Math.max(1.25,devicePixelRatio||1))
    scale=Math.min(w*.34,h*.425)
    rig.camera.near=Math.max(1,w*.025)
    rig.resize(w,h)
    tools={left:controls.offsetLeft-16,bottom:controls.offsetTop+controls.offsetHeight+16,caption:w<650?78:54}
    renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false)
    lake.resize(w,h,dpr,scale)
    invalidate()
  }
  function paint(dt){
    const {items,pinned,reduced,buttons}=model.current
    if(items.length!==count){
      if(tree){scene.remove(tree.object);tree.dispose()}
      count=items.length
      tree=makeArbor(count)
      scene.add(tree.object)
    }
    tree.object.scale.setScalar(scale)
    const rows=sample(items,time,reduced,pinned)
    const tips=tree.update(rows,time)
    const index=rows.findIndex(row=>row.selected&&row.to>0),tip=tips[index]
    rig.track(tip?{
      key:rows[index].key,x:tip.x*scale,y:(tip.y-.065)*scale,z:tip.z*scale,
      size:scale*.79,heightRatio:.56,inspecting:items[index].inspecting,
    }:null,dt)
    // Project the root knot and its local scale with the same camera as the
    // leaves and fruit. Otherwise a zoom or a tilt detaches the water from it.
    const {camera}=rig
    root.set(0,-.779*scale,0).applyMatrix4(camera.matrixWorldInverse)
    if(root.z < -camera.near){
      const radius=scale*h*camera.projectionMatrix.elements[5]/(-2*root.z)
      root.applyMatrix4(camera.projectionMatrix)
      lake.draw(time,rig.view,w*(1+root.x)/2,h*(1-root.y)/2,radius)
    }else lake.draw(time,rig.view)
    renderer.render(scene,camera)
    placeNumbers(rows,buttons,tips,tree.object,camera,w,h,tools)
  }
  function tick(ms){
    frame=0
    if(closed||!visible||document.hidden||!w||!h)return
    const still=model.current.reduced
    if(still||!last||ms-last>=20){
      const dt=still||!last?0:Math.min(.12,(ms-last)/1000)
      time+=dt
      last=still?0:ms
      paint(dt)
    }
    if(!still)invalidate()
  }
  function invalidate(){
    if(closed||!visible||document.hidden){
      cancelAnimationFrame(frame);frame=0;last=0
    }else if(!frame)frame=requestAnimationFrame(tick)
  }
  function lost(e){
    e.preventDefault()
    destroy()
    unavailable()
  }
  function destroy(){
    if(closed)return
    closed=true
    invalidate()
    box.disconnect()
    observing.disconnect()
    front.removeEventListener('webglcontextlost',lost)
    document.removeEventListener('visibilitychange',invalidate)
    rig.destroy()
    tree?.dispose()
    renderer.dispose()
    lake.dispose()
  }
  const box=new ResizeObserver(resize)
  const observing=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;invalidate()})
  box.observe(stage)
  observing.observe(stage)
  document.addEventListener('visibilitychange',invalidate)
  front.addEventListener('webglcontextlost',lost)
  resize()
  return {update:invalidate,command:rig.command,destroy}
}
