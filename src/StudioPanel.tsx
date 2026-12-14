import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown, CircleAlert, CircleCheck, GitBranch, ListTree, MessageSquare, Radio, X } from 'lucide-react'
import { activity, alert, jobs, phaseLabel, spaceKey, time } from './metrics'
import { useBoard } from './state'
import { STAGE } from './overview/model'
import { Button } from './ui/button'
import { TaskTime } from './StudioActivity'
import { sortedChats, sortedLanes, sortedWorkers, type Selection } from './visual/studioSelection'
import type { Lane, Run, Worker } from './types'
import { t } from './i18n'

function Workers({ run, lane, worker, now }: { run: Run; lane: Lane; worker?: Worker; now: number }) {
  const select = useBoard(b => b.select)
  const [expanded, setExpanded] = useState(false)
  const ordered = sortedWorkers(lane)
  const pending = ordered.filter(w => w.phase !== 'done' || alert(w))
  const shown = pending.length ? pending : ordered.slice(0, 3)
  if (worker && !shown.includes(worker)) shown.push(worker)
  const extra = ordered.length - shown.length
  return (
    <>
      {(expanded ? ordered : shown).map(w => {
        const attention = alert(w)
        const selected = worker === w
        const Icon = attention ? CircleAlert : activity(w) ? Radio : CircleCheck
        return (
          <button className="task-card" aria-pressed={selected} key={w.id}
            data-tone={attention ? 'issue' : w.phase}
            onClick={() => select({ run: run.id, lane: lane.id, worker: w.id })}>
            <span className="task-state">
              <Icon size={14} />{w.questions.length ? t('답변 대기', 'Awaiting reply') : phaseLabel[w.phase]}
              <TaskTime now={now} start={w.end ?? w.start} running={activity(w)} />
            </span>
            <strong>{[w.model || t('모델 미기록', 'Model unreported'), w.role].filter(Boolean).join(' · ')}</strong>
            <span>{w.title}</span>
            {w.questions.map((q, i) => <span key={i} className="alert">{q}</span>)}
            {selected && !activity(w) && !!(w.start || w.end) && (
              <small>{t('시작', 'Started')} {time(w.start, true)}{w.end && t(' · 종료 ', ' · Ended ') + time(w.end, true)}</small>
            )}
          </button>
        )
      })}
      {extra > 0 && <button className="fold-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <ChevronDown size={14} />{expanded ? t('완료 워커 접기', 'Hide completed workers')
          : t(`완료 워커 ${extra}개 더 보기`, `Show ${extra} more completed ${extra === 1 ? 'worker' : 'workers'}`)}
      </button>}
    </>
  )
}

