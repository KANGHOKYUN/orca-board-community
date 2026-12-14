import { buildBoard, millis, readDetail, type BoardInput, type Detail, type StateRun } from './normalize'
import type { OverviewPacket } from '../overview/schema'
import type { Snapshot } from '../types'
import { t } from '../i18n'

interface StudioFrame {
  snapshot: Snapshot
  chats: BoardInput['chats']
  trees: BoardInput['trees']
  details: BoardInput['details']
}

/** Studio reads the same packet as Overview. Only reuse the last detail of the same run. */
export function studioFrame(packet: OverviewPacket, previous?: StudioFrame): StudioFrame {
  if (packet.missing.includes('runs') && !packet.entries.length && !packet.chats?.length)
    throw Error(t('런 목록 확인 중', 'Loading runs'))
  const warnings: string[] = []
  if (packet.missing.length || packet.staleSince) warnings.push(t('일부 정보의 갱신이 지연되고 있습니다.', 'Some updates are delayed.'))
  if (!packet.chats) warnings.push(t('채팅 목록을 확인하지 못했습니다.', 'The chat list is unavailable.'))
  if (!packet.trees || packet.partialTrees) warnings.push(t('일부 공간의 소속을 확인하지 못했습니다.', 'Some workspace links could not be resolved.'))
  if (packet.truncated) warnings.push(t('일부 런만 표시하고 있습니다.', 'Only some runs are shown.'))
  if (packet.restoring) warnings.push(t('보관 기록을 불러오고 있습니다.', 'Loading archived runs.'))
  const trees = packet.trees ?? previous?.trees ?? []
  const chats = packet.chats?.map((chat) => ({
    ...chat,
    host: chat.host ?? '',
    tree: chat.tree ?? chat.workspace,
    model: chat.agent,
    at: chat.at == null ? null : Math.round(chat.at * 1000),
  })) ?? previous?.chats ?? []
  const rows: StateRun[] = []
  const details = new Map<string, Detail & { saved: string }>()
  let incomplete = !!packet.restoreFailed
  for (const { run, detail } of packet.entries) {
    const archived = run.archived || run.workspace_open === false
    const old = previous?.details.get(run.id)
    const current = detail.selected_run === run.id ? readDetail({ ...detail, archived }, old) : null
    const value = !current || detail.stale_since ? old ?? current : current
    if (!current || current.stale || !current.complete || detail.stale_since) incomplete = true
    // An unavailable run must not create a phantom workspace or consume a standalone chat.
    if (!value && !archived) continue
    if (value) {
      if (!value.lanes.length && !value.asks.length) continue
      details.set(run.id, { ...value, saved: value === old ? old.saved : run.saved_at ?? '' })
    }
    // Overview's archive decision is final, including records saved with active workers.
    rows.push(archived ? { ...run, archived: true, summary: null } : run)
  }
  if (incomplete) warnings.push(t('일부 런의 상세 정보가 누락되거나 지연됐습니다.', 'Some run details are missing or delayed.'))
  const board = buildBoard({ trees, chats, truncated: !!packet.partialTrees, rows, details })
  const spaces = board.spaces.filter((space) => {
    if (!space.chats.length && !space.runs.length) return false
    return !space.sleeping || space.chats.some((chat) => chat.working) ||
      space.runs.some((run) => run.coordinating || details.get(run.id)?.busy)
  })
  const snapshot: Snapshot = {
    spaces,
    archive: board.archive,
    archivedSpaces: board.archivedSpaces,
    warnings,
    updated: millis(packet.staleSince) ?? Date.now(),
    quality: packet.missing.includes('runs') ? 'stale' : warnings.length ? 'partial' : 'ready',
  }
  return { snapshot, chats, trees, details }
}
