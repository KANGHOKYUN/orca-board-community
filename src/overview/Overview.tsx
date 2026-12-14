import { t as tr } from '../i18n'
import { BoardHeader } from '../BoardHeader'
import { Fragment, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Branch, collapse, runRoute, DAY, keysOf, moment, nodeAt, pathOf, seconds, type Seen, type View } from './model'
import { clip, stamp } from './format'
import { timeline } from './timeline'
import { Activity, activity } from './Activity'
import { MapSettings } from './skins/MapSettings'
import { useMapSettings } from './skins/useMapSettings'
import { WorkspaceMap } from './skins/WorkspaceMap'
import { WorkspaceBoard, useWorkspaceBoard } from './WorkspaceBoard'
import type { MapProps } from './skins/views'
import type { SkinId } from './skins/choices'
import { Hubs } from './Hubs'
import { Summary } from './Summary'
import { OrbitMap } from './OrbitMap'
import { Legend, Tree } from './Tree'
import { Icon } from './ui'
import { useOverview } from './useOverview'
import { linkedRun } from '../transport'
import { Playback, usePlayback } from './Playback'

const storageKey = 'orch-overview-seen'
function readSeen(): Seen {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if (saved && typeof saved === 'object') return saved
  } catch {
    /* Browser storage can be disabled. */
  }
  return {}
}

type Route = { view: View; keys: string[]; run?: string }
function routeFromHistory(): Route {
  const state = window.history.state
  const view: View = state?.view === 'gone' ? 'gone' : 'open'
  const keys: string[] = Array.isArray(state?.keys) ? state.keys : ['root']
  return { view, keys, run: linkedRun(location.search) }
}
function useNavigation(roots?: Record<View, Branch>) {
  const [request, setRoute] = useState(routeFromHistory)
  const route = (request.run && roots && runRoute(roots, request.run)) || request
  const [hover, setHover] = useState(-1)
  const [scroll, scrollTo] = useState(0)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function navigate(view: View, keys: string[] = ['root']) {
    if (route.view === view && JSON.stringify(keys) === JSON.stringify(route.keys)) return
    const next = { view, keys }
    const url = new URL(location.href)
    url.searchParams.delete('run')
    window.history.pushState(next, '', url)
    setRoute(next)
    setHover(-1)
  }
  function go(node: Branch) {
    navigate(route.view, keysOf(collapse(node)))
  }
  function jump(node: Branch, worker?: Branch) {
    const scope = collapse(node)
    navigate(route.view, keysOf(scope))
    setHover(worker ? scope.children.findIndex((h) => h === worker || h.leaves.includes(worker)) : -1)
    scrollTo((x) => x + 1)
  }
  useLayoutEffect(() => {
    if (scroll)
      document
        .querySelector('#tv, #cv, .workspace-overview')
        ?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
  }, [scroll, reduced])
  useEffect(() => {
    let lastPop = 0,
      timeout = 0
    const pop = () => {
      lastPop = Date.now()
      setRoute(routeFromHistory())
      setHover(-1)
    }
    // Embedded browsers do not always translate mouse side buttons to history events.
    function mouse(e: MouseEvent) {
      if (e.button !== 3 && e.button !== 4) return
      const at = Date.now()
      clearTimeout(timeout)
      timeout = window.setTimeout(() => {
        if (lastPop < at) window.history.go(e.button === 3 ? -1 : 1)
      }, 150)
    }
    window.addEventListener('popstate', pop)
    window.addEventListener('mouseup', mouse)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('popstate', pop)
      window.removeEventListener('mouseup', mouse)
    }
  }, [])
  return { ...route, go, jump, hover, setHover, reduced, navigate }
}

function Breadcrumb({ scope, go }: { scope?: Branch; go: (n: Branch) => void }) {
  return (
    <nav aria-label="breadcrumb">
      <ol id="bc" className="bc">
        {!scope ? (
          <li>
            <span aria-current="page">Orca</span>
          </li>
        ) : (
          pathOf(scope).map((n, i) => {
            const title = n.title + ' · ' + n.name
            const name = n.kind === 'root' ? 'Orca' : clip(n.name, 26)
            return (
              <Fragment key={n.key}>
                {i > 0 && (
                  <li role="presentation" aria-hidden="true">
                    <Icon name="chevron" />
                  </li>
                )}
                <li>
                  {n === scope ? (
                    <span aria-current="page" title={title}>
                      {name}
                    </span>
                  ) : (
                    <a
                      href="#"
                      title={title}
                      onClick={(e) => {
                        e.preventDefault()
                        go(n)
                      }}
                    >
                      {name}
                    </a>
                  )}
                </li>
              </Fragment>
            )
          })
        )}
      </ol>
    </nav>
  )
}

