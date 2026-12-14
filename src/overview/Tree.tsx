import { t } from '../i18n'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { type Branch, collapse, type Counts, isBad, KIND, type Moment, pathOf, STAGE } from './model'
import { dur, hubSub, leafText } from './format'
import { Badge, Badges, CoordBadge, hoverProps, type Selection } from './ui'
import { Gauge, Orb, Dots, NEUTRAL } from './Orbs'
import { Port, TreeLinks } from './TreeLinks'
import { branches } from './branches'
import type { Step } from './timeline'

const cap = (nodes: Branch[]) => [...new Set(nodes.map((n) => n.title))].join('·')
const status = (st: Counts) => (st.run ? 1 : st.done ? 2 : 0)

function Level({
  label,
  level,
  kind,
  layout = '',
  tracks,
  children,
}: {
  label: string
  level: number
  kind: string
  layout?: string
  tracks?: string
  children: ReactNode
}) {
  return (
    <div className={'tv-lv ' + kind} style={{ '--i': level } as CSSProperties}>
      <div className="tv-cap card-desc small">{label}</div>
      <div className={'tv-row ' + layout} style={{ gridTemplateColumns: tracks }}>
        {children}
      </div>
    </div>
  )
}

function Item({
  node,
  selection,
  title,
  children,
  ancestor = false,
  index,
}: {
  node: Branch
  selection: Selection
  title: string
  children: ReactNode
  ancestor?: boolean
  index?: number
}) {
  const props = {
    title,
    className: 'item' + (ancestor ? ' tv-one' : '') + (index === selection.hover ? ' hv' : ''),
    ...(index === undefined ? {} : hoverProps(index, selection)),
  }
  if (node.kind === 'worker') return <div {...props}>{children}</div>
  return (
    <a
      {...props}
      href="#"
      data-k={node.key}
      onClick={(e) => {
        e.preventDefault()
        selection.go(node)
      }}
    >
      {children}
    </a>
  )
}

function Ancestor({ n, i, selection }: { n: Branch; i: number; selection: Selection }) {
  const { clock } = selection,
    st = clock.agg(n.leaves)
  const coord = clock.live && n.kind === 'conv' && n.coord
  const on = !!coord && coord.working
  return (
    <Level label={KIND[n.kind]} kind="anc" level={i}>
      <Item
        ancestor
        node={n}
        selection={selection}
        title={
          n.title + ' · ' + n.name + (n.kind === 'root' ? t(' · 지도로 돌아갑니다', ' · Back to map') : t(' · 이 단계로 올라갑니다', ' · Go up to this level'))
        }
      >
        <Port id={'a' + i} from={i ? 'a' + (i - 1) : ''} radius={on ? 9 : 5}>
          <Orb color={NEUTRAL} state={on ? 1 : status(st)} coord={on} />
        </Port>
        <span className="item-content">
          <span className="item-title">
            <span>{n.name}</span>
            {coord && <CoordBadge {...coord} />}
          </span>
        </span>
      </Item>
    </Level>
  )
}

function Focus({ selection, level, coord }: { selection: Selection; level: number; coord: boolean }) {
  const { clock, scope: n } = selection,
    a = clock.agg(n.leaves)
  const chats = n.leaves.filter((l) => l.chat).length
  const stage = clock.live && STAGE[n.stage]
  const desc =
    n.kind === 'run' || n.kind === 'wt'
      ? (stage ? ' · ' + stage + t(' 단계', ' stage') : '') +
        ' · ' +
        (a.run
          ? t('시작한 지 ', 'Running for ') + dur(clock.t - n.s)
          : a.done
            ? t('걸린 시간 ', 'Elapsed ') + dur(Math.min(clock.t, n.e) - n.s)
            : t('시작 전', 'Not started'))
      : (n.runs ? t(' · 런 ', ' · Runs ') + n.runs + t('개', '') : '') + (chats ? t(' · 채팅 ', ' · Chats ') + chats + t('개', '') : '')
  return (
    <Level label={n.title} level={level} kind="focus">
      <div className="item tv-one" aria-current="true">
        <Port
          id="scope"
          from={'a' + (level - 1)}
          radius={coord ? 32.5 : 27.5}
          state={coord || a.run ? 1 : 2}
          lights={coord ? 1 : 0}
        >
          <Gauge st={a} coord={coord} />
        </Port>
        <div className="item-content">
          <div className="card-title truncate" title={n.name}>
            {n.name}
          </div>
          <div className="card-desc truncate">
            {n.title}
            {desc}
          </div>
          <Badges h={n} a={a} clock={clock} />
        </div>
      </div>
    </Level>
  )
}

