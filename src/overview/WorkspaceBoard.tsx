import { t as tr } from '../i18n'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, FolderTree, GitBranch, MessageSquare, Radio, Search, UserRound, Workflow, X } from 'lucide-react'
import type { MapProps } from './skins/views'
import type { SkinId } from './skins/choices'
import type { Selection } from './ui'
import { type Branch } from './model'
import type { ActivityMap, ActivityProps } from './Activity'
import { Summary } from './Summary'
import { Playback } from './Playback'
import { timeline } from './timeline'
import { WorkspaceDetail, type WorkPanel } from './WorkspaceDetail'
import {
  activityLead, activityLocation, filters, priority, resolveTarget, runsOf, stateLabel, subset, workspaceList,
  type Filter, type Pin,
} from './workspaces'
import { Figure } from './skins/views'
import './workspaces.css'

type ActivityOrigin = {
  panel: 'now' | 'attn'; query: string; filter: Filter; pin?: Pin
  button: HTMLElement; scrollTop: number; pageY: number
}

// Keep the overview position while a drill-down view replaces the board.
export function useWorkspaceBoard() {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [pin, setPin] = useState<Pin>()
  const [panel, setPanel] = useState<WorkPanel>('spaces')
  const [origin, setOrigin] = useState<ActivityOrigin>()
  return { filter, setFilter, query, setQuery, pin, setPin, panel, setPanel, origin, setOrigin }
}

type Props = MapProps & ReturnType<typeof useWorkspaceBoard> & {
  renderMap: (selection: Selection, headline: ReactNode) => ReactNode
  skin: SkinId
  activity: ActivityProps
}

function Stats({ selection: { scope }, view, data, pending, activity: { report }, show }: Props & {
  show: (panel: WorkPanel) => void
}) {
  const workers = scope.leaves.filter(n => !n.chat)
  const trees = scope.children.flatMap(runsOf).reduce((n, run) => n + run.children.length, 0)
  const unknown = scope.children.filter(n => n.unresolved).length
  const chats = data.chatsKnown ? scope.leaves.length - workers.length : '—'
  return <div className="board-stats" aria-label={view === 'gone' ? tr('보관 전체 통계', 'Archive totals') : tr('현재 전체 통계', 'Current totals')}>
    <button type="button" onClick={() => show('spaces')}><FolderTree />{tr('워크스페이스', 'Workspaces')} <b>{scope.children.length - unknown}</b>
      {!!unknown && <small>{tr('소속 미확인', 'Unassigned')} {unknown}</small>}</button>
    {view === 'open' && <span><MessageSquare />{tr('단독 채팅', 'Standalone chats')} <b>{chats}</b>{data.chatsKnown && !data.chatsOk && tr(' (이전)', ' (cached)')}</span>}
    <span><Workflow />{tr('런', 'Runs')} <b>{scope.runs}</b></span>
    <span><GitBranch />{tr('워크트리', 'Worktrees')} <b>{trees}</b></span>
    <span><UserRound />{tr('워커', 'Workers')} <b>{workers.length}</b></span>
    <button type="button" className="running" onClick={() => show('now')}><Radio />{tr('실행 중', 'Running')} <b>{report.running}</b></button>
    <button type="button" className={pending ? 'attention' : ''} onClick={() => show('attn')}><CircleAlert />{tr('확인', 'Attention')} <b>{pending}</b></button>
  </div>
}

function Headline({ space, selection, finished, preview, target }: {
  space: Branch; selection: Selection; finished: boolean; preview: boolean; target?: Branch
}) {
  const { clock, go } = selection
  const current = activityLead(target) ?? [...runsOf(space), ...space.children.filter(c => c.chat)]
    .sort((a,b) => priority(a, clock) - priority(b, clock) || b.e - a.e)[0]
  if (!current) return null
  return <button type="button" className="board-lead" title={space.name + ' · ' + current.name}
    onClick={() => go(space)}>
    <span>{preview && <small className="board-preview">{tr('미리보기', 'Preview')}</small>}
      <strong className="truncate">{space.name}</strong>
      <small data-priority={priority(current, clock)}>{finished ? tr('방금 완료', 'Just finished') : stateLabel(current, clock)}</small>
    </span>
    <span className="truncate">{current.name}</span>
  </button>
}

