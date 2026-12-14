import assert from 'node:assert/strict'
import test from 'node:test'
import type { Run, Workspace } from '../types'
import { studioRows } from './studioRows'

function chat(id: string, working = false): Workspace {
  return {
    id, name: id, host: 'local', kind: 'space', runs: [],
    chats: [{ id, title: '대화 ' + id, working, model: '', at: null }],
  }
}

const run: Run = {
  id: 'r1', title: '검토', leadId: 'lead', lead: '작업 범위', coordinating: false,
  archived: false, pending: false, created: null, questions: ['확인 요청'],
  lanes: [{ id: 'lane', name: 'Feature-X', workers: [] }],
}

test('실행 중 채팅이 먼저 오고 여러 런이 달린 공간에도 번호를 하나만 부여한다', () => {
  const group = { ...chat('A'), runs: [run, { ...run, id: 'r2', lanes: [] }] }
  const source = [group, chat('B'), chat('Z', true)]
  const { rows, busyCount } = studioRows(source, 'all', '')
  assert.equal(busyCount, 1)
  assert.deepEqual(rows.map(({ ordinal, space }) => [ordinal, space.id, space.runs.length]), [
    ['01', 'Z', 0], ['02', 'A', 2], ['03', 'B', 0],
  ])
  assert.equal(source[0], group)
  assert.deepEqual(studioRows(source, 'busy', '').rows.map((row) => row.space.id), ['Z'])
  const found = studioRows(source, 'all', '  FEATURE-x  ')
  assert.equal(found.rows.length, 1)
  assert.equal(found.rows[0].space, group)
  assert.equal(found.rows[0].ordinal, '01')
  assert.equal(found.busyCount, 1)
})

test('동일 이름 공간은 호스트로 구별하며 검색과 정렬 이후에도 같은 키를 쓴다', () => {
  const spaces = [chat('A'), { ...chat('A'), host: 'remote' }]
  const { rows } = studioRows(spaces, 'all', '')
  assert.deepEqual(rows, studioRows([...spaces].reverse(), 'all', '').rows)
  assert.notEqual(rows[0].key, rows[1].key)
  const [found] = studioRows(spaces, 'all', 'remote').rows
  assert.ok(found.duplicate)
  assert.equal(found.key, rows.find(({ space }) => space.host === 'remote')?.key)
})

test('긴 목록에서 세 자리 이후에도 연속 번호를 유지한다', () => {
  const spaces = Array.from({ length: 105 }, (_, i) => chat(String(i), i % 3 === 0))
  const { rows } = studioRows(spaces, 'all', '')
  assert.equal(rows.length, spaces.length)
  assert.deepEqual(rows.slice(98, 101).map((row) => row.ordinal), ['99', '100', '101'])
})
