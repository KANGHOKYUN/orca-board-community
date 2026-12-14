import { t as tr } from '../i18n'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, GitBranch, MessageSquare, Workflow, X } from 'lucide-react'
import { dur, stamp, usageText } from './format'
import { Activity, type ActivityMap, type ActivityProps } from './Activity'
import { ActivityGraph } from './Hubs'
import type { Timeline } from './timeline'
import { Progress } from './ui'
import { stateOf, type Branch, type Moment } from './model'
import { activityLead, priority, runsOf, stateLabel } from './workspaces'

type Open = (node: Branch) => void

function RunRow({ run, clock, go, query, target }: {
  run: Branch; clock: Moment; go: Open; query: string; target?: Branch
}) {
  const [expanded, expand] = useState(false)
  const trees = run.children.slice().sort((a, b) => priority(a, clock) - priority(b, clock))
  const ready = trees.filter(tree => priority(tree, clock) < 3).length
  const limit = Math.max(6, ready)
  const label = stateLabel(run, clock)
  const matches = query && trees.some(tree => [tree, ...tree.leaves].some(n =>
    n.name.toLocaleLowerCase().includes(query)))
  const worker = target?.kind === 'worker' ? target : undefined
  const selectedTree = worker?.parent ?? target
  const selectedIndex = selectedTree ? trees.indexOf(selectedTree) : -1
  const reveal = selectedIndex >= limit
  // Keep the chosen task next to its run title even in a very long grid.
  if (selectedIndex > 0) trees.unshift(...trees.splice(selectedIndex, 1))
  const shown = expanded || matches || reveal ? trees : trees.slice(0, limit)
  const firstExtra = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (expanded) firstExtra.current?.focus()
  }, [expanded])
  return (
    <section className="work-run">
      <button type="button" className="work-objective" data-target={target === run} onClick={() => go(run)}>
        <span className="work-lead"><MessageSquare />{run.parent?.name}</span>
        <strong>{run.name}<ArrowUpRight /></strong>
        <span className="work-numbers">
          <span className="work-status" data-priority={priority(run, clock)}>{label}</span>
          {tr('워크트리', 'Worktrees')} {trees.length} · {tr('워커', 'Workers')} {run.leaves.length}
        </span>
      </button>
      <div className="work-trees">
        {shown.map((tree, i) => {
          const chosen = selectedTree === tree
          const task = chosen && worker ? worker.role + ' · ' + worker.name : ''
          return <button type="button" key={tree.key} ref={i === limit ? firstExtra : undefined}
            data-target={chosen}
            onClick={() => go(tree)} data-priority={priority(tree, clock)}
            title={tree.name + ' · ' + stateLabel(tree, clock)}
            aria-label={[tree.name, tr('워커 ', 'Workers ') + tree.leaves.length, stateLabel(tree, clock), task].filter(Boolean).join(' · ')}>
            <GitBranch /><span className="truncate">{tree.name}</span><b>{tree.leaves.length}</b>
            {task && <span className="work-worker">{task}</span>}
          </button>
        })}
      </div>
      {!matches && !reveal && trees.length > limit && (
        <button type="button" className="btn ghost xs more-trees" aria-expanded={expanded}
          onClick={() => expand(!expanded)}>
          <ChevronDown />{expanded ? tr('접기', 'Collapse') : tr('워크트리 ' + (trees.length - limit) + '개 더보기', 'Show more worktrees · ' + (trees.length - limit))}
        </button>
      )}
    </section>
  )
}

