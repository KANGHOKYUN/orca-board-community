import { t as tr, locale } from './i18n'
import { create } from 'zustand'
import { studioFrame } from './data/studio'
import { linkedRun, readBoard } from './transport'
import type { Snapshot } from './types'
import type { Inspect } from './metrics'
import type { Choice } from './visual/studioSelection'

export type Filter = 'busy' | 'all'
type Route = { spaceId?: string; runId?: string; playback?: boolean; archive?: boolean }
function fromLocation(): Route {
  const p = new URLSearchParams(location.search)
  const runId = linkedRun(location.search)
  return {
    spaceId: history.state?.spaceId,
    runId,
    playback: !!runId && p.get('view') === 'history',
    archive: p.get('archive') === '1',
  }
}

type Board = {
  route: Route
  filter: Filter
  query: string
  choice?: Choice | null
  select: (choice: Choice | null, reveal?: boolean) => void
  inspect?: Inspect
  snapshot?: Snapshot
  loading: boolean
  frozen: boolean
  refreshing: boolean
  filterBy: (filter: Filter) => void
  search: (query: string) => void
  show: (inspect?: Inspect) => void
  freeze: () => void
  go: (route: Route) => void
}
export const useBoard = create<Board>((set, get) => ({
  route: fromLocation(),
  filter: 'all',
  query: '',
  loading: true,
  refreshing: false,
  frozen: false,
  select: (choice, reveal) => set(reveal ? { choice, filter: 'all', query: '' } : { choice }),
  filterBy: (filter) => set({ filter }),
  search: (query) => set({ query }),
  show: (inspect) => set({ inspect }),
  freeze: () => set((s) => ({ frozen: !s.frozen })),
  go: (next) => {
    const route = { archive: get().route.archive, ...next }
    const url = new URL(location.href)
    url.search = url.searchParams.has('lang') ? '?lang=' + locale : ''
    if (route.archive) url.searchParams.set('archive', '1')
    if (route.runId) url.searchParams.set('run', route.runId)
    if (route.playback) url.searchParams.set('view', 'history')
    history.pushState({ spaceId: route.spaceId }, '', url)
    set(navigate(route))
    window.scrollTo(0, 0)
  },
}))

function navigate(route: Route): Partial<Board> {
  const reset = route.archive !== useBoard.getState().route.archive
  return { route, inspect: undefined, ...(reset && { choice: undefined, query: '', filter: 'all' as const }) }
}

let previous: ReturnType<typeof studioFrame> | undefined
let pending: AbortController | undefined
let restoring = false

export async function refresh(force = false) {
  if (pending) {
    if (!force) return
    pending.abort()
  }
  const controller = new AbortController()
  pending = controller
  useBoard.setState({ refreshing: true })
  try {
    const packet = await readBoard(force, AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]))
    if (controller.signal.aborted) return
    previous = studioFrame(packet, previous)
    restoring = !!packet.restoring
    useBoard.setState({ snapshot: previous.snapshot })
  } catch {
    if (controller.signal.aborted) return
    const prev = useBoard.getState().snapshot
    useBoard.setState({
      snapshot: {
        spaces: prev?.spaces ?? [],
        archive: prev?.archive ?? [],
        archivedSpaces: prev?.archivedSpaces,
        updated: prev?.updated ?? null,
        quality: prev ? 'stale' : 'unknown',
        warnings: [tr('보드 연결이 지연되고 있습니다.', 'The board connection is delayed.')],
      },
    })
  } finally {
    if (pending === controller) {
      pending = undefined
      useBoard.setState({ refreshing: false, loading: false })
    }
  }
}
export function observe() {
  const poll = () => {
    const { frozen, inspect, route } = useBoard.getState()
    if (document.hidden || frozen || inspect || (route.playback && !restoring)) return
    void refresh()
  }
  const back = () => useBoard.setState(navigate(fromLocation()))
  const unsubscribe = useBoard.subscribe((next, prev) => {
    if (next.route.runId !== prev.route.runId) {
      // The API includes bookmarked runs beyond the recent window only while requested.
      const id = next.route.runId
      const snap = next.snapshot
      const known = snap && [...snap.spaces.flatMap((s) => s.runs), ...snap.archive].some((r) => r.id === id && !r.pending)
      if (id && (!known || pending)) {
        void refresh(true)
        return
      }
    }
    if ((prev.frozen && !next.frozen) || (prev.inspect && !next.inspect) ||
        (prev.route.playback && !next.route.playback)) poll()
  })
  let timer: number
  let stopped = false
  const schedule = () => {
    if (stopped) return
    timer = window.setTimeout(() => {
      poll()
      schedule()
    }, restoring ? 3000 : 15000)
  }
  window.addEventListener('popstate', back)
  document.addEventListener('visibilitychange', poll)
  void refresh().then(schedule)
  return () => {
    stopped = true
    unsubscribe()
    pending?.abort()
    pending = undefined
    window.clearTimeout(timer)
    window.removeEventListener('popstate', back)
    document.removeEventListener('visibilitychange', poll)
  }
}
