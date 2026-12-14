import assert from 'node:assert/strict'
import test from 'node:test'
import { spaceKey } from '../metrics'
import type { Run, Worker, Workspace } from '../types'
import { studioRows } from './studioRows'
import { activityLists, resolveChoice, sortedLanes, sortedWorkers } from './studioSelection'

const worker = (id: string, phase: Worker['phase'], questions: string[] = []): Worker => ({
  id, title: id, role: '검증', model: 'Orch Neon', phase, start: 1000, end: null, questions,
})
const run: Run = {
  id: 'run', title: '정산', lead: '지휘', leadId: 'lead', created: 1000,
  coordinating: true, pending: false, archived: false, questions: ['지휘 질문'],
  lanes: [
    { id: 'idle', name: '완료', workers: [worker('finished', 'done')] },
    { id: 'active', name: '구현', workers: [worker('live', 'running')] },
    { id: 'alert', name: '검토', workers: [
      worker('done', 'done'), worker('ask', 'running', ['계약 질문', '추가 질문']), worker('failure', 'failed'),
    ] },
  ],
}
const space: Workspace = {
  id: 'same', host: 'local', name: '공간', kind: 'git',
  runs: [{ ...run, id: 'previous', coordinating: false, lanes: [], questions: [] }, run],
  chats: [{ id: 'standalone', title: '단독', working: true, model: 'Codex', at: 2000 }],
}
const remote = { ...space, host: 'remote', runs: [] }

test('실행은 워커와 단독 채팅을 세고 확인은 지휘 질문과 확인할 워커를 중복 없이 센다', () => {
  const lists = activityLists([space])
  assert.equal(lists.running.length, 3)
  assert.deepEqual(lists.issues.map(i => i.title), ['지휘 질문', '계약 질문', 'failure'])
  assert.equal(lists.running.filter(i => i.model === 'Orch Neon').length, 2)
  assert.equal(resolveChoice([space], lists.issues[1].target)?.worker?.questions.length, 2)
  assert.equal(resolveChoice([space], lists.issues[0].target)?.run, run)
})

test('폴링 후 런과 트리 순서가 바뀌어도 같은 워커의 최신 상태를 연다', () => {
  const item = activityLists([space]).running.find(i => i.title === 'live')!
  const done = worker('live', 'done')
  const next = { ...space, runs: [{ ...run, lanes: [{ ...run.lanes[1], workers: [done] }, run.lanes[2]] }] }
  assert.equal(resolveChoice([remote, next], item.target)?.worker, done)
  assert.equal(resolveChoice([space], { run: 'run', lane: 'missing' })?.worker?.id, 'ask')
  assert.equal(resolveChoice([space], null), undefined)
  assert.equal(resolveChoice([], item.target), undefined)
})

test('같은 ID의 원격 채팅과 런에 섞인 단독 채팅도 올바른 공간으로 연결한다', () => {
  const chats = activityLists([remote, space]).running.filter(i => 'chat' in i.target)
  assert.equal(new Set(chats.map(i => i.key)).size, 2)
  for (const item of chats) {
    const match = resolveChoice([remote, space], item.target)
    assert.equal(match?.space, item.space)
    assert.equal(match?.chat?.id, 'standalone')
    assert.equal(match?.run, undefined)
  }
  assert.equal(resolveChoice([remote, space], { space: spaceKey(space) })?.run, run)
})

test('확인이 필요한 트리와 워커부터 보여주고 원본은 변경하지 않는다', () => {
  assert.deepEqual(sortedLanes(run).map(l => l.id), ['alert', 'active', 'idle'])
  assert.deepEqual(sortedWorkers(run.lanes[2]).map(w => w.id), ['ask', 'failure', 'done'])
  assert.equal(run.lanes[0].id, 'idle')
  assert.equal(run.lanes[2].workers[0].id, 'done')
  for (const q of ['orch neon', '검증', '계약 질문', '지휘 질문']) {
    assert.deepEqual(studioRows([remote, space], 'all', q).rows.map(r => r.space), [space])
  }
})