type Member = { node: Branch; selection: Selection; id: string; from: string; parallel?: boolean }
function Hub({ node: h, selection, id, from, kind, parallel }: Member & { kind: 'route' | 'curve' | 'elbow' }) {
  const { clock, scope } = selection,
    i = scope.children.indexOf(h)
  const st = clock.agg(h.leaves),
    leaf = h.kind === 'worker',
    coord = clock.coordHub(h),
    effective = collapse(h)
  const note = leaf ? '' : effective !== h ? effective.title + ' · ' + effective.name : h.folder ? t('폴더', 'Folder') : ''
  return (
    <Item
      node={h}
      selection={selection}
      index={i}
      title={h.title + ' · ' + h.name + (leaf ? '' : t(' · 누르면 안으로 들어갑니다', ' · Open details'))}
    >
      <Port
        id={id}
        from={from}
        kind={kind}
        radius={coord ? 19 : 16}
        color={h.color}
        state={status(st)}
        lights={Math.min(kind === 'curve' ? 2 : 1, st.run)}
      >
        <Gauge st={st} coord={coord} no={i + 1} color={h.color} />
      </Port>
      <span className="item-content">
        <span className="item-title">
          <span>{h.name}</span>
          {leaf && st.done > 0 && isBad(h) && !parallel && (
            <Badge variant="destructive">{h.end === 'failed' ? t('실패', 'Failed') : t('중단', 'Stopped')}</Badge>
          )}
          {leaf && st.unv > 0 && <Badge variant="outline">{t('확인 불가', 'Unverified')}</Badge>}
          {note && <span className="item-note">{note}</span>}
        </span>
        <p className="item-desc">
          {kind === 'elbow' && !leaf && <Dots node={h} color={h.color} t={clock.t} />}
          <span>
            {hubSub(h, st, clock)}
            {leaf && h.model ? ' · ' + h.model : ''}
          </span>
        </p>
      </span>
    </Item>
  )
}

function Child({ node: k, selection, id, from, color, parallel }: Member & { color: string }) {
  const { clock } = selection
  const st = clock.agg(k.leaves),
    leaf = k.kind === 'worker',
    s = status(st),
    bad = leaf && s === 2 && isBad(k)
  const label = leaf
    ? k.role + ' · ' + k.name + (k.model ? ' · ' + k.model : '')
    : k.title + ' · ' + k.name + t(' · 누르면 안으로 들어갑니다', ' · Open details')
  return (
    <Item node={k} selection={selection} title={label}>
      <Port id={id} from={from} kind="route" radius={5} small color={color} state={s} lights={s === 1 ? 1 : 0}>
        <Orb
          small
          color={color}
          state={s}
          bad={bad ? 1 : !leaf && !st.run && st.fail + st.stop ? 2 : 0}
          mark={st.ask ? '?' : st.look || st.unv ? '!' : ''}
        />
      </Port>
      <span className="item-content">
        {leaf ? (
          <>
            <span className="item-title">
              <span className="tv-role small">{k.role}</span>
              {!parallel && <span className="item-note small">{k.name}</span>}
            </span>
            {bad ? (
              <span className="hrow">
                <Badge variant="destructive">{k.end === 'failed' ? t('실패', 'Failed') : t('중단', 'Stopped')}</Badge>
                <span className="item-desc one">{dur(k.e - k.s)}</span>
              </span>
            ) : (
              <p className="item-desc one">
                {leafText(k, st, clock.t)}
                {!parallel && k.model ? ' · ' + k.model : ''}
              </p>
            )}
            {st.unv > 0 && (
              <span className="hrow">
                <Badge variant="outline">{t('확인 불가', 'Unverified')}</Badge>
              </span>
            )}
            {parallel && <p className="item-desc one">{k.name}</p>}
          </>
        ) : (
          <>
            <span className="item-title">
              <span className="small">{k.name}</span>
            </span>
            <p className="item-desc one">
              <Dots node={k} color={color} t={clock.t} />
              <span>{hubSub(k, st, clock)}</span>
            </p>
          </>
        )}
      </span>
    </Item>
  )
}

