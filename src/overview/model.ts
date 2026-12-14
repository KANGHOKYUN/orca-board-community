import { t as tr } from '../i18n'
import { buildBoard, millis, readDetail, type BoardInput } from '../data/normalize'
import type { Workspace } from '../types'
import type { Conversation, OverviewPacket, OverviewDetail, Trace } from './schema'

export const PALETTE = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
export const BAD = '#ff6467'
export const STAGE: Record<string, string> = { plan: tr('계획', 'Planning'), orchestrate: tr('실행', 'Execution'), verify: tr('검증', 'Verification') }
export const KIND = {
  root: tr('전체', 'All'),
  ws: tr('워크스페이스', 'Workspace'),
  conv: tr('대화', 'Conversation'),
  run: tr('런', 'Run'),
  wt: tr('워크트리', 'Worktree'),
  worker: tr('워커', 'Worker'),
}
export type View = 'open' | 'gone'
export type Seen = Readonly<Record<string, number>>
export type Totals = { inp: number; cache: number; out: number; steps: number }
export type Model = Totals & { name: string; role: string }
export type Question = { id: string; type: string; subject: string; leaf?: Branch }
export const DAY = 86400

// The same hierarchy drives the orbit, the drill-down tree and the activity cards.
export class Branch {
  children: Branch[] = []
  leaves: Branch[] = []
  s = Infinity
  e = -Infinity
  runs = 0
  coordOn = 0
  sleeping?: boolean
  host = ''
  unresolved = false
  coord?: { open: boolean; working: boolean }
  lastRun?: Branch
  chat = false
  folder = false
  live = false
  unv = false
  est = false
  left = false
  color = ''
  id = ''
  role = ''
  ws = ''
  model = ''
  term = ''
  stage = ''
  end = '' as '' | 'done' | 'failed' | 'stopped'
  asks: Question[] = []
  tok: Totals | null = null
  models: Model[] = []

  constructor(
    readonly kind: keyof typeof KIND,
    readonly key: string,
    readonly name: string,
    public parent?: Branch,
  ) {}
  add(kind: keyof typeof KIND, key: string, name: string) {
    const child = new Branch(kind, key, name, this)
    this.children.push(child)
    return child
  }
  get title() {
    return this.chat ? tr('채팅', 'Chat') : this.folder ? tr('폴더', 'Folder') : KIND[this.kind]
  }
}

export const seconds = (iso?: string | null) => (millis(iso) ?? 0) / 1000
function tokens(a?: Trace | null): Totals | null {
  const inp = Number(a?.input_tokens) || 0,
    cache = Number(a?.cache_read_tokens) || 0,
    out = Number(a?.output_tokens) || 0
  return inp + cache + out > 0 ? { inp, cache, out, steps: Number(a?.steps) || 0 } : null
}
export function sumTokens(values: Totals[]) {
  const sum = { inp: 0, cache: 0, out: 0, steps: 0 }
  for (const m of values) {
    sum.inp += m.inp
    sum.cache += m.cache
    sum.out += m.out
    sum.steps += m.steps
  }
  return sum
}
function addWork(run: Branch, detail: OverviewDetail, now: number) {
  const tasks = new Map((detail.tasks ?? []).map((t) => [t.id, t]))
  const workers = new Map((detail.workers ?? []).map((w) => [w.dispatchId, w]))
  const lastEnd = Math.max(0, ...[...tasks.values()].map((t) => seconds(t.completedAt)))
  const assigned = new Map<string, Branch>()
  for (const pod of detail.topology?.pods ?? []) {
    let tree: Branch | undefined
    for (const id of pod.dispatchIds ?? []) {
      const w = workers.get(id),
        task = w && tasks.get(w.taskId)
      const start = seconds(task?.createdAt)
      if (!w || !task || !start) continue
      if (!tree) {
        const label = pod.label || tr('이름 없음', 'Untitled')
        tree = run.add('wt', 'wt:' + (pod.key || pod.workspaceId || label), label)
        tree.folder = (pod.workspaceId || pod.key || '').startsWith('folder:')
      }
      const end = seconds(task.completedAt)
      const leaf = tree.add('worker', 'w:' + id, task.title || id)
      leaf.role = (task.role || 'worker').toUpperCase()
      leaf.live = !!w.active && !task.done
      leaf.s = start
      leaf.e = leaf.live ? Math.max(now, start + 1) : Math.max(end || lastEnd, start + 1)
      leaf.est = !leaf.live && !end
      leaf.end = leaf.live
        ? ''
        : w.display_state === 'done'
          ? 'done'
          : w.display_state === 'failed'
            ? 'failed'
            : 'stopped'
      leaf.unv = leaf.live && /^(unknown|unverifiable)$/i.test(w.liveness || '')
      leaf.term = (w.terminalState || '').toLowerCase()
      leaf.left =
        !leaf.live && ['reclaimable', 'release_pending', 'release_unknown', 'active'].includes(leaf.term)
      leaf.model = w.model || w.agy_trace?.latest_model || ''
      leaf.ws = w.workspaceId || w.workspace || ''
      leaf.tok = tokens(w.agy_trace)
      if (w.taskId) assigned.set(w.taskId, leaf)
    }
  }
  run.stage = detail.stage || ''
  for (const m of detail.agy_trace?.models ?? []) {
    const tok = tokens(m)
    if (tok) run.models.push({ ...tok, name: m.short_model || m.model || tr('모델', 'Model'), role: m.role || '' })
  }
  if (run.models.length) run.tok = sumTokens(run.models)
  for (const msg of detail.messages ?? []) {
    if (msg.handled || (msg.type !== 'question' && msg.type !== 'escalation')) continue
    const leaf = assigned.get(msg.payload?.taskId || '')
    const q = { id: msg.id || '', type: msg.type, subject: msg.subject || '', leaf }
    run.asks.push(q)
    leaf?.asks.push(q)
  }
}

