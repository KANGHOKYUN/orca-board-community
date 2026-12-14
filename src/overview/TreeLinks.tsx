import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { rgba } from './format'
import { NEUTRAL } from './Orbs'

type Route = 'line' | 'elbow' | 'curve' | 'route'
type Point = { x: number; y: number; r: number }

export function Port({
  id,
  from = '',
  kind = 'line',
  color = NEUTRAL,
  state = 2,
  lights = 0,
  radius,
  small,
  children,
}: {
  id: string
  from?: string
  kind?: Route
  color?: string
  state?: number
  lights?: number
  radius: number
  small?: boolean
  children: ReactNode
}) {
  return (
    <span
      className={'item-media' + (small ? ' sm' : '')}
      data-port={id}
      data-from={from}
      data-route={kind}
      data-state={state}
      data-color={color}
      data-lights={lights}
      data-radius={radius}
    >
      {children}
    </span>
  )
}

const f = (v: number) => v.toFixed(1)
function path(a: Point, b: Point, kind: string, top: number) {
  const y1 = a.y + a.r + 2,
    y2 = b.y - b.r - 2
  const pair = (x: number, y: number) => f(x) + ' ' + f(y)
  const start = 'M' + pair(a.x, y1)
  if (kind === 'elbow') {
    return (
      start +
      'L' +
      pair(a.x, b.y - 6) +
      'Q' +
      pair(a.x, b.y) +
      ' ' +
      pair(a.x + 6, b.y) +
      'L' +
      pair(b.x - b.r - 2, b.y)
    )
  }
  if (y2 <= y1) return ''
  const end = pair(b.x, y2)
  if (kind === 'line' || Math.abs(b.x - a.x) < 1) return 'M' + pair(b.x, y1) + 'L' + end
  if (kind === 'route') {
    const mid = Math.max(y1 + 2, top - 9)
    const bend = Math.min(6, Math.abs(b.x - a.x) / 2)
    const dx = b.x > a.x ? bend : -bend
    return (
      start +
      'L' +
      pair(a.x, mid - bend) +
      'Q' +
      pair(a.x, mid) +
      ' ' +
      pair(a.x + dx, mid) +
      'L' +
      pair(b.x - dx, mid) +
      'Q' +
      pair(b.x, mid) +
      ' ' +
      pair(b.x, mid + bend) +
      'L' +
      end
    )
  }
  return start + 'C' + pair(a.x, y1 + (y2 - y1) * 0.62) + ' ' + pair(b.x, y1 + (y2 - y1) * 0.38) + ' ' + end
}

interface Link {
  d: string
  key: string
  kind: string
  lights: number
  state: number
  color: string
  gradient: boolean
  y1: number
  y2: number
}
// Use offsets so animation transforms and horizontal scrolling do not move the anchors.
function measure(tv: HTMLElement): Link[] {
  const ports = Array.from(tv.querySelectorAll<HTMLElement>('[data-port]'))
  function box(el: HTMLElement | null) {
    let x = 0,
      y = 0
    for (let n = el; n && n !== tv; n = n.offsetParent as HTMLElement | null) {
      x += n.offsetLeft
      y += n.offsetTop
    }
    return { x, y }
  }
  function at(el: HTMLElement) {
    const b = box(el)
    return { x: b.x + el.offsetWidth / 2, y: b.y + el.offsetHeight / 2, r: Number(el.dataset.radius) }
  }
  const fan = Array.from(tv.querySelectorAll<HTMLElement>('.fan [data-port]'))
  if (!fan.length) return []
  const singles = tv.querySelectorAll<HTMLElement>('.tv-one')
  singles.forEach((o) => {
    o.style.marginLeft = ''
    o.style.maxWidth = ''
  })
  const list = !!tv.querySelector('.fan .list'),
    flow = !!tv.querySelector('.fan .flow')
  const center = (at(fan[0]).x + at(list || flow ? fan[0] : fan[fan.length - 1]).x) / 2 - (list ? 34 : 0)
  const left = Array.from(singles, (o) =>
    Math.max(0, Math.min(center - at(o.firstElementChild as HTMLElement).x, tv.clientWidth / 2)),
  )
  singles.forEach((o, i) => {
    o.style.marginLeft = left[i] + 'px'
    o.style.maxWidth = 'calc(100% - ' + left[i] + 'px)'
  })
  const points = new Map(ports.map((el) => [el.dataset.port, at(el)]))
  const links: Link[] = []
  for (const el of ports) {
    const { port, from, route: kind = 'line', color = NEUTRAL, state, lights } = el.dataset
    if (!from) continue
    const b = points.get(port)!
    const top = kind === 'route' ? box(el.closest('.tv-grp')).y : 0
    for (const id of from.split(' ')) {
      const a = points.get(id)
      if (!a) continue
      const d = path(a, b, kind, top)
      if (d)
        links.push({
          d,
          key: id + '-' + port,
          kind,
          color,
          state: Number(state),
          lights: Number(lights),
          gradient: kind === 'curve' && Math.abs(b.x - a.x) >= 1,
          y1: a.y + a.r + 2,
          y2: b.y - b.r - 2,
        })
    }
  }
  return links
}

export function TreeLinks({ signature, reduced }: { signature: string; reduced: boolean }) {
  const layer = useRef<SVGSVGElement>(null)
  const [paths, setPaths] = useState<Link[]>([])
  useLayoutEffect(() => {
    const tv = layer.current?.parentElement
    if (!tv) return
    const update = () => setPaths(measure(tv))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(tv)
    tv.querySelectorAll('.tv-row').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [signature])
  return (
    <svg ref={layer} className="tv-links" aria-hidden="true">
      <defs>
        {paths.map(
          (p, i) =>
            p.gradient && (
              <linearGradient
                key={p.key}
                id={'tvg' + i}
                gradientUnits="userSpaceOnUse"
                x1={0}
                y1={f(p.y1)}
                x2={0}
                y2={f(p.y2)}
              >
                <stop offset={0} stopColor={'rgba(200,220,255,' + opacity(p.state) * 0.9 + ')'} />
                <stop offset={1} stopColor={rgba(p.color, opacity(p.state))} />
              </linearGradient>
            ),
        )}
      </defs>
      {paths.map((p, i) => (
        <Fragment key={p.key}>
          {p.state === 1 && (
            <path d={p.d} fill="none" stroke={rgba(p.color, 0.16)} strokeWidth={6} strokeLinecap="round" />
          )}
          <path
            d={p.d}
            fill="none"
            stroke={p.gradient ? 'url(#tvg' + i + ')' : rgba(p.color, opacity(p.state))}
            strokeWidth={p.state === 1 ? 1.8 : 1}
            strokeLinecap="round"
            strokeDasharray={!p.state ? '2 5' : undefined}
          />
          {!reduced &&
            Array.from({ length: p.lights }, (_, k) =>
              [5, 2].map((r) => (
                <circle key={k + '-' + r} r={r} fill={r === 5 ? rgba(p.color, 0.45) : '#fff'}>
                  <animateMotion
                    dur={p.kind === 'curve' ? '1.9s' : '1.4s'}
                    begin={'-' + (k * 0.95 + (i % 5) * 0.23).toFixed(2) + 's'}
                    repeatCount="indefinite"
                    path={p.d}
                  />
                </circle>
              )),
            )}
        </Fragment>
      ))}
    </svg>
  )
}
function opacity(state: number) {
  return state === 1 ? 0.8 : state === 2 ? 0.34 : 0.16
}
