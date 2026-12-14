import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  CircleCheck,
  GitBranch,
  History,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from './ui/button'
import { SignalField, type Wire } from './visual/SignalField'
import { phaseLabel, time, activity, alert, jobs, mainJob, spaceKey } from './metrics'
import { clockFor, phaseAt, type Clock } from './history/clock'
import { useBoard } from './state'
import type { Lane, Run, Workspace } from './types'
import { Meter } from './Map'
import { Pulse } from './Pulse'
import { t } from './i18n'

function Track({ lane, run, clock, at }: { lane: Lane; run: Run; clock: Clock; at: number }) {
  const show = useBoard((s) => s.show)
  const bars = lane.workers
    .flatMap((w) => {
      const until = w.end ?? (w.phase === 'running' ? clock.at(clock.duration) : null)
      return w.start && until && until > w.start
        ? [{ w, begin: clock.position(w.start), end: clock.position(until) }]
        : []
    })
    .sort((a, b) => a.begin - b.begin)
  const tracks: number[] = []
  const pieces = bars.map(({ w, begin, end }) => {
    let i = tracks.findIndex((t) => t <= begin)
    if (i === -1) i = tracks.length
    tracks[i] = end
    return (
      <button
        key={w.id}
        title={w.title + ' · ' + time(w.start) + ' – ' + (w.end ? time(w.end) : t('실행 중', 'Running'))}
        className={'segment ' + (phaseAt(w, clock.at(at)) ?? 'future')}
        style={{
          left: (100 * begin) / clock.duration + '%',
          width: (100 * (end - begin)) / clock.duration + '%',
          top: 6 + 19 * i,
        }}
        onClick={() => show({ type: 'lane', run, lane, worker: w })}
      >
        <span>{w.title}</span>
      </button>
    )
  })
  return (
    <div className="track">
      <button onClick={() => show({ type: 'lane', run, lane })} title={lane.name}>
        <GitBranch size={13} />
        <span>{lane.name}</span>
      </button>
      <div className="measure" style={{ minHeight: Math.max(30, tracks.length * 19 + 10) }}>
        {pieces.length ? pieces : <small>{t('구간 기록 없음', 'No activity recorded')}</small>}
        {clock.parts.slice(1).map((p) => (
          <i className="gapMarker" key={p.offset} style={{ left: (100 * p.offset) / clock.duration + '%' }} />
        ))}
        <i className="playHead" style={{ left: (100 * at) / clock.duration + '%' }} />
      </div>
    </div>
  )
}