function Strip({ title, spaces, selection, selected, stars, reduced }: {
  title: string; spaces: Branch[]; selection: Selection; selected?: Branch; stars: boolean; reduced: boolean
}) {
  const [all, setAll] = useState(() => !!selected && spaces.indexOf(selected) >= 6)
  if (!spaces.length) return null
  const { go, scope, setHover, hover } = selection
  const visible = all ? spaces : spaces.slice(0, 6)
  return <section className={'board-strip' + (stars ? ' nm4 constellation-chat' : '') + (reduced ? ' nm4-still' : '')}>
    <div className="board-strip-title">{title} <b>{spaces.length}</b>
      {spaces.length > 6 && <button className="btn ghost xs" type="button" aria-expanded={all}
        onClick={() => setAll(!all)}>{all ? tr('접기', 'Collapse') : '+' + (spaces.length - 6) + tr(' 더보기', ' more')}</button>}
    </div>
    <div className="board-minor">
      {visible.map((space, i) => {
        const index = scope.children.indexOf(space)
        const Icon = !space.leaves.length ? FolderTree : space.runs ? Workflow : MessageSquare
        const hint = space.name + ' · ' + stateLabel(space, selection.clock)
        return <button key={space.key} type="button" title={hint} aria-label={hint + tr(' · 작업 구조', ' · Work structure')}
          aria-pressed={space === selected} data-hover={index === hover} data-strip-index={index}
          onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(-1)}
          onFocus={() => setHover(index)} onBlur={() => setHover(-1)} onClick={() => go(space)}>
          {stars ? <Figure shape={4 + i % 6} running={false} reduced={reduced} level={0} /> : <Icon />}
          <span className="truncate">{space.name}</span>
        </button>
      })}
    </div>
  </section>
}

function useSubset(scope: Branch, spaces: Branch[]) {
  // Clock ticks and pointer movement should not rebuild the map and playback timeline.
  const keys = JSON.stringify(spaces.map(n => n.key))
  return useMemo(() => subset(scope, spaces), [scope, keys])
}

