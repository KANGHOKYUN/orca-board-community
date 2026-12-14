import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { UsageSummary } from './AccountUsage'
import type { UsagePacket, UsageProvider, UsageWindow } from './schema'

const now = Date.UTC(2026, 0, 1)
const weekly: UsageWindow = { name: '주간', usedPercent: 0, resetsAt: now + 3_600_000 }
const codex: UsageProvider = { name: 'Codex', failed: false, updatedAt: now, windows: [weekly] }
const failed: UsageProvider = { name: 'Claude', failed: true, updatedAt: null, windows: [] }

function summary(packet?: UsagePacket) {
  return renderToStaticMarkup(createElement(UsageSummary, { packet, now })).replace(/<[^>]*>/g, ' ')
}

test('account usage separates zero, missing, failed and pending readings', () => {
  assert.match(summary(), /조회 중/)
  assert.match(summary({ providers: [], unavailable: true }), /조회 실패/)
  assert.match(summary({ providers: [], unavailable: false }), /정보 없음/)
  assert.match(summary({ providers: [failed], unavailable: false }), /조회 실패/)
  const label = summary({ providers: [codex, failed], unavailable: false })
  assert.match(label, /Codex.*주간.*0%.*초기화/)
  assert.doesNotMatch(label, /5시간|Claude/)
})

test('expired limits disappear at the reset boundary without altering other windows', () => {
  const session = { name: '5시간', usedPercent: 94.5, resetsAt: now }
  const old = { ...codex, windows: [session] }
  assert.match(summary({ providers: [old], unavailable: false }), /갱신 대기/)
  const label = summary({ providers: [{ ...old, windows: [session, weekly] }], unavailable: false })
  assert.doesNotMatch(label, /94.5%|5시간/)
  assert.match(label, /주간.*0%/)
})

test('separate limits are shown without summing account or time windows', () => {
  const short = { name: '5시간', usedPercent: 91.2, resetsAt: null }
  const label = summary({ providers: [
    { ...codex, windows: [short, weekly] },
    { ...codex, name: 'Claude', windows: [{ ...weekly, usedPercent: 100 }] },
  ], unavailable: false })
  assert.match(label, /Codex.*5시간.*91\.2%.*주간.*0%.*Claude.*주간.*100%/)
})
