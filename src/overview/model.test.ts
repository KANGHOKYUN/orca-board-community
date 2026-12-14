import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type OverviewPacket } from './schema'
import { Branch, collapse, keysOf, moment, nodeAt, runRoute, trees } from './model'
import { linkedRun } from '../transport'
import { timeline } from './timeline'
import { branches } from './branches'
import { tokInfo } from './format'
import { activity } from './Activity'
import { activityLocation, followersAt, resolveTarget } from './workspaces'

const time = (s: number) => new Date(s * 1000).toISOString()
function example(): OverviewPacket {
  const run = { id: 'r', objective: 'Run', workspaces: ['Project'], conversation: { id: 'lead' } }
  return {
    entries: [
      {
        run,
        detail: {
          selected_run: 'r',
          stage: 'orchestrate',
          topology: {
            pods: [
              { label: 'one', dispatchIds: ['a', 'b'] },
              { label: 'two', dispatchIds: ['c'] },
            ],
          },
          workers: [
            { dispatchId: 'a', taskId: 'a', display_state: 'failed' },
            { dispatchId: 'b', taskId: 'b', active: true },
            { dispatchId: 'c', taskId: 'c', display_state: 'done' },
          ],
          tasks: [
            { id: 'a', createdAt: time(100), completedAt: time(200) },
            { id: 'b', createdAt: time(500) },
            { id: 'c', createdAt: time(150), completedAt: time(225) },
          ],
          messages: [
            { id: 'question', type: 'question', payload: { taskId: 'b' } },
            { type: 'question', handled: true, payload: { taskId: 'a' } },
          ],
        },
      },
    ],
    chats: [{ id: 'lead', title: 'Lead', working: true, workspace: 'Project', at: 100, agent: 'agent' }],
    truncated: false,
    missing: [],
    staleSince: null,
  }
}

test('overview preserves root, lead ownership, worktrees and replay-only state', () => {
  const { open, gone } = trees(example(), 600)
  assert.equal(collapse(open), open)
  assert.equal(gone.children.length, 0)
  const run = collapse(open.children[0])
  assert.deepEqual(keysOf(run), ['root', 'ws:Project', 'conv:lead', 'run:r'])
  assert.equal(run.coordOn, 1)
  assert.equal(run.children.length, 2)
  assert.equal(open.leaves.length, 3)
  assert.equal(nodeAt(open, [...keysOf(run), 'wt:removed']), run)
  const live = moment(600, true, 'open', {}).agg(run.leaves)
  assert.deepEqual(live, { n: 3, run: 1, done: 2, ask: 1, look: 1, fail: 1, stop: 0, unv: 0 })
  assert.equal(moment(600, true, 'open', { 'w:a': 600 }).agg(run.leaves).look, 0)
  const replay = moment(160, false, 'open', {}).agg(run.leaves)
  assert.equal(replay.ask, 0)
  assert.equal(replay.run, 2)
  assert.equal(tokInfo(run).has, 0)
  const plan = branches(run, false)
  assert.equal(plan.mode, 'columns')
  assert.deepEqual(
    plan.columns.map((c) => c.steps.map((s) => s.row)),
    [[1, 2], [1]],
  )
})

test('activity counts workers, standalone chats and the live lead once each', () => {
  const data = example()
  data.chats!.push({ ...data.chats![0], id: 'solo', title: 'Solo' })
  const { open } = trees(data, 600)
  const clock = moment(600, true, 'open', {})
  const report = activity(open, clock, true)
  assert.equal(report.workers, 1)
  assert.equal(report.coordinators, 1)
  assert.deepEqual(report.chats.map(c => c.node.name), ['Solo'])
  assert.equal(report.running, 3)
  assert.equal(activity(open, clock, false).running, 2)
  const replay = activity(open, moment(160, false, 'open', {}), true)
  assert.equal(replay.coordinators, 0)
  assert.equal(replay.running, 3)
})

test('acknowledging a failure leaves the question and its worker navigation intact', () => {
  const { open } = trees(example(), 600)
  const before = activity(open, moment(600, true, 'open', {}), true)
  assert.deepEqual(before.alerts.map(a => a.kind), ['ask', 'failed'])
  const after = activity(open, moment(600, true, 'open', { [before.alerts[1].key]: 600 }), true)
  assert.deepEqual(after.alerts.map(a => a.kind), ['ask'])
  assert.equal(after.alerts[0].worker, after.groups[0].workers[0])
  assert.equal(after.alerts[0].target, after.groups[0].workers[0].parent)
})

