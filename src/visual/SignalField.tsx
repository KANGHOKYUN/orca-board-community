import { useId, useRef } from 'react'
import { usePortLayout } from './usePortLayout'
import { traceWire } from './wireGeometry'
import { PacketLayer } from './PacketLayer'
import './signal-field.css'

export interface Wire {
  id: string
  from: string
  to: string
  active: boolean
  tone: 'mint' | 'amber' | 'violet' | 'idle'
  axis?: 'x' | 'y'
  weight?: number
}

interface SignalFieldProps {
  links: Wire[]
  highlight?: string[]
  paused?: boolean
}

interface Route {
  wire: Wire
  trace: NonNullable<ReturnType<typeof traceWire>>
  selected: boolean
}

function Signal({ wire, trace, selected, packets }: Route & { packets: boolean }) {
  const id = useId()
  const href = `#${id}`
  const { start, end, socketScale, strength, phase } = trace
  const across = wire.axis === 'x'
  const socket = `rotate(${across ? 0 : 90}) scale(${socketScale})`
  const duration = 1.65 + phase * 0.7
  const width = 1 + strength * 0.18 + (wire.active ? 0.35 : 0) + (selected ? 0.6 : 0)

  // Clip even the round caps of moving lights to the gap between the cards.
  const clipPath = across
    ? `inset(0 calc(100% - ${end[0]}px) 0 ${start[0]}px) view-box`
    : `inset(${start[1]}px 0 calc(100% - ${end[1]}px) 0) view-box`

  return (
    <g
      className="orca-sf-wire"
      data-tone={wire.tone}
      data-axis={wire.axis ?? 'y'}
      data-live={wire.active || undefined}
      data-selected={selected || undefined}
      style={{ clipPath }}
    >
      <defs>
        <path id={id} d={trace.d} data-phase={phase} pathLength={wire.active ? trace.pathLength : undefined} />
      </defs>
      {selected && <use href={href} className="orca-sf-separator" strokeWidth={width + 5} />}
      <use href={href} className="orca-sf-haze" strokeWidth={width + 9} />
      <use href={href} className="orca-sf-aura" strokeWidth={width + 3} />
      {trace.strands && <path className="orca-sf-strands" d={trace.strands} />}
      <use href={href} className="orca-sf-core" strokeWidth={width} />

      {wire.active && !packets && (
        <g
          className="orca-sf-pulse"
          style={{ animationDuration: `${duration}s`, animationDelay: `-${duration * phase}s` }}
        >
          <use href={href} className="orca-sf-glint" />
          <use href={href} className="orca-sf-tail" />
          <use href={href} className="orca-sf-head" />
        </g>
      )}

      <g transform={`translate(${start}) ${socket}`}>
        <circle className="orca-sf-flare" cx="5" r="5" />
        <circle className="orca-sf-ring" cx="5" r="3.2" />
        <circle className="orca-sf-pin" cx="5" r="1.3" />
      </g>
      <g transform={`translate(${end}) ${socket}`}>
        <circle className="orca-sf-flare" cx="-5" r="5" />
        <path className="orca-sf-tip" d="M-0.5,0 -7,-3.5 -5.7,0 -7,3.5Z" />
      </g>
    </g>
  )
}

export function SignalField({ links, highlight, paused }: SignalFieldProps) {
  const ref = useRef<SVGSVGElement>(null)
  const { ports, focus } = usePortLayout(ref)
  const picked = new Set(highlight)
  const routes: Route[] = []
  for (const wire of links) {
    const trace = traceWire(wire, ports)
    if (!trace) continue
    const selected = picked.size ? picked.has(wire.id) : focus === wire.from || focus === wire.to
    routes.push({ wire, trace, selected })
  }

  // Crossings and shared sockets should always leave the selected path readable.
  routes.sort(
    (a, b) => Number(a.selected) - Number(b.selected) || Number(a.wire.active) - Number(b.wire.active),
  )
  const active = routes.filter((r) => r.wire.active)
  const packets = active.length >= 8 && active.every((r) => r.wire.axis === 'x')
  return (
    <>
      <svg
        ref={ref}
        className="orca-sf"
        aria-hidden="true"
        focusable="false"
        data-paused={paused || undefined}
        data-focused={routes.some((route) => route.selected) || undefined}
      >
        {routes.map((route) => (
          <Signal key={route.wire.id} {...route} packets={packets} />
        ))}
      </svg>
      {packets && (
        <PacketLayer
          field={ref}
          paused={!!paused}
          layout={active.map((r) => r.trace.d + r.wire.tone).join('|')}
        />
      )}
    </>
  )
}