function Replay({ run }: { run: Run }) {
  const runs = useMemo(() => [run], [run])
  const inspect = useBoard((s) => s.inspect)
  const clock = useMemo(() => clockFor(jobs(run), Date.now()), [run])
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(() => (clock.duration > 3600000 ? 300 : clock.duration > 300000 ? 60 : 1))
  const at = Math.min(position, clock.duration)
  useEffect(() => {
    if (!playing || !clock.duration || inspect) return
    let frame = 0,
      start = performance.now()
    function tick(stamp: number) {
      const delta = Math.min(160, Math.max(0, stamp - start))
      if (delta >= 32) {
        start = stamp
        setPosition((p) => Math.min(clock.duration, p + delta * speed))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, clock.duration, inspect])
  useEffect(() => {
    if (position >= clock.duration) setPlaying(false)
  }, [position, clock.duration])
  const running = jobs(run).filter((w) => phaseAt(w, clock.at(at)) === 'running').length
  if (!clock.duration)
    return (
      <div className="nothing">
        <History />
        {t('재생 가능한 작업 구간이 없습니다.', 'No activity available for playback.')}
      </div>
    )
  return (
    <>
      <section className="replay">
        <div className="transport">
          <Button
            size="icon-sm"
            aria-label={playing ? t('일시정지', 'Pause') : t('재생', 'Play')}
            onClick={() => {
              if (at >= clock.duration) setPosition(0)
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('처음으로', 'Rewind to start')}
            onClick={() => {
              setPosition(0)
              setPlaying(false)
            }}
          >
            <RotateCcw />
          </Button>
          <time>{time(clock.at(at), true)}</time>
          <select aria-label={t('재생 속도', 'Playback speed')} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[1, 10, 60, 300, 900].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
          <span>
            {t('실행', 'Running')} <b>{running}</b>{t('명', '')}
          </span>
          <small>
            {clock.parts.length > 1
              ? t(`90초 초과 공백 ${clock.parts.length - 1}곳 생략`, `Gaps over 90s skipped · ${clock.parts.length - 1}`)
              : t('생성부터 종료까지', 'From creation to completion')}
          </small>
        </div>
        <div className="scrub">
          <span>{t('공통 시간축', 'Timeline')}</span>
          <input
            type="range"
            aria-label={t('재생 시각', 'Playback time')}
            aria-valuetext={time(clock.at(at), true)}
            min="0"
            max={clock.duration}
            step="1"
            value={at}
            onChange={(e) => setPosition(e.target.valueAsNumber)}
          />
        </div>
        {run.lanes.map((l) => (
          <Track key={l.id} lane={l} run={run} at={at} clock={clock} />
        ))}
      </section>
      <Pulse runs={runs} clock={clock} position={at} />
    </>
  )
}

function LaneBox({ lane, run, compact }: { lane: Lane; run: Run; compact: boolean }) {
  const show = useBoard((s) => s.show)
  const issue = lane.workers.some(alert),
    active = lane.workers.some(activity)
  const current = lane.workers.filter((w) => alert(w) || activity(w))
  const latest = mainJob(lane)
  const list = current.length ? current : latest ? [latest] : []
  return (
    <div
      data-port={'lane:' + lane.id}
      className={'laneBox ' + (issue ? 'issue' : active ? 'busy' : 'rest') + (compact ? ' compact' : '')}
    >
      <button title={lane.name} onClick={() => show({ type: 'lane', run, lane })}>
        <GitBranch size={14} />
        <strong>{lane.name}</strong>
        <b>{lane.workers.length}</b>
        <ArrowUpRight size={13} />
      </button>
      {list.slice(0, 3).map((w) => (
        <button
          className="job"
          key={w.id}
          title={w.title}
          onClick={() => show({ type: 'lane', run, lane, worker: w })}
        >
          <span>
            {w.questions.length ? t('답변 필요', 'Needs a reply') : w.phase === 'done' ? t('최근 완료', 'Recently completed') : phaseLabel[w.phase]}{' '}
            <small>{w.role}</small>
          </span>
          <strong>{w.title}</strong>
          {w.questions.length > 0 && <small>{w.questions[0]}</small>}
          {!compact && w.model && <small className="jobModel">{w.model}</small>}
        </button>
      ))}
      <button className="laneFoot" onClick={() => show({ type: 'lane', run, lane })}>
        <Meter workers={lane.workers} />
        {list.length > 3
          ? t(`+${list.length - 3}개 보기`, `+${list.length - 3} more`)
          : t('완료 ', 'Done ') + lane.workers.filter((w) => w.phase === 'done').length}
      </button>
    </div>
  )
}

function Branch({ run, paused }: { run: Run; paused: boolean }) {
  const open = run.lanes.filter((l) => l.workers.some((w) => activity(w) || alert(w)))
  const rest = run.lanes.filter((l) => !open.includes(l))
  const first = [...(open.length ? open : rest)].slice(0, 6)
  const others = [...open, ...rest].filter((l) => !first.includes(l))
  const links: Wire[] = first.map((l) => ({
    id: l.id,
    from: 'root',
    to: 'lane:' + l.id,
    active: l.workers.some(activity),
    tone: l.workers.some(alert) ? 'amber' : l.workers.some(activity) ? 'mint' : 'idle',
    weight: l.workers.length,
    axis: 'y',
  }))
  return (
    <div className="branches">
      {first.length > 0 ? (
        <div className="fork">
          <SignalField links={links} paused={paused} />
          <div className="branchRoot" data-port="root">
            <GitBranch size={14} />
            {t('워크트리', 'Worktrees')} <b>{run.lanes.length}</b>
          </div>
          <div className="hotLanes" style={{ '--cols': first.length } as React.CSSProperties}>
            {first.map((l) => (
              <LaneBox key={l.id} lane={l} run={run} compact={false} />
            ))}
          </div>
        </div>
      ) : (
        <div className="nothing">{t('연결된 워커가 없습니다.', 'No linked workers.')}</div>
      )}
      {others.length > 0 && (
        <div className="coldLanes">
          {others.map((l) => (
            <LaneBox key={l.id} lane={l} run={run} compact={rest.includes(l)} />
          ))}
        </div>
      )}
    </div>
  )
}

export function RunView({ space, run, paused }: { space?: Workspace; run?: Run; paused: boolean }) {
  const { route, go, show } = useBoard()
  const [choosing, setChoosing] = useState(false)
  const workers = run ? jobs(run) : []
  const all = () => go({})
  const toggle = () => go({ ...route, playback: !route.playback })
  return (
    <section className="runPage">
      <div className="bread">
        <Button size="sm" variant="ghost" onClick={all}>
          <ArrowLeft />
          {t('전체 맵', 'Map')}
        </Button>
        <span>/</span>
        <strong>{space?.name ?? (run?.archived ? t('보관', 'Archive') : t('런', 'Run'))}</strong>
        {space?.chats.length ? (
          <Button size="sm" variant="ghost" onClick={() => show({ type: 'chats', space })}>
            <MessageSquare />
            {t('단독', 'Chats')} {space.chats.length}
          </Button>
        ) : null}
        {space && space.runs.length > 1 && (
          <Button size="sm" variant="ghost" onClick={() => setChoosing(!choosing)}>
            {t('런 선택', 'Choose run')} {space.runs.length}
            <ChevronDown />
          </Button>
        )}
        {run && !run.pending && (
          <Button className="ml-auto" variant="outline" size="sm" onClick={toggle}>
            {route.playback ? <X /> : <History />}
            {route.playback ? t('재생 종료', 'Exit playback') : t('기록 재생', 'Replay')}
          </Button>
        )}
      </div>
      {space && (choosing || !run) && (
        <div className="choose">
          {space.runs.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                setChoosing(false)
                go({ spaceId: spaceKey(space), runId: r.id })
              }}
            >
              <small>{r.lead}</small>
              <strong>{r.title}</strong>
              <span>{time(r.created, true)}</span>
            </button>
          ))}
        </div>
      )}
      {run && (
        <>
          <div className="runHead">
            <span className="director">
              <MessageSquare size={14} />
              {t('지휘 채팅', 'Lead chat')} <strong>{run.lead || t('확인할 수 없음', 'Unavailable')}</strong>
            </span>
            <div className="headline">
              <small>RUN / {run.id.replace(/^run_/, '').slice(0, 10)}</small>
              <h1>{run.title}</h1>
              {run.pending ? (
                <span>{t('워커 기록 확인 중…', 'Loading worker history…')}</span>
              ) : (
                !route.playback && (
                  <div className="totals">
                    <span>
                      {t('워커', 'Workers')} <b>{workers.length}</b>
                    </span>
                    <span>
                      {t('실행', 'Running')} <b>{workers.filter(activity).length}</b>
                    </span>
                    <Meter workers={workers} />
                    <span>
                      <CircleCheck size={13} /> {workers.filter((w) => w.phase === 'done').length} {t('완료', 'done')}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
          {!route.playback &&
            run.questions.map((q, i) => (
              <div className="warn" key={i}>
                {t('답변 필요', 'Needs a reply')} · {q}
              </div>
            ))}
          {!run.pending &&
            (route.playback ? (
              <Replay key={run.id} run={run} />
            ) : (
              <>
                <Branch run={run} paused={paused} />
                <Pulse runs={[run]} />
              </>
            ))}
        </>
      )}
    </section>
  )
}
