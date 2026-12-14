import type { Lane, Run, Worker, Workspace } from './types'
import { t } from './i18n'

export const phaseLabel = {
  running: t('실행 중', 'Running'),
  done: t('완료', 'Done'),
  unknown: t('확인 필요', 'Needs review'),
  stopped: t('중단', 'Stopped'),
  failed: t('실패', 'Failed'),
}
export const time = (ms: number | null, date = false) => {
  if (!ms) return '—'
  const d = new Date(ms)
  const pair = (v: number) => String(v).padStart(2, '0')
  return (
    (date ? pair(d.getMonth() + 1) + '/' + pair(d.getDate()) + ' ' : '') +
    [d.getHours(), d.getMinutes(), d.getSeconds()].map(pair).join(':')
  )
}
export const jobs = (r: Run) => r.lanes.flatMap((l) => l.workers)
export const spaceKey = (space: Pick<Workspace, 'host' | 'id'>) => JSON.stringify([space.host, space.id])
export const activity = (w: Worker) => w.phase === 'running'
export const alert = (w: Worker) => !!w.questions.length || ['failed', 'unknown', 'stopped'].includes(w.phase)
export function mainJob(l: Lane) {
  return [...l.workers].sort(
    (a, b) =>
      +!!b.questions.length - +!!a.questions.length ||
      +activity(b) - +activity(a) ||
      +alert(b) - +alert(a) ||
      (b.end ?? b.start ?? 0) - (a.end ?? a.start ?? 0),
  )[0]
}
export function stats(s: Workspace) {
  const workers = s.runs.flatMap(jobs)
  const running = workers.filter(activity).length
  const talking = s.chats.filter((c) => c.working).length
  const coordinating = s.runs.some((r) => r.coordinating)
  const issues = workers.filter(alert).length + s.runs.reduce((n, r) => n + r.questions.length, 0)
  const busy = !!(running || talking || coordinating)
  return { running, workers, busy, talking, coordinating, issues, used: !!(s.runs.length || s.chats.length) }
}
export function order(a: Workspace, b: Workspace) {
  const x = stats(a),
    y = stats(b)
  return (
    +y.busy - +x.busy ||
    +!!b.runs.length - +!!a.runs.length ||
    a.name.localeCompare(b.name, 'ko') ||
    spaceKey(a).localeCompare(spaceKey(b))
  )
}
export type Inspect =
  | { type: 'chats'; space: Workspace }
  | { type: 'lane'; lane: Lane; run: Run; worker?: Worker }
