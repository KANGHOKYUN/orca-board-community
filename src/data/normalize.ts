import { t as tr } from '../i18n'
import type { Catalog, Chat, Lane, Phase, Run, Worker, Workspace } from '../types.js'

// Only the parts of /api/state the board reads. Every field can be missing in older records.
export interface StateRun {
  id: string
  objective?: string | null
  archived?: boolean
  saved_at?: string | null
  created_at?: string | null
  workspaces?: string[]
  conversation?: { id: string; title?: string } | null
  summary?: { active_workers?: number; first_ts?: string | null } | null
}
interface StateWorker {
  dispatchId?: string
  taskId?: string
  hostId?: string | null
  workspaceId?: string | null
  workspace?: string
  active?: boolean
  liveness?: string
  outcome?: string
  display_state?: string
  model?: string | null
  agy_trace?: { latest_model?: string | null } | null
}
interface StateTask {
  id?: string
  title?: string
  role?: string
  done?: boolean
  dispatchId?: string | null
  createdAt?: string | null
  completedAt?: string | null
}
interface StateMessage {
  type?: string
  handled?: unknown
  subject?: string
  payload?: { taskId?: string; dispatchId?: string } | null
}
interface StatePod {
  key?: string
  label?: string
  workspaceId?: string | null
  dispatchIds?: string[]
}
export interface StateData {
  runs?: StateRun[]
  stage?: string
  selected_run?: string | null
  archived?: boolean
  generated_at?: string | null
  stale_since?: string | null
  error?: unknown
  section_errors?: Record<string, unknown> | null
  workers?: StateWorker[]
  tasks?: StateTask[]
  messages?: StateMessage[]
  topology?: { pods?: StatePod[]; sources?: Record<string, { complete?: boolean | null } | undefined> } | null
}

interface Ask {
  task?: string
  dispatch?: string
  title: string
}
export interface Detail {
  lanes: Lane[]
  stage?: string
  questions: string[]
  asks: Ask[]
  /** Where each worker really ran; the host is empty when Orca did not report it. */
  places: { host: string; id: string }[]
  /** Served from the saved record rather than from Orca. */
  archived: boolean
  busy: boolean
  complete: boolean
  stale: boolean
}

/** Orca mixes ISO times with zoneless UTC ones. */
export function millis(value: string | null | undefined): number | null {
  if (!value) return null
  const zoneless = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(\.\d+)?$/.test(value)
  return Date.parse(zoneless ? value.replace(' ', 'T') + 'Z' : value) || null
}

function phaseOf(w: StateWorker, done: boolean, latest: boolean, archived: boolean): Phase {
  if (w.active) {
    if (done) return latest ? 'done' : 'unknown'
    // A saved "running" row was true only when it was saved.
    return archived || /^(unknown|unverifiable|exited)$/i.test(w.liveness ?? '') ? 'unknown' : 'running'
  }
  if (w.display_state === 'done' || w.display_state === 'failed') return w.display_state
  return w.display_state === 'stopped' || w.outcome === 'stopped' ? 'stopped' : 'unknown'
}

