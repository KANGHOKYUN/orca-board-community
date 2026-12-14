import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Catalog, Workspace } from '../types'
import { buildBoard, readDetail, type StateData, type StateRun } from './normalize'

type Tree = Catalog['trees'][number]
const tree = (id: string, more: Partial<Tree> = {}): Tree => ({
  id,
  host: 'local',
  parent: null,
  name: id,
  kind: 'git',
  bot: false,
  archived: false,
  ...more,
})
const chat = (
  id: string,
  at: string,
  more: Partial<Catalog['chats'][number]> = {},
): Catalog['chats'][number] => ({
  id,
  tree: at,
  host: 'local',
  title: 'chat ' + id,
  working: false,
  model: 'claude',
  at: 5,
  ...more,
})
const catalog = (trees: Tree[], chats: Catalog['chats'] = [], more: Partial<Catalog> = {}): Catalog => ({
  trees,
  chats,
  truncated: false,
  ...more,
})
const run = (id: string, more: Partial<StateRun> = {}): StateRun => ({
  id,
  objective: 'goal ' + id,
  archived: false,
  created_at: '2026-12-12 10:00:00',
  ...more,
})

type Row = NonNullable<StateData['workers']>[number]
/** One worker per entry, with the task and the pod the server derives from it. */
function detail(workers: Row[], more: Partial<StateData> = {}): StateData {
  const rows = workers.map((w, i) => ({
    dispatchId: 'ctx' + i,
    taskId: 'task' + i,
    hostId: 'local',
    workspaceId: 'A',
    workspace: 'A',
    active: false,
    liveness: 'exited',
    outcome: 'succeeded',
    display_state: 'done',
    model: 'opus',
    ...w,
  }))
  const pods = new Map<string, string[]>()
  for (const { workspaceId, dispatchId } of rows) {
    const id = workspaceId ?? ''
    pods.set(id, [...(pods.get(id) ?? []), dispatchId])
  }
  return {
    workers: rows,
    tasks: rows.map((w) => ({
      id: w.taskId,
      title: 'title ' + w.taskId,
      role: 'build',
      done: !w.active,
      dispatchId: w.dispatchId,
      createdAt: '2026-12-12 10:00:00',
      completedAt: w.active ? null : '2026-12-12T10:05:00Z',
    })),
    messages: [],
    section_errors: {},
    error: null,
    archived: false,
    topology: {
      pods: [...pods].map(([id, dispatchIds]) => ({
        key: id,
        label: 'pod ' + id,
        workspaceId: id,
        dispatchIds,
      })),
    },
    ...more,
  }
}
const running: Row = { active: true, liveness: 'live', outcome: 'in_progress', display_state: 'running' }

function board(input: { catalog: Catalog; runs?: StateRun[]; details?: Record<string, StateData> }) {
  const details = new Map(Object.entries(input.details ?? {}).map(([id, data]) => {
    const value = readDetail(data)
    assert.ok(value)
    return [id, { ...value, saved: '' }]
  }))
  return buildBoard({ ...input.catalog, rows: input.runs ?? [], details })
}

type Snapshot = ReturnType<typeof buildBoard>

const space = (s: Snapshot, id: string, host = 'local'): Workspace => {
  const found = s.spaces.find((w) => w.id === id && w.host === host)
  assert.ok(found, `workspace ${host} ${id}`)
  return found
}
const runs = (s: Snapshot) => s.spaces.flatMap((w) => w.runs)

test('53 rows fold into their 40 top-level workspaces', () => {
  const roots = Array.from({ length: 40 }, (_, i) => tree('root' + i))
  const children = Array.from({ length: 13 }, (_, i) =>
    tree('child' + i, { parent: i === 12 ? 'child0' : i % 2 ? 'root' + i : 'worktree:root' + i }),
  )
  const s = board({ catalog: catalog([...children, ...roots], [chat('deep', 'worktree:child12'), chat('top', 'root3')]) })
  assert.equal(s.spaces.length, 40)
  assert.deepEqual(
    space(s, 'root0').chats.map((c) => c.id),
    ['deep'],
  )
  assert.deepEqual(
    space(s, 'root3').chats.map((c) => c.id),
    ['top'],
  )
  assert.ok(s.spaces.every((w) => !w.unresolved))
})