function Flow({
  selection,
  index,
  steps,
  fold,
  toggle,
  color = NEUTRAL,
}: {
  selection: Selection
  index: number
  steps: Step[]
  fold?: string
  toggle?: () => void
  color?: string
}) {
  const workerLevel = selection.scope.children.every((h) => h.kind === 'worker')
  const start = workerLevel ? 'scope' : 'h' + index
  const foldId = 'fold' + index
  const foldContent = (
    <>
      <Port id={foldId} from={start} kind="route" color={color} radius={5} small={!toggle}>
        <Orb color={color} state={0} small={!toggle} />
      </Port>
      <span className="item-content">
        <p className="item-desc one">{fold}</p>
      </span>
    </>
  )
  const ids = steps.map((g, i) => g.m.map((_, k) => [index, i, k].join('-')))
  return (
    <>
      {fold && (
        <div className="tv-grp" style={{ gridColumn: index + 1, gridRow: 1 }}>
          {toggle ? (
            <a
              href="#"
              data-k="fold"
              className="item"
              onClick={(e) => {
                e.preventDefault()
                toggle()
              }}
            >
              {foldContent}
            </a>
          ) : (
            <div className="item">{foldContent}</div>
          )}
        </div>
      )}
      {steps.map((g, i) => {
        const n = g.m.length
        const from = i ? ids[i - 1].join(' ') : fold ? foldId : start
        return (
          <div
            key={g.m[0].key}
            className="tv-grp"
            role={n > 1 ? 'group' : undefined}
            aria-label={n > 1 ? t('동시에 실행 ' + n + '개', n + ' running in parallel') : undefined}
            style={{
              gridColumn: index + 1,
              gridRow: g.row,
              gridTemplateColumns: 'repeat(' + n + ', minmax(0, 1fr))',
            }}
          >
            {g.m.map((node, k) => {
              const props = { selection, node, from, id: ids[i][k], parallel: n > 1 }
              return workerLevel ? (
                <Hub key={node.key} {...props} kind="route" />
              ) : (
                <Child key={node.key} {...props} color={color} />
              )
            })}
          </div>
        )
      })}
    </>
  )
}

export function Legend({
  scope,
  clock,
  parallel = false,
  coordinating = false,
}: {
  scope: Branch
  clock: Moment
  parallel?: boolean
  coordinating?: boolean
}) {
  const a = clock.agg(scope.leaves)
  const coord = coordinating || scope.children.some(clock.coordHub)
  return (
    <div
      className="legend"
      id="legend"
      hidden={!parallel && !a.ask && !a.look && !a.unv && !a.fail && !a.stop && !coord}
    >
      {parallel && (
        <span>
          <svg
            className="tv-key"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.4}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 1v12M3 5h5.5A2.5 2.5 0 0 1 11 7.5V13" />
          </svg>
          {t('옆으로 나란히: 동시에 실행 · 아래 줄: 그다음 순서', 'Side by side means parallel. The next row shows the next step.')}
        </span>
      )}
      {a.ask > 0 && (
        <span>
          <span className="mk q">?</span>{t('답을 기다리는 질문·에스컬레이션', 'Questions and escalations awaiting a reply')}
        </span>
      )}
      {a.look + a.unv > 0 && (
        <span>
          <span className="mk x">!</span>{t('아직 확인하지 않은 실패·중단, 확인 불가', 'Unacknowledged failures, stopped tasks and unverified workers')}
        </span>
      )}
      {a.fail + a.stop > 0 && (
        <span>
          <span className="mk arc" />
          {t('붉은 호: 실패·중단한 몫', 'Red arcs show failed and stopped work')}
        </span>
      )}
      {coord && (
        <span>
          <span className="mk ring" />
          {t('도는 점선 고리: 지휘 채팅이 작업 중', 'Rotating dashed rings show active lead chats')}
        </span>
      )}
    </div>
  )
}

