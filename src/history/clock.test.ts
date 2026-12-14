import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clockFor, phaseAt } from './clock.ts'
import type { Worker } from '../types'

const base = 1_700_000_000_000
const step = (a: number, b: number | null): Worker => ({
  id: String(a),
  title: 'sample',
  role: 'test',
  model: '',
  phase: 'done',
  questions: [],
  start: base + a * 1000,
  end: b === null ? null : base + b * 1000,
})
test('parallel replay uses real task boundaries, with a shared cut only in idle time', () => {
  const jobs = [step(0, 60), step(30, 180), step(120, 180), step(300, 360)]
  const c = clockFor(jobs, base + 900000)
  assert.equal(c.peak, 2)
  assert.equal(c.duration, 240000)
  assert.equal(c.at(180000), base + 300000)
  assert.equal(c.position(base + 330000), 210000)
  assert.deepEqual(
    jobs.map((w) => phaseAt(w, c.at(150000))),
    ['done', 'running', 'running', null],
  )
})
test('completion without a timestamp never implies a running task', () => {
  const w = step(0, null)
  assert.equal(clockFor([w], base + 60000).duration, 0)
  assert.equal(phaseAt(w, base + 1000), 'unknown')
})
test('an ongoing job is still active at the shared replay boundary', () => {
  const w: Worker = { ...step(0, null), phase: 'running' }
  const clock = clockFor([w, step(5, 20)], base + 60000)
  assert.equal(clock.values.at(-1)?.n, 1)
  assert.equal(phaseAt(w, clock.at(clock.duration)), 'running')
})
