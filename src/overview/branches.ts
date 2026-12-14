import { type Branch, collapse } from './model'
import { flowGroups, flowRows } from './timeline'

const MAX_FAN = 5,
  RECENT = 8

export function branches(scope: Branch, expanded: boolean) {
  const hubs = scope.children
  const innermost = hubs.every((h) => h.kind === 'worker' && !h.chat)
  if (innermost) {
    const steps = flowGroups(hubs)
    const folding = steps.length > RECENT + 1
    const cut = folding && !expanded ? steps.length - RECENT : 0
    const visible = steps.slice(cut)
    visible.forEach((g, i) => (g.row = i + (folding ? 2 : 1)))
    const width = Math.max(1, ...visible.map((g) => g.m.length))
    return {
      mode: 'workers' as const,
      parallel: width > 1,
      tracks: 'minmax(' + width * 8 + 'rem, 1fr)',
      visible,
      folding,
      cut,
    }
  }
  if (hubs.length > MAX_FAN || hubs.every((h) => h.kind === 'worker'))
    return { mode: 'list' as const, parallel: false }
  const kids = hubs.map((h) => (h.kind === 'worker' ? [] : collapse(h).children))
  const cols = kids.map(flowGroups)
  const align = scope.kind === 'run'
  if (align) flowRows(cols.flat())
  const columns = cols.map((groups) => {
    let at = groups.length,
      count = 0
    while (at > 0 && (at === groups.length || count + groups[at - 1].m.length <= RECENT))
      count += groups[--at].m.length
    const cut = groups.slice(0, at).reduce((n, g) => n + g.m.length, 0)
    const steps = groups.slice(at)
    const width = Math.max(1, ...steps.map((g) => g.m.length))
    return { steps, cut, width }
  })
  if (align) {
    const used = [...new Set(columns.flatMap((c) => c.steps.map((s) => s.row)))].sort((a, b) => a - b)
    const start = columns.some((c) => c.cut) ? 2 : 1
    for (const col of columns) for (const step of col.steps) step.row = used.indexOf(step.row) + start
  } else for (const col of columns) col.steps.forEach((g, i) => (g.row = i + (col.cut ? 2 : 1)))
  const tracks = columns
    .map(
      ({ width }) => 'minmax(' + (width > 1 ? width * 6 + 0.75 : 7.5) + 'rem, ' + Math.max(1.5, width) + 'fr)',
    )
    .join(' ')
  return {
    mode: 'columns' as const,
    parallel: columns.some((c) => c.width > 1),
    tracks,
    kids: kids.flat(),
    columns,
  }
}
