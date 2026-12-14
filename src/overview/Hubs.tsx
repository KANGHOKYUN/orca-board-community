import { t } from '../i18n'
import { useState, type KeyboardEvent } from 'react'
import { collapse, type Branch, stateOf } from './model'
import { dur, stamp, usageText } from './format'
import { BINS, type Timeline } from './timeline'
import { Badges, Dot, hoverProps, Icon, Progress, type Selection } from './ui'

function description(h: Branch) {
  const child = collapse(h),
    chats = h.leaves.filter((l) => l.chat).length
  if (h.kind === 'worker') return h.role + ' · ' + (h.chat ? t('채팅', 'Chat') : h.parent?.name)
  if (chats) return (h.runs ? t('런 ', 'Runs ') + h.runs + t('개 · ', ' · ') : '') + t('채팅 ', 'Chats ') + chats + t('개', '')
  return h.runs > 1 ? t('런 ', 'Runs ') + h.runs + t('개', '') : child.title + ' · ' + child.name
}

export function ActivityGraph({ timeline, position, index, color }: {
  timeline: Timeline; position: number; index: number; color: string
}) {
  const bin = Math.min(BINS - 1, Math.floor(position / timeline.length * BINS))
  return (
    <svg
      className="spark"
      viewBox={'0 0 ' + BINS * 4 + ' 32'}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {timeline.hist[index].map((count, b) => {
        const height = Math.max(3, (count / timeline.scale) * 30)
        return count ? (
          <rect
            key={b}
            x={b * 4 + 0.5}
            y={32 - height}
            width={3}
            height={height}
            rx={1}
            fill={color}
            fillOpacity={b <= bin ? 1 : 0.25}
          />
        ) : null
      })}
    </svg>
  )
}