export function StudioPanel({ selection, now, back }: { selection?: Selection; now: number; back?: ReactNode }) {
  const { choice, select, show, go } = useBoard()
  const panel = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const { run, lane, chat, worker, space } = selection ?? {}
  const workers = run ? jobs(run) : []
  const done = workers.filter(w => w.phase === 'done').length
  const running = workers.filter(activity).length
  const issues = workers.filter(alert).length + (run?.questions.length ?? 0)
  const stage = run?.stage && Object.hasOwn(STAGE, run.stage) && STAGE[run.stage]
  const key = JSON.stringify([space && spaceKey(space), run?.id, lane?.id])
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    const card = box.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!card || (!choice || ('run' in choice && !choice.worker)) && run?.questions.length) {
      box.scrollTop = 0
    } else if (card.offsetTop < box.scrollTop || card.offsetTop + card.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = Math.max(0, card.offsetTop - 8)
    }
  }, [choice, key])
  useLayoutEffect(() => {
    if (choice && panel.current && !panel.current.contains(document.activeElement)) {
      panel.current.focus({ preventScroll: true })
      panel.current.scrollIntoView({ block: 'nearest' })
    }
  }, [choice])
  return (
    <aside ref={panel} className="studio-panel" tabIndex={-1} aria-label={t('작업 구조', 'Work structure')}>
      <header>
        <ListTree size={15} />
        <h2 title={space?.name}>{space ? space.name + ' · ' : ''}{t('작업 구조', 'Work structure')}</h2>
        {space && <Button variant="ghost" size="icon-sm" aria-label={t('선택 해제', 'Clear selection')} onClick={() => select(null)}><X /></Button>}
      </header>
      {!space ? <p className="panel-empty">{t('공간이나 작업을 선택하면 여기에 표시됩니다.', 'Select a space or task to see it here.')}</p> : (
        <>
          {space.runs.length + Number(!!space.chats.length) > 1 && (
            <select aria-label={t('런 또는 단독 채팅 선택', 'Select a run or standalone chat')} value={run?.id ?? ''} onChange={e => select(e.target.value
              ? { run: e.target.value } : { space: spaceKey(space), chat: sortedChats(space)[0].id })}>
              {space.runs.map((r, i) => <option key={r.id} value={r.id}>{i + 1} · {r.title}</option>)}
              {!!space.chats.length && <option value="">{t('단독 채팅', 'Standalone chats')} {space.chats.length}</option>}
            </select>
          )}
          {run && (
            <>
              <div className="panel-counts">
                {stage && <span className="panel-stage">{t(`${stage} 단계`, stage)}</span>}
                <strong>{t('워커', 'Workers')} {workers.length}</strong>
                {!run.archived && <span className="live">{t('실행', 'Running')} {running}</span>}
                <span className={issues ? 'alert' : ''}>{t('확인', 'Review')} {issues}</span>{t('완료', 'Done')} {done}
              </div>
              {!!workers.length && <progress aria-label={t('완료 워커', 'Completed workers')} value={done} max={workers.length} />}
              {lane && <div className="lane-choice">
                <GitBranch size={14} /><strong title={lane.name}>{lane.name}</strong> · {t('워커', 'Workers')} {lane.workers.length}
                {run.lanes.length > 1 && (
                  <select aria-label={t('워크트리 선택', 'Select worktree')} value={lane.id} onChange={e => select({ run: run.id, lane: e.target.value })}>
                    {sortedLanes(run).map(l => <option key={l.id} value={l.id}>{l.name} · {l.workers.length}</option>)}
                  </select>
                )}
              </div>}
            </>
          )}
          <div className="task-list" ref={list}>
            {run ? (
              <>
                {run.questions.map((q, i) => <p key={i} className="lead-question alert">{t('지휘 채팅 · 답변 대기', 'Lead chat · Awaiting reply')}<br />{q}</p>)}
                {run.pending && <p className="faint">{t('런의 상세 기록을 확인하고 있습니다.', 'Loading run details.')}</p>}
                {lane && <Workers key={key} run={run} lane={lane} worker={worker} now={now} />}
                {!lane && !run.pending && !run.questions.length && <p className="faint">{t('연결된 워크트리가 없습니다.', 'No linked worktrees.')}</p>}
              </>
            ) : sortedChats(space).map(c => (
              <button key={c.id} className="task-card" aria-pressed={chat === c} data-tone={c.working ? 'running' : 'done'}
                onClick={() => select({ space: spaceKey(space), chat: c.id })}>
                <span className="task-state">
                  <MessageSquare size={13} />{c.working ? t('답변 중', 'Replying') : t('대기', 'Idle')}
                  <TaskTime start={c.at} running={c.working} now={now} />
                </span>
                <strong>{c.model || t('단독 채팅', 'Standalone chat')}</strong>
                <span>{c.title}</span>
              </button>
            ))}
          </div>
          <footer>
            {back}
            {!back && run && <span title={run.lead} className="panel-lead">
              {run.questions.length || worker?.questions.length ? t('지휘 채팅에서 답변 대기', 'Reply needed in lead chat') : run.lead}
            </span>}
            <Button size="sm" variant="outline" onClick={() => run
              ? go({ runId: run.id, spaceId: spaceKey(space), playback: run.archived })
              : show({ type: 'chats', space })}>
              {run ? (run.archived ? t('기록 열기', 'Open history') : t('런 열기', 'Open run')) : t('채팅 보기', 'View chats')}<ArrowUpRight />
            </Button>
          </footer>
        </>
      )}
    </aside>
  )
}
