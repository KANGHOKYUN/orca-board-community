import { t as tr } from '../i18n'
import { Branch, pathOf, stateOf, type Moment } from './model'

export const filters = { active: tr('활동', 'Active'), all: tr('전체', 'All') }
export type Filter = keyof typeof filters
export type ActivityTarget = { run?: string; tree?: string; worker?: string; chat?: string }
export type Pin = { key: string; index: number; active: boolean; target?: ActivityTarget }

// Worker and worktree keys are local to their run. Keep the path, never a row
// index or a stale node from a previous live snapshot.
export function activityLocation(node: Branch, leaf?: Branch) {
  const path = pathOf(leaf ?? node)
  const space = path.find(n => n.kind === 'ws')
  const target: ActivityTarget = leaf?.chat ? { chat: leaf.key } : {
    run: path.find(n => n.kind === 'run')?.key,
    tree: path.find(n => n.kind === 'wt')?.key,
    worker: leaf?.key,
  }
  return { space, target }
}

export function resolveTarget(space?: Branch, target?: ActivityTarget) {
  if (!space || !target) return
  if (target.chat) return space.children.find(n => n.chat && n.key === target.chat)
  const run = runsOf(space).find(n => n.key === target.run)
  const tree = run?.children.find(n => n.key === target.tree)
  return tree?.leaves.find(n => n.key === target.worker) ?? tree ?? run
}

export function activityLead(target?: Branch) {
  return target && (target.chat ? target : pathOf(target).find(n => n.kind === 'run'))
}

// In each school the running slots precede the completed ones. Resolve the
// worker again at the playback cursor, including when it just finished.
export function followersAt(space: Branch, t: number, target?: Branch) {
  let activeWorkers = 0, done = 0, spot = -1
  for (const leaf of space.leaves) {
    if (leaf.chat) continue
    const state = stateOf(leaf, t)
    if (state === 1) {
      if (leaf === target) spot = activeWorkers
      activeWorkers++
    } else if (state === 2) {
      if (leaf === target) spot = done
      done++
    }
  }
  if (spot >= 0 && target && stateOf(target, t) === 2) spot += activeWorkers
  return { workers: activeWorkers + done, activeWorkers, spot }
}

export function runsOf(space: Branch) {
  return space.children.flatMap(child => child.chat ? [] : child.children)
}

function question(node: Branch, clock: Moment) {
  return clock.live && (node.asks.length > 0 || (node.kind === 'ws' && runsOf(node).some(r => r.asks.length)))
}

export function stateLabel(node: Branch, clock: Moment) {
  const a = clock.agg(node.leaves)
  if (question(node, clock) || a.ask) return tr('답 대기', 'Awaiting reply')
  if (a.unv) return tr('확인 불가', 'Unverified')
  const chatOnly = node.chat || (node.kind === 'ws' && !node.runs)
  if (a.run) return chatOnly ? tr('답변 중', 'Replying') : tr('실행 ', 'Running ') + a.run
  if (clock.coordHub(node)) return tr('지휘 중', 'Coordinating')
  if (a.look) return tr('확인 필요', 'Attention')
  if (!a.n) return tr('기록 없음', 'No records')
  if (a.done < a.n) return a.done ? tr('진행 중', 'In progress') : tr('시작 전', 'Not started')
  return a.fail ? tr('실패', 'Failed') : a.stop ? tr('중단', 'Stopped') : chatOnly ? tr('대화 종료', 'Chat ended') : tr('완료', 'Done')
}

export function priority(node: Branch, clock: Moment) {
  const a = clock.agg(node.leaves)
  if (question(node, clock) || a.ask) return 0
  if (a.run || clock.coordHub(node)) return 1
  if (a.look || a.unv) return 2
  return 3
}

function matches(node: Branch, query: string): boolean {
  return node.name.toLocaleLowerCase().includes(query) ||
    node.host.toLocaleLowerCase().includes(query) ||
    node.children.some(child => matches(child, query))
}

// Selection and navigation use the original nodes, including their parent links.
export function subset(root: Branch, children: Branch[]) {
  const scope = new Branch('root', root.key, root.name)
  scope.children = children
  scope.leaves = children.flatMap(child => child.leaves)
  scope.runs = children.reduce((n, child) => n + child.runs, 0)
  return scope
}

export function workspaceList(
  root: Branch, clock: Moment, filter: Filter, search: string, pin?: Pin, order: string[] = [],
) {
  const query = search.trim().toLocaleLowerCase()
  const active: Branch[] = [], recent: Branch[] = [], chats: Branch[] = []
  const counts = { active: 0, all: root.children.length }
  const background = new Set<Branch>()
  let hasActivity = false
  const rank = new Map(order.map((key, i) => [key, i]))
  let selected: Branch | undefined
  let finished = false
  for (const space of root.children) {
    const busy = priority(space, clock) < 3
    if (busy) counts.active++
    if (query && !matches(space, query)) continue
    const keep = space.key === pin?.key
    if (!keep && filter === 'active' && !busy) continue
    if (busy) hasActivity = true
    else background.add(space)
    if (keep) {
      selected = space
      finished = !!pin.active && !busy && clock.live && clock.agg(space.leaves).done === space.leaves.length
      if (pin.index >= 0) continue
    }
    if (busy || (!clock.live && space.runs)) active.push(space)
    else if (space.runs) recent.push(space)
    else chats.push(space)
  }
  recent.sort((a, b) => b.e - a.e)
  chats.sort((a, b) => b.e - a.e)
  const stage = active.sort((a, b) => priority(a, clock) - priority(b, clock) ||
    (rank.get(a.key) ?? order.length) - (rank.get(b.key) ?? order.length))
  // A quiet board still has a useful focal point.
  if (!stage.length && !(selected && pin && pin.index >= 0)) {
    const last = recent[0]?.e >= (chats[0]?.e ?? -Infinity) ? recent.shift() : chats.shift()
    if (last) stage.push(last)
  }
  if (selected && pin && pin.index >= 0) stage.splice(pin.index, 0, selected)
  const visible = [...stage, ...recent, ...chats]
  // Keep the map readable when a search (or the entire board) has only history.
  if (!hasActivity) background.clear()
  return { counts, stage, recent, chats, visible, background, selected, finished }
}
