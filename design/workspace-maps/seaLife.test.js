import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {deepSea,spaceSwimmers} from '../../src/overview/skins/coral/deep.js'
import {marine,species} from '../../src/overview/skins/coral/patterns.js'
import {roster} from '../../src/overview/skins/coral/directory.jsx'
import {formation} from '../../src/overview/skins/habitat/formation.js'
import {simpleLayer} from '../../src/overview/skins/habitat/flat.js'

const node=kind=>({kind,selected:false,mass:4,activeWorkers:1,a:{run:1}})
const pose=(state,row,dt=0)=>deepSea.move(state,row,0,1,850,424,dt,0,false)

test('한 자리에서 공간을 바꿔도 바다 21종을 먼저 배정하고 기존 종을 유지한다',()=>{
  const map=new Map(), spaces=Array.from({length:21},(_,key)=>({key,runs:1}))
  for(const space of spaces)roster(map,{children:[space]},deepSea)
  const initial=[...map.values()]
  assert.equal(new Set(initial.map(i=>species[i].name)).size,21)
  assert.deepEqual(new Set(initial),new Set([...Array(11).keys(),...Object.values(marine)]))
  roster(map,{children:spaces.reverse()},deepSea)
  assert.deepEqual([...map.values()],initial)
})

test('새 해양생물은 유효한 입체 형상으로 자라고 선택과 정지, 되감기를 지원한다',()=>{
  for(const kind of Object.values(marine)){
    const model=deepSea.animal(kind), state={phase:1}, row=node(kind)
    const young=pose(state,row)
    row.mass=90
    const adult=pose(state,row)
    assert.ok(adult.size>young.size)
    row.selected=true
    const selected=pose(state,row)
    model.update({...selected,light:1},0)
    if(kind===marine.puffer){
      assert.ok(selected.heightRatio>adult.heightRatio)
      assert.equal(model.object.material.uniforms.morph.value,1)
    }
    const parts=[]
    model.object.traverse(mesh=>{
      if(!mesh.isMesh)return
      const g=mesh.geometry
      g.computeBoundingSphere()
      assert.ok(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius))
      if(g.index)assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
      parts.push(mesh)
    })
    assert.ok(parts.length)
    const released=new Set()
    for(const mesh of parts)for(const asset of [mesh.geometry,mesh.material]){
      asset.addEventListener('dispose',()=>released.add(asset))
    }
    row.selected=false
    row.mass=4
    assert.deepEqual(pose(state,row),young)
    model.update({...young,light:0},0)
    if(kind===marine.puffer)assert.equal(model.object.material.uniforms.morph.value,0)
    model.dispose()
    for(const mesh of parts)assert.ok(released.has(mesh.geometry)&&released.has(mesh.material))
  }
})

test('한 수심에 겹친 생물은 선택한 쪽을 유지하고 다른 쪽이 비켜간다',()=>{
  for(const width of [340,860]){
    const a=pose({phase:0},{...node(marine.manta),selected:true})
    const b=pose({phase:0},node(marine.octopus))
    for(const f of [a,b]){
      formation(f,{},width,540,0,false)
      Object.assign(f,{x:0,y:0,z:0,hot:f.focus===1,selected:f.focus===1})
    }
    spaceSwimmers([a,b],width,540,0,{yaw:0})
    assert.deepEqual([a.x,a.y],[0,0])
    assert.ok(Math.hypot(b.x,b.y)>45)
    assert.ok(Math.abs(b.x)<width/2&&Math.abs(b.y)<270)
  }
})

test('새끼 가오리와 작은 물고기를 함께 그릴 때도 워커 수와 선택 위치가 맞는다',()=>{
  const scene=new Scene(), school=deepSea.followers(scene)
  const marker=new Vector3()
  const parent={...pose({phase:1},node(marine.manta)),key:'a',kind:marine.manta,tint:'#6beaff',
    workers:5,activeWorkers:2,hot:true,spot:2,marker}
  const other={...parent,key:'b',kind:marine.octopus,workers:2,spot:-1,marker:null}
  school.update([other,parent],0,0)
  const counts=()=>scene.children.map(m=>m.count).sort()
  assert.deepEqual(counts(),[2,5])
  const rays=scene.children.find(m=>m.count===5)
  assert.ok(marker.distanceTo(new Vector3().fromArray(rays.instanceMatrix.array,2*16+12))<.001)
  school.update([other],0,0)
  assert.deepEqual(counts(),[2])
  school.dispose()
  assert.equal(scene.children.length,0)
})

test('큰 무리는 꼬리 뒤에 모이고 선택할 때만 원래 크기와 간격으로 펼쳐진다',()=>{
  const scene=new Scene(), school=deepSea.followers(scene)
  const fish={key:'a',kind:marine.marlin,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,phase:1,
    size:180,tint:'#6beaff',workers:75,activeWorkers:3,hot:true,spot:74,marker:new Vector3()}
  function measure(focus){
    school.update([{...fish,focus,selected:focus>0}],0,0)
    const [mesh]=scene.children, positions=mesh.instanceMatrix.array, motion=mesh.geometry.attributes.motion
    assert.equal(mesh.count,fish.workers)
    let reach=0
    for(let i=0;i<mesh.count;i++){
      reach=Math.max(reach,-positions[i*16+12]-.54*fish.size)
      assert.equal(motion.getY(i),Number(i<fish.activeWorkers))
    }
    assert.ok(fish.marker.distanceTo(new Vector3().fromArray(positions,16*fish.spot+12))<.001)
    const scale=Math.hypot(...positions.slice(16*fish.spot,16*fish.spot+3))
    return {reach,scale}
  }
  const compact=measure(0), halfway=measure(.5), selected=measure(1)
  for(const key of ['reach','scale']){
    assert.ok(compact[key]<selected[key]*.45)
    assert.ok(compact[key]<halfway[key]&&halfway[key]<selected[key])
  }
  assert.ok(Math.abs(selected.scale-19*1.48)<.001)
  assert.deepEqual(measure(0),compact)
  fish.workers=675
  assert.ok(measure(0).reach<110)
  school.dispose()
})

test('2D 바다의 워커 표시도 무리가 펼쳐지는 동안 실제 위치를 따른다',()=>{
  const noop=()=>{}, dots=[]
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop}),ellipse(...args){dots.push(args)}},
    {get:(obj,key)=>obj[key]??noop})
  const layer=simpleLayer({getContext:()=>ctx},false)
  const fish={...pose({phase:1},node(0)),kind:0,yaw:Math.PI,pitch:0,workers:75,spot:74,marker:new Vector3()}
  function draw(focus){
    layer.draw([{...fish,focus}],0)
    const [x,y,radius]=dots.at(-1)
    assert.ok(fish.marker.distanceTo(new Vector3(fish.x-x,fish.y+y,0))<.001)
    return radius
  }
  assert.ok(draw(0)<draw(.5))
  assert.equal(draw(1),6)
})
