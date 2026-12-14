import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { handleWindowKey } from './window'

test('F11은 기본 전체 화면을 차단하고 길게 눌러도 창 크기를 한 번만 전환한다', (t) => {
  Object.defineProperty(globalThis, 'window', { value: {}, configurable: true })
  t.after(() => { Reflect.deleteProperty(globalThis, 'window') })
  mockWindows('main')
  const commands: string[] = []
  mockIPC((command) => { commands.push(command) })

  function press(key: string, options: KeyboardEventInit = {}) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key, ...options })
    handleWindowKey(event as KeyboardEvent)
    return event.defaultPrevented
  }

  assert.equal(press('F11'), true)
  assert.equal(press('F11', { repeat: true }), true)
  assert.equal(press('F11', { ctrlKey: true }), false)
  assert.equal(press('Escape'), false)
  assert.deepEqual(commands, ['plugin:window|toggle_maximize'])
})
