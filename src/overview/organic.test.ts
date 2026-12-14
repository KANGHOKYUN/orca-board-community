import assert from 'node:assert/strict'
import { test } from 'node:test'
import { growth, transition } from './skins/organic'

test('장면은 시작한 워커와 채팅을 반영하고 종료 뒤에도 성장한 크기를 유지한다', () => {
  assert.deepEqual(growth({ run: 0, done: 0 }), { size: 0, buds: 0 })
  assert.deepEqual(growth({ run: 1, done: 0 }), { size: 1, buds: 1 })
  assert.deepEqual(growth({ run: 2, done: 3 }), growth({ run: 0, done: 5 }))
  let previous = growth({ run: 0, done: 0 })
  for (let done = 1; done <= 1024; done++) {
    const next = growth({ run: 0, done })
    assert.ok(next.size >= previous.size && next.size <= 7)
    assert.ok(next.buds >= previous.buds && next.buds <= Math.min(done, 14))
    previous = next
  }
})

test('확대와 복귀는 프레임 속도에 무관하며 동작을 끄면 즉시 끝난다', () => {
  const frame = transition(.025, false)
  const twice = frame(frame(0, 1), 1)
  assert.ok(Math.abs(twice - transition(.05, false)(0, 1)) < 1e-8)
  assert.ok(twice > 0 && twice < 1)
  assert.ok(frame(twice, 0) < twice)
  assert.equal(transition(0, true)(twice, 1), 1)
  assert.equal(transition(0, true)(twice, 0), 0)
  assert.equal(transition(0, false)(twice, 0), twice)
})
