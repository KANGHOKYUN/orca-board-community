import type { Worker } from '../types'

export function clockFor(workers: Worker[], now: number) {
  const spans = workers
    .flatMap((w) => {
      const end = w.end ?? (w.phase === 'running' ? now : null)
      return w.start && end && end > w.start ? [{ start: w.start, end, open: !w.end }] : []
    })
    .sort((a, b) => a.start - b.start)
  const parts: { start: number; end: number; offset: number }[] = []
  for (const span of spans) {
    const p = parts.at(-1)
    if (!p || span.start > p.end + 90000) parts.push({ ...span, offset: p ? p.offset + p.end - p.start : 0 })
    else p.end = Math.max(p.end, span.end)
  }
  const last = parts.at(-1)
  const duration = last ? last.offset + last.end - last.start : 0
  const position = (ms: number) => {
    const p = parts.findLast((b) => ms >= b.start)
    return p ? p.offset + Math.min(ms, p.end) - p.start : 0
  }
  const at = (pos: number) => {
    const p = parts.findLast((b) => pos >= b.offset) ?? parts[0]
    return p ? Math.max(p.start, Math.min(p.end, p.start + pos - p.offset)) : now
  }
  // A single time has one step even when a worker ends at another's start.
  const changes = new Map<number, number>()
  for (const { start, end, open } of spans) {
    changes.set(start, (changes.get(start) ?? 0) + 1)
    changes.set(end, (changes.get(end) ?? 0) - (open ? 0 : 1))
  }
  let n = 0,
    peak = 0
  const values = [...changes.entries()]
    .sort(([a], [b]) => a - b)
    .map(([ms, diff]) => {
      n += diff
      peak = Math.max(peak, n)
      return { ms, pos: position(ms), n }
    })
  return { at, position, parts, duration, values, peak }
}
export type Clock = ReturnType<typeof clockFor>
export function phaseAt(w: Worker, t: number) {
  if (!w.start || t < w.start) return null
  if (w.end && t >= w.end) return w.phase
  return w.end || w.phase === 'running' ? 'running' : 'unknown'
}