function Details({ space, clock, go, jump, query, close, timeline, position, index, target }: {
  jump: ActivityProps['jump']
  target?: Branch
  space: Branch; clock: Moment; go: Open; query: string
  close: () => void; timeline: Timeline; position: number; index: number
}) {
  const sort = (a: Branch, b: Branch) => priority(a, clock) - priority(b, clock) || b.s - a.s
  const activeRun = activityLead(target)
  const runs = runsOf(space).sort((a, b) => Number(b === activeRun) - Number(a === activeRun) || sort(a, b))
  const chats = space.children.filter(c => c.chat).sort(sort)
  const counts = clock.agg(space.leaves)
  const usage = usageText(space)
  return <>
    <div className="hrow work-meta">
      <button className="btn xs" type="button" onClick={() => go(space)}>
        {tr('공간 열기', 'Open workspace')}<ArrowUpRight />
      </button>
      <button type="button" className="btn ghost" aria-label={tr('선택 해제', 'Clear selection')} onClick={close}><X /></button>
    </div>
    {!!counts.n && <div className="work-progress">
      <div className="hrow between">
        <span>{tr('완료', 'Done')} {counts.done} / {counts.n}</span>
        {timeline.hist[index]?.some(Boolean) &&
          <ActivityGraph {...{ timeline, position, index }} color={space.color} />}
      </div>
      <Progress done={counts.done} n={counts.n} />
      <small>{[clock.view === 'gone' ? tr('보관', 'Archive') : space.unresolved ? tr('소속 미확인', 'Unassigned') : space.host, usage.meta].filter(Boolean).join(' · ')}</small>
    </div>}
    {runs.map(run => <RunRow key={run.key} {...{ run, go, clock, query, target }} />)}
    {!!chats.length && <div className="work-chat-list">
      <div className="work-eyebrow">{tr('단독 채팅', 'Standalone chats')} {chats.length}</div>
      {chats.map(chat => {
        const state = stateOf(chat, clock.t)
        return <button type="button" className="work-chat" key={chat.key} data-target={target === chat}
          onClick={() => jump(space, chat)}>
          <MessageSquare /><span>{chat.name}</span>
          <small data-priority={priority(chat, clock)}>
            {state === 2 ? stamp(chat.e) : state === 1 ? tr('답변 중 · ', 'Replying · ') + dur(clock.t - chat.s) : tr('시작 전', 'Not started')}
          </small>
          <ArrowUpRight />
        </button>
      })}
    </div>}
  </>
}

function totals(space: Branch) {
  const chats = space.children.filter(child => child.chat).length
  const workers = space.leaves.length - chats
  return [
    space.runs && tr('런 ', 'Runs ') + space.runs, workers && tr('워커 ', 'Workers ') + workers, chats && tr('채팅 ', 'Chats ') + chats,
  ].filter(Boolean).join(' · ')
}

const panels = ['spaces', 'now', 'attn'] as const
export type WorkPanel = typeof panels[number]