function MapHeader({
  scope,
  view,
  truncated,
  active,
}: {
  scope: Branch
  view: View
  truncated: boolean
  active: number
}) {
  const root = scope.kind === 'root',
    chats = scope.leaves.filter((l) => l.chat).length,
    workers = scope.leaves.length - chats
  const title = root
    ? view === 'gone'
      ? tr('보관된 워크스페이스', 'Archived workspaces')
      : tr('현재 워크스페이스', 'Current workspaces')
    : scope.title + ' · ' + clip(scope.name, 48)
  const desc = [
    root ? tr('워크스페이스 ', 'Workspaces ') + scope.children.length : '',
    scope.runs ? tr('런 ', 'Runs ') + scope.runs : '',
    workers ? tr('워커 ', 'Workers ') + workers : '',
    chats ? tr('채팅 ', 'Chats ') + chats : '',
    scope.children[0]?.kind === 'worker'
      ? tr('맨 안쪽 단계입니다', 'This is the deepest level')
      : root
        ? tr('허브를 누르면 안으로 들어갑니다', 'Select a hub to explore it')
        : tr('번호가 붙은 노드를 누르면 안으로 들어갑니다', 'Select a numbered node to explore it'),
    truncated ? tr('최근 런 40개만 표시', 'Showing the 40 most recent runs') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="card-header">
      <div className="card-title" id="map-title">
        {title}
      </div>
      <div className="card-desc" id="map-desc">
        {desc}
      </div>
      <div className="card-action">
        <span className={'badge ' + (active ? 'default' : 'outline')} id="map-live" data-n={active}>
          {active > 0 && <Icon name="loader" />}
          {active ? active + tr('개 실행 중', ' running') : tr('실행 중인 작업 없음', 'No running tasks')}
        </span>
      </div>
    </div>
  )
}

