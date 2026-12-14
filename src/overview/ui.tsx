import { t } from '../i18n'
import { createElement, type ReactNode } from 'react'
import { type Branch, type Counts, type Moment } from './model'

const ICON = {
  chevron: [['path', { d: 'm9 18 6-6-6-6' }]],
  play: [['polygon', { points: '6 3 20 12 6 21 6 3' }]],
  pause: [
    ['rect', { x: 14, y: 4, width: 4, height: 16, rx: 1 }],
    ['rect', { x: 6, y: 4, width: 4, height: 16, rx: 1 }],
  ],
  check: [['path', { d: 'M20 6 9 17l-5-5' }]],
  loader: [['path', { d: 'M21 12a9 9 0 1 1-6.219-8.56' }]],
  down: [['path', { d: 'm6 9 6 6 6-6' }]],
  up: [['path', { d: 'm18 15-6-6-6 6' }]],
  alert: [
    ['circle', { cx: 12, cy: 12, r: 10 }],
    ['line', { x1: 12, x2: 12, y1: 8, y2: 12 }],
    ['line', { x1: 12, x2: 12.01, y1: 16, y2: 16 }],
  ],
  help: [
    ['circle', { cx: 12, cy: 12, r: 10 }],
    ['path', { d: 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3' }],
    ['path', { d: 'M12 17h.01' }],
  ],
  orbit: [
    ['path', { d: 'M20.341 6.484A10 10 0 0 1 10.266 21.85' }],
    ['path', { d: 'M3.659 17.516A10 10 0 0 1 13.74 2.152' }],
    ['circle', { cx: 12, cy: 12, r: 3 }],
    ['circle', { cx: 19, cy: 5, r: 2 }],
    ['circle', { cx: 5, cy: 19, r: 2 }],
  ],
} as const
type Glyph = keyof typeof ICON

export function Icon({ name }: { name: Glyph }) {
  return (
    <svg
      className={name === 'loader' ? 'spin' : undefined}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON[name].map(([tag, props], i) => createElement(tag, { ...props, key: i }))}
    </svg>
  )
}
export function Dot({ color }: { color: string }) {
  return <span className="dot" style={{ background: color }} />
}
export function Progress({ done, n }: { done: number; n: number }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={t('완료율', 'Completion')}
      aria-valuenow={Math.round((done / n) * 100)}
    >
      <i style={{ transform: 'translateX(-' + (100 - (done / n) * 100) + '%)' }} />
    </div>
  )
}
export function Badge({
  variant,
  glyph,
  children,
  id,
}: {
  variant: string
  glyph?: Glyph
  children: ReactNode
  id?: string
}) {
  return (
    <span id={id} className={'badge ' + variant}>
      {glyph && <Icon name={glyph} />}
      {children}
    </span>
  )
}
export function CoordBadge({ working, open }: { working: boolean; open: boolean }) {
  return working ? (
    <Badge variant="default" glyph="loader">
      {t('지휘 채팅 작업 중', 'Lead chat active')}
    </Badge>
  ) : (
    <Badge variant="outline">{open ? t('지휘 채팅 대기', 'Lead chat idle') : t('지휘 채팅 닫힘', 'Lead chat closed')}</Badge>
  )
}
export function Badges({ h, a, clock, card = false }: { h: Branch; a: Counts; clock: Moment; card?: boolean }) {
  const coordHub = clock.coordHub
  const out: [string, string, Glyph?][] = [],
    leaf = h.kind === 'worker',
    bad = a.fail + a.stop
  if (a.ask) out.push(['default', t('답 대기', 'Awaiting reply') + (leaf ? '' : ' ' + a.ask), 'help'])
  if (a.run) out.push(['default', t('실행 ', 'Running ') + a.run, 'loader'])
  else if (coordHub(h)) out.push(['default', t('지휘 중', 'Coordinating'), 'loader'])
  else if (a.done === a.n) {
    if (leaf && bad) out.push(['destructive', h.end === 'failed' ? t('실패', 'Failed') : t('중단', 'Stopped')])
    else if (!bad || bad < a.n) out.push(['secondary', t('완료', 'Done'), 'check'])
  } else out.push(['outline', a.done ? t('대기 중', 'Waiting') : t('시작 전', 'Not started')])
  if (!leaf && bad) {
    if (a.fail) out.push([a.look ? 'destructive' : 'outline', t('실패 ', 'Failed ') + a.fail])
    if (a.stop) out.push([a.look ? 'destructive' : 'outline', t('중단 ', 'Stopped ') + a.stop])
  }
  if (a.unv) out.push(['outline', t('확인 불가', 'Unverified') + (leaf ? '' : ' ' + a.unv)])
  return (
    <div className={card ? 'card-action badges' + (out.length > 1 ? ' below' : '') : 'badges'}>
      {out.map(([variant, text, glyph]) => (
        <Badge key={text} variant={variant} glyph={glyph}>
          {text}
        </Badge>
      ))}
    </div>
  )
}

export type Selection = {
  scope: Branch
  clock: Moment
  hover: number
  pinned?: number
  background?: ReadonlySet<Branch>
  activityTarget?: Branch
  inspecting?: boolean
  showActivity?: (panel: 'now' | 'attn') => void
  setHover: (i: number) => void
  go: (target: Branch) => void
}
export function hoverProps(index: number, selection: Selection) {
  return {
    onMouseEnter: () => selection.setHover(index),
    onMouseLeave: () => selection.setHover(-1),
    onFocus: () => selection.setHover(index),
    onBlur: () => selection.setHover(-1),
  }
}
