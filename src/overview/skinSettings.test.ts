import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { motionKey, names, preferenceKey, readMotion, readSkin } from './skins/choices'

test('개요는 선택한 일곱 스킨을 복원하고 알 수 없는 값은 입체 바다로 되돌린다', () => {
  assert.deepEqual([...names.values()], ['유리 원자', '우주 유영', '빛의 피질', '수상돌기', '세계수', '입체 바다', '아마존 정글'])
  assert.equal(preferenceKey, 'orca-board.saved-map.v1')
  for (const id of names.keys()) assert.equal(readSkin('', id), id)
  for (const bad of [null, '', 'coral', 'undefined', 'toString', '__proto__']) {
    assert.equal(readSkin('', bad), 'deep')
  }
})

test('공유 링크의 스킨 값이 유효할 때만 저장한 스킨보다 우선한다', () => {
  assert.equal(readSkin('?skin=4b&tree=atlas', 'amazon'), '4b')
  assert.equal(readSkin('?skin=3', '9b'), '9b')
  assert.equal(readSkin('?tree=atlas', '2'), '2')
})

test('영문으로 새로 열어도 스킨 식별자를 유지하고 생물과 상태를 함께 번역한다', () => {
  // Labels are initialized on document load, so open a separate module graph.
  const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    globalThis.window = { location: { search: '?lang=en&skin=deep' } }
    const { names, readSkin } = await import('./choices.ts')
    const { species, marine } = await import('./coral/patterns.js')
    const { mapText } = await import('./mapText.ts')
    const skin = readSkin(window.location.search, 'amazon')
    const manta = species[marine.manta]
    console.log(JSON.stringify([[...names.keys()], names.get(skin), manta.name, manta.follower,
      mapText.heading('gone'), mapText.activity(4)]))
  `], { cwd: new URL('./skins/', import.meta.url), encoding: 'utf8' })
  assert.deepEqual(JSON.parse(output), [
    [...names.keys()], '3D Ocean', 'Manta ray', 'Baby rays', 'Archived workspaces', '4 running',
  ])
})

test('지도 움직임의 기본값은 시스템 설정을 따르고 직접 고른 값은 스킨과 따로 기억한다', () => {
  assert.notEqual(motionKey, preferenceKey)
  for (const reduced of [true, false]) {
    assert.equal(readMotion(null, reduced), reduced)
    assert.equal(readMotion('invalid', reduced), reduced)
    assert.equal(readMotion('on', reduced), false)
    assert.equal(readMotion('off', reduced), true)
  }
})
