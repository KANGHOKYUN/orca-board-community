import { curveBasis, line } from 'd3-shape'
import type { Wire } from './SignalField'

export type PortBox = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>
type Point = [number, number]

const spline = line<Point>().curve(curveBasis)

// A shared horizontal segment and two short, rounded bends form a branch.
function branch([x, y]: Point, [tx, ty]: Point) {
  if (x === tx) return `M${x},${y}V${ty}`
  const mid = (y + ty) / 2
  const radius = Math.min(10, (ty - y) / 3, Math.abs(tx - x) / 3)
  const step = Math.sign(tx - x) * radius
  return spline([
    [x, y],
    [x, mid - radius],
    [x, mid],
    [x + step, mid],
    [tx - step, mid],
    [tx, mid],
    [tx, mid + radius],
    [tx, ty],
  ])!
}

// All strands leave and enter horizontally. Long runs turn into a narrow
// central bundle while nearly level runs fan out along the other axis.
function bundle([x, y]: Point, [tx, ty]: Point, phase: number, strand: number) {
  const gap = tx - x
  const rise = ty - y
  const lane = phase - 0.5 + strand * 0.4
  const center = x + gap * (0.5 + lane * 0.18)
  const bow = Math.min(16, gap * 0.13) * lane * Math.max(0, 1 - Math.abs(rise) / gap)
  const lead = gap * 0.15
  return spline([
    [x, y],
    [x + lead, y],
    [center - gap * 0.08, y + rise * 0.1 + bow],
    [center + gap * 0.08, ty - rise * 0.1 + bow],
    [tx - lead, ty],
    [tx, ty],
  ])!
}

export function traceWire(wire: Wire, ports: ReadonlyMap<string, PortBox>) {
  const a = ports.get(wire.from)
  const b = ports.get(wire.to)
  if (!a || !b) return null

  const across = wire.axis === 'x'
  const start: Point = across ? [a.right, (a.top + a.bottom) / 2] : [(a.left + a.right) / 2, a.bottom]
  const end: Point = across ? [b.left, (b.top + b.bottom) / 2] : [(b.left + b.right) / 2, b.top]
  const gap = across ? end[0] - start[0] : end[1] - start[1]
  if (gap <= 0) return null

  // Stable across polling, sorting and focus changes. Never use wire IDs in SVG URLs.
  let hash = 0
  for (let i = 0; i < wire.id.length; i++) hash = (Math.imul(hash, 31) + wire.id.charCodeAt(i)) | 0
  const phase = ((hash >>> 0) * 0.61803398875) % 1
  const strength = Math.min(5, Math.log2(Math.max(1, wire.weight ?? 1)))
  const d = across ? bundle(start, end, phase, 0) : branch(start, end)
  let strands = ''
  if (across) {
    for (const n of [-1, 1, -2, 2].slice(0, Math.ceil(strength))) {
      strands += bundle(start, end, phase, n)
    }
  }

  const distance = Math.abs(end[0] - start[0]) + Math.abs(end[1] - start[1])
  return {
    d,
    strands,
    start,
    end,
    phase,
    strength,
    socketScale: Math.min(1, gap / 18),
    // A dash cycle is 100 path units. Keep pulses spaced apart on long edges.
    pathLength: 100 * Math.max(1, Math.round(distance / 210)),
  }
}
