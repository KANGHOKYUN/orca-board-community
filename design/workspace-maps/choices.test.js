import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readSkin, names} from './choices.js'

test('선택한 일곱 스킨만 표시하고 기기 저장값보다 직접 링크를 우선한다', () => {
  assert.deepEqual([...names.keys()], ['2','4b','8','9','9b','deep','amazon'])
  assert.equal(readSkin('?map=keep&skin=4b', 'deep'), '4b')
  assert.equal(readSkin('', '9b'), '9b')
  for (const removed of ['3','4','isles','coral','toString']) {
    assert.equal(readSkin('?skin='+removed, 'amazon'), 'amazon')
    assert.equal(readSkin('?skin='+removed, removed), 'deep')
  }
})
