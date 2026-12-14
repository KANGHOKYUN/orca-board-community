import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const load = createRequire(import.meta.url)
const { cameraControls } = load('./skins/habitat/camera.js')
const { formation, separateSubjects } = load('./skins/habitat/formation.js')
const { deepSea } = load('./skins/coral/deep.js')

function setup(habitat = 'deep') {
  const output = { textContent: '' }
  const stage = Object.assign(new EventTarget(), {
    closest: () => ({ dataset: { habitat }, querySelector: () => output, classList: { remove() {} } }),
    dataset: {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    ownerDocument: { defaultView: new EventTarget() },
  })
  const rig = cameraControls(stage, () => {})
  rig.resize(800, 540)
  return { rig, stage, output }
}

const fish = { key: 'a', x: 220, y: -85, z: 40, size: 145, heightRatio: .42 }

test('반대쪽에서 축소해도 확대 여백만큼 중심 이동을 되돌리고 100%에서 원점으로 복귀한다', () => {
  const { rig, stage } = setup()
  const wheel = (x: number, y: number, deltaY: number) => {
    const event = Object.assign(new Event('wheel', { cancelable: true }), { clientX: x, clientY: y, deltaY })
    stage.dispatchEvent(event)
    return event.defaultPrevented
  }
  wheel(740, 50, -160)
  wheel(740, 50, -160)
  const before = rig.camera.position.clone()
  assert.ok(before.x > 0 && before.y > 0)
  wheel(30, 490, 160)
  assert.ok(rig.camera.position.x > 0 && rig.camera.position.x < before.x)
  assert.ok(rig.camera.position.y > 0 && rig.camera.position.y < before.y)
  wheel(30, 490, 160)
  assert.ok(Math.abs(1 - rig.camera.zoom) < 1e-6)
  assert.ok(Math.abs(rig.camera.position.x) + Math.abs(rig.camera.position.y) < 1e-6)
  wheel(760, 90, 180)
  wheel(760, 90, 180)
  assert.equal(rig.camera.zoom, .65)
  assert.equal(wheel(760, 90, 90), false)
  assert.equal(rig.camera.position.x, 0)
  rig.destroy()
})

test('선택 유지 중에도 축소하면 추적이 풀리고, 재확대하면 같은 대상을 다시 따라간다', () => {
  for (const habitat of ['deep', 'amazon', 'grove']) {
    const { rig, stage } = setup(habitat)
    const key = (key: string) => stage.dispatchEvent(Object.assign(new Event('keydown'), { key }))
    key('ArrowRight')
    key('ArrowUp')
    const initial = rig.camera.position.toArray()
    rig.track(fish, 0)
    for (let n = 0; n < 4; n++) key('-')
    rig.track(fish, 0)
    assert.ok(rig.camera.position.x > initial[0] && rig.camera.position.x < initial[0] + fish.x)
    key('-')
    assert.ok(rig.camera.zoom < 1)
    rig.track({ ...fish, x: -320 }, .03)
    rig.track({ ...fish, x: 250 }, 0)
    assert.deepEqual(rig.camera.position.toArray(), initial)
    key('+')
    rig.track(fish, 0)
    assert.ok(rig.camera.position.x > initial[0])
    rig.destroy()
  }
})

test('화면 크기가 바뀌면 저장한 확대 위치도 새 뷰포트의 같은 비율로 복원한다', () => {
  const { rig, stage } = setup()
  stage.dispatchEvent(Object.assign(new Event('wheel'), { clientX: 700, clientY: 120, deltaY: -180 }))
  const { x, y } = rig.camera.position
  rig.track(fish, 0)
  rig.resize(400, 810)
  rig.track(undefined, 0)
  assert.equal(rig.camera.position.x, x / 2)
  assert.equal(rig.camera.position.y, y * 1.5)
  rig.destroy()
})

test('활동이 적어 바다가 낮아져도 같은 너비에서 생물이 작아지거나 잘리지 않는다', () => {
  const w = 624
  const node = { kind: deepSea.order[0], a: { run: 1 }, mass: 1 }
  function subject(count: number, h: number) {
    const state = { phase: 2.53 }
    const f = deepSea.move(state, node, 0, count, w, h - 116, 0, 0, false)
    formation(f, state, w, h, 0, false)
    return f
  }
  for (const [count, h] of [[1, 265], [2, 295], [3, 325]]) {
    const f = subject(count, h)
    assert.ok(f.size >= subject(count, 566).size * .9)
    const scale = 1 - f.z / Math.max(580, w * .91)
    assert.ok(Math.abs(f.y - 10 * scale) + f.size * f.heightRatio <= (h / 2 - 64) * scale)
  }
})

test('넓고 낮은 바다를 회전해도 기본 배율에서 네 생물이 조작 영역 안에 머문다', () => {
  const { rig } = setup()
  const point = rig.camera.position.clone()
  const kinds: number[] = [...deepSea.order.slice(0, 3), 0]
  Object.assign(rig.view, { yaw: Math.PI * 24 / 180, pitch: Math.PI * 16 / 180 })
  for (const [w, h] of [[937, 456], [1600, 504]]) {
    rig.resize(w, h)
    const states = kinds.map((kind, i) => ({ node: { kind, a: { run: 1 }, mass: 1 }, phase: (i + 1) * 2.53 }))
    const previous = kinds.map(() => point.clone())
    for (let j = 0; j < 60 * 24; j++) {
      const dt = j ? 1 / 24 : 0
      const school = states.map((s, i) => {
        const f = deepSea.move(s, s.node, i, states.length, w, h - 116, dt, j / 24, false)
        formation(f, s, w, h, dt, false)
        return f
      })
      deepSea.arrange(school, w, h, dt, rig.view)
      rig.frameSchool(school)
      school.forEach((f, i) => {
        point.set(f.x, f.y, f.z).project(rig.camera)
        const x = (1 + point.x) * w / 2, y = (1 - point.y) * h / 2
        assert.ok(Math.abs(point.z) < 1 && x > 0 && x < w && y > 0 && y < h - 48)
        if (j) assert.ok(Math.hypot(x - previous[i].x, y - previous[i].y) < w * .04)
        previous[i].set(x, y, 0)
      })
    }
  }
  rig.destroy()
})

test('핀치 축소로 중심을 회복하면 선택 해제 후 예전 확대 위치가 다시 나타나지 않는다', () => {
  const { rig, stage } = setup()
  stage.dispatchEvent(Object.assign(new Event('wheel'), { clientX: 720, clientY: 20, deltaY: -180 }))
  assert.ok(rig.camera.position.x > 0)
  const inspect = { ...fish, inspecting: true }
  rig.track(inspect, 0)
  Object.assign(stage, { setPointerCapture() {} })
  const touch = (type: string, pointerId: number, clientX: number) => {
    stage.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY: 100, button: 0, pointerType: 'touch' }))
  }
  touch('pointerdown', 1, 50)
  touch('pointerdown', 2, 650)
  touch('pointermove', 2, 250)
  touch('pointerup', 2, 250)
  touch('pointerup', 1, 50)
  rig.track(inspect, 0)
  assert.equal(rig.camera.position.x, 0)
  rig.track(undefined, 0)
  assert.equal(rig.camera.position.x, 0)
  assert.ok(rig.camera.zoom <= 1)
  rig.destroy()
})

