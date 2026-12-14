import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveLocale } from '../i18n'

test('언어 링크가 저장된 언어보다 우선하며 지원하지 않는 값은 무시한다', () => {
  assert.equal(resolveLocale('en', 'ko'), 'en')
  assert.equal(resolveLocale('ko', 'en'), 'ko')
  assert.equal(resolveLocale(null, 'en'), 'en')
  assert.equal(resolveLocale('unknown', 'en'), 'en')
  assert.equal(resolveLocale('unknown', 'other'), 'ko')
  assert.equal(resolveLocale(), 'ko')
})
