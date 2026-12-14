import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Folder,
  GitBranch,
  Layers3,
  MessageSquare,
  Network,
  Radio,
  Search,
  X,
} from 'lucide-react'
import { motion } from 'motion/react'
import { SignalField, type Wire } from './visual/SignalField'
import { useBoard, type Filter } from './state'
import { activity, alert, jobs, mainJob, spaceKey, stats, time } from './metrics'
import { studioRows } from './visual/studioRows'
import { resolveChoice, sortedLanes, sortedChats, type Selection } from './visual/studioSelection'
import { StudioActivity, type QueueView } from './StudioActivity'
import { StudioPanel } from './StudioPanel'
import { Pulse } from './Pulse'
import { Button } from './ui/button'
import type { Lane, Run, Snapshot, Worker, Workspace } from './types'
import { t } from './i18n'

export function Meter({ workers }: { workers: Worker[] }) {
  return (
    <span className="ticks" aria-hidden="true">
      {workers.map((w) => (
        <i key={w.id} className={w.questions.length ? 'ask' : w.phase} />
      ))}
    </span>
  )
}

function SpaceRow({ space, ordinal, duplicate }: { space: Workspace; ordinal: string; duplicate: boolean }) {
  const starting = useBoard((s) => !!s.snapshot?.startup)
  const s = stats(space)
  const select = useBoard(b => b.select)
  const keyInfo = duplicate ? [space.host, space.id.slice(-6)].join(' · ') : ''
  const state = s.issues ? 'issue' : s.busy ? 'busy' : s.used ? 'rest' : 'unused'
  const enter = () => select({ space: spaceKey(space) })
  return (
    <div
      className={'space ' + state}
      data-port={'ws:' + spaceKey(space)}
      title={[space.name, duplicate ? space.host + ' · ' + space.id : ''].filter(Boolean).join(' · ')}
    >
      <span className="ordinal">{ordinal}</span>
      <span className="spaceTitle">
        <button className="spaceLink" disabled={starting && !space.runs.length} onClick={enter}>
          <strong>{space.name}</strong>
        </button>
        <small>
          <span>
            {[
              keyInfo,
              space.unresolved ? t('소속 미확인', 'Unassigned') : '',
              space.runs.length ? t('런 ', 'Runs ') + space.runs.length : '',
              s.workers.length ? t('워커 ', 'Workers ') + s.workers.length : '',
              !s.used ? (starting ? t('작업 확인 중', 'Loading tasks') : t('연결된 작업 없음', 'No linked tasks')) : '',
            ]
              .filter(Boolean)
              .join('  ·  ')}
          </span>
          {space.chats.length > 0 && (
            <button className="soloLink" onClick={() => select({ space: spaceKey(space), chat: sortedChats(space)[0].id })}>
              {t('단독', 'Chats')} {space.chats.length}
              {s.talking > 0 && <i className="lamp" />}
            </button>
          )}
        </small>
      </span>
      <span className="sideStatus">
        {s.issues ? (
          <>
            <CircleHelp size={12} /> {s.issues}
          </>
        ) : s.running ? (
          <>
            <Radio size={13} /> {s.running}
          </>
        ) : s.busy ? (
          <>
            <i className="lamp" />
            {s.coordinating ? t('지휘', 'Leading') : t('채팅', 'Chat')}
          </>
        ) : (
          <ChevronRight size={13} />
        )}
        {s.workers.length > 0 && <Meter workers={s.workers.slice(0, 16)} />}
      </span>
    </div>
  )
}