/** The workers of one run, or null when the answer does not say what they are. */
export function readDetail(data: StateData, old?: Detail): Detail | null {
  const errors = data.section_errors ?? {}
  const rows = data.workers ?? []
  const stale = !!(errors.workers || errors.tasks || (data.error && !data.section_errors))
  if (stale && !rows.length) return null

  const tasks = new Map((data.tasks ?? []).map((t) => [t.id, t]))
  const byDispatch = new Map(rows.map((w) => [w.dispatchId, w]))
  const placed: { w: StateWorker; pod?: StatePod }[] = []
  for (const pod of data.topology?.pods ?? [])
    for (const id of pod.dispatchIds ?? []) {
      const w = byDispatch.get(id)
      if (w) {
        placed.push({ w, pod })
        byDispatch.delete(id)
      }
    }
  const inPods = new Set(placed.map((p) => p.w))
  for (const w of rows) if (!inPods.has(w)) placed.push({ w })

  const archived = data.archived === true
  const lanes = new Map<string, Lane>()
  const places: Detail['places'] = []
  const askable = new Map<string, Worker>()
  let busy = false
  for (const { w, pod } of placed) {
    const task = tasks.get(w.taskId)
    const id = w.dispatchId || w.taskId || ''
    // A retried task keeps the times of its latest dispatch only.
    const latest = !task?.dispatchId || task.dispatchId === w.dispatchId
    const phase = phaseOf(w, !!task?.done, latest, archived)
    const start = millis(task?.createdAt),
      end = millis(task?.completedAt)
    const worker: Worker = {
      id,
      title: task?.title || id,
      role: task?.role ?? '',
      model: w.model || w.agy_trace?.latest_model || '',
      phase,
      start,
      end: latest && phase !== 'running' && end && end >= (start ?? 0) ? end : null,
      questions: [],
    }
    busy ||= !archived && !!w.active && !task?.done
    if (w.taskId && (latest || !askable.has(w.taskId))) askable.set(w.taskId, worker)
    if (w.dispatchId) askable.set(w.dispatchId, worker)

    const host = w.hostId ?? ''
    const place = pod?.workspaceId || w.workspaceId || ''
    if (place) places.push({ host, id: place })
    // The server groups pods by ID alone, so the same ID on two hosts needs two lanes.
    const raw = place || pod?.key || ''
    const key = JSON.stringify([host, raw])
    let lane = lanes.get(key)
    if (!lane) {
      const taken = [...lanes.values()].some((l) => l.id === raw)
      lane = { id: taken ? host + '/' + raw : raw, name: pod?.label || w.workspace || tr('이름 없음', 'Untitled'), workers: [] }
      lanes.set(key, lane)
    }
    lane.workers.push(worker)
  }

  const messages = data.messages ?? []
  const asks =
    errors.messages && !messages.length && old
      ? old.asks
      : messages
          .filter((m) => !m.handled && (m.type === 'question' || m.type === 'escalation'))
          .map((m) => ({
            task: m.payload?.taskId,
            dispatch: m.payload?.dispatchId,
            title: m.subject || tr('답변을 기다리는 질문', 'Question awaiting a reply'),
          }))
  const questions: string[] = []
  for (const ask of asks) {
    const worker = askable.get(ask.dispatch ?? '') ?? askable.get(ask.task ?? '')
    const target = worker ? worker.questions : questions
    target.push(ask.title)
  }

  const sources = data.topology?.sources
  return {
    ...(data.stage && { stage: data.stage }),
    lanes: [...lanes.values()],
    questions,
    asks,
    places,
    archived,
    stale,
    busy: busy || (!archived && asks.length > 0),
    complete: !errors.messages && sources?.workers?.complete !== false && sources?.tasks?.complete !== false,
  }
}

/**
 * Orca lists only its latest runs, and the server calls every older saved run archived. One that was
 * saved with workers still active stays on the board until its own record says otherwise.
 */
export function isArchived(row: StateRun, detail?: Detail): boolean {
  if (row.archived !== true) return false
  return !row.summary?.active_workers || (!!detail && (detail.archived || !detail.busy))
}

type Tree = Catalog['trees'][number]
const bare = (id: string) => id.replace(/^worktree:/, '')
const keyOf = (host: string, id: string) => JSON.stringify([host, id])
function nameOf(id: string): string {
  const last = /^folder:/.test(id) ? '' : id.split('::').at(-1)?.split(/[\\/]/).filter(Boolean).at(-1)
  return last || tr('이름 미확인 워크스페이스', 'Unknown workspace')
}