test('붐비는 바다의 자동 시야와 직접 맞춘 배율은 선택 해제 후에도 각각 복원된다', () => {
  const { rig } = setup()
  const wide = deepSea.overviewZoom(15, 142)
  assert.ok(wide < 1 && wide >= .85)
  assert.equal(deepSea.overviewZoom(3, 0), 1)
  rig.track(undefined, 0, wide)
  assert.equal(rig.camera.zoom, wide)
  rig.track(fish, 0, wide)
  assert.ok(rig.camera.zoom > 1)
  rig.track(undefined, 0, wide)
  assert.equal(rig.camera.zoom, wide)
  rig.command('in')
  const custom = rig.camera.zoom
  rig.track(fish, 0, wide)
  rig.track(undefined, 0, 1)
  assert.equal(rig.camera.zoom, custom)
  rig.command('reset')
  rig.track(undefined, 0, wide)
  assert.equal(rig.camera.zoom, wide)
  rig.destroy()
})

test('다른 수심에서는 선택할 공간을 남기고 같은 수심에서는 접근할 때만 미리 감속한다', () => {
  const make = (x: number, depth: number, lastX = x) => ({
    ...fish, x: x * depth, y: 0, z: (1 - depth) * 800 * .91, size: 120 * depth, yaw: 0,
    drift: { x: 0, y: 0, lastX, lastY: 0, caution: 0 },
  })
  const pair = (depth: number) => {
    const a = make(0, 1), b = make(20, depth)
    separateSubjects([a, b], 800, 540, 0, true)
    return b.x / depth - a.x
  }
  assert.ok(pair(1.3) > 36 && pair(1.3) < pair(1))
  const approaching = make(138, 1, 140), leaving = make(138, 1, 136)
  for (const f of [approaching, leaving]) separateSubjects([make(0, 1), f], 800, 540, .03, true)
  assert.ok(approaching.drift.caution > 0)
  assert.equal(leaving.drift.caution, 0)
})

