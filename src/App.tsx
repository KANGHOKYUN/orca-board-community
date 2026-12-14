import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  CircleAlert,
  Expand,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Shrink,
  X,
} from 'lucide-react'
import { Button } from './ui/button'
import { useBoard, refresh } from './state'
import { phaseLabel, alert, time, activity, spaceKey } from './metrics'
import type { Run, Snapshot } from './types'
import { Overview } from './Map'
import { RunView } from './RunView'
import { BoardHeader } from './BoardHeader'
import { desktop, logoUrl } from './transport'
import { toggleWindowSize } from './desktop/window'
import { t } from './i18n'

function Tool({
  title,
  onClick,
  children,
  disabled,
}: {
  title: string
  onClick: () => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function syncLabel(snapshot?: Snapshot) {
  if (!snapshot) return t('연결 중', 'Connecting')
  if (snapshot.startup === 'spaces') return t('런 연결 중', 'Loading runs')
  if (snapshot.startup === 'details') return t('작업 상세 확인 중', 'Loading task details')
  return {
    ready: t('실시간', 'Live'),
    stale: t('갱신 지연', 'Delayed'),
    partial: t('부분 수집', 'Partial data'),
    unknown: t('확인 중', 'Checking'),
  }[snapshot.quality]
}

function WindowSizeTool() {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    const appWindow = getCurrentWindow()
    const sync = () => void appWindow.isMaximized().then(setMaximized).catch(() => {})
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [])
  return (
    <Tool title={maximized ? t('창 크기 복원 (F11)', 'Restore window (F11)') : t('창 최대화 (F11)', 'Maximize window (F11)')} onClick={toggleWindowSize}>
      {maximized ? <Minimize2 /> : <Maximize2 />}
    </Tool>
  )
}

function FullscreenTool() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  return (
    <Tool
      title={full ? t('전체 화면 종료', 'Exit full screen') : t('전체 화면', 'Full screen')}
      onClick={() => {
        void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
      }}
    >
      {full ? <Shrink /> : <Expand />}
    </Tool>
  )
}

function Header({ snapshot }: { snapshot?: Snapshot }) {
  const { refreshing, frozen, freeze, go, route } = useBoard()
  const live = snapshot?.quality === 'ready'
  const warning = snapshot?.warnings.join(' · ')
  return (
    <BoardHeader
      view="studio"
      onHome={() => go({ archive: false })}
      busy={!!snapshot?.startup}
      refreshing={refreshing}
      onRefresh={route.playback ? undefined : () => void refresh(true)}
      warning={warning && (
        <div className="warn" title={warning} role="status">
          <CircleAlert size={14} />
          <span>{warning}</span>
        </div>
      )}
      tool={desktop ? <WindowSizeTool /> : document.fullscreenEnabled && <FullscreenTool />}
    >
      <Button
        variant="ghost"
        size="sm"
        className="archive"
        disabled={!snapshot || !!snapshot.startup}
        aria-pressed={!!route.archive}
        onClick={() => go({ archive: !route.archive })}
      >
        <Archive />
        {t('보관', 'Archive')}
        {snapshot && (
          <b>{snapshot.archive.length || snapshot.quality === 'ready' ? snapshot.archive.length : '—'}</b>
        )}
      </Button>
      {route.playback ? (
        <span className="sync">
          <Play size={14} />
          {t('기록 보기', 'History')}
        </span>
      ) : (
        <>
          <span className={'sync ' + (live && !frozen ? 'live' : '')} role="status">
            <i className="lamp" />
            {frozen ? t('일시정지', 'Paused') : syncLabel(snapshot)}
            <time>{snapshot?.updated ? time(snapshot.updated) : ''}</time>
          </span>
          <Tool title={frozen ? t('자동 갱신 재개', 'Resume auto-refresh') : t('자동 갱신 일시정지', 'Pause auto-refresh')} onClick={freeze}>
            {frozen ? <Play /> : <Pause />}
          </Tool>
        </>
      )}
    </BoardHeader>
  )
}

