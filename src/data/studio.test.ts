import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Conversation, OverviewPacket } from '../overview/schema'
import { order, stats } from '../metrics'
import { studioFrame } from './studio'

const tree = (id: string, sleeping = false) => ({
  id, name: id, host: 'local', parent: null, kind: 'git', bot: false, archived: false, sleeping,
})
const chat = (id: string, working = false): Conversation => ({
  id, title: id, tree: id, workspace: id, host: 'local', agent: 'codex', working, at: 1_700_000_000,
})
const entry = (id: string, active = false): OverviewPacket['entries'][number] => ({
  run: { id, conversation: { id }, workspaces: [id] },
  detail: {
    selected_run: id,
    workers: [{ dispatchId: id, taskId: id, workspaceId: id, hostId: 'local', active, display_state: 'failed' }],
    tasks: [{ id, dispatchId: id, createdAt: '2026-12-12 12:00:00' }],
    topology: { pods: [{ workspaceId: id, dispatchIds: [id] }] },
  },
})
const packet = (changes: Partial<OverviewPacket> = {}): OverviewPacket => ({
  chats: [], entries: [], trees: [], missing: [], truncated: false, staleSince: null, ...changes,
})

test('Studio removes empty and sleeping spaces while keeping live workers, chats, leads and questions', () => {
  const question = entry('question')
  question.detail.messages = [{ type: 'question', payload: { taskId: 'question' } }]
  const frame = studioFrame(packet({
    trees: [tree('empty'), tree('failure'), ...['dormant', 'worker', 'coordinator', 'chat', 'question'].map((id) => tree(id, true))],
    chats: [chat('dormant'), chat('chat', true), chat('coordinator', true)],
    entries: [entry('failure'), entry('worker', true), entry('coordinator'), question],
  }))
  const spaces = [...frame.snapshot.spaces].sort(order)
  assert.deepEqual(spaces.map((s) => s.name), ['coordinator', 'worker', 'chat', 'failure', 'question'])
  assert.deepEqual(spaces.map((s) => stats(s).busy), [true, true, true, false, false])
  assert.equal(spaces[0].chats.length, 0)
  assert.equal(spaces[2].chats[0].at, 1_700_000_000_000)
  assert.equal(spaces[4].runs[0].lanes[0].workers[0].questions.length, 1)
})

test('Studio keeps an empty run’s lead as standalone chat and hides the empty workspace', () => {
  const empty = entry('empty'), talk = entry('talk')
  empty.detail.workers = talk.detail.workers = []
  const { snapshot } = studioFrame(packet({
    trees: [tree('empty'), tree('talk')], entries: [empty, talk], chats: [chat('talk')],
  }))
  assert.deepEqual(snapshot.spaces.map((space) => space.name), ['talk'])
  assert.equal(snapshot.spaces[0].chats[0].id, 'talk')
  assert.equal(snapshot.spaces[0].runs.length, 0)
})

test('Studio respects archived and closed runs despite a saved active worker', () => {
  const saved = entry('saved', true), closed = entry('closed', true)
  saved.run.archived = true
  saved.run.summary = { active_workers: 1 }
  closed.run.workspace_open = false
  const { snapshot } = studioFrame(packet({ entries: [saved, closed] }))
  assert.equal(snapshot.spaces.length, 0)
  assert.deepEqual(snapshot.archive.map((r) => r.id), ['saved', 'closed'])
  assert.equal(snapshot.archivedSpaces?.length, 2)
  for (const run of snapshot.archive) {
    assert.equal(run.lanes[0].workers[0].phase, 'unknown')
    assert.equal(run.pending, false)
  }
})

test('보관한 런을 같은 상위 공간에 모으고 현재 채팅과 분리한다', () => {
  const a = entry('a', true), b = entry('b')
  a.detail.stage = 'verify'
  a.run.archived = b.run.archived = true
  const { snapshot } = studioFrame(packet({
    trees: [tree('home'), { ...tree('a'), parent: 'home' }, { ...tree('b'), parent: 'home' }],
    entries: [a, b], chats: [chat('home', true)],
  }))
  const saved = snapshot.archivedSpaces![0]
  assert.deepEqual(saved.runs, snapshot.archive)
  assert.equal(saved.name, 'home')
  assert.equal(saved.runs[0].stage, 'verify')
  assert.equal(saved.chats.length, 0)
  assert.equal(stats(saved).busy, false)
  assert.equal(snapshot.spaces[0].chats.length, 1)
  assert.equal(snapshot.spaces[0].runs.length, 0)
})

test('Studio never substitutes a different run for a missing detail', () => {
  const previous = studioFrame(packet({ trees: [tree('A')], chats: [chat('A')], entries: [entry('A')] }))
  const next = entry('A')
  next.detail = entry('B').detail
  const missing = studioFrame(packet({ trees: [tree('A')], entries: [next] }))
  assert.equal(missing.snapshot.quality, 'partial')
  assert.equal(missing.snapshot.spaces.length, 0)
  const { snapshot } = studioFrame(packet({ trees: [tree('A')], chats: null, entries: [next] }), previous)
  assert.equal(snapshot.quality, 'partial')
  assert.equal(snapshot.spaces[0].runs[0].lanes[0].workers[0].id, 'A')
})
