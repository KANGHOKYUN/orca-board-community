import { t } from '../i18n'
import type { ReactNode } from 'react'
import { type Branch, type Moment, stateOf } from './model'
import { dur, stamp, termInfo, tokInfo, fmtTok, hitText, hitOf, exact } from './format'
import type { Timeline } from './timeline'
import { Badge, Dot } from './ui'

function Tile({
  label,
  value,
  title,
  children,
}: {
  label: string
  value: ReactNode
  title?: string
  children?: ReactNode
}) {
  return (
    <div className="tile">
      <div className="card-desc truncate">{label}</div>
      <div className="hrow">
        <div className="card-title" title={title}>
          {value}
        </div>
        {children}
      </div>
    </div>
  )
}
const roles: Record<string, string> = { planner: t('지휘', 'Coordination'), executor: t('실행', 'Execution'), model: t('기타', 'Other') }
function Usage({ scope, live }: { scope: Branch; live: boolean }) {
  const ti = tokInfo(scope),
    te = termInfo(scope.leaves)
  const count = ti.inside ? ti.workers : ti.runs
  const kind = ti.inside ? t('워커', 'Workers') : t('런', 'Runs')
  const hit = hitOf(ti)
  return (
    <div id="tok" className="stack">
      <div className="sep" />
      <div className="hrow between">
        <div className="card-title" style={{ fontSize: '0.875rem' }}>
          {t('토큰 · 캐시', 'Tokens and cache')}
        </div>
        <Badge variant="outline">
          {count ? t(kind + ' ' + count + '개 중 ' + ti.has + '개 기록', kind + ' with data ' + ti.has + '/' + count) : t('런 없음', 'No runs')}
        </Badge>
      </div>
      {!ti.has ? (
        <div className="item tone">
          <div className="item-content">
            <div className="item-title">
              <span>{t('토큰 기록 없음', 'No token data')}</span>
            </div>
            <p className="item-desc">
              {count
                ? t(
                  '이 범위의 ' + kind + ' ' + count + '개에는 토큰 기록이 없습니다. 0을 쓴 것이 아니라 기록이 오지 않은 것입니다.',
                  'No token data was reported for the selected ' + kind.toLowerCase() + '. Usage is unknown.',
                )
                : t('이 범위에는 런이 없습니다(채팅만 있습니다).', 'This view contains chats only.')}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="tiles">
            <Tile label={t('새 입력', 'New input')} value={fmtTok(ti.inp)} title={exact(ti.inp)} />
            <Tile label={t('캐시에서 읽음', 'Cache reads')} value={fmtTok(ti.cache)} title={exact(ti.cache)} />
            <Tile label={t('출력', 'Output')} value={fmtTok(ti.out)} title={exact(ti.out)} />
            <Tile label={t('캐시 적중률', 'Cache hit rate')} value={hitText(ti)} title={t('캐시에서 읽음 ÷ (새 입력 + 캐시에서 읽음)', 'Cache reads ÷ (new input + cache reads)')}>
              {hit !== null && hit < 50 && <Badge variant="outline">{t('낮음', 'Low')}</Badge>}
            </Tile>
          </div>
          {(ti.has < count || !live) && (
            <div className="card-desc small">
              {[
                ti.has < count ? t('기록이 있는 ' + kind + '만 더한 값입니다.', 'Totals include only ' + kind.toLowerCase() + ' with recorded usage.') : '',
                live ? '' : t('기록 재생 중에도 토큰은 지금까지의 합계입니다.', 'Token counts include all usage to date, even during playback.'),
              ]
                .filter(Boolean)
                .join(' ')}
            </div>
          )}
          {ti.models.length > 0 && (
            <div className="table-wrap fit">
              <table className="table mini">
                <thead>
                  <tr>
                    <th>{t('모델', 'Model')}</th>
                    <th className="c-role col-wide">{t('역할', 'Role')}</th>
                    <th className="c-steps num">{t('스텝', 'Steps')}</th>
                    <th className="c-in num col-wide">{t('새 입력', 'New input')}</th>
                    <th className="c-hit num">{t('적중률', 'Hit rate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {ti.models.slice(0, 5).map((m) => (
                    <tr key={m.name + '|' + m.role}>
                      <td>
                        <div>
                          <span className="truncate name" title={m.name}>
                            {m.name}
                          </span>
                        </div>
                      </td>
                      <td className="muted col-wide">{roles[m.role] || m.role || '—'}</td>
                      <td className="num">{m.steps}</td>
                      <td className="num col-wide" title={exact(m.inp)}>
                        {fmtTok(m.inp)}
                      </td>
                      <td className="num muted">{hitText(m)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {ti.models.length > 5 && <div className="card-desc small">{t('외 모델 ' + (ti.models.length - 5) + t('개', ''), 'More models (' + (ti.models.length - 5) + ')')}</div>}
        </>
      )}
      <div className="sep" />
      <Tile label={t('끝났는데 남아 있는 터미널', 'Terminals left open after completion')} value={te.fin ? te.left + t('개', '') : '—'} />
      <div className="card-desc small" style={{ marginTop: '-0.75rem' }}>
        {!te.fin
          ? t('이 범위에는 끝난 워커가 없습니다.', 'No workers have finished in this view.')
          : te.left
            ? t('끝난 워커 ' + te.fin + '개 중입니다. 일부러 열어 둔 터미널이 섞여 있을 수 있습니다.', 'Finished workers ' + te.fin + '. Some terminals may have been left open intentionally.')
            : t('끝난 워커 ' + te.fin + '개 중 남은 터미널이 없습니다.', 'All terminals for finished workers are closed.')}
      </div>
    </div>
  )
}

function EventBadge({ kind }: { kind: string }) {
  if (kind === 'start') return <Badge variant="outline">{t('지시', 'Assigned')}</Badge>
  if (kind === 'done')
    return (
      <Badge variant="secondary" glyph="check">
        {t('완료', 'Done')}
      </Badge>
    )
  if (kind === 'chat') return <Badge variant="secondary">{t('활동', 'Activity')}</Badge>
  return <Badge variant="destructive">{kind === 'failed' ? t('실패', 'Failed') : t('중단', 'Stopped')}</Badge>
}

export function Summary({
  clock,
  scope,
  timeline,
  position,
}: {
  clock: Moment
  scope: Branch
  timeline: Timeline
  position: number
}) {
  const a = clock.agg(scope.leaves)
  const bad = [a.fail ? t('실패 ', 'Failed ') + a.fail : '', a.stop ? t('중단 ', 'Stopped ') + a.stop : ''].filter(Boolean).join(' · ')
  const elapsed = scope.leaves.reduce(
    (v, l) => v + Math.max(0, (stateOf(l, clock.t) === 2 ? l.e : clock.t) - l.s),
    0,
  )
  const events = timeline.events.filter((e) => e.t <= clock.t).slice(-8)
  return (
    <div className="bottom">
      <div className="card">
        <div className="card-header">
          <div className="card-title">{t('이벤트', 'Events')}</div>
          <div className="card-desc">{t('지시와 완료 보고가 시간순으로 쌓입니다', 'Assignments and completions in chronological order')}</div>
        </div>
        <div className="card-content">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '6rem' }}>{t('시각', 'Time')}</th>
                  <th style={{ width: '5rem' }}>{t('이벤트', 'Events')}</th>
                  <th>{t('작업', 'Task')}</th>
                </tr>
              </thead>
              <tbody id="lg">
                {events.map((e, i) => (
                  <tr key={i}>
                    <td>{stamp(e.t)}</td>
                    <td>
                      <EventBadge kind={e.k} />
                    </td>
                    <td>
                      <div title={e.text}>
                        <Dot color={e.color} />
                        <span className="truncate">{e.text}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-header">
          <div className="card-title">{t('범위 합계', 'Summary')}</div>
          <div className="card-desc">{t('지금 보고 있는 범위 기준', 'Totals for the current view')}</div>
        </div>
        <div className="card-content stack">
          <div className="tiles" id="tiles">
            <Tile label={t('완료한 작업', 'Completed tasks')} value={a.done - a.fail - a.stop + ' / ' + a.n}>
              {bad && <Badge variant="destructive">{bad}</Badge>}
            </Tile>
            <Tile label={t('지금 실행 중', 'Running now')} value={a.run + t('개', '')} />
            <Tile label={t('최대 동시 실행', 'Peak concurrency')} value={timeline.peak + t('개', '')} />
            <Tile label={t('작업 시간 합', 'Total task time')} value={dur(elapsed)} />
            <Tile label={t('실제 작업 구간', 'Active time')} value={dur(position)} />
            <Tile label={t('시작부터 끝까지', 'Elapsed time')} value={dur(timeline.span)} />
          </div>
          <Usage scope={scope} live={clock.live} />
        </div>
      </div>
    </div>
  )
}
