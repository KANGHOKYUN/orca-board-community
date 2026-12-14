import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { activity } from './Activity'
import { WorkspaceDetail, type WorkPanel } from './WorkspaceDetail'
import { moment, trees, type Branch } from './model'
import type { OverviewPacket } from './schema'
import { timeline } from './timeline'
import { filters, stateLabel, subset, workspaceList } from './workspaces'

const live = moment(600, true, 'open', {})
const ids = (nodes: Branch[]) => nodes.map(n => n.name)

function packet(): OverviewPacket {
  const trees = ['진행', '대화', '종료', '공백', '절전', '불명'].map((name, i) => ({
    name, id: String(i), host: 'local', kind: 'git', bot: false, archived: false,
    sleeping: i === 5 ? undefined : i === 4, parent: null,
  }))
  return {
    trees, entries: [], truncated: false, staleSince: null, missing: [],
    chats: [0,1,2,4,5].map(i => ({
      tree: String(i), id: 'c' + i, workspace: trees[i].name, title: 'Topic ' + i,
      working: i === 0, agent: 'agent', host: 'local', at: 500 - i,
    })),
  }
}

test('the inspector keeps progress for a search match and activity from other spaces in separate tabs', () => {
  const { open } = trees(packet(), 600)
  const { visible } = workspaceList(open, live, 'all', 'Topic 1')
  const track = timeline(subset(open, visible))
  const noop = () => {}
  const render = (panel: WorkPanel, target?: Branch) => renderToStaticMarkup(createElement(WorkspaceDetail, {
    panel, activity: { report: activity(open, live, true), clock: live, chatsKnown: true, chatsOk: true, jump: noop, ack: noop },
    spaces: visible, mapSpaces: visible, selected: visible[0], target, query: 'topic 1', timeline: track, position: track.length,
    show: noop, choose: noop, go: noop, close: noop, finished: false,
  }))
  const structure = render('spaces')
  assert.match(structure, /공간 열기/)
  assert.doesNotMatch(structure, /넓게 보기|지도와 함께/)
  assert.match(structure, /aria-valuenow="100"/)
  assert.doesNotMatch(structure, /Topic 0/)
  assert.doesNotMatch(structure, /data-target="true"/)
  assert.match(render('spaces', visible[0].leaves[0]), /class="work-chat" data-target="true"/)
  const running = render('now')
  assert.match(running, /Topic 0/)
  assert.doesNotMatch(running, /id="attn-list"/)
  const alerts = render('attn')
  assert.match(alerts, /지금 확인할 것이 없습니다/)
  assert.doesNotMatch(alerts, /id="now-list"/)
})

test('empty and sleeping spaces are absent from the root, filters, search, and playback', () => {
  const { open } = trees(packet(), 600)
  const board = workspaceList(open, live, 'all', '')
  assert.deepEqual(Object.keys(filters), ['active', 'all'])
  assert.deepEqual(board.counts, { active: 1, all: 4 })
  assert.equal(open.children.length, board.counts.all)
  assert.equal(open.leaves.length, 4)
  assert.ok(!open.leaves.some(n => n.name === 'Topic 4'))
  assert.equal(timeline(open).hist.length, board.counts.all)
  assert.deepEqual(ids(board.stage), ['진행'])
  assert.deepEqual(ids(board.chats), ['대화', '종료', '불명'])
  assert.deepEqual(ids(board.visible), ['진행', '대화', '종료', '불명'])
  assert.deepEqual(ids([...board.background]), ['대화', '종료', '불명'])
  assert.deepEqual(ids(workspaceList(open, live, 'active', '').visible), ['진행'])
  assert.deepEqual(workspaceList(open, live, 'all', '공백').visible, [])
  assert.deepEqual(workspaceList(open, live, 'all', 'Topic 4').visible, [])
  assert.deepEqual(workspaceList(open, moment(496, false, 'open', {}), 'all', '절전').visible, [])
  const match = workspaceList(open, live, 'all', '  TOPIC 2 ')
  assert.deepEqual(ids(match.visible), ['종료'])
  assert.equal(match.background.size, 0)
  assert.deepEqual(ids(workspaceList(open, live, 'active', 'topic 2').visible), [])
})