export function WorkspaceBoard(props: Props) {
  const { selection, filter, setFilter, query, setQuery, data, player, skin, reduced, activity, panel, setPanel, renderMap } = props
  const { scope, clock, go } = selection
  const { pin, setPin, origin, setOrigin } = props
  const [hot, setHot] = useState<string>()
  const [preview, setPreview] = useState<Pick<Pin, 'key' | 'target'>>()
  const order = useRef<string[]>([])
  const input = useRef<HTMLInputElement>(null)
  const opener = useRef<{ button: HTMLElement; top: number } | null>(null)
  const board = useRef<HTMLDivElement>(null)
  const list = workspaceList(scope, clock, filter, query, pin, order.current)
  const { counts, stage, visible, selected, finished } = list
  const target = resolveTarget(selected, pin?.target)
  const peek = preview && scope.children.find(n => n.key === preview.key)
  const mapSpaces = peek && !visible.includes(peek) ? [...visible, peek] : visible
  useLayoutEffect(() => {
    order.current = stage.map(n => n.key)
    if (pin && !selected) close(!!origin)
  })
  function close(restore = true) {
    setPin(restore ? origin?.pin : undefined)
    setHot(undefined)
    setPreview(undefined)
    setOrigin(undefined)
    if (restore && origin) {
      setPanel(origin.panel)
      setQuery(origin.query)
      setFilter(origin.filter)
      requestAnimationFrame(() => {
        const source = board.current?.querySelector<HTMLElement>('#work-panel-' + origin.panel)
        if (!source || source.hidden) return
        source.scrollTop = origin.scrollTop
        const button = source.contains(origin.button) ? origin.button :
          board.current?.querySelector<HTMLElement>('#work-tab-' + origin.panel)
        button?.focus({ preventScroll: true })
        setPreview(undefined)
        window.scrollTo({ top: origin.pageY, behavior: 'instant' })
      })
      return
    }
    if (restore) requestAnimationFrame(() => {
      const original = opener.current
      if (original?.button.isConnected && original.button.offsetWidth) {
        const { button, top } = original
        if (button.closest('.work-list')) return button.focus()
        button.focus({ preventScroll: true })
        if (top >= 0 && top + button.offsetHeight <= window.innerHeight) {
          window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' })
        } else button.scrollIntoView({ block: 'nearest' })
        return
      }
      // Returning from a drill-down or changing skins recreates the original button.
      const index = selected ? scope.children.indexOf(selected) : -1
      const replacement = board.current?.querySelector<HTMLElement>(
        `[data-strip-index="${index}"],[data-space-index="${selected ? mapSpaces.indexOf(selected) : -1}"]`,
      )
      const target = replacement ?? input.current
      target?.focus()
    })
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        document.querySelector('[role="dialog"], .habitat-large')) return
      if (e.key === '/' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      } else if (e.key === 'Escape') {
        if (pin) close()
        else if (query) setQuery('')
        else input.current?.blur()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [pin, origin, query, setQuery])
  function show(panel: WorkPanel) {
    const fromTab = document.activeElement?.closest('.work-tabs')
    setPreview(undefined)
    setHot(undefined)
    setPanel(panel)
    requestAnimationFrame(() => {
      const tab = board.current?.querySelector<HTMLButtonElement>('.work-tabs [aria-selected="true"]')
      tab?.focus({ preventScroll: true })
      if (!fromTab) tab?.closest('aside')?.scrollIntoView({ block: 'nearest' })
    })
  }
  function choose(space: Branch) {
    if (space === selected && panel === 'spaces') return close()
    setOrigin(undefined)
    setPreview(undefined)
    setPanel('spaces')
    const button = document.activeElement
    opener.current = button instanceof HTMLButtonElement ? { button, top: button.getBoundingClientRect().top } : null
    board.current?.querySelector<HTMLButtonElement>('.habitat-large .habitat-tools button:last-child')?.click()
    setPin({ key: space.key, index: stage.indexOf(space), active: priority(space, clock) < 2 })
    setHot(undefined)
  }
  const activityMap: ActivityMap = {
    preview(node, worker) {
      const location = node && activityLocation(node, worker)
      setPreview(location?.space ? { key: location.space.key, target: location.target } : undefined)
    },
    inspect(button, node, worker) {
      const { space, target } = activityLocation(node, worker)
      if (!space || panel === 'spaces') return
      setOrigin({
        panel, button, pageY: window.scrollY, scrollTop: button.closest('.work-list')?.scrollTop ?? 0,
        filter: origin?.filter ?? filter, query: origin?.query ?? query, pin: origin ? origin.pin : pin,
      })
      // Global activity may be outside the current search or filter.
      if (!visible.includes(space)) {
        setQuery('')
        setFilter('all')
      }
      setPanel('spaces')
      setPreview(undefined)
      setHot(undefined)
      setPin({ key: space.key, index: stage.indexOf(space), active: priority(space, clock) < 2, target })
    },
  }
  const highlight = peek ?? scope.children.find(n => n.key === hot) ?? selected
  const interactions: Selection = {
    ...selection, hover: highlight ? scope.children.indexOf(highlight) : -1,
    go: choose, setHover: i => setHot(scope.children[i]?.key),
  }
  const mapSelection: Selection = {
    ...interactions, scope: useSubset(scope, mapSpaces), background: list.background,
    pinned: selected ? mapSpaces.indexOf(selected) : -1, showActivity: show,
    hover: peek ? mapSpaces.indexOf(peek) : hot ? mapSpaces.findIndex(n => n.key === hot) : -1,
    activityTarget: peek ? resolveTarget(peek, preview?.target) : target,
    inspecting: !!origin,
    setHover: i => setHot(mapSpaces[i]?.key),
  }
  const lead = highlight && mapSpaces.includes(highlight) ? highlight : mapSpaces[0]
  const headline = lead && <Headline space={lead} selection={interactions} finished={finished && lead === selected}
    target={lead === (peek ?? selected) ? mapSelection.activityTarget : undefined}
    preview={!!peek || (!!selected && lead !== selected && hot === lead.key)} />
  const total = visible.length
  // The playback cursor stays on the original time axis, even while a filter is empty.
  const shown = useSubset(scope, visible)
  const track = useMemo(() => timeline(shown), [shown])
  const position = player.live ? track.length : track.positionAt(clock.t)
  function change(next: Filter) {
    close(false)
    setPanel('spaces')
    setFilter(next)
  }
  const note = props.view === 'gone' ? '' : !data.directory ? tr('공간 목록을 받지 못해 런과 채팅이 있는 공간만 표시합니다.', 'The directory is unavailable. Only workspaces with runs or chats are shown.') :
    data.partialTrees ? tr('일부 워크스페이스를 불러오지 못했습니다.', 'Some workspaces could not be loaded.') : ''
  return <div id="v-main" className="stack">
    <div className="top workspace-overview" data-skin={skin} ref={board}>
      <div className="board-viewport">
        <div className="board-tools">
          <Stats {...props} show={show} />
          <div className="board-controls">
            <div className="board-filters" role="group" aria-label={tr('워크스페이스 필터', 'Workspace filter')}>
              {(Object.keys(filters) as Filter[]).map(key => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => change(key)}>
                  {filters[key]}<b>{counts[key]}</b>
                </button>
              ))}
            </div>
            <label className="board-search">
              <Search />
              <input type="search" ref={input} aria-label={tr('공간·채팅·런·워크트리·워커 검색', 'Search workspaces, chats, runs, worktrees and workers')} placeholder={tr('공간·채팅·작업 검색', 'Search workspaces, chats, tasks')}
                value={query} onChange={e => { close(false); setPanel('spaces'); setQuery(e.target.value) }} />
              {query ? <><small>{total}{tr('곳', '')}</small><button type="button" aria-label={tr('검색 지우기', 'Clear search')}
                onClick={() => { close(false); setPanel('spaces'); setQuery(''); input.current?.focus() }}><X /></button></> : <kbd>/</kbd>}
            </label>
          </div>
          {(note || data.truncated) && <div className="small muted">{note} {data.truncated && tr('최근 런 40개만 표시', 'Showing the 40 most recent runs')}</div>}
        </div>
        <div className="board-layout" id="workspace-results">
          <div className="board-map" onClick={e => {
            if (selected && e.target instanceof Element &&
              !e.target.closest('button,a,input,details,.slider,#cv')) close(false)
          }}>
            {mapSpaces.length ? renderMap(mapSelection, headline) :
              <div className="card board-empty" role="status">
                <div className="card-title">{total ? filters[filter] + ' · ' + total + tr('곳', '') :
                  query ? tr('검색 결과가 없습니다', 'No results') : filter === 'active' ? tr('활동 중인 공간이 없습니다', 'No active workspaces') :
                  tr('표시할 작업이나 대화가 없습니다', 'No tasks or chats to display')}</div>
                {!total && (query || filter !== 'all') && <button className="btn" type="button" onClick={() => {
                  setQuery(''); change(query ? filter : 'all')
                }}>{query ? tr('검색 지우기', 'Clear search') : tr('전체 보기', 'Show all')}</button>}
                {!clock.live && <Playback {...player} />}
              </div>}
          </div>
          <WorkspaceDetail spaces={visible} {...{ mapSpaces, selected, activity, panel, choose, go, finished, target, activityMap }}
            sourcePanel={origin?.panel}
            show={show} timeline={track} position={position}
            close={() => close()} query={query.trim().toLocaleLowerCase()} />
        </div>
      </div>
      {(list.recent.length + list.chats.length > 0) &&
        <div className="board-strips" key={filter}>
          <Strip title={clock.live ? tr('종료된 작업', 'Finished work') : tr('그 외 작업', 'Other work')} spaces={list.recent} selection={interactions}
            selected={selected} stars={false} reduced={reduced} />
          <Strip title={tr('채팅 전용', 'Chat only')} spaces={list.chats} selection={interactions}
            selected={selected} stars={skin === '4b'} reduced={reduced} />
        </div>}
    </div>
    {visible.length > 0 && <Summary scope={shown} clock={clock} timeline={track} position={position} />}
  </div>
}