const byRole: Record<string, number> = { PREP: 6, BUILD: 0, REVIEW: 1, FIX: 2 }
function collect(n: Branch) {
  if (n.kind === 'worker') {
    n.leaves = [n]
    return
  }
  for (const [i, child] of n.children.entries()) {
    child.color =
      PALETTE[
        n.children.length <= PALETTE.length || child.kind !== 'worker'
          ? i % PALETTE.length
          : (byRole[child.role] ?? 4)
      ]
    collect(child)
    n.leaves.push(...child.leaves)
    n.s = Math.min(n.s, child.s)
    n.e = Math.max(n.e, child.e)
    n.runs += child.runs
    n.coordOn += child.coordOn
  }
  if (n.kind === 'run') n.runs = 1
  if (n.kind === 'conv') {
    n.lastRun = n.children.reduce((a, b) => (b.s > a.s ? b : a))
    if (n.coord?.working) n.lastRun.coordOn = n.coordOn = 1
  }
}

// A live turn or an unanswered question can arrive ahead of the sidebar activity flag.
function hasLiveWork(node: Branch): boolean {
  return node.live || !!node.coord?.working || node.asks.length > 0 || node.children.some(hasLiveWork)
}

export function buildTree(entries: OverviewPacket['entries'], now: number, chats: Conversation[] | null, directory?: Workspace[]) {
  const root = new Branch('root', 'root', 'Orca')
  const spaces = new Map<string, Branch>(),
    leads = new Set<string>()
  const runHomes = new Map<string, Branch>(), chatHomes = new Map<string, Branch>()
  for (const ws of directory ?? []) {
    const node = root.add('ws', 'ws:' + JSON.stringify([ws.host, ws.id]), ws.name)
    node.sleeping = ws.sleeping
    node.host = ws.host
    node.unresolved = !!ws.unresolved
    for (const r of ws.runs) {
      runHomes.set(r.id, node)
      if (r.leadId) chatHomes.set(r.leadId, node)
    }
    for (const c of ws.chats) chatHomes.set(c.id, node)
  }
  const conversations = new Map(chats?.map((c) => [c.id, c]))
  function space(name = '') {
    const title = name || tr('워크스페이스 없음', 'No workspace')
    let ws = spaces.get(title)
    if (!ws) {
      ws = root.add('ws', 'ws:' + title, title)
      spaces.set(title, ws)
    }
    return ws
  }
  for (const { run, detail } of entries) {
    if (detail.selected_run !== run.id) continue
    const id = run.conversation?.id || ''
    const home = runHomes.get(run.id)
    if (directory && !home) continue
    const existing = (home ?? spaces.get(run.workspaces?.[0] || tr('워크스페이스 없음', 'No workspace')))
      ?.children.find((c) => c.key === 'conv:' + id)
    // Empty runs without an observable worker never produce a node.
    const conv =
      existing ??
      new Branch(
        'conv',
        'conv:' + id,
        conversations.get(id)?.title || run.conversation?.title || (id ? 'Chat ' + id.slice(0, 8) : tr('대화 정보 없음', 'Chat unavailable')),
      )
    const node = new Branch('run', 'run:' + run.id, run.objective || run.id, conv)
    node.id = run.id
    addWork(node, detail, now)
    if (!node.children.length) continue
    if (!existing) {
      const ws = home ?? space(run.workspaces?.[0])
      conv.parent = ws
      ws.children.push(conv)
      if (chats && id) {
        const chat = conversations.get(id)
        conv.coord = { open: !!chat, working: !!chat?.working }
      }
    }
    conv.children.push(node)
    if (id) leads.add(id)
  }
  for (const c of chats ?? []) {
    if (leads.has(c.id)) continue
    const home = chatHomes.get(c.id)
    if (directory && !home) continue
    const leaf = (home ?? space(c.workspace)).add('worker', 'chat:' + c.id, c.title || 'Chat ' + c.id.slice(0, 8))
    leaf.role = (c.agent || 'chat').toUpperCase()
    leaf.chat = true
    leaf.live = c.working
    leaf.s = c.at || now
    leaf.e = leaf.live ? Math.max(now, leaf.s + 1) : leaf.s
    leaf.end = leaf.live ? '' : 'done'
  }
  // A directory entry alone is not work. Resolve membership before totals and timelines.
  root.children = root.children.filter(space =>
    space.children.length > 0 && (!space.sleeping || hasLiveWork(space)))
  collect(root)
  return root
}