test('selecting a background chat preserves map order and does not duplicate its history', () => {
  const { open } = trees(packet(), 600)
  const list = workspaceList(open, live, 'all', '')
  const pin = { key: list.chats[0].key, index: -1, active: false }
  const selected = workspaceList(open, live, 'all', '', pin)
  assert.equal(stateLabel(selected.visible[0], live), '답변 중')
  assert.equal(stateLabel(selected.visible[1], live), '대화 종료')
  assert.deepEqual(selected.visible, list.visible)
  assert.deepEqual(selected.counts, list.counts)
  assert.equal(selected.visible[1], selected.selected)
})

test('완료한 런과 종료된 채팅은 전체에서만 활동 중인 공간 뒤에 나타난다', () => {
  const data = packet()
  data.entries = [{
    run: { id: 'r', conversation: { id: 'c2' }, objective: 'Review', workspaces: ['종료'] },
    detail: {
      selected_run: 'r', workers: [{ dispatchId: 'd', taskId: 't', display_state: 'done' }],
      tasks: [{ id: 't', title: 'Layout', createdAt: new Date(100000).toISOString(), completedAt: new Date(200000).toISOString() }],
      topology: { pods: [{ label: 'Client', dispatchIds: ['d'] }] },
    },
  }]
  const { open } = trees(data, 600)
  const all = workspaceList(open, live, 'all', '')
  assert.deepEqual(ids(all.visible), ['진행', '종료', '대화', '불명'])
  assert.deepEqual(ids(all.recent), ['종료'])
  assert.deepEqual(ids(all.chats), ['대화', '불명'])
  assert.deepEqual(all.visible.map(space => all.background.has(space)), [false, true, true, true])
  assert.equal(subset(open, all.visible).leaves.length, open.leaves.length)
  assert.deepEqual(ids(workspaceList(open, live, 'active', '').visible), ['진행'])
})

test('an open selection drops out on sleep and a fully sleeping board has zero totals', () => {
  const data = packet()
  const key = trees(data, 600).open.children.find(n => n.name === '대화')!.key
  for (const tree of data.trees!) tree.sleeping = true
  for (const chat of data.chats!) chat.working = false
  const { open, gone } = trees(data, 600)
  const list = workspaceList(open, live, 'all', '', { key, index: 0, active: true })
  assert.equal(list.selected, undefined)
  assert.deepEqual(list.counts, { active: 0, all: 0 })
  assert.deepEqual(list.visible, [])
  assert.deepEqual(open.leaves, [])
  assert.deepEqual(gone.children, [])
  assert.equal(timeline(open).length, 0)
  data.trees![1].sleeping = false
  assert.deepEqual(ids(trees(data, 600).open.children), ['대화'])
})

test('selection survives completion and reordering, then releases to the compact group', () => {
  const data = packet()
  const key = trees(data, 600).open.children[0].key
  const pin = { key, index: 0, active: true }
  data.trees!.reverse()
  data.chats![0].working = false
  data.chats![1].working = true
  const { open } = trees(data, 600)
  const board = workspaceList(open, live, 'active', '', pin)
  assert.equal(board.finished, true)
  assert.equal(board.counts.active, 1)
  assert.equal(board.selected, board.stage[0])
  assert.deepEqual(ids(board.stage), ['진행', '대화'])
  assert.ok(ids(workspaceList(open, live, 'all', '').chats).includes('진행'))
  data.chats![1].working = false
  const quiet = workspaceList(trees(data, 600).open, live, 'all', '')
  assert.equal(quiet.counts.active, 0)
  assert.deepEqual(ids(quiet.stage), ['진행'])
  assert.equal(quiet.visible.length, 4)
  assert.equal(quiet.background.size, 0)
})

