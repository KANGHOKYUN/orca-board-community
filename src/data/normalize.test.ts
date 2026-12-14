import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readDetail } from './normalize'
import type { StateData } from './normalize'

const at = (time: string) => Date.parse('2026-12-12T' + time + 'Z')
const base: StateData = {
  section_errors: {},
  error: null,
  archived: false,
  tasks: [
    {
      id: 't1',
      title: 'retried',
      role: 'build',
      done: true,
      dispatchId: 'second',
      createdAt: '2026-12-12 10:00:00',
      completedAt: '2026-12-12T10:30:00.500Z',
    },
    {
      id: 't2',
      title: 'open',
      role: 'review',
      done: false,
      dispatchId: 'live',
      createdAt: '2026-12-12 10:40:00',
      completedAt: null,
    },
  ],
  workers: [
    { dispatchId: 'first', taskId: 't1', active: false, display_state: 'stopped', workspaceId: 'A' },
    {
      dispatchId: 'second',
      taskId: 't1',
      active: false,
      display_state: 'done',
      workspaceId: 'A',
      model: null,
      agy_trace: { latest_model: 'gemini' },
    },
    {
      dispatchId: 'live',
      taskId: 't2',
      active: true,
      liveness: 'live',
      display_state: 'running',
      workspaceId: 'B',
      workspace: 'b',
    },
    {
      dispatchId: 'silent',
      taskId: 't3',
      active: true,
      liveness: 'unverifiable',
      display_state: 'running',
      workspaceId: 'B',
    },
    { dispatchId: 'odd', taskId: 't4', active: false, display_state: 'ready', workspaceId: 'B' },
    { dispatchId: 'broken', taskId: 't5', active: false, display_state: 'failed', workspaceId: 'B' },
  ],
  // Only one lane is in the topology; the other workers must not disappear.
  topology: { pods: [{ key: 'A', label: 'tree A', workspaceId: 'A', dispatchIds: ['first', 'second'] }] },
  messages: [
    { type: 'question', handled: false, subject: 'which one?', payload: { taskId: 't1' } },
    { type: 'escalation', handled: false, subject: 'stuck', payload: {} },
    { type: 'question', handled: true, subject: 'answered', payload: { taskId: 't2' } },
    { type: 'status', handled: false, subject: 'note', payload: null },
  ],
}

test('workers keep their state, their own times and their questions', () => {
  const d = readDetail(base)!
  assert.deepEqual(
    d.lanes.map((l) => [l.id, l.name, l.workers.map((w) => [w.id, w.phase])]),
    [
      [
        'A',
        'tree A',
        [
          ['first', 'stopped'],
          ['second', 'done'],
        ],
      ],
      [
        'B',
        'b',
        [
          ['live', 'running'],
          ['silent', 'unknown'],
          ['odd', 'unknown'],
          ['broken', 'failed'],
        ],
      ],
    ],
  )
  const [first, second] = d.lanes[0]!.workers
  // The completion time belongs to the retry, not to the dispatch it replaced.
  assert.deepEqual([first!.start, first!.end], [at('10:00:00'), null])
  assert.deepEqual([second!.end, second!.model], [at('10:30:00') + 500, 'gemini'])
  assert.deepEqual([first!.questions, second!.questions, d.questions], [[], ['which one?'], ['stuck']])
})

test('a missing section is not read as an empty one', () => {
  assert.equal(readDetail({ ...base, workers: [], section_errors: { workers: 'x' } }), null)
  assert.equal(readDetail({ ...base, workers: [], section_errors: undefined, error: 'x' }), null)
  assert.deepEqual(readDetail({ ...base, workers: [] })!.lanes, [])
  const noTasks = readDetail({ ...base, tasks: [], section_errors: { tasks: 'x' } })!
  assert.equal(noTasks.stale, true)
  assert.equal(noTasks.lanes[0]!.workers.length, 2)
  const noMail = readDetail({ ...base, messages: [], section_errors: { messages: 'x' } }, readDetail(base)!)!
  assert.deepEqual([noMail.questions, noMail.complete], [['stuck'], false])
  const cut = readDetail({
    ...base,
    topology: { ...base.topology, sources: { workers: { complete: false } } },
  })!
  assert.equal(cut.complete, false)
})