interface Located {
  tree: Tree
  unresolved: boolean
}
export function locator(trees: Tree[]) {
  const index = new Map(trees.map((t) => [keyOf(t.host, t.id), t]))
  for (const t of trees) {
    const alias = keyOf(t.host, bare(t.id))
    if (!index.has(alias)) index.set(alias, t)
  }
  function find(host: string, id: string): Tree | undefined {
    if (!id) return undefined
    if (host) return index.get(keyOf(host, id)) ?? index.get(keyOf(host, bare(id)))
    // Without a host, only an ID that exists once says where it is.
    const same = trees.filter((t) => bare(t.id) === bare(id))
    return same.length === 1 ? same[0] : undefined
  }
  function root(tree: Tree): Located {
    const seen = new Set([tree])
    let cur = tree
    while (cur.parent) {
      const parent = find(cur.host, cur.parent)
      if (!parent) return { tree: cur, unresolved: true }
      if (seen.has(parent)) return { tree, unresolved: true }
      if (parent.bot || (parent.archived && !cur.archived)) break
      seen.add(parent)
      cur = parent
    }
    return { tree: cur, unresolved: false }
  }
  return { find, root }
}

export interface BoardInput {
  trees: Tree[]
  chats: Catalog['chats']
  truncated: boolean
  rows: StateRun[]
  details: ReadonlyMap<string, Detail & { saved: string }>
}
export function buildBoard({ trees, chats, truncated, rows, details }: BoardInput): {
  spaces: Workspace[]
  archive: Run[]
  archivedSpaces: Workspace[]
} {
  const { find, root } = locator(trees)
  const spaces = new Map<string, Workspace>()
  const closed = new Set<Workspace>()
  function spaceOf(tree: Tree): Workspace {
    const { tree: top, unresolved } = root(tree)
    const key = keyOf(top.host, top.id)
    let space = spaces.get(key)
    if (!space) {
      space = {
        id: top.id,
        name: top.name || nameOf(top.id),
        host: top.host,
        kind: top.kind,
        ...(top.sleeping != null ? { sleeping: top.sleeping } : {}),
        chats: [],
        runs: [],
      }
      spaces.set(key, space)
      if (top.archived) closed.add(space)
    }
    // Only label a group asleep when all its members are known to be asleep.
    if (tree.sleeping === false) space.sleeping = false
    else if (tree.sleeping == null && space.sleeping === true) delete space.sleeping
    if (unresolved) space.unresolved = true
    return space
  }
  function lost(host: string, id: string, name = nameOf(id)): Workspace {
    const own = 'unresolved:' + keyOf(host, id || name)
    let space = spaces.get(own)
    if (!space) {
      space = { id: own, name, host, kind: '', chats: [], runs: [], unresolved: true }
      spaces.set(own, space)
    }
    return space
  }
  for (const tree of trees) if (!tree.bot) spaceOf(tree)

  const leads = new Map<string, (typeof chats)[number] | null>()
  for (const chat of chats) leads.set(chat.id, leads.has(chat.id) ? null : chat)

  /** The chat that leads a run says where it belongs, then its workers, then a name only one workspace has. */
  function home(row: StateRun, detail?: Detail): Workspace | null {
    const lead = leads.get(row.conversation?.id ?? '')
    let bot = false
    if (lead) {
      const tree = find(lead.host, lead.tree)
      if (tree && !tree.bot) return spaceOf(tree)
      bot = !!tree
    }
    const votes = new Map<Workspace, number>()
    for (const { host, id } of detail?.places ?? []) {
      const tree = find(host, id)
      if (tree?.bot) bot = true
      else if (tree) votes.set(spaceOf(tree), (votes.get(spaceOf(tree)) ?? 0) + 1)
    }
    if (votes.size) return [...votes].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
    if (bot) return null
    const names = row.workspaces ?? []
    const named = truncated ? [] : trees.filter((t) => names.includes(t.name) && (t.bot || root(t).tree === t))
    if (named.length === 1) return named[0]!.bot ? null : spaceOf(named[0]!)
    if (lead) return lost(lead.host, lead.tree)
    const place = detail?.places[0]
    if (!place && !names[0] && row.archived) return null
    return lost(place?.host ?? '', place?.id ?? '', names[0] || (place ? nameOf(place.id) : tr('위치 미확인', 'Unknown location')))
  }

  const archive: Run[] = []
  const savedHomes: { row: StateRun; run: Run }[] = []
  const archivedSpaces = new Map<string, Workspace>()
  function groupSaved(run: Run, space: Workspace | null) {
    const id = space?.id ?? 'archived:' + run.id
    const host = space?.host ?? ''
    const key = keyOf(host, id)
    const group: Workspace = archivedSpaces.get(key) ?? {
      id, host, name: space?.name ?? run.title, kind: space?.kind ?? '',
      unresolved: !space || space.unresolved, chats: [], runs: [],
    }
    group.runs.push(run)
    archivedSpaces.set(key, group)
  }
  const current: { run: Run; lead?: Catalog['chats'][number] | null }[] = []
  for (const row of rows) {
    const detail = details.get(row.id)
    const archived = isArchived(row, detail)
    const lead = leads.get(row.conversation?.id ?? '')
    const starts = detail?.lanes.flatMap((l) => l.workers.flatMap((w) => w.start ?? [])) ?? []
    const run: Run = {
      id: row.id,
      title: row.objective || row.id,
      ...(detail?.stage && { stage: detail.stage }),
      leadId: row.conversation?.id ?? '',
      lead: lead?.title || row.conversation?.title || tr('대화 정보 없음', 'Chat unavailable'),
      coordinating: false,
      archived,
      created:
        millis(row.created_at) ?? millis(row.summary?.first_ts) ?? (starts.length ? Math.min(...starts) : null),
      lanes: detail?.lanes ?? [],
      questions: detail?.questions ?? [],
      pending: !detail || (archived && detail.saved !== (row.saved_at ?? '')),
    }
    if (archived) {
      const saved = retire(run)
      archive.push(saved)
      savedHomes.push({ row, run: saved })
      continue
    }
    const space = home(row, detail)
    if (!space) continue
    space.runs.push(run)
    current.push({ run, lead })
  }

  // One chat can lead several runs; only its newest one can be what it is working on.
  const newest = new Map<string, Run>()
  for (const { run, lead } of current) {
    const other = newest.get(run.leadId)
    if (lead?.working && (!other || (run.created ?? 0) > (other.created ?? 0))) newest.set(run.leadId, run)
  }
  for (const run of newest.values()) run.coordinating = true

  const leading = new Set(current.map((c) => c.lead))
  for (const chat of chats) {
    if (leading.has(chat)) continue
    const tree = find(chat.host, chat.tree)
    if (tree?.bot) continue
    const { id, title, working, model, at } = chat
    const solo: Chat = { id, title: title || tr('제목 없는 대화', 'Untitled chat'), working, model, at }
    ;(tree ? spaceOf(tree) : lost(chat.host, chat.tree)).chats.push(solo)
  }

  // A workspace the user archived leaves the board with its runs, unless something in it still goes on.
  const open: Workspace[] = []
  for (const space of spaces.values()) {
    const live =
      space.chats.some((c) => c.working) ||
      space.runs.some(
        (r) =>
          r.pending ||
          r.coordinating ||
          r.questions.length > 0 ||
          r.lanes.some((l) => l.workers.some((w) => w.phase === 'running' || w.questions.length > 0)),
      )
    if (closed.has(space) && !live) {
      for (const saved of space.runs.map(retire)) {
        archive.push(saved)
        groupSaved(saved, space)
      }
    } else open.push(space)
  }
  // Resolve saved homes last. Missing trees must not add empty spaces to the live directory.
  for (const { row, run } of savedHomes) groupSaved(run, home(row, details.get(row.id)))
  return { spaces: open, archive, archivedSpaces: [...archivedSpaces.values()] }
}

/** The last reading of a run can predate its end, so nothing in the archive is shown as running. */
function retire(run: Run): Run {
  return {
    ...run,
    archived: true,
    coordinating: false,
    lanes: run.lanes.map((l) => ({
      ...l,
      workers: l.workers.map((w) => (w.phase === 'running' ? { ...w, phase: 'unknown' } : w)),
    })),
  }
}
