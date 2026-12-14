import { type Branch, stateOf } from './model'

export const BINS = 30
export function timeline(scope: Branch) {
  const hubs = scope.children
  const workers = scope.leaves.filter((l) => !l.chat)
  const timed = workers.length ? workers : scope.leaves
  const segments: { a: number; b: number; offset: number }[] = []
  // Extend both ends of each work interval for playback, then skip long idle gaps.
  for (const l of timed.slice().sort((a, b) => a.s - b.s)) {
    const last = segments.at(-1)
    if (last && l.s - 40 <= last.b + 90) last.b = Math.max(last.b, l.e + 40)
    else segments.push({ a: l.s - 40, b: l.e + 40, offset: 0 })
  }
  let length = 0
  for (const seg of segments) {
    seg.offset = length
    length += seg.b - seg.a
  }
  function timeAt(x: number) {
    for (let i = segments.length - 1; i >= 0; i--) {
      const s = segments[i]
      if (x >= s.offset) return Math.min(s.b, s.a + (x - s.offset))
    }
    return segments[0]?.a ?? 0
  }
  function positionAt(t: number) {
    for (const s of segments) {
      if (t <= s.a) return s.offset
      if (t < s.b) return s.offset + t - s.a
    }
    return length
  }
  const hist = hubs.map((h) =>
    Array.from({ length: BINS }, (_, bin) => {
      const t = timeAt(((bin + 0.5) / BINS) * length)
      return h.leaves.filter((l) => stateOf(l, t) === 1).length
    }),
  )
  const events: { t: number; k: string; color: string; text: string }[] = []
  for (const h of hubs)
    for (const l of h.leaves) {
      const item = { color: h.color, text: l.role + ' · ' + l.name }
      if (l.live || !l.chat) events.push({ ...item, t: l.s, k: 'start' })
      if (!l.live) events.push({ ...item, t: l.e, k: l.chat ? 'chat' : l.end })
    }
  events.sort((a, b) => a.t - b.t)
  let concurrency = 0,
    peak = 0
  for (const e of events
    .slice()
    .sort((a, b) => a.t - b.t || Number(a.k === 'start') - Number(b.k === 'start'))) {
    if (e.k === 'chat') continue
    concurrency += e.k === 'start' ? 1 : -1
    peak = Math.max(peak, concurrency)
  }
  const span = timed.length ? Math.max(...timed.map((l) => l.e)) - Math.min(...timed.map((l) => l.s)) : 0
  return { timeAt, positionAt, length, events, peak, hist, scale: Math.max(1, ...hist.flat()), span }
}
export type Timeline = ReturnType<typeof timeline>

const TOL = 30
export type Step = { m: Branch[]; s: number; e: number; row: number }
export function flowGroups(nodes: Branch[]) {
  const out: Step[] = []
  for (const node of nodes.slice().sort((a, b) => a.s - b.s)) {
    const cur = out.at(-1)
    // An estimated end must not pull all subsequent workers into its group.
    const end = node.est ? node.s + 2 * TOL : node.e
    if (cur && node.s < cur.e - TOL) {
      cur.m.push(node)
      cur.e = Math.max(cur.e, end)
    } else out.push({ m: [node], s: node.s, e: end, row: 0 })
  }
  return out
}
export function flowRows(groups: Step[]) {
  for (const g of groups.slice().sort((a, b) => a.s - b.s)) {
    let row = 0
    for (const h of groups) if (h !== g && h.row > row && h.e <= g.s + TOL) row = h.row
    g.row = row + 1
  }
}