test('보관된 런은 재생 시점의 워커를 표시하고 현재 탭의 채팅 상태를 섞지 않는다', () => {
  const data = packet()
  data.entries = [{
    run: { id: 'archive', archived: true, objective: '기록 검토', workspaces: ['보관 공간'] },
    detail: {
      selected_run: 'archive', workers: [{ dispatchId: 'd', taskId: 't', display_state: 'done' }],
      tasks: [{ id: 't', title: '이전 작업', createdAt: new Date(100000).toISOString(), completedAt: new Date(200000).toISOString() }],
      topology: { pods: [{ label: '이전 경로', dispatchIds: ['d'] }] },
    },
  }]
  const roots = trees(data, 600)
  const archive = roots.gone
  const clock = moment(150, false, 'gone', {})
  const list = workspaceList(archive, clock, 'active', '이전 경로')
  const space = list.visible[0]
  const pin = { key: space.key, index: 0, active: true }
  assert.equal(workspaceList(archive, clock, 'active', '', pin).selected, space)
  assert.equal(workspaceList(archive, moment(600, true, 'gone', {}), 'active', '').visible.length, 0)
  const track = timeline(archive)
  const noop = () => {}
  const render = (panel: WorkPanel) => renderToStaticMarkup(createElement(WorkspaceDetail, {
    panel, activity: { report: activity(archive, clock, false), clock, chatsKnown: false, chatsOk: false, jump: noop, ack: noop },
    spaces: list.visible, mapSpaces: list.visible, selected: space, query: '', timeline: track, position: track.positionAt(clock.t),
    show: noop, choose: noop, go: noop, close: noop, finished: false,
  }))
  const structure = render('spaces')
  assert.match(structure, /aria-expanded="true"/)
  assert.match(structure, /공간 열기/)
  assert.match(structure, /기록 검토/)
  const running = render('now')
  assert.match(running, /이전 작업/)
  assert.doesNotMatch(running, /Topic 0|채팅 상태를 받지 못했습니다/)
})

test('sleep requires the entire group to be idle and never hides an active chat', () => {
  const data = packet()
  const group = data.trees![4]
  const child = { ...group, id: 'child', parent: group.id, sleeping: undefined as boolean | undefined }
  data.trees!.unshift(child)
  const visible = () => ids(trees(data, 600).open.children).includes(group.name)
  assert.equal(visible(), true)
  child.sleeping = false
  assert.equal(visible(), true)
  child.sleeping = true
  assert.equal(visible(), false)
  data.chats!.find(c => c.tree === group.id)!.working = true
  assert.equal(visible(), true)
  assert.ok(ids(workspaceList(trees(data, 600).open, live, 'active', '').stage).includes('절전'))
})

test('an older overview response still supports search and does not infer sleep from inactivity', () => {
  const data = packet()
  delete data.trees
  const { open } = trees(data, 600)
  const list = workspaceList(open, live, 'all', 'Topic 4')
  assert.equal(list.counts.all, 5)
  assert.deepEqual(ids(list.stage), ['절전'])
  assert.equal(list.stage[0].sleeping, undefined)
})

test('host and lead identity resolve duplicate names and unassigned run questions take priority', () => {
  const data = packet()
  data.trees!.push({ ...data.trees![0], host: 'different', sleeping: true })
  data.chats![0].host = 'different'
  data.chats![0].working = false
  data.entries = [{
    run: { id: 'r', conversation: { id: 'c0' }, objective: 'Review', workspaces: ['진행'] },
    detail: {
      selected_run: 'r', workers: [{ dispatchId: 'd', taskId: 't', display_state: 'done' }],
      tasks: [{ id: 't', title: 'Layout', createdAt: new Date(100000).toISOString(), completedAt: new Date(200000).toISOString() }],
      topology: { pods: [{ label: 'Client', dispatchIds: ['d'] }] },
      messages: [{ type: 'question', id: 'message' }],
    },
  }]
  const { open } = trees(data, 600)
  for (const term of ['Review', 'client', 'layout', 'topic 0']) {
    const list = workspaceList(open, live, 'active', term)
    assert.equal(list.stage.length, 1)
    assert.equal(list.stage[0].host, 'different')
    assert.equal(stateLabel(list.stage[0], live), '답 대기')
  }
  assert.equal(workspaceList(open, moment(550, false, 'open', {}), 'active', '').counts.active, 0)
  assert.equal(open.children.filter(space => space.name === '진행').length, 1)
  assert.ok(open.children.every(space => space.leaves.length))
  data.entries[0].detail.messages = []
  const idle = trees(data, 600).open
  assert.equal(idle.runs, 0)
  assert.equal(idle.leaves.filter(n => !n.chat).length, 0)
  assert.equal(idle.children.some(n => n.host === 'different'), false)
  assert.equal(activity(idle, live, true).alerts.length, 0)
  data.entries[0].detail.workers![0].active = true
  assert.equal(trees(data, 600).open.runs, 1)
})