test('종료된 캐릭터는 뒤로 물러나고, 겹치면 활동 중인 캐릭터의 자리를 비워준다', () => {
  const pose = { ...fish, phase: 1, age: .5, heat: 0, x: 0, y: 0, yaw: 0 }
  const active = { ...pose, background: false, drift: { x: 0, y: 0 } }
  const done = { ...pose, background: true, drift: { x: 0, y: 0 } }
  const state = {}
  formation(active, {}, 800, 540, 0, false)
  formation(done, state, 800, 540, 0, false)
  assert.ok(done.z < active.z && done.size < active.size)
  separateSubjects([active, done], 800, 540, 0)
  assert.deepEqual([active.x, active.y], [0, 0])
  assert.ok(Math.hypot(done.x, done.y) > 45)
  const selected = { ...pose, background: false }
  formation(selected, state, 800, 540, 0, false)
  assert.equal(selected.size, active.size)
  assert.equal(selected.z, active.z)
})

test('선택을 바꿔도 처음 수동 시점을 보존하고, 움직임 정지 시 즉시 복귀한다', () => {
  const { rig, stage, output } = setup()
  rig.command('out')
  const initial = rig.camera.position.toArray()
  const zoom = output.textContent
  rig.track(fish, .05)
  assert.ok(rig.camera.position.x > 0 && rig.camera.position.x < fish.x)
  rig.track(fish, 0)
  assert.equal(output.textContent, '250%')
  assert.equal(rig.camera.position.x, fish.x)
  rig.command('out')
  rig.track({ ...fish, x: 180 }, 0)
  assert.equal(output.textContent, '205%')
  assert.equal(rig.camera.position.x, 180)
  rig.track({ ...fish, key: 'b', x: -160 }, 0)
  assert.equal(rig.camera.position.x, -160)
  stage.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowRight' }))
  rig.track(undefined, 0)
  assert.deepEqual(rig.camera.position.toArray(), initial)
  assert.equal(output.textContent, zoom)
  rig.destroy()
})

test('세계수는 휠 위치에 관계없이 중앙 축을 유지한다', () => {
  const { rig, stage } = setup('grove')
  const initial = rig.camera.position.toArray()
  stage.dispatchEvent(Object.assign(new Event('wheel'), { clientX: 40, clientY: 480, deltaY: -140 }))
  assert.ok(rig.camera.zoom > 1)
  assert.deepEqual(rig.camera.position.toArray(), initial)
  rig.track(fish, 0)
  rig.track(undefined, .05)
  rig.command('out')
  const manual = rig.camera.zoom
  rig.track(undefined, 0)
  assert.equal(rig.camera.zoom, manual)
  assert.deepEqual(rig.camera.position.toArray(), initial)
  rig.destroy()
})

test('작업량에 따라 자라고 공통 축을 한 바퀴 도는 동안 카드 경계를 넘지 않는다', () => {
  const pose = { ...fish, phase: 1, age: 0, heat: 0, yaw: 0 }
  const young = { ...pose }, mature = { ...pose, age: 1 }
  formation(young, {}, 800, 540, 0, false)
  formation(mature, {}, 800, 540, 0, false)
  assert.ok(young.size < mature.size)
  for (const [w, h] of [[290, 454], [1180, 540]]) {
    const state = {}
    let crossed = false
    for (let frame = 0; frame < 1500; frame++) {
      const f = { ...pose, x: w * .38, y: h * .45 }
      formation(f, state, w, h, .08, false)
      const scale = 1 - f.z / Math.max(580, w * .91)
      assert.ok(Math.abs(f.x) + f.size * .51 <= w * .5 * scale)
      assert.ok(f.y + f.size * f.heightRatio <= (h * .5 - 50) * scale)
      if (f.x < 0) crossed = true
    }
    assert.equal(crossed, true)
  }
})
