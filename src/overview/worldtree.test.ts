import assert from 'node:assert/strict'
import test from 'node:test'
import { atlasFrame, fromAtlas } from './skins/worldtree/atlas.ts'

const home = { x: 0, y: 0, zoom: 1 }

test('세계수 도감의 확대와 복귀 중에도 열매와 마우스 좌표가 일치한다', () => {
  const fruit = { x: -83, y: -52 }
  let frame = home
  for (const target of [fruit, { x: 104, y: 30 }, undefined]) {
    for (let i = 0; i < 50; i++) {
      frame = atlasFrame(frame, target, 830, 430, .04, false)
      const x = fruit.x * frame.zoom + frame.x
      const y = fruit.y * frame.zoom + frame.y
      const hit = fromAtlas(frame, x, y)
      assert.ok(Math.abs(hit.x - fruit.x) < 1e-6 && Math.abs(hit.y - fruit.y) < 1e-6)
    }
    if (target) {
      assert.ok(frame.zoom > 1)
      assert.equal(target.x * frame.zoom + frame.x, 0)
      assert.equal(target.y * frame.zoom + frame.y, 0)
    }
  }
  assert.deepEqual(frame, home)
})

test('세계수 도감은 가장자리 열매를 선택하거나 화면 폭이 줄어도 빈 여백을 노출하지 않는다', () => {
  const fruit = { x: 380, y: -196 }
  const focused = atlasFrame(home, fruit, 830, 430, 0, true)
  assert.ok(focused.zoom > 1)
  const narrow = atlasFrame(focused, fruit, 315, 265, .01, false)
  assert.ok(Math.abs(narrow.x) <= 315 * (narrow.zoom - 1) / 2)
  assert.ok(Math.abs(narrow.y) <= 265 * (narrow.zoom - 1) / 2)
  assert.deepEqual(atlasFrame(narrow, undefined, 315, 265, 0, true), home)
})