function LaneTile({ run, lane, selected }: { run: Run; lane: Lane; selected: boolean }) {
  const w = mainJob(lane)
  const select = useBoard((b) => b.select)
  const count = lane.workers.filter(activity).length
  const highlight = lane.workers.some(alert)
  const common = lane.name.match(/^(.{7,}[-/])[^-/]+$/)?.[1]
  const twins = run.lanes.filter((l) => l.name === lane.name)
  const name =
    twins.length > 1
      ? lane.name
      : common && run.lanes.some((l) => l !== lane && l.name.startsWith(common))
        ? '…' + lane.name.slice(common.length - 1)
        : lane.name
  return (
    <button
      className={'pod ' + (highlight ? 'issue' : count ? 'busy' : 'rest')}
      disabled={run.pending}
      title={lane.name + (w ? ' · ' + w.title : '')}
      aria-label={lane.name + t(' · 워커 ', ' · Workers ') + lane.workers.length}
      aria-pressed={selected} onClick={() => select({ run: run.id, lane: lane.id })}
    >
      <GitBranch size={12} />
      <span>{name}</span>
      {twins.length > 1 && <em>#{twins.indexOf(lane) + 1}</em>}
      <b>{count > 0 && <i className="lamp" />}{lane.workers.length}</b>
    </button>
  )
}

function RunRow({
  run,
  selection,
  ordinal,
}: {
  run: Run
  selection?: Selection
  ordinal: string
}) {
  const select = useBoard(b => b.select)
  const query = useBoard(b => b.query)
  const [expanded, setExpanded] = useState(false)
  const lanes = sortedLanes(run)
  const all = expanded || !!query.trim()
  const visible = all ? lanes : lanes.slice(0, 6)
  const current = selection?.run === run ? selection.lane : undefined
  if (current && !visible.includes(current)) visible[visible.length - 1] = current
  const workers = jobs(run)
  const active = workers.filter(activity).length
  const issue = workers.filter(alert).length + run.questions.length
  const lead = run.lead || t('지휘 채팅 미확인', 'Lead chat unavailable')
  const label = run.pending
    ? t('확인 중', 'Checking')
    : issue
      ? t('확인 ', 'Review ') + issue
      : active
        ? t('실행 ', 'Running ') + active
        : run.coordinating
          ? t('지휘 중', 'Leading')
          : workers.length
            ? t('완료', 'Done')
            : t('워커 없음', 'No workers')
  const state = issue ? 'issue' : active || run.coordinating ? 'busy' : 'rest'
  return (
    <div
      data-port={'run:' + run.id}
      className={'runRow ' + state}
    >
      <button
        className="runSummary"
        aria-pressed={selection?.run === run}
        onClick={() => select({ run: run.id })}
        title={
          lead +
          ' → ' +
          run.title +
          (run.pending ? '' : t(' · 트리 ', ' · Trees ') + run.lanes.length + t(' · 워커 ', ' · Workers ') + workers.length)
        }
      >
        <span className="index">{ordinal}</span>
        <span className="leader">
          <MessageSquare size={12} />
          <span>{run.lanes.length > 1 && t('트리 ', 'Trees ') + run.lanes.length + ' · '}{t('워커', 'Workers')} {workers.length}</span>
          <b>{label}</b>
        </span>
        <strong>
          <span>{run.title}</span>
          <ChevronRight size={14} />
        </strong>
        {run.lanes.length > 1 && <span className="run-counts">
          {active > 0 && <span className="live">{t('실행', 'Running')} {active}</span>}
          {issue > 0 && <span className="alert">{t('확인', 'Review')} {issue}</span>}
          {t('완료', 'Done')} {workers.filter(w => w.phase === 'done').length}
        </span>}
      </button>
      <div className="podSection">
        {run.lanes.length === 1 ? (
          <SingleLane run={run} lane={run.lanes[0]} selected={!!current} />
        ) : run.lanes.length ? (
          <>
            <div className="podGrid">
              {visible.map(l => <LaneTile key={l.id} run={run} lane={l} selected={current === l} />)}
            </div>
            {lanes.length > 6 && !query.trim() && (
              <button className="fold-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                <ChevronDown size={13} />{expanded ? t('주요 트리만 보기', 'Show fewer trees') : t(`+${lanes.length - 6} · 전체 트리 보기`, `+${lanes.length - 6} · Show all trees`)}
              </button>
            )}
          </>
        ) : (
          <span className="faint">{run.pending ? t('작업 상태 확인 중', 'Loading task status') : t('연결된 워크트리 없음', 'No linked worktrees')}</span>
        )}
      </div>
    </div>
  )
}

function SingleLane({ run, lane, selected }: { run: Run; lane: Lane; selected: boolean }) {
  const w = mainJob(lane)
  const select = useBoard((b) => b.select)
  return (
    <button
      className="oneTree"
      disabled={run.pending}
      title={w?.title ?? lane.name}
      aria-pressed={selected}
      onClick={() => select({ run: run.id, lane: lane.id })}
    >
      <span>
        <GitBranch size={13} />
        <strong>{lane.name}</strong>
        <Meter workers={lane.workers} />
      </span>
      {w && (
        <small>
          {activity(w) ? <Radio size={13} /> : alert(w) ? <CircleHelp size={13} /> : <CircleCheck size={13} />}
          <span>{w.title}</span>
        </small>
      )}
    </button>
  )
}

function Destination({ space, ordinal, selection }: { space: Workspace; ordinal: string; selection?: Selection }) {
  const s = stats(space)
  const select = useBoard((b) => b.select)
  const c = sortedChats(space)[0]
  const open = () => select({ space: spaceKey(space), chat: c?.id })
  const kind = s.issues ? 'issue' : s.busy ? 'busy' : 'rest'
  return (
    <div
      className={'destination ' + kind + (space.runs.length ? '' : ' soloOnly')}
      data-port={'end:' + spaceKey(space)}
    >
      {space.runs.length > 0 ? (
        <>
          <div className="streamTitle">
            <span className="index">{ordinal}</span>
            <span className="spaceLabel">{space.name}</span>
            <span className="divider" />
            {space.chats.length > 0 && (
              <button onClick={open} className="solo">
                <MessageSquare size={12} />
                {t('단독', 'Chats')} {space.chats.length}
                {s.talking > 0 && <i className="lamp" />}
                <ChevronRight size={12} />
              </button>
            )}
          </div>
          {space.runs.map((r) => (
            <RunRow
              key={r.id}
              run={r}
              ordinal={ordinal}
              selection={selection}
            />
          ))}
        </>
      ) : (
        <button className="chatStream" onClick={open}>
          <span className="index">{ordinal}</span>
          <span className="mobileSpace">{space.name}</span>
          <MessageSquare size={13} />
          <span className="chatTitle">{c?.title || t('단독 채팅', 'Standalone chat')}</span>
          {space.chats.length > 1 && <small>+{space.chats.length - 1}</small>}
          {c?.working ? (
            <span className="chatLive">
              <i className="lamp" />
              {t('답변 중', 'Replying')}
            </span>
          ) : (
            <time>{c ? time(c.at) : '—'}</time>
          )}
          <ChevronRight size={12} />
        </button>
      )}
    </div>
  )
}

export function Overview({ snap, spaces, blocked }: { snap: Snapshot; spaces: Workspace[]; blocked: boolean }) {
  const { query, filter, filterBy, search, frozen, choice, select, route } = useBoard()
  const [queue, change] = useState<QueueView>()
  const [chatsOpen, setChatsOpen] = useState(true)
  const scroll = useRef<HTMLDivElement>(null)
  const startup = snap.startup
  const listing = startup === 'spaces'
  const [focus, setFocus] = useState<string>()
  const [searching, setSearching] = useState(!!query)
  const input = useRef<HTMLInputElement>(null)
  const { rows: found, busyCount } = useMemo(
    () => studioRows(spaces, listing ? 'all' : filter, query),
    [spaces, listing, filter, query],
  )
  const selection = resolveChoice(found.map(row => row.space), choice)
  const selected = selection && spaceKey(selection.space)
  const rows = found.filter(({ space }) => space.runs.length || space.chats.some(c => c.working))
  const chats = found.filter(({ space }) => !space.runs.length && !space.chats.some(c => c.working))
  const expanded = chatsOpen || !!query.trim()
  const runs = useMemo(() => spaces.flatMap(s => s.runs), [spaces])
  useEffect(() => {
    if (!choice || !scroll.current) return
    const viewport = scroll.current
    const target = viewport.querySelector<HTMLElement>('.spacePair[data-selected] .runSummary[aria-pressed=true], .spacePair[data-selected] .chatStream')
    if (!target) return
    const outer = viewport.getBoundingClientRect()
    const inner = target.getBoundingClientRect()
    if (inner.top < outer.top || inner.bottom > outer.bottom)
      viewport.scrollTop += inner.top - outer.top - Math.max(0, (outer.height - inner.height) / 2)
  }, [choice])
  const wires = rows.flatMap<Wire>(({ space: s, key: id }) => {
    const status = stats(s)
    if (!s.runs.length)
      return [
        {
          id,
          from: 'ws:' + id,
          to: 'end:' + id,
          active: status.busy && !blocked,
          axis: 'x',
          tone: status.busy ? 'mint' : 'idle',
          weight: s.chats.length,
        },
      ]
    return s.runs.map((run): Wire => {
      const workers = jobs(run)
      const active = run.coordinating || workers.some(activity)
      const issue = workers.some(alert) || !!run.questions.length
      return {
        id: 'run:' + run.id,
        from: 'ws:' + id,
        to: 'run:' + run.id,
        active: active && !blocked,
        axis: 'x',
        tone: issue ? 'amber' : active ? 'mint' : 'violet',
        weight: workers.length,
      }
    })
  })
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        document.activeElement !== input.current &&
        !useBoard.getState().inspect
      ) {
        e.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (searching) input.current?.focus()
  }, [searching])
  useEffect(() => {
    if (choice && !query && document.activeElement !== input.current) setSearching(false)
  }, [choice, query])
  const tabs: [Filter, string, number][] = [
    ['all', t('전체', 'All'), spaces.length],
    ['busy', t('활동', 'Active'), busyCount],
  ]
  return (
    <>
      <StudioActivity snap={snap} spaces={spaces} view={queue} change={change} />
      <div className="studio-grid">
        <section className="overview" aria-label={t('공간과 런', 'Spaces and runs')}>
          <div className="mapHeader">
            <div className="railHead">
              {searching ? (
                <div className="search">
                  <Search size={14} />
                  <input
                    ref={input}
                    aria-label={t('공간과 작업 검색', 'Search spaces and tasks')}
                    placeholder={t('공간·채팅·작업 검색', 'Search spaces, chats, tasks')}
                    value={query}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        search('')
                        setSearching(false)
                      }
                    }}
                    onChange={(e) => search(e.target.value)}
                  />
                  <button
                    aria-label={t('검색 닫기', 'Close search')}
                    onClick={() => {
                      search('')
                      setSearching(false)
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <>
                  {tabs.filter(([key]) => !route.archive || key === 'all').map(([key, text, count]) => (
                    <button
                      key={key}
                      disabled={listing && key !== 'all'}
                      aria-pressed={listing ? key === 'all' : filter === key}
                      onClick={() => filterBy(key)}
                    >
                      {text}
                      <b>{startup && key !== 'all' && !count ? '…' : count}</b>
                    </button>
                  ))}
                  <button aria-label={t('검색', 'Search')} title={t('공간·채팅·작업 검색 (/)', 'Search spaces, chats and tasks (/)')} onClick={() => setSearching(true)}>
                    <Search size={15} />
                  </button>
                </>
              )}
            </div>
            <div className="wireTitle">
              <i />
              SIGNAL
              <i />
            </div>
            <div className="graphHead">
              <span>
                <Network size={15} />
                {t('지휘 채팅 · 런', 'Lead chat · Run')}
              </span>
              <span>
                <Layers3 size={15} />
                {t('병렬 워크트리', 'Parallel worktrees')}
              </span>
            </div>
          </div>
          <div className="map-scroll" ref={scroll}>
            {!found.length ? (
              <div className="nothing">
                <Folder />
                {query.trim()
                  ? t('일치하는 항목이 없습니다.', 'No matches.')
                  : startup
                    ? t('작업을 확인하고 있습니다…', 'Loading tasks…')
                    : filter === 'busy'
                      ? t('활동 중인 작업이 없습니다.', 'No active tasks.')
                      : route.archive ? t('보관된 런이 없습니다.', 'No archived runs.') : t('표시할 작업이 없습니다.', 'No tasks to show.')}
                <button
                  onClick={() => {
                    filterBy('all')
                    search('')
                    setSearching(false)
                  }}
                >
                  {t('전체 공간 보기', 'Show all spaces')}
                </button>
              </div>
            ) : rows.length ? (
              <motion.div
                className="network"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.22 }}
              >
                <SignalField
                  links={wires}
                  paused={frozen || blocked}
                  highlight={wires.filter(w => w.from === 'ws:' + focus || w.from === 'ws:' + selected).map(w => w.id)}
                />
                {rows.map(({ space, ordinal, key, duplicate }) => (
                  <div
                    key={key}
                    className={focus === key || selected === key ? 'spacePair lit' : 'spacePair'}
                    data-selected={selected === key || undefined}
                    onPointerEnter={() => setFocus(key)}
                    onPointerLeave={() => setFocus(undefined)}
                    onFocus={() => setFocus(key)}
                    onBlur={() => setFocus(undefined)}
                  >
                    <SpaceRow space={space} ordinal={ordinal} duplicate={duplicate} />
                    <Destination space={space} ordinal={ordinal} selection={selection} />
                  </div>
                ))}
              </motion.div>
            ) : <p className="faint">{t('아래 채팅 전용 목록에서 공간을 선택하세요.', 'Select a chat-only space below.')}</p>}
          </div>
          {!!chats.length && <div className="chat-belt">
            <button className="fold-button" aria-expanded={expanded} disabled={!!query.trim()}
              onClick={() => setChatsOpen(!expanded)}>
              <MessageSquare size={13} />{t('채팅 전용', 'Chat only')} {chats.length}<ChevronDown size={13} />
            </button>
            {expanded && chats.map(({ space, key, duplicate }) => (
              <button key={key} title={space.name + ' · ' + space.host} aria-pressed={selected === key}
                onClick={() => select({ space: key })}>
                {space.name}{duplicate && ' · ' + space.host}
              </button>
            ))}
          </div>}
        </section>
        <StudioPanel
          selection={selection}
          now={snap.updated ?? Date.now()}
          back={queue?.hidden && (
            <Button variant="ghost" size="sm" onClick={() => change({ ...queue, hidden: false })}>
              <ArrowLeft />{queue.kind === 'running' ? t('실행 목록', 'Running') : t('확인 목록', 'Review')}
            </Button>
          )}
        />
      </div>
      {!startup && <Pulse map runs={runs} />}
    </>
  )
}
