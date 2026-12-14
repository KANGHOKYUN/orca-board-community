import { t as tr } from '../i18n'
import { Fragment, useState, type MouseEvent } from 'react'
import { type Branch, type Moment, PALETTE, STAGE, stateOf } from './model'
import { ago, dur, stamp, fmtTok, hitText } from './format'
import { Badge, CoordBadge, Dot, Icon, Progress } from './ui'

const types = {
  esc: ['destructive', tr('에스컬레이션', 'Escalation'), 'alert', 'bad'],
  ask: ['default', tr('답 대기', 'Awaiting reply'), 'help', ''],
  overlap: ['outline', tr('경로 겹침', 'Shared path'), 'alert', 'dim'],
  unv: ['outline', tr('확인 불가', 'Unverified'), 'alert', 'dim'],
  failed: ['destructive', tr('실패', 'Failed'), 'alert', 'bad'],
  stopped: ['destructive', tr('중단', 'Stopped'), 'alert', 'bad'],
} as const
const order = Object.keys(types)
interface Alert {
  kind: keyof typeof types
  key: string
  title: string
  desc: string
  target: Branch
  worker?: Branch
  end?: number
}

export function activity(root: Branch, { t, live, needsLook }: Moment, chatsOk: boolean) {
  const alerts: Alert[] = [],
    groups: { run: Branch; workers: Branch[]; coord: Branch['coord']; title: string; color: string }[] = []
  const chats: { node: Branch; color: string }[] = []
  let last: Branch | undefined
  for (const [wi, ws] of root.children.entries()) {
    const color = PALETTE[wi % PALETTE.length]
    for (const conv of ws.children) {
      if (conv.chat) {
        if (stateOf(conv, t) === 1) chats.push({ node: conv, color })
        continue
      }
      for (const run of conv.children) {
        const where = ws.name + ' › ' + run.name
        const workers = run.leaves.filter((l) => stateOf(l, t) === 1)
        if (live)
          for (const q of run.asks) {
            const w = q.leaf
            alerts.push({
              kind: q.type === 'escalation' ? 'esc' : 'ask',
              key: 'msg:' + q.id,
              title: q.subject || tr('(제목 없는 메시지)', '(Untitled message)'),
              desc: (w ? w.role + ' · ' + w.name + ' · ' : '') + where,
              target: w?.parent || run,
              worker: w,
            })
          }
        const paths = new Map<string, Branch[]>()
        for (const l of workers) {
          const k = l.ws || l.parent!.key
          const group = paths.get(k) ?? []
          group.push(l)
          paths.set(k, group)
          if (live && l.unv)
            alerts.push({
              kind: 'unv',
              key: 'unv:' + l.key,
              title: l.role + ' · ' + l.name,
              desc: tr('실행 중으로 보이지만 살아 있는지 확인되지 않습니다 · ', 'Reported as running, but worker liveness is unverified · ') + where,
              target: l.parent!,
              worker: l,
            })
        }
        for (const [path, group] of paths)
          if (group.length > 1) {
            const target = group[0].parent!
            alerts.push({
              kind: 'overlap',
              key: 'ov:' + run.key + '|' + path,
              title: tr(target.name + ' 경로에서 워커 ' + group.length + '개가 동시에 작업 중', group.length + ' workers share the path ' + target.name),
              desc: group.map((w) => w.role).join(' + ') + ' · ' + where,
              target,
            })
          }
        const coord = live && chatsOk && run === conv.lastRun ? conv.coord : undefined
        if (workers.length || coord?.working) groups.push({ run, workers, coord, title: where, color })
        for (const l of run.leaves) {
          if (stateOf(l, t) !== 2) continue
          if (!last || l.e > last.e) last = l
          if (needsLook(l))
            alerts.push({
              kind: l.end === 'failed' ? 'failed' : 'stopped',
              key: l.key,
              title: l.role + ' · ' + l.name,
              desc: where + ' · ' + dur(l.e - l.s) + tr(' 실행 후 ', ' · ') + (l.end === 'failed' ? tr('실패', 'Failed') : tr('중단', 'Stopped')),
              end: l.e,
              target: l.parent!,
              worker: l,
            })
        }
      }
    }
  }
  alerts.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (b.end ?? 0) - (a.end ?? 0))
  const workers = groups.reduce((count, group) => count + group.workers.length, 0)
  const coordinators = groups.filter(group => group.coord?.working).length
  return { alerts, groups, chats, last, workers, coordinators, running: workers + coordinators + chats.length }
}