function Inspector() {
  const { inspect: p, show, go } = useBoard()
  if (!p) return null
  const title = p.type === 'chats' ? p.space.name : p.lane.name
  const enter = (r: Run) => go({ runId: r.id, playback: r.archived })
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) show()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content className="inspector" aria-describedby={undefined}>
          <div className="inspectorTitle">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label={t('닫기', 'Close')}>
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <div className="records">
            {p.type === 'chats' && (
              <>
                <p>
                  {p.space.kind} · {p.space.host || t('호스트 미확인', 'Unknown host')} · {t('단독 채팅', 'Standalone chats')} {p.space.chats.length}
                </p>
                {p.space.chats.map((c) => (
                  <div key={c.id}>
                    <strong>{c.title}</strong>
                    <small>
                      <span className={c.working ? 'live' : ''}>{c.working ? t('채팅 중', 'Replying') : t('대기', 'Idle')}</span>
                      {c.model} · {time(c.at, true)}
                    </small>
                  </div>
                ))}
                {!p.space.chats.length && <p>{t('현재 연결된 채팅과 런이 없습니다.', 'No chats or runs are linked.')}</p>}
              </>
            )}
            {p.type === 'lane' &&
              (!p.worker ? (
                <>
                  <p>{p.run.title}</p>
                  {[...p.lane.workers]
                    .sort(
                      (a, b) =>
                        +alert(b) - +alert(a) || +activity(b) - +activity(a) || (b.start ?? 0) - (a.start ?? 0),
                    )
                    .map((w) => (
                      <button key={w.id} onClick={() => show({ ...p, worker: w })}>
                        <strong>{w.title}</strong>
                        <small>
                          <span className={w.phase}>
                            {w.questions.length ? t('답변 필요', 'Needs a reply') : phaseLabel[w.phase]}
                          </span>
                          {w.role} · {time(w.start, true)}
                          <ChevronRight size={13} />
                        </small>
                      </button>
                    ))}
                </>
              ) : (
                <>
                  <h3>{p.worker.title}</h3>
                  {p.worker.questions.map((q, i) => (
                    <p className="alert" key={i}>
                      {q}
                    </p>
                  ))}
                  <dl>
                    {[
                      [t('상태', 'Status'), phaseLabel[p.worker.phase]],
                      [t('런', 'Run'), p.run.title],
                      [t('역할', 'Role'), p.worker.role],
                      [t('모델', 'Model'), p.worker.model],
                      [t('작업 생성', 'Created'), time(p.worker.start, true)],
                      [t('종료', 'Ended'), time(p.worker.end, true)],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v || '—'}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="actions">
                    <Button size="sm" variant="outline" onClick={() => show({ ...p, worker: undefined })}>
                      <ArrowLeft />
                      {t('전체 작업', 'All tasks')}
                    </Button>
                    <Button size="sm" onClick={() => enter(p.run)}>
                      {t('런 보기', 'View run')}
                      <ArrowUpRight />
                    </Button>
                  </div>
                </>
              ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default function App() {
  const { snapshot: snap, route, go, frozen, loading } = useBoard()
  const runs = useMemo(() => snap?.spaces.flatMap((s) => s.runs) ?? [], [snap])
  const run = route.runId && snap ? [...runs, ...snap.archive].find((r) => r.id === route.runId) : undefined
  const spaces = route.archive ? snap?.archivedSpaces : snap?.spaces
  const space = spaces?.find((s) => (run ? s.runs.includes(run) : spaceKey(s) === route.spaceId))
  const missing = !!(route.spaceId || route.runId) && !run && !space
  const waiting = !snap || (loading && !snap.spaces.length && !snap.archive.length)
  const blocked = !!snap && ['stale', 'unknown'].includes(snap.quality)
  return (
    <div className="shell">
      <Header snapshot={snap} />
      {waiting ? (
        <section className="nothing waiting">
          <img src={logoUrl} alt="" />
          <div>
            {t('워크스페이스 연결 중', 'Connecting to workspaces')}<span>…</span>
          </div>
        </section>
      ) : !snap.spaces.length && !snap.archive.length && blocked ? (
        <div className="nothing">
          <CircleAlert />
          {t('연결 상태를 확인할 수 없습니다.', 'Connection status unavailable.')}
          <Button onClick={() => void refresh(true)} size="sm">
            {t('다시 시도', 'Retry')}
          </Button>
        </div>
      ) : missing && snap.startup ? (
        <div className="nothing">{t('선택한 런을 확인하고 있습니다…', 'Loading selected run…')}</div>
      ) : missing ? (
        <div className="nothing">
          {loading ? t('런을 확인하는 중…', 'Loading run…') : t('선택한 작업을 찾지 못했습니다.', 'The selected task could not be found.')}
          <Button size="sm" onClick={() => go({})}>
            {t('전체 맵', 'Map')}
          </Button>
        </div>
      ) : run || space ? (
        <RunView space={space} run={run} paused={frozen || blocked} />
      ) : (
        <Overview key={String(route.archive)} snap={snap} spaces={spaces ?? []} blocked={blocked} />
      )}
      <Inspector />
    </div>
  )
}