export function Hubs({
  selection,
  timeline,
  position,
}: {
  selection: Selection
  timeline: Timeline
  position: number
}) {
  const { scope, clock, hover, go } = selection
  const [expanded, expand] = useState(false)
  const hubs = scope.children
  const rows = hubs.map((h, i) => {
    const a = clock.agg(h.leaves),
      leaf = h.kind === 'worker'
    const props = {
      ...hoverProps(i, selection),
      title: h.name,
      ...(!leaf
        ? {
            role: 'button',
            tabIndex: 0,
            onClick: () => go(h),
            onKeyDown: (e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                go(h)
              }
            },
          }
        : {}),
    }
    const tier = a.ask ? 0 : a.run ? 1 : a.look || a.unv ? 2 : clock.coordHub(h) ? 3 : 4
    return { h, i, a, leaf, props, tier, usage: usageText(h), key: h.key + ':' + i }
  })
  if (hubs.length <= 8) {
    return (
      <div id="cds" className="cards">
        {rows.map(({ h, i, a, leaf, props, usage, key }) => {
          const big = !leaf
            ? a.done + ' / ' + a.n
            : !a.run && !a.done
              ? '--:--'
              : h.chat && a.done
                ? stamp(h.e)
                : dur((a.done ? h.e : clock.t) - h.s)
          const unit = !leaf
            ? t('작업 완료', 'Completed')
            : a.run
              ? t('실행 중', 'Running')
              : !a.done
                ? ''
                : h.chat
                  ? t('마지막 활동', 'Last active')
                  : h.end === 'done'
                    ? t('걸린 시간', 'Elapsed')
                    : h.end === 'failed'
                      ? t('실패', 'Failed')
                      : t('중단됨', 'Stopped')
          return (
            <div {...props} key={key} className={'card sm' + (leaf ? '' : ' go') + (hover === i ? ' hv' : '')}>
              <div className="card-header">
                <div className="card-title row">
                  <Dot color={h.color} />
                  <span className="truncate">{i + 1 + ' ' + h.name}</span>
                </div>
                <div className="card-desc truncate">{description(h)}</div>
                <Badges h={h} a={a} clock={clock} card />
              </div>
              <div className="card-content kpi">
                <div className="kpi-row">
                  <div className="card-title">{big}</div>
                  <div className="card-desc">{unit}</div>
                </div>
                <Progress done={a.done} n={a.n} />
                <ActivityGraph timeline={timeline} position={position} index={i} color={h.color} />
                <div className="card-desc small truncate meta" title={usage.meta} hidden={!usage.meta}>
                  {usage.meta}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    )
  }
  rows.sort((a, b) => a.tier - b.tier || b.h.e - a.h.e)
  const hot = rows.filter((x) => x.tier < 4).length,
    limit = expanded ? rows.length : Math.max(8, hot)
  const kind = hubs.every((h) => h.title === hubs[0].title) ? hubs[0].title : t('항목', 'Item')
  return (
    <div id="cds">
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            {kind} {hubs.length}{t('개', '')}
          </div>
          <div className="card-desc">
            {t(
              '답 대기 → 실행 중 → 확인 필요 → 최근 활동 순입니다. 번호는 지도의 번호와 같고, 줄에 마우스를 올리면 지도에서 강조됩니다.',
              'Sorted by pending replies, running tasks, issues and recent activity. Hover over a row to highlight its number on the map.',
            )}
          </div>
        </div>
        <div className="card-content">
          <div className="table-wrap fit">
            <table className="table go">
              <thead>
                <tr>
                  <th>{kind}</th>
                  <th className="c-desc col-md">{t('구성', 'Contents')}</th>
                  <th className="c-st">{t('상태', 'Status')}</th>
                  <th className="c-pg col-sm">{t('진행', 'Progress')}</th>
                  <th
                    className="c-tok col-wide"
                    title={t('이 줄에 속한 런들의 새 입력 토큰 합과 캐시 적중률. 토큰 기록이 있는 런이 없으면 "기록 없음"', 'New input tokens and cache hit rate for these runs. Missing records appear as “No data”.')}
                  >
                    {t('새 입력 · 캐시 적중', 'New input · Cache hits')}
                  </th>
                  <th className="c-term col-wide" title={t('끝난 워커 가운데 터미널이 아직 남아 있는 수', 'Terminals still open for finished workers')}>
                    {t('남은 터미널', 'Open terminals')}
                  </th>
                  <th className="c-last">{t('마지막 활동', 'Last active')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map(({ h, i, a, usage, props, key }) => (
                  <tr key={key} {...props} className={hover === i ? 'hv' : undefined}>
                    <td>
                      <div>
                        <Dot color={h.color} />
                        <span className="no">{i + 1}</span>
                        <span className="truncate name">{h.name}</span>
                      </div>
                    </td>
                    <td className="muted col-md">
                      <div>
                        <span className="truncate">{description(h)}</span>
                      </div>
                    </td>
                    <td className="wrap">
                      <Badges h={h} a={a} clock={clock} />
                    </td>
                    <td className="col-sm">
                      <div>
                        <Progress done={a.done} n={a.n} />
                        <span className="pg-n">{a.done + ' / ' + a.n}</span>
                      </div>
                    </td>
                    <td className={usage.none ? 'col-wide muted' : 'col-wide'}>{usage.tok}</td>
                    <td className="muted col-wide">{usage.term}</td>
                    <td className="muted">
                      {a.run
                        ? t('지금', 'Now')
                        : a.done
                          ? stamp(Math.max(...h.leaves.map((l) => (stateOf(l, clock.t) === 2 ? l.e : 0))))
                          : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {rows.length > hot && (
          <div className="card-footer">
            <button
              type="button"
              className="btn ghost"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              <Icon name={expanded ? 'up' : 'down'} />
              {expanded ? t('8개만 보기', 'Show 8') : t('나머지 ' + (rows.length - limit) + '개 펼치기', 'Show ' + (rows.length - limit) + ' more')}
            </button>
            <div className="card-desc truncate">
              {expanded
                ? t('전체 ' + rows.length + '개', rows.length + ' total')
                : t('접힌 줄에는 실행 중이거나 확인이 필요한 곳이 없습니다', 'No hidden items are running or need attention.')}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