export function WorkspaceDetail({
  spaces, mapSpaces, selected, choose, go, close, finished, query,
  panel, show, activity, timeline, position, target, activityMap, sourcePanel,
}: {
  spaces: Branch[]; mapSpaces: Branch[]; selected?: Branch; choose: Open; go: Open
  close: () => void; finished: boolean; query: string
  panel: WorkPanel; show: (panel: WorkPanel) => void; activity: ActivityProps
  timeline: Timeline; position: number
  target?: Branch; activityMap?: ActivityMap; sourcePanel?: 'now' | 'attn'
}) {
  const { clock, report } = activity
  const labels = { spaces: tr('작업 구조', 'Structure'), now: tr('실행 중', 'Running'), attn: tr('확인 필요', 'Attention') }
  const totalsByTab = { spaces: spaces.length, now: report.running, attn: report.alerts.length }
  const detailId = useId()
  const row = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const numbers = new Map(mapSpaces.map((space, i) => [space, i + 1]))
  useLayoutEffect(() => {
    const trigger = row.current
    const scroll = list.current
    if (!trigger || !scroll || panel !== 'spaces') return
    // Prefer showing the workspace header. Scroll farther for a deep activity.
    scroll.scrollTop = trigger.offsetTop
    const item = scroll.querySelector<HTMLElement>('[data-target="true"]')
    if (item) {
      const bounds = scroll.getBoundingClientRect()
      const bottom = window.matchMedia('(max-width:959px)').matches
        ? Math.min(bounds.bottom, bounds.top + Math.max(160, window.innerHeight * .26)) : bounds.bottom
      const delta = item.getBoundingClientRect().bottom - bottom
      if (delta > -12) scroll.scrollTop += delta + 12
    }
  }, [selected?.key, target?.key, panel])
  useLayoutEffect(() => {
    const trigger = list.current?.querySelector<HTMLElement>('[data-target="true"]') ?? row.current
    if (!trigger || trigger.closest('[hidden]')) return
    trigger.focus({ preventScroll: true })
    const rect = trigger.getBoundingClientRect()
    // Keep both the close-up and the beginning of the details visible on phones.
    if (target && window.matchMedia('(max-width:959px)').matches) {
      const map = trigger.closest('.board-layout')?.querySelector('.board-map')
      const top = Math.max(map?.getBoundingClientRect().top ?? 0, rect.bottom + 24 - window.innerHeight)
      window.scrollBy({ top, behavior: 'instant' })
    } else if (window.matchMedia('(max-width:959px)').matches && rect.bottom > window.innerHeight - 180) {
      window.scrollBy({ top: rect.bottom + 180 - window.innerHeight, behavior: 'instant' })
    } else if (rect.top < 0 || rect.bottom > window.innerHeight) trigger.scrollIntoView({ block: 'nearest' })
  }, [selected?.key, target?.key, panel])
  return (
    <aside className="card work-inspector" aria-label={tr('작업 구조와 활동', 'Work structure and activity')}>
      <header>
        <div className="tabs work-tabs" role="tablist" aria-label={tr('작업 보기', 'Task views')}>
          {panels.map((key, index) => (
            <button type="button" role="tab" className="tab" key={key} id={'work-tab-' + key}
              aria-controls={'work-panel-' + key} aria-selected={panel === key}
              tabIndex={panel === key ? 0 : -1} onClick={() => show(key)}
              onKeyDown={event => {
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? panels.length - 1
                  : event.key === 'ArrowRight' ? (index + 1) % panels.length
                  : event.key === 'ArrowLeft' ? (index + panels.length - 1) % panels.length : -1
                if (next >= 0) { event.preventDefault(); show(panels[next]) }
              }}>
              {labels[key]}<b data-active={totalsByTab[key] > 0}>{totalsByTab[key]}</b>
            </button>
          ))}
        </div>
      </header>
      <div className="work-list" ref={list} id="work-panel-spaces" role="tabpanel" aria-labelledby="work-tab-spaces"
        hidden={panel !== 'spaces'}>
        {!spaces.length && <div className="empty muted">{tr('현재 조건에 맞는 공간이 없습니다.', 'No matching workspaces.')}</div>}
        {spaces.map((space, index) => {
          const open = space === selected
          const level = priority(space, clock)
          const counts = clock.agg(space.leaves)
          const only = space.leaves.length === 1 ? space.leaves[0] : undefined
          const number = numbers.get(space)
          const Icon = space.runs ? Workflow : MessageSquare
          const label = open && finished ? tr('방금 완료', 'Just finished') : stateLabel(space, clock)
          return <section key={space.key} className="work-space" data-open={open}>
            <button className="work-toggle" type="button" aria-expanded={open} title={space.name}
              aria-controls={open ? detailId : undefined} ref={open ? row : undefined}
              onClick={() => open ? close() : choose(space)}>
              {number ? <span className="work-index">{number}</span> : <Icon />}
              <span className="work-space-name">
                <strong className={open ? '' : 'truncate'}>{space.name}</strong>
                <small>{totals(space)}
                  {!open && counts.n > 1 && counts.done < counts.n && tr(' · 완료 ', ' · Done ') + counts.done + '/' + counts.n}
                  {only && !(open && only.chat) && counts.run > 0 && ' · ' + dur(clock.t - only.s)}
                  {counts.done > 0 && counts.done === counts.n && ' · ' + stamp(space.e)}
                </small>
              </span>
              <span className="work-status" data-priority={level}>{label}</span>
              <ChevronDown className="work-chevron" />
            </button>
            {open && <div id={detailId} className="work-detail-body">
              {!clock.live && <div className="work-eyebrow">{tr('기록', 'Replay')} {stamp(clock.t)}</div>}
              <Details {...{ space, clock, go, query, close, timeline, position, target }} jump={activity.jump}
                index={index} />
            </div>}
          </section>
        })}
      </div>
      {(['now', 'attn'] as const).map(key => (
        <div key={key} className="work-list work-activity" role="tabpanel" id={'work-panel-' + key}
          aria-labelledby={'work-tab-' + key} hidden={panel !== key} tabIndex={0}>
          {(panel === key || sourcePanel === key) && <Activity {...activity} panel={key} map={activityMap} />}
        </div>
      ))}
    </aside>
  )
}
