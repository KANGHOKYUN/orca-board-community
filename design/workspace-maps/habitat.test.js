import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {makeFollowers} from '../../src/overview/skins/coral/followers.js'
import {makeSwarm} from '../../src/overview/skins/amazon/butterflySwarm.js'
import {makeComets} from '../../src/overview/skins/voyage/cosmosComets.js'
import {locomotion,forestFloor} from '../../src/overview/skins/amazon/motion.js'
import {makeArbor} from '../../src/overview/skins/worldtree/arbor.js'
import {branchGrowth} from '../../src/overview/skins/worldtree/growth.js'
import {followPointer} from '../../src/overview/skins/habitat/pointer.js'

const body = {
  kind: 0, x: 0, y: 0, z: 0, roll: 0, yaw: 0, pitch: 0, phase: 1, size: 130,
  tint: '#55efff', hot: false, key: 'a', workers: 75, activeWorkers: 3,
}

for (const [name, create, attr] of [
  ['별빛', makeComets, 'motion'],
  ['작은 물고기', makeFollowers, 'motion'],
  ['반딧불이', makeSwarm, 'flash'],
]) {
  test(name+' 무리에서 선택한 워커 하나만 확대하고 실제 위치를 돌려준다', () => {
    const scene = new Scene()
    const group = create(scene)
    const marker = new Vector3(), spot = 6
    group.update([body], 0, 0)
    const [mesh] = scene.children
    const before = mesh.instanceMatrix.array.slice(0, body.workers*16)
    group.update([{...body,spot,marker}], 0, 0)
    const after = mesh.instanceMatrix.array
    assert.equal(mesh.count, body.workers)
    for(let i=0;i<body.workers;i++){
      const start=i*16
      if(i===spot){
        const length = a=>Math.hypot(...a.slice(start,start+3))
        assert.ok(length(after)>length(before))
        assert.ok(marker.distanceTo(new Vector3().fromArray(after,start+12))<.001)
      }else assert.deepEqual(after.slice(start,start+16),before.slice(start,start+16))
    }
    group.update([body], 0, 0)
    assert.deepEqual(after.slice(0,body.workers*16),before)
    group.dispose()
  })
  test(name+' 무리가 워커 수, 실행 수, 되감기, 정지를 따라간다', () => {
    const scene = new Scene()
    const group = create(scene)
    function verify(rows, total, active, time) {
      group.update(rows, time, 1/30)
      assert.equal(scene.children.length, 1)
      const [mesh] = scene.children
      assert.equal(mesh.count, total)
      assert.equal(mesh.visible, total>0)
      const flags = mesh.geometry.getAttribute(attr)
      let count = 0
      for (let i=0; i<total; i++) count += flags.getY(i)
      assert.equal(count, active)
      const pose = () => mesh.instanceMatrix.array.slice(0, total*16)
      const before = pose()
      assert.ok(before.every(Number.isFinite))
      group.update(rows, time, 0)
      assert.deepEqual(pose(), before)
    }
    const second = {...body, key:'b', x:55, yaw:1, workers:675, activeWorkers:7}
    verify([], 0, 0, 0)
    verify([body], 75, 3, 1)
    verify([body,second], 750, 10, 2)
    verify([second,body], 750, 10, 3)
    verify([{...body, workers:1, activeWorkers:0}], 1, 0, 4)
    verify([], 0, 0, 5)
    group.dispose()
    assert.equal(scene.children.length, 0)
  })
}

test('포인터 조명은 이동을 완만하게 따라가고 정지 중에도 새 위치를 비춘다', () => {
  const start = followPointer(null, {x:0, y:50}, 0)
  const goal = {x:100, y:100}
  const moving = followPointer(start, goal, .04)
  assert.ok(moving.x>0 && moving.x<100 && moving.y>50 && moving.y<100)
  assert.equal(followPointer(moving, goal, .04), moving)
  const fixed = followPointer(moving, {x:6, y:23}, .04)
  assert.deepEqual([fixed.x, fixed.y], [6,23])
  assert.equal(followPointer(fixed, null, .05), null)
})

test('시작 전 가지는 숨어 있고 작업이 쌓일수록 자라며 되감으면 동일한 끝 좌표로 돌아온다', () => {
  assert.equal(branchGrowth(0),0)
  for(const n of [1,2,5,75,750]) {
    assert.ok(branchGrowth(n)>branchGrowth(n-1) && branchGrowth(n)<=1)
  }
  const tree=makeArbor(10)
  const at=n=>tree.update(Array.from({length:10},(_,i)=>({
    phase:i/10, growth:branchGrowth(n),active:i%2,hot:false,
  })),1).map(p=>p.toArray())
  const seed=at(0),twig=at(1),mature=at(75)
  assert.equal(mature.flat().every(Number.isFinite),true)
  assert.notDeepEqual(seed,twig)
  assert.notDeepEqual(twig,mature)
  assert.deepEqual(at(1),twig)
  assert.deepEqual(at(0),seed)
  tree.dispose()
})

test('세계수 선택선은 가지만 바꾸거나 되감아도 해당 가지의 자란 구간만 따른다',()=>{
  const tree=makeArbor(3)
  const trace=tree.object.children.find(child=>child.isLine)
  function draw(selected,n){
    const ends=tree.update([0,1,2].map(i=>({
      phase:i/3,growth:branchGrowth(n),selected:selected===i,active:1,
    })),0)
    if(selected<0||!n)return assert.equal(trace.visible,false)
    assert.equal(trace.visible,true)
    const {start,count}=trace.geometry.drawRange
    const point=new Vector3().fromBufferAttribute(trace.geometry.attributes.position,start+count-1)
    assert.ok(point.distanceTo(ends[selected])<.02)
    return count
  }
  try{
    const small=draw(0,1)
    assert.ok(draw(0,38)>small)
    assert.equal(draw(2,1),small)
    draw(2,0)
    draw(-1,10)
  }finally{tree.dispose()}
})

test('게코는 강둑을 딛고 개구리는 이륙에서 착지까지 포물선을 그린다',()=>{
  for(const w of [288,1188]){
    const h=430,floor=forestFloor(h)
    for(const kind of [16,17]){
      const state={phase:2}
      let top=0,landed=false
      for(let frame=0;frame<420;frame++){
        const p=locomotion(state,kind,kind-14,10,w,h,1/30,frame/30,false,null,1,0,false)
        assert.ok(Math.abs(p.x)>.1*w && Math.abs(p.x)<.45*w)
        assert.ok(p.z>=0 && p.z<=.125*w)
        if(kind===16 || p.jumpPhase<=.2 || p.jumpPhase>=.78)assert.equal(p.y,floor)
        else assert.ok(p.y>floor && p.jump<=1)
        top=Math.max(top,p.y-floor)
        if(top>0 && p.y===floor)landed=true
      }
      assert.equal(landed,kind===17)
    }
  }
})

test('비행 생물은 시간과 실행 수에 반응하고 정지하면 동일한 자세를 유지한다',()=>{
  for(const kind of [11,12,13,14,15]){
    const rest={phase:1},active={phase:1}
    const pose=(s,dt,t)=>locomotion(s,kind,kind===11?0:1,10,1080,440,dt,t,false,null,.73,s===rest?0:1,false)
    let p
    for(let i=0;i<60;i++){
      p=pose(active,1/30,i/30)
      pose(rest,1/30,i/30)
      assert.ok([p.x,p.y,p.z,p.roll,p.yaw,p.pitch,p.beat].every(Number.isFinite))
    }
    assert.ok(active.arc>rest.arc)
    assert.deepEqual(pose(active,0,59/30),p)
  }
})
