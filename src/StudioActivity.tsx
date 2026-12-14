import { useLayoutEffect, useMemo, useRef } from 'react'
import { ChevronDown, ChevronRight, CircleAlert, FolderTree, GitBranch, MessageSquare, Radio, UserRound, Workflow, X } from 'lucide-react'
import { jobs, spaceKey, time } from './metrics'
import { useBoard } from './state'
import { Button } from './ui/button'
import { activityLists, type ListKind } from './visual/studioSelection'
import type { Snapshot, Workspace } from './types'
import { t } from './i18n'

export type QueueView = { kind: ListKind; group?: string; offset?: number; hidden?: boolean }

export function TaskTime({ start, now, running }: { start?: number | null; now: number; running?: boolean }) {
  if (!start) return null
  if (!running || now < start) return <time title={time(start, true)}>{time(start)}</time>
  const seconds = Math.floor((now - start) / 1000)
  const units = [Math.floor(seconds / 60) % 60, seconds % 60]
  if (seconds >= 3600) units.unshift(Math.floor(seconds / 3600))
  return <time title={t('시작 ', 'Started ') + time(start, true)}>{units.map(n => String(n).padStart(2, '0')).join(':')}</time>
}

export function StudioActivity({ snap, spaces, view, change }: {
  snap: Snapshot
  spaces: Workspace[]
  view?: QueueView
  change: (view?: QueueView) => void
}) {
  const select = useBoard(b => b.select)
  const archive = useBoard(b => b.route.archive)
  const lists = useMemo(() => activityLists(spaces), [spaces])
  const list = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLButtonElement>(null)
  const runs = spaces.flatMap(s => s.runs)
  const unknown = spaces.filter(s => s.unresolved).length
  const pending = runs.some(r => r.pending)
  const count = (n: number) => n || (snap.quality === 'ready' && !pending ? 0 : snap.startup || pending ? '…' : '—')
  const open = view?.hidden ? undefined : view?.kind
  const items = open ? lists[open] : []
  const groups = new Map<string, { space: Workspace; count: number }>()
  for (const { space } of items) {
    const key = spaceKey(space)
    groups.set(key, { space, count: (groups.get(key)?.count ?? 0) + 1 })
  }
  const group = view?.group && groups.has(view.group) ? view.group : undefined
  const visible = group ? items.filter(i => spaceKey(i.space) === group) : items
  const models = new Map<string, number>()
  for (const { model } of visible) if (model) models.set(model, (models.get(model) ?? 0) + 1)
  useLayoutEffect(() => {
    if (!open || !list.current) return
    list.current.scrollTop = view?.offset ?? 0
    if (view?.offset != null) head.current?.focus()
  }, [open, group, view?.offset])
  const toggle = (kind: ListKind) => change(open === kind ? undefined : { kind })
  const close = () => {
    change()
    document.querySelector<HTMLButtonElement>('.stats [aria-expanded=true]')?.focus()
  }
  return (
    <>
      <div className="stats">
        <h1 title={unknown ? t(`소속 미확인 ${unknown}개 포함`, `Includes ${unknown} unassigned`) : undefined}>
          <FolderTree size={16} />{archive ? t('보관 공간', 'Archived spaces') : t('공간', 'Spaces')} <b>{count(spaces.length)}</b>
          {!!unknown && <small>{t(`소속 미확인 ${unknown} 포함`, `Includes ${unknown} unassigned`)}</small>}
        </h1>
        {!archive && <div className="stat"><MessageSquare />{t('단독 채팅', 'Standalone chats')} <b>{count(spaces.reduce((n, s) => n + s.chats.length, 0))}</b></div>}
        <div className="stat"><Workflow />{t('런', 'Runs')} <b>{count(runs.length)}</b></div>
        <div className="stat"><GitBranch />{t('워크트리', 'Worktrees')} <b>{count(runs.reduce((n, r) => n + r.lanes.length, 0))}</b></div>
        <div className="stat"><UserRound />{t('워커', 'Workers')} <b>{count(runs.flatMap(jobs).length)}</b></div>
        {!archive && (
          <button className="stat live" aria-expanded={open === 'running'} onClick={() => toggle('running')}
            title={t('실행 중인 워커와 답변 중인 단독 채팅', 'Running workers and standalone chats in progress')}>
            <Radio />{t('실행 중', 'Running')} <b>{count(lists.running.length)}</b><ChevronDown />
          </button>
        )}
        <button className={'stat ' + (lists.issues.length ? 'alert' : '')}
          aria-expanded={open === 'issues'} onClick={() => toggle('issues')}>
          <CircleAlert />{archive ? t('확인 기록', 'Review history') : t('확인 필요', 'Needs review')} <b>{count(lists.issues.length)}</b><ChevronDown />
        </button>
      </div>
      {open && (
        <section className="studio-queue" aria-label={open === 'running' ? t('실행 중', 'Running') : t('확인 목록', 'Review')}
          onKeyDown={e => { if (e.key === 'Escape') close() }}>
          <div className="queue-filter">
            <button ref={head} aria-pressed={!group} onClick={() => change({ kind: open })}>{t('전체', 'All')} {items.length}</button>
            {[...groups].map(([key, { space, count }]) => (
              <button key={key} aria-pressed={key === group} title={space.name + ' · ' + space.host}
                onClick={() => change({ kind: open, group: key })}>{space.name} {count}</button>
            ))}
            <Button size="icon-sm" variant="ghost" aria-label={t('목록 닫기', 'Close list')} onClick={close}><X /></Button>
          </div>
          {!!models.size && <div className="queue-models">
            {[...models].map(([model, n]) => <span key={model}>{model} <b>{n}</b></span>)}
          </div>}
          <div ref={list} className="queue-list">
            {visible.map(item => (
              <button key={item.key} className="queue-entry" onClick={() => {
                change({ kind: open, group, offset: list.current?.scrollTop, hidden: true })
                select(item.target, true)
              }}>
                <span className={open === 'running' ? 'live' : 'alert'}>{item.status}</span>
                <span>
                  <strong>{item.title}</strong>
                  <small>{[item.space.name, item.context, item.model].filter(Boolean).join(' · ')}</small>
                </span>
                <TaskTime start={item.start} running={item.running} now={snap.updated ?? Date.now()} />
                <ChevronRight size={13} />
              </button>
            ))}
          </div>
          {!items.length && <p role="status">{pending || snap.quality !== 'ready' ? t('모든 작업의 상태를 확인할 수 없습니다.', 'Some task statuses are unavailable.')
            : open === 'running' ? t('실행 중인 작업이 없습니다.', 'No tasks are running.') : t('확인할 항목이 없습니다.', 'Nothing needs review.')}</p>}
        </section>
      )}
    </>
  )
}
