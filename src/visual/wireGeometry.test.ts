import assert from 'node:assert/strict'
import test from 'node:test'
import type { Wire } from './SignalField'
import { traceWire } from './wireGeometry'

const wire: Wire = { id: 'a', from: 'a"] [data-port="b', to: '__proto__', active: true, tone: 'mint' }
const source = { left: 10, top: 4, right: 70, bottom: 36 }
const target = { left: 150, top: 100, right: 230, bottom: 160 }
const ports = new Map([
  [wire.from, source],
  [wire.to, target],
])

test('기본 분기는 부모 아래 중앙과 자식 위 중앙을 연결한다', () => {
  const trace = traceWire(wire, ports)
  assert.ok(trace)
  assert.deepEqual(trace.start, [40, 36])
  assert.deepEqual(trace.end, [190, 100])
  assert.match(trace.d, /^M40,36.*190,100$/)
  assert.equal(trace.strands, '')
})

test('가로 다발은 포트 문자열을 그대로 찾고 모든 선이 같은 양 끝에 닿는다', () => {
  const trace = traceWire({ ...wire, axis: 'x', weight: 32 }, ports)
  assert.ok(trace)
  assert.deepEqual(trace.start, [70, 20])
  assert.deepEqual(trace.end, [150, 130])
  const curves = (trace.d + trace.strands).split(/(?=M)/)
  assert.ok(curves.length > 1 && curves.length <= 5)
  for (const curve of curves) assert.match(curve, /^M70,20.*150,130$/)
})

test('포트가 없거나 카드 사이 통로가 닫히면 선을 그리지 않는다', () => {
  assert.equal(traceWire(wire, new Map([[wire.from, source]])), null)
  const touching = new Map(ports)
  touching.set(wire.to, { ...target, top: source.bottom, left: source.right - 5 })
  assert.equal(traceWire(wire, touching), null)
  assert.equal(traceWire({ ...wire, axis: 'x' }, touching), null)
})
