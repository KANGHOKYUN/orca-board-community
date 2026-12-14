import { area, curveStepAfter, line } from 'd3-shape'
import { Activity, ChevronDown, ChevronRight, Terminal } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Run, Worker } from './types'
import { time, phaseLabel } from './metrics'
import { clockFor, type Clock } from './history/clock'
import { useBoard } from './state'
import { t } from './i18n'

export function Plot({ clock, cursor }: { clock: Clock; cursor?: number }) {
  const [hover, setHover] = useState<number>()
  const { values, duration, peak, parts } = clock
  if (!duration || !peak) return <p className="noData">{t('아직 실행 구간 기록이 없습니다', 'No activity recorded yet')}</p>
  const x = (d: (typeof values)[number]) => (d.pos / duration) * 500
  const y = (d: (typeof values)[number]) => 80 - (72 * d.n) / peak
  const fill = area<(typeof values)[number]>().curve(curveStepAfter).x(x).y0(81).y1(y)(values)
  const path = line<(typeof values)[number]>().curve(curveStepAfter).x(x).y(y)(values)
  const pos = hover ?? cursor
  return (
    <div className="plot">
      <div className="plotValue">
        {pos != null ? (
          <>
            {time(clock.at(pos))} <b>{values.findLast((v) => v.pos <= pos)?.n ?? 0}</b>{t('명', '')}
          </>
        ) : (
          <>
            {t('최대', 'Peak')} <b>{peak}</b>{t('명', '')}
          </>
        )}
        <small>
          {parts.length > 1 ? t(`90초 초과 공백 ${parts.length - 1}곳 생략`, `Gaps over 90s skipped · ${parts.length - 1}`) : t('작업 생성 기준', 'By task creation time')}
        </small>
      </div>
      <svg
        aria-label={t('동시 작업자 수 추이', 'Concurrent workers over time')}
        role="img"
        viewBox="0 0 500 84"
        preserveAspectRatio="none"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          setHover(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * duration)
        }}
        onPointerLeave={() => setHover(undefined)}
      >
        <defs>
          <linearGradient id="activity-gradient" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".32" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[8, 32, 56, 80].map((v) => (
          <path key={v} d={'M0 ' + v + 'H500'} stroke="#2d383d" strokeDasharray="2 4" />
        ))}
        <path d={fill ?? ''} fill="url(#activity-gradient)" />
        <path
          d={path ?? ''}
          vectorEffect="non-scaling-stroke"
          stroke="currentColor"
          strokeWidth={1.6}
          fill="none"
        />
        {parts.slice(1).map((p) => (
          <path
            key={p.offset}
            d={'M' + (500 * p.offset) / duration + ' 0v82'}
            stroke="#ffb76e"
            strokeWidth="2"
            strokeDasharray="3 3"
          />
        ))}
        {pos != null && <path d={'M' + (500 * pos) / duration + ' 0v84'} stroke="#eee" />}
      </svg>
      <div className="axis">
        <time>{time(clock.at(0), true)}</time>
        <time>{time(clock.at(duration), true)}</time>
      </div>
    </div>
  )
}

export function Pulse({ runs, clock, position, map }: { runs: Run[]; clock?: Clock; position?: number; map?: boolean }) {
  const show = useBoard((s) => s.show)
  const select = useBoard((s) => s.select)
  const [expanded, setExpanded] = useState(false)
  const pulse = useMemo(() => {
    const events = runs
      .flatMap((r) =>
        r.lanes.flatMap((l) =>
          l.workers.flatMap((w) => {
            const entry = (t: number, phase: Worker['phase'] | 'created') => ({ t, phase, r, l, w })
            return [...(w.start ? [entry(w.start, 'created')] : []), ...(w.end ? [entry(w.end, w.phase)] : [])]
          }),
        ),
      )
      .sort((a, b) => b.t - a.t)
    return {
      events,
      graph:
        clock ??
        clockFor(
          runs.flatMap((r) => r.lanes.flatMap((l) => l.workers)),
          Date.now(),
        ),
    }
  }, [runs, clock])
  const timestamp = clock && position !== undefined ? clock.at(position) : Infinity
  const recent = pulse.events.filter((e) => e.t <= timestamp).slice(0, 6)
  return (
    <section className={'pulse' + (map && !expanded ? ' compact-log' : '')}>
      <div className="log">
        <h2>
          {map ? (
            <button className="fold-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              <Activity size={15} />{t('작업 로그', 'Activity log')}<ChevronDown size={13} />
            </button>
          ) : (
            <><Terminal />{t('작업 로그', 'Activity log')}<small>{clock ? t('재생 시점', 'Playback') : runs.length === 1 ? t('선택 런', 'Selected run') : t('전체 런', 'All runs')}</small></>
          )}
        </h2>
        {recent.length === 0 && <p className="noData">{t('시각이 기록된 작업이 없습니다', 'No time data recorded')}</p>}
        {recent.map(({ t: at, phase, r, l, w }) => (
          <button
            key={JSON.stringify([r.id, l.id, w.id, phase])}
            title={w.title}
            onClick={() => map
              ? select({ run: r.id, lane: l.id, worker: w.id }, true)
              : show({ type: 'lane', lane: l, worker: w, run: r })}
          >
            <time>{time(at, true)}</time>
            <span>{l.name}</span>
            <strong>{w.title}</strong>
            <span className={'eventStatus ' + phase}>
              {phase === 'created' ? t('생성', 'Created') : phaseLabel[phase]}
              <ChevronRight size={12} />
            </span>
          </button>
        ))}
      </div>
      {(!map || expanded) && <div className="activity">
        <h2>
          <Activity />
          {t('동시 실행', 'Concurrent workers')}
        </h2>
        <Plot clock={pulse.graph} cursor={position} />
      </div>}
    </section>
  )
}