type Jump = (n: Branch, worker?: Branch) => void
export type ActivityMap = {
  preview: (node?: Branch, worker?: Branch) => void
  inspect: (button: HTMLElement, node: Branch, worker?: Branch) => void
}

function activityLink(jump: Jump, map: ActivityMap | undefined, node: Branch, worker?: Branch) {
  return {
    href: '#',
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      event.preventDefault()
      if (map) map.inspect(event.currentTarget, node, worker)
      else jump(node, worker)
    },
    ...(map && {
      'aria-controls': 'work-panel-spaces',
      onMouseEnter: () => map.preview(node, worker),
      onMouseLeave: () => map.preview(),
      onFocus: () => map.preview(node, worker),
      onBlur: () => map.preview(),
    }),
  }
}

function Attention({
  alerts,
  compact,
  clock,
  jump,
  map,
  ack,
}: {
  alerts: Alert[]
  compact: boolean
  clock: Moment
  jump: Jump
  map?: ActivityMap
  ack: (k: string) => void
}) {
  const [expanded, expand] = useState(false)
  const n = alerts.length
  return (
    <div className="card" id="attn">
      {compact ? (
        n > 0 && <div className="activity-scope" id="attn-desc">
          {clock.live ? tr('전체 공간 · 답 대기, 경로 겹침, 확인 불가, 최근 24시간의 실패·중단', 'All workspaces · Pending replies, shared paths, unverified workers, failures and stops in the last 24 hours') : tr('전체 공간 · 기록 시점의 경로 겹침과 실패·중단', 'All workspaces · Shared paths, failures and stops at this time')}
        </div>
      ) : <div className="card-header">
        <div className="card-title">{tr('확인 필요', 'Needs attention')}</div>
        <div className="card-desc" id="attn-desc">
          {clock.live
            ? tr('답을 기다리는 질문, 겹친 작업 경로, 확인이 안 되는 실행 중 워커, 최근 24시간의 실패·중단입니다.', 'Pending replies, overlapping work paths, unverified workers and failures or stops in the last 24 hours.')
            : tr('기록 재생 중에는 그 시각의 실패·중단과 경로 겹침만 보여 줍니다.', 'Playback shows shared paths, failures and stops at the selected time.')}
        </div>
        <div className="card-action">
          <Badge id="attn-n" variant={n ? 'destructive' : 'outline'}>
            {n ? n + tr('건', '') : tr('없음', 'None')}
          </Badge>
        </div>
      </div>}
      <div className="card-content">
        <div className="items" id="attn-list" role="list">
          {!n && (
            <div className="item tone" role="listitem">
              <div className="item-media top dim">
                <Icon name="check" />
              </div>
              <div className="item-content">
                <div className="item-title">
                  <span>{clock.live ? tr('지금 확인할 것이 없습니다', 'Nothing needs attention') : tr('이 시각에는 확인할 것이 없었습니다', 'Nothing needed attention at this time')}</span>
                </div>
                {!compact && <p className="item-desc">
                  {clock.live
                    ? tr('답 대기 질문 0건 · 경로 겹침 0건 · 확인 불가 0건 · 최근 24시간 실패·중단 0건', 'No pending questions, shared paths or unverified workers. No failures or stops in the last 24 hours.')
                    : tr('이 시각 기준 최근 24시간에 실패하거나 중단된 워커가 없습니다.', 'No workers failed or stopped in the preceding 24 hours.')}
                </p>}
              </div>
            </div>
          )}
          {alerts.slice(0, expanded || n <= 4 ? n : 3).map((x) => {
            const [variant, label, glyph, tone] = types[x.kind]
            return (
              <div
                key={x.key}
                className={'item' + (x.kind === 'esc' || x.kind === 'ask' ? ' tone' : '')}
                role="listitem"
                title={x.title}
              >
                <div className={'item-media top ' + tone}>
                  <Icon name={glyph} />
                </div>
                <div className="item-content">
                  <div className="item-title">
                    <a {...activityLink(jump, map, x.target, x.worker)}>
                      {x.title}
                    </a>
                  </div>
                  <p className="item-desc">
                    {x.desc}
                    {x.end ? ' · ' + ago(clock.t - x.end) : ''}
                  </p>
                </div>
                <div className="item-actions">
                  <Badge variant={variant}>{label}</Badge>
                  {x.end !== undefined && (
                    <button
                      type="button"
                      className="btn xs"
                      title={tr('이 줄과 지도의 ! 표시를 지웁니다. 붉은 호와 실패·중단 배지는 기록으로 남습니다.', 'Dismiss this row and the ! marker on the map. Red arcs and failure or stop badges remain in the history.')}
                      onClick={() => ack(x.key)}
                    >
                      {tr('확인함', 'Acknowledge')}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
          {n > 4 && (
            <button
              type="button"
              className="btn ghost"
              style={{ alignSelf: 'flex-start' }}
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              <Icon name={expanded ? 'up' : 'down'} />
              {expanded ? tr('3건만 보기', 'Show only 3') : tr('나머지 ' + (n - 3) + '건 보기', 'Show ' + (n - 3) + ' more')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export type ActivityProps = {
  report: ReturnType<typeof activity>
  clock: Moment
  chatsOk: boolean
  chatsKnown: boolean
  jump: Jump
  ack: (key: string) => void
}

export function Activity({
  report, clock, chatsOk, chatsKnown, jump, ack, panel, map,
}: ActivityProps & { panel?: 'now' | 'attn'; map?: ActivityMap }) {
  const { alerts, groups, chats, last, running: n } = report
  const attention = <Attention alerts={alerts} compact={!!panel} clock={clock} jump={jump} ack={ack} map={map} />
  if (panel === 'attn') return attention
  const archived = clock.view === 'gone'
  const stale = archived || chatsOk ? '' : chatsKnown ? tr('채팅은 이전 상태입니다.', 'Chat status is from an earlier update.') : tr('채팅 상태를 받지 못했습니다.', 'Chat status is unavailable.')
  const running = (
    <div className="card" id="now">
      {panel ? (
        <div className="activity-scope" id="now-desc">
          {archived ? tr('보관 공간', 'Archived workspaces') : tr('전체 공간', 'All workspaces')} · {tr('워커', 'Workers')} {report.workers}
          {!archived && <> · {tr('채팅', 'Chats')} {chatsKnown ? chats.length : '—'} · {tr('지휘', 'Leads')} {chatsOk ? report.coordinators : '—'}</>}
          {stale && <span>{stale}</span>}
        </div>
      ) : <div className="card-header">
        <div className="card-title" id="now-title">
          {clock.live ? tr('지금 실행 중', 'Running now') : tr('그때 실행 중', 'Running at this time')}
        </div>
        <div className="card-desc" id="now-desc">
          {clock.live ? '' : tr('기록 재생 시각 기준입니다. ', 'At the selected playback time. ')}{tr(
            '어느 깊이에 있든 돌고 있는 것만 전체에서 모읍니다. 줄을 누르면 그 자리로 갑니다.',
            'Active tasks from every level appear here. Select a row to see its location.',
          )}
          {archived || chatsOk
            ? ''
            : chatsKnown
              ? tr(' 채팅 목록을 받지 못해 채팅과 지휘 채팅 상태는 이전에 받은 내용입니다.', ' Chat and lead chat statuses are from an earlier update.')
              : tr(' 채팅 목록을 받지 못해 채팅과 지휘 채팅 상태는 빠져 있습니다.', ' Chat and lead chat statuses are unavailable.')}
        </div>
        <div className="card-action">
          <Badge id="now-n" variant={n ? 'default' : 'outline'} glyph={n ? 'loader' : undefined}>
            {n ? tr('실행 ', 'Running ') + n : tr('없음', 'None')}
          </Badge>
        </div>
      </div>}
      <div className="card-content">
        <div className="items" id="now-list" role="list">
          {!groups.length && !chats.length && (
            <div className="empty">
              <div className="empty-header">
                <div className="empty-icon">
                  <Icon name="orbit" />
                </div>
                <div className="empty-title">
                  {clock.live ? tr('지금 돌고 있는 것이 없습니다', 'Nothing is running') : tr('이 시각에는 돌고 있던 것이 없습니다', 'Nothing was running at this time')}
                </div>
                <div className="empty-desc">
                  {last
                    ? tr('마지막으로 끝난 작업은 ', 'Last completed task · ') +
                      last.role +
                      ' · ' +
                      last.name +
                      ' (' +
                      stamp(last.e) +
                      tr(')입니다.', ')')
                    : archived ? tr('기록을 재생하면 해당 시각에 실행 중이던 워커가 여기에 나타납니다.', 'Replay a recording to see which workers were running then.')
                      : tr('워커가 시작되거나 채팅이 답을 쓰기 시작하면 여기에 나타납니다.', 'Active workers and chats writing a reply appear here.')}
                </div>
              </div>
            </div>
          )}
          {groups.map(({ run, title, coord, color, workers }) => {
            const a = clock.agg(run.leaves)
            const stage = clock.live && STAGE[run.stage]
            return (
              <Fragment key={run.key}>
                <a
                  className="item tone"
                  role="listitem"
                  title={title}
                  {...activityLink(jump, map, run)}
                >
                  <div className="item-media top">
                    <Dot color={color} />
                  </div>
                  <div className="item-content">
                    <div className="item-title">
                      <span>{title}</span>
                    </div>
                    <p className="item-desc">
                      {stage ? stage + tr(' 단계 · ', ' stage · ') : ''}
                      {workers.length
                        ? tr('워커 ' + workers.length + '개 실행 중', 'Active workers ' + workers.length)
                        : tr('워커는 모두 끝났고 지휘 채팅이 이어서 작업 중', 'All workers finished. The lead chat is still active.')}{' '}
                      · {a.done}/{a.n} {tr('완료', 'done')}
                      {clock.live && run.tok
                        ? tr(' · 새 입력 ', ' · New input ') + fmtTok(run.tok.inp) + tr(' · 캐시 적중 ', ' · Cache hits ') + hitText(run.tok)
                        : ''}
                    </p>
                  </div>
                  <div className="item-actions">{coord && <CoordBadge {...coord} />}</div>
                  <div className="item-footer">
                    <Progress done={a.done} n={a.n} />
                  </div>
                </a>
                {workers.map((k) => {
                  const note = k.parent!.name + ' · ' + (k.model || tr('모델 기록 없음', 'Model not recorded'))
                  return (
                    <a
                      key={k.key}
                      className="item sub"
                      role="listitem"
                      {...activityLink(jump, map, k.parent!, k)}
                      title={k.role + ' · ' + k.name + ' · ' + note}
                    >
                      <div className="item-media">
                        <Badge variant="secondary">{k.role}</Badge>
                      </div>
                      <div className="item-content">
                        <div className="item-title">
                          <span>{k.name}</span>
                        </div>
                        <p className="item-desc one">{note}</p>
                      </div>
                      <div className="item-actions">
                        {clock.live && k.unv && <Badge variant="outline">{tr('확인 불가', 'Unverified')}</Badge>}
                        <span className="timer">{dur(clock.t - k.s)}</span>
                      </div>
                    </a>
                  )
                })}
              </Fragment>
            )
          })}
          {chats.map(({ node: k, color }) => (
            <a
              role="listitem"
              key={k.key}
              className="item"
              {...activityLink(jump, map, k.parent!, k)}
              title={k.name + ' · ' + k.parent!.name}
            >
              <div className="item-media">
                <Dot color={color} />
              </div>
              <div className="item-content">
                <div className="item-title">
                  <span>{k.name}</span>
                  <span className="item-note">{k.parent!.name}</span>
                </div>
              </div>
              <div className="item-actions">
                <Badge variant="secondary">{tr('채팅', 'Chat')} · {k.role}</Badge>
                <span className="timer">{dur(clock.t - k.s)}</span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
  return panel === 'now' ? running : <div className="side">{attention}{running}</div>
}