export function trees(packet: OverviewPacket, now: number) {
  const open: OverviewPacket['entries'] = [],
    gone: OverviewPacket['entries'] = []
  for (const entry of packet.entries)
    (entry.run.archived || entry.run.workspace_open === false ? gone : open).push(entry)
  // Resolve parents and lead conversations by host and tree ID. Older
  // snapshots only have names and cannot enumerate unused spaces.
  let directory: Workspace[] | undefined
  if (packet.trees) {
    const details = new Map(open.flatMap(({ run, detail }) => {
      const value = detail.selected_run === run.id && readDetail(detail)
      return value ? [[run.id, { ...value, saved: run.saved_at ?? '' }] as const] : []
    }))
    const chats: BoardInput['chats'] = (packet.chats ?? []).map(c => ({
      ...c, tree: c.tree ?? '', host: c.host ?? '', model: c.agent,
    }))
    directory = buildBoard({
      trees: packet.trees, chats, truncated: !!packet.partialTrees, rows: open.map(e => e.run), details,
    }).spaces
  }
  return { open: buildTree(open, now, packet.chats, directory), gone: buildTree(gone, now, null) }
}

export function collapse(node: Branch) {
  while (node.kind !== 'root' && node.children.length === 1 && node.children[0].kind !== 'worker')
    node = node.children[0]
  return node
}
export function pathOf(node: Branch) {
  const path: Branch[] = []
  for (let n: Branch | undefined = node; n; n = n.parent) path.unshift(n)
  return path
}
export function keysOf(node: Branch) {
  return pathOf(node).map((n) => n.key)
}
export function runRoute(roots: Record<View, Branch>, id: string) {
  for (const view of ['open', 'gone'] as const) {
    for (const space of roots[view].children) {
      for (const lead of space.children) {
        const run = lead.children.find(child => child.id === id)
        if (run) return { view, keys: keysOf(run) }
      }
    }
  }
}

export function nodeAt(root: Branch, keys?: string[]) {
  let node = root
  for (const key of keys?.slice(1) ?? []) {
    const next = node.children.find((child) => child.key === key)
    if (!next) break
    node = next
  }
  return collapse(node)
}
export const stateOf = (leaf: Branch, t: number) => (t < leaf.s ? 0 : leaf.live || t < leaf.e ? 1 : 2)
export const isBad = (l: Branch) => !l.chat && (l.end === 'failed' || l.end === 'stopped')
export function moment(t: number, live: boolean, view: View, seen: Seen) {
  const needsLook = (l: Branch) => isBad(l) && t - l.e < DAY && !seen[l.key]
  function agg(leaves: Branch[]) {
    const counts = { run: 0, done: 0, n: leaves.length, fail: 0, stop: 0, look: 0, ask: 0, unv: 0 }
    for (const l of leaves) {
      const state = stateOf(l, t)
      if (live) counts.ask += l.asks.length
      if (state === 1) {
        counts.run++
        if (live && l.unv) counts.unv++
      } else if (state === 2) {
        counts.done++
        if (isBad(l)) {
          if (l.end === 'failed') counts.fail++
          else counts.stop++
          if (needsLook(l)) counts.look++
        }
      }
    }
    return counts
  }
  return { t, live, view, agg, needsLook, coordHub: (n: Branch) => live && view === 'open' && n.coordOn > 0 }
}
export type Moment = ReturnType<typeof moment>
export type Counts = ReturnType<Moment['agg']>
