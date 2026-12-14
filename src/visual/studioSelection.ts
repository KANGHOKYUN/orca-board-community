import { activity, alert, jobs, phaseLabel, spaceKey, stats } from '../metrics'
import { studioOrder } from './studioRows'
import type { Chat, Lane, Run, Worker, Workspace } from '../types'
import { t } from '../i18n'

// Keep IDs, never objects from a previous poll. Runs can move when their workspace is resolved.
export type Choice = { run: string; lane?: string; worker?: string } | { space: string; chat?: string }
export type Selection = { space: Workspace; run?: Run; lane?: Lane; worker?: Worker; chat?: Chat }

export function sortedWorkers(lane: Lane) {
  return [...lane.workers].sort((a, b) =>
    +alert(b) - +alert(a) || +activity(b) - +activity(a) ||
    (b.end ?? b.start ?? 0) - (a.end ?? a.start ?? 0))
}

export function sortedLanes(run: Run) {
  return [...run.lanes].sort((a, b) =>
    +b.workers.some(alert) - +a.workers.some(alert) ||
    b.workers.filter(activity).length - a.workers.filter(activity).length)
}

export function sortedChats(space: Workspace) {
  return [...space.chats].sort((a, b) => +b.working - +a.working || (b.at ?? 0) - (a.at ?? 0))
}

export function resolveChoice(spaces: Workspace[], choice?: Choice | null): Selection | undefined {
  if (choice === null) return
  const selected = choice && spaces.find(s => 'run' in choice
    ? s.runs.some(r => r.id === choice.run) : spaceKey(s) === choice.space)
  // The visible rows already place active workspaces first.
  const space = selected ?? spaces[0]
  if (!space) return
  const pick = selected && choice && 'run' in choice ? choice : undefined
  const chatId = selected && choice && 'space' in choice ? choice.chat : undefined
  const run = space.runs.find(r => r.id === pick?.run) ??
    space.runs.find(r => r.questions.length || jobs(r).some(alert)) ??
    space.runs.find(r => r.coordinating || jobs(r).some(activity)) ?? space.runs[0]
  const chat = space.chats.find(c => c.id === chatId) ?? sortedChats(space)[0]
  const preferChat = !pick && chat?.working && !stats(space).issues && !run?.coordinating && !run?.lanes.some(l => l.workers.some(activity))
  if (!run || (chat && chatId != null) || preferChat) return { space, chat }
  const lane = run.lanes.find(l => l.id === pick?.lane) ?? sortedLanes(run)[0]
  const worker = lane && (lane.workers.find(w => w.id === pick?.worker) ?? sortedWorkers(lane)[0])
  return { space, run, lane, worker }
}

export type ListKind = 'running' | 'issues'
export type QueueItem = {
  key: string
  space: Workspace
  target: Choice
  title: string
  context: string
  status: string
  model?: string
  start?: number | null
  running?: boolean
}

export function activityLists(spaces: Workspace[]) {
  const running: QueueItem[] = []
  const issues: QueueItem[] = []
  for (const space of [...spaces].sort(studioOrder)) {
    const key = spaceKey(space)
    for (const r of space.runs) {
      r.questions.forEach((q, i) => issues.push({
        key: JSON.stringify([r.id, i]), space, target: { run: r.id },
        title: q, context: r.title, status: t('답변 대기', 'Awaiting reply'),
      }))
      for (const l of sortedLanes(r)) {
        for (const w of sortedWorkers(l)) {
          const item = {
            key: JSON.stringify([r.id, l.id, w.id]), space, target: { run: r.id, lane: l.id, worker: w.id },
            title: w.title, context: l.name, model: w.model || t('모델 미기록', 'Model unreported'),
            status: phaseLabel[w.phase], start: w.start, running: activity(w),
          }
          if (activity(w)) running.push(item)
          if (alert(w)) issues.push(w.questions.length
            ? { ...item, title: w.questions[0], status: t('답변 대기', 'Awaiting reply') } : item)
        }
      }
    }
    for (const c of sortedChats(space)) {
      if (c.working) running.push({
        key: JSON.stringify([key, c.id]), space, target: { space: key, chat: c.id },
        title: c.title, context: t('단독 채팅', 'Standalone chat'), model: c.model, status: t('답변 중', 'Replying'), start: c.at, running: true,
      })
    }
  }
  return { running, issues }
}