test('the same ID on two hosts stays two workspaces, and an unknown host is not guessed', () => {
  const s = board({
    catalog: catalog(
      [
        tree('A'),
        tree('A', { host: 'remote' }),
        tree('kid', { host: 'remote', parent: 'A' }),
        tree('only', { host: 'remote' }),
      ],
      [
        chat('l', 'A'),
        chat('r', 'kid', { host: 'remote' }),
        chat('unclear', 'A', { host: '' }),
        chat('clear', 'only', { host: '' }),
      ],
    ),
    runs: [run('r1')],
    details: { r1: detail([{ hostId: 'remote' }, { hostId: 'remote' }, { hostId: 'local' }]) },
  })
  assert.deepEqual(
    space(s, 'A').chats.map((c) => c.id),
    ['l'],
  )
  assert.deepEqual(
    space(s, 'A', 'remote').chats.map((c) => c.id),
    ['r'],
  )
  assert.deepEqual(
    space(s, 'only', 'remote').chats.map((c) => c.id),
    ['clear'],
  )
  assert.deepEqual(
    s.spaces.filter((w) => w.unresolved).flatMap((w) => w.chats.map((c) => c.id)),
    ['unclear'],
  )
  const [r1] = space(s, 'A', 'remote').runs
  assert.deepEqual(
    r1!.lanes.map((l) => l.workers.length),
    [2, 1],
  )
  assert.equal(new Set(r1!.lanes.map((l) => l.id)).size, 2)
})

test('broken lineage keeps its rows and bot homes are left out', () => {
  const s = board({
    catalog: catalog(
      [
        tree('orphan', { parent: 'gone' }),
        tree('x', { parent: 'y' }),
        tree('y', { parent: 'x' }),
        tree('bot', { bot: true }),
        tree('made-by-bot', { parent: 'bot' }),
      ],
      [chat('b', 'bot'), chat('lost', 'deleted')],
    ),
    runs: [run('r1', { workspaces: ['bot'] }), run('r2', { workspaces: ['orphan'] })],
    details: { r1: detail([{ workspaceId: 'bot' }]) },
  })
  assert.deepEqual(
    s.spaces.map((w) => [w.name, !!w.unresolved]),
    [
      ['orphan', true],
      ['x', true],
      ['y', true],
      ['made-by-bot', false],
      ['deleted', true],
    ],
  )
  assert.deepEqual(
    runs(s).map((r) => r.id),
    ['r2'],
  )
  assert.deepEqual(
    s.spaces.flatMap((w) => w.chats.map((c) => c.id)),
    ['lost'],
  )
})

test('a run follows its lead chat, then its workers, then a name only one workspace has', () => {
  const trees = [tree('A'), tree('B'), tree('C', { name: 'same' }), tree('D', { name: 'same' })]
  const input = {
    catalog: catalog(trees, [chat('lead', 'B', { working: true }), chat('solo', 'B')]),
    runs: [
      run('new', { conversation: { id: 'lead', title: 'old title' }, created_at: '2026-12-12T11:00:00Z' }),
      run('old', { conversation: { id: 'lead' } }),
      run('pods', { workspaces: ['B'], conversation: { id: 'closed', title: 'closed chat' } }),
      run('name', { workspaces: ['B'] }),
      run('twins', { workspaces: ['same'], workspace_open: false } as Partial<StateRun>),
    ],
    details: { new: detail([{}]), pods: detail([{ workspaceId: 'worktree:A' }]) },
  }
  const s = board(input)
  const b = space(s, 'B')
  assert.deepEqual(
    b.runs.map((r) => [r.id, r.coordinating]),
    [
      ['new', true],
      ['old', false],
      ['name', false],
    ],
  )
  assert.equal(b.runs[0]!.lead, 'chat lead')
  assert.deepEqual(
    b.chats.map((c) => c.id),
    ['solo'],
  )
  assert.deepEqual(
    space(s, 'A').runs.map((r) => [r.id, r.lead]),
    [['pods', 'closed chat']],
  )
  // Closed is not archived, and two workspaces with one name are not told apart by it.
  assert.deepEqual(
    s.spaces.filter((w) => w.unresolved).map((w) => [w.name, w.runs[0]?.id]),
    [['same', 'twins']],
  )
  assert.equal(s.archive.length, 0)

  const cut = board({ ...input, catalog: catalog([tree('B')], [], { truncated: true }) })
  assert.ok(cut.spaces.find((w) => w.runs.some((r) => r.id === 'name'))!.unresolved)
})

test('an archived workspace leaves with its finished runs but not while something in it works', () => {
  const input = {
    catalog: catalog([tree('A', { archived: true }), tree('kid', { parent: 'A' })]),
    runs: [run('r1', { workspaces: ['A'] })],
    details: { r1: detail([running]) },
  }
  assert.deepEqual(
    board(input).spaces.map((w) => w.id),
    ['A', 'kid'],
  )
  input.details.r1 = detail([{}])
  const s = board(input)
  assert.deepEqual(
    s.spaces.map((w) => w.id),
    ['kid'],
  )
  assert.deepEqual(
    s.archive.map((r) => [r.id, r.archived]),
    [['r1', true]],
  )
})