const sections: Record<string, string> = { runs: tr('런', 'Runs'), workers: tr('워커', 'Workers'), tasks: tr('작업', 'Tasks'), messages: tr('메시지', 'Messages') }
function Empty({ view, gone }: { view: View; gone: number }) {
  return (
    <div id="v-empty" className="card">
      <div className="card-content">
        <div className="empty">
          <div className="empty-header">
            <div className="empty-icon">
              <Icon name="orbit" />
            </div>
            <div className="empty-title" id="empty-title">
              {view === 'gone' ? tr('보관된 런이 없습니다', 'No archived runs') : tr('현재 표시할 워크스페이스가 없습니다', 'No workspaces to show')}
            </div>
            <div className="empty-desc" id="empty-desc">
              {view === 'gone'
                ? tr('Orca에서 워크스페이스를 삭제한 런이 여기에 모입니다.', 'Runs from deleted workspaces appear here.')
                : gone
                  ? tr('삭제한 워크스페이스 ' + gone + '곳의 런은 보관 탭에 있습니다.', 'Runs from removed workspaces are in the Archive tab.')
                  : tr('채팅을 열거나 오케스트레이션을 시작하면 워크스페이스가 이 지도에 나타납니다.', 'Open a chat or start a run to see a workspace on this map.')}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function MapPanel({ skin, ...props }: MapProps & { skin: SkinId }) {
  const { selection, reduced, view, data, player } = props
  const { scope, clock } = selection
  const standard = (
    <div className="card">
      <MapHeader
        scope={scope}
        view={view}
        truncated={data.truncated}
        active={clock.agg(scope.leaves).run}
      />
      <div className="card-content">
        {scope.kind === 'root' ? (
          <>
            <OrbitMap key={view} {...selection} reduced={reduced} playing={player.playing} />
            <Legend scope={scope} clock={clock} />
          </>
        ) : (
          <Tree selection={selection} reduced={reduced} />
        )}
      </div>
      <Playback {...player} />
    </div>
  )
  return scope.kind === 'root' ? (
    <WorkspaceMap key={skin} skin={skin} {...props} fallback={standard} />
  ) : standard
}

export function Overview() {
  const { data, alert, refresh, refreshing } = useOverview()
  const { view, keys, navigate, go, jump, hover, setHover, reduced } = useNavigation(data?.roots)
  const settings = useMapSettings()
  // Keep each tab's selection and filters when returning from a drill-down.
  const openBoard = useWorkspaceBoard()
  const archivedBoard = useWorkspaceBoard()
  const board = view === 'gone' ? archivedBoard : openBoard
  const [seen, setSeen] = useState(readSeen)
  function acknowledge(key: string) {
    const now = Math.floor(Date.now() / 1000)
    const next: Record<string, number> = { ...seen, [key]: now }
    for (const k of Object.keys(next)) if (now - next[k] > 30 * DAY) delete next[k]
    setSeen(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      /* Session only */
    }
  }
  const root = data?.roots[view]
  const target = root?.children.length ? nodeAt(root, keys) : undefined
  const scope = target && !target.leaves.length ? root : target
  const track = useMemo(() => timeline(scope ?? new Branch('root', 'root', 'Orca')), [scope])
  const player = usePlayback(track, view)
  const clock = moment(player.time, player.live, view, seen)
  const stale = data?.staleSince
  const old = stale && player.live
  const navKey = JSON.stringify([view, keys])
  const selection = scope && { scope, clock, go, hover, setHover }
  const report = data && root && scope ? activity(root, clock, data.chatsOk) : undefined
  const home = scope?.kind === 'root'
  const activityProps = report && data && {
    report, clock, chatsOk: data.chatsOk, chatsKnown: data.chatsKnown, jump, ack: acknowledge,
  }
  const map = data && report && {
    data, view, timeline: track, player, skin: settings.skin, pending: report.alerts.length,
    reduced: home ? settings.reduced : reduced, setReduced: settings.pause,
  }
  return (
    <div className="page">
      <BoardHeader
        view="overview"
        onHome={() => navigate('open')}
        onRefresh={() => void refresh(true)}
        refreshing={refreshing}
        breadcrumb={scope && !home ? <Breadcrumb scope={scope} go={go} /> : undefined}
        tool={<MapSettings {...settings} />}
      >
        <div className="tabs" role="tablist" aria-label={tr('런 구분', 'Workspace view')}>
          <button
            type="button"
            className="tab"
            role="tab"
            id="tab-open"
            aria-selected={view === 'open'}
            onClick={() => navigate('open')}
            title={tr('현재 워크스페이스', 'Current workspaces')}
          >
            {tr('현재', 'Current')} <span id="n-open">{data?.roots.open.children.length}</span>
          </button>
          <button
            type="button"
            className="tab"
            role="tab"
            id="tab-gone"
            aria-selected={view === 'gone'}
            onClick={() => navigate('gone')}
            title={tr('Orca에서 삭제했거나 런 목록에서 사라진 워크스페이스', 'Workspaces removed from Orca or no longer in the run list')}
          >
            {tr('보관', 'Archive')} <span id="n-gone">{data?.roots.gone.children.length}</span>
          </button>
        </div>
        <span className={'badge ' + (old ? 'destructive' : 'secondary')} id="clock" hidden={!scope}>
          {old
            ? tr('갱신 멈춤 · ', 'Paused · ') + stamp(seconds(stale)) + tr(' 기준', '')
            : data?.restoring && player.live
              ? tr('이전 런 ' + data.restoring + '개 불러오는 중', 'Loading past runs · ' + data.restoring)
              : (player.live ? tr('실시간 · ', 'Live · ') : tr('기록 재생 · ', 'Replay · ')) + stamp(clock.t)}
        </span>
      </BoardHeader>
      <div id="v-alert" className="stack" hidden={!alert}>
        <div className="alert" role="alert">
          <Icon name="alert" />
          <div className="alert-title" id="alert-title">
            {alert?.title}
          </div>
          <div className="alert-desc" id="alert-desc">
            {alert?.description}
          </div>
        </div>
        <div>
          <button type="button" className="btn" id="retry" onClick={() => void refresh()}>
            {tr('다시 시도', 'Retry')}
          </button>
        </div>
      </div>
      <div id="v-stale" className="alert" role="alert" hidden={!stale}>
        <Icon name="alert" />
        <div className="alert-title">{tr('보드 데이터가 새로 들어오지 않고 있습니다', 'Board updates are delayed')}</div>
        <div className="alert-desc" id="stale-desc">
          {stale && stamp(seconds(stale)) + tr('부터 ', ' · ')}
          {tr('Orca가 보드에 응답하지 않아 그때의 상태를 보여 주고 있습니다. 실행 중·답 대기 표시가 실제와 다를 수 있습니다.',
            'Orca is not responding. Running tasks and pending replies may have changed since this snapshot.')}
          {data?.missing.length
            ? tr(' 받지 못한 부분: ', ' Missing data from ') + data.missing.map((k) => sections[k] || k).join(', ') + '.'
            : ''}
        </div>
      </div>
      {!data && !alert && (
        <div id="v-loading" className="stack" aria-busy="true" aria-label={tr('불러오는 중', 'Loading')}>
          <div className="skeleton" style={{ height: '1rem', width: '10rem' }} />
          <div className="skeleton" style={{ height: '22rem' }} />
          <div className="cards">
            <div className="skeleton" style={{ height: '6rem' }} />
            <div className="skeleton" style={{ height: '6rem' }} />
          </div>
        </div>
      )}
      {data &&
        (!scope || !selection || !map || !activityProps ? (
          <Empty view={view} gone={data.roots.gone.children.length} />
        ) : home ? (
          <WorkspaceBoard
            key={view}
            {...map} {...board} selection={selection}
            renderMap={(visible, headline) => <MapPanel {...map} selection={visible} headline={headline} />}
            activity={activityProps}
          />
        ) : (
          <div id="v-main" className="stack">
            <div className="top">
              <MapPanel key={navKey} selection={selection} {...map} />
              <Activity {...activityProps} />
            </div>
            <Hubs key={navKey} selection={selection} timeline={track} position={player.position} />
            <Summary scope={scope} clock={clock} timeline={track} position={player.position} />
          </div>
        ))}
    </div>
  )
}
