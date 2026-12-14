import { jobs, order, spaceKey, stats } from '../metrics'
import type { Filter } from '../state'
import type { Workspace } from '../types'

export function studioOrder(a: Workspace, b: Workspace) {
  const x = stats(a), y = stats(b)
  return +y.busy - +x.busy ||
    +!!b.runs.length - +!!a.runs.length ||
    y.running - x.running || y.issues - x.issues || order(a, b)
}

function matches(space: Workspace, needle: string) {
  const includes = (value: string) => value.toLocaleLowerCase().includes(needle)
  return (
    includes(space.name) ||
    includes(space.host) ||
    space.chats.some((chat) => includes(chat.title) || includes(chat.model)) ||
    space.runs.some(
      (run) =>
        includes(run.title) ||
        includes(run.lead) ||
        run.questions.some(includes) ||
        run.lanes.some((lane) => includes(lane.name)) ||
        jobs(run).some((worker) => [worker.title, worker.model, worker.role, ...worker.questions].some(includes)),
    )
  )
}

// Assign the shared ordinal only after filtering. The name alone is not a stable identity.
export function studioRows(spaces: Workspace[], filter: Filter, query: string) {
  const needle = query.trim().toLocaleLowerCase()
  const names = new Map<string, number>()
  let busyCount = 0
  const rows = spaces
    .filter((space) => {
      names.set(space.name, (names.get(space.name) ?? 0) + 1)
      const { busy } = stats(space)
      if (busy) busyCount++
      return (filter === 'all' || busy) && (!needle || matches(space, needle))
    })
    .sort(studioOrder)
    .map((space, index) => ({
      space,
      key: spaceKey(space),
      ordinal: String(index + 1).padStart(2, '0'),
      duplicate: (names.get(space.name) ?? 0) > 1,
    }))
  return { rows, busyCount }
}