export function Tree({ selection, reduced }: { selection: Selection; reduced: boolean }) {
  const [expanded, expand] = useState(false)
  const { scope, clock } = selection,
    hubs = scope.children
  const path = pathOf(scope)
  const coord =
    clock.coordHub(scope) ||
    (clock.live && clock.view === 'open' && path.some((n) => n.kind === 'run' && n.coordOn > 0))
  const plan = useMemo(() => branches(scope, expanded), [scope, expanded])
  const signature = JSON.stringify([
    expanded,
    coord,
    clock.live,
    hubs.map((h) => [
      h.key,
      clock.coordHub(h),
      h.leaves.map((l) => [l.key, l.s <= clock.t, l.e <= clock.t && !l.live]),
    ]),
  ])
  return (
    <>
      <div className="tv enter" id="tv" role="group" aria-label={t('지금 보는 노드와 그 안쪽 두 단계', 'Current node and two levels of descendants')}>
        {path.slice(0, -1).map((n, i) => (
          <Ancestor key={n.key} n={n} i={i} selection={selection} />
        ))}
        <Focus level={path.length - 1} coord={coord} selection={selection} />
        {plan.mode === 'workers' ? (
          <Level level={path.length} label={cap(hubs)} kind="fan" layout="flow hubs" tracks={plan.tracks}>
            <Flow
              index={0}
              selection={selection}
              steps={plan.visible}
              fold={
                plan.folding ? (plan.cut ? t('앞선 ' + plan.cut + '단계 펼치기', 'Show previous steps (' + plan.cut + ')') : t('최근 8단계만 보기', 'Show the latest 8 steps')) : undefined
              }
              toggle={() => expand(!expanded)}
            />
          </Level>
        ) : (
          <>
            <Level
              level={path.length}
              label={cap(hubs)}
              kind="fan"
              layout={plan.mode === 'list' ? 'list' : ''}
              tracks={plan.mode === 'columns' ? plan.tracks : undefined}
            >
              {hubs.map((h, i) => (
                <Hub
                  key={h.key + ':' + i}
                  id={'h' + i}
                  from="scope"
                  node={h}
                  selection={selection}
                  kind={plan.mode === 'list' ? 'elbow' : 'curve'}
                />
              ))}
            </Level>
            {plan.mode === 'columns' && plan.kids.length > 0 && (
              <Level
                level={path.length + 1}
                label={cap(plan.kids)}
                kind="rail"
                layout="flow"
                tracks={plan.tracks}
              >
                {plan.columns.map((column, i) => (
                  <Flow
                    key={i}
                    index={i}
                    selection={selection}
                    steps={column.steps}
                    fold={column.cut ? t('앞선 ' + column.cut + '개', 'Show earlier (' + column.cut + ')') : undefined}
                    color={hubs[i].color}
                  />
                ))}
              </Level>
            )}
          </>
        )}
        <TreeLinks signature={signature} reduced={reduced} />
      </div>
      <Legend
        scope={scope}
        clock={clock}
        parallel={plan.parallel}
        coordinating={coord || (clock.live && path.some((n) => n.coord?.working))}
      />
    </>
  )
}