test('activity resolves a worker, a run, a path conflict and a standalone chat after a refresh', () => {
  const packet = example()
  packet.chats!.push({ ...packet.chats![0], id: 'solo', title: 'Solo' })
  const { open } = trees(packet, 600)
  const { groups, alerts, chats } = activity(open, moment(600, true, 'open', {}), true)
  const { run, workers } = groups[0]
  const old = activityLocation(workers[0].parent!, workers[0])
  assert.equal(old.space, open.children[0])
  const fresh = trees(packet, 601).open.children[0]
  const worker = resolveTarget(fresh, old.target)
  assert.equal(worker?.key, 'w:b')
  assert.notEqual(worker, workers[0])
  assert.equal(resolveTarget(fresh, activityLocation(run).target), worker?.parent?.parent)
  assert.equal(resolveTarget(fresh, activityLocation(workers[0].parent!).target), worker?.parent)
  assert.equal(resolveTarget(fresh, activityLocation(alerts[1].target, alerts[1].worker).target)?.key, 'w:a')
  const chat = chats[0].node
  assert.equal(resolveTarget(fresh, activityLocation(chat.parent!, chat).target)?.name, 'Solo')
  assert.equal(resolveTarget(fresh, { ...old.target, run: 'run:gone' }), undefined)
  assert.equal(resolveTarget(fresh, { ...old.target, worker: 'w:gone' }), worker?.parent)
})

test('a selected worker lights one running or finished follower at the playback cursor', () => {
  const space = trees(example(), 600).open.children[0]
  const [failed, active, done] = space.leaves
  assert.deepEqual(followersAt(space, 600, active), { workers: 3, activeWorkers: 1, spot: 0 })
  assert.equal(followersAt(space, 600, failed).spot, 1)
  assert.equal(followersAt(space, 600, done).spot, 2)
  assert.equal(followersAt(space, 160, active).spot, -1)
  assert.equal(followersAt(space, 160, failed).spot, 0)
  assert.equal(followersAt(space, 600, active.parent).spot, -1)
  assert.equal(followersAt(space, 600, undefined).spot, -1)
})

test('a run bookmark selects the right overview and rejects ambiguous IDs', () => {
  assert.equal(linkedRun('?run=run_1&skin=4b'), 'run_1')
  for (const link of ['?run=--bad', '?run=one&run=two', '?run=a%2Fb', '?run=', '?run=' + 'a'.repeat(65)]) {
    assert.equal(linkedRun(link), undefined)
  }
  const packet = example()
  const current = trees(packet, 600)
  const keys = ['root', 'ws:Project', 'conv:lead', 'run:r']
  assert.deepEqual(runRoute(current, 'r'), { view: 'open', keys })
  assert.equal(runRoute(current, 'unknown'), undefined)
  packet.entries[0].run.archived = true
  assert.deepEqual(runRoute(trees(packet, 600), 'r'), { view: 'gone', keys })
})

test('overview time skips long empty gaps and round trips a paused position', () => {
  const track = timeline(trees(example(), 600).open)
  assert.equal(track.peak, 2)
  assert.equal(track.length, 385)
  assert.equal(track.timeAt(track.positionAt(520)), 520)
  assert.equal(track.timeAt(track.positionAt(300)), 460)
  assert.equal(track.events.length, 5)
})

test('overview separates archived data and does not attach another run’s workers', () => {
  const p = example()
  p.entries[0].run.archived = true
  p.chats = null
  const roots = trees(p, 600)
  assert.equal(roots.gone.leaves.length, 3)
  assert.equal(roots.open.children.length, 0)
  p.entries[0].detail.selected_run = 'other'
  assert.equal(trees(p, 600).gone.children.length, 0)
})

test('worker flow folds old steps but keeps a whole parallel group together', () => {
  const wt = new Branch('wt', 'wt:one', 'one')
  for (let i = 0; i < 11; i++) {
    const worker = wt.add('worker', 'w:' + i, String(i))
    worker.s = Math.min(i, 9) * 100
    worker.e = worker.s + 90
  }
  const folded = branches(wt, false),
    full = branches(wt, true)
  assert.equal(folded.mode, 'workers')
  assert.equal(full.mode, 'workers')
  assert.equal(folded.cut, 2)
  assert.equal(folded.visible.length, 8)
  assert.equal(folded.visible.at(-1)?.m.length, 2)
  assert.equal(full.visible.length, 10)
})
