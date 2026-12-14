import { useEffect, useRef, type RefObject } from 'react'

// The static SVG owns hit positions and curves. During high activity only the
// narrow strip between the two columns is repainted, independent of React.
export function PacketLayer({
  field,
  paused,
  layout,
}: {
  field: RefObject<SVGSVGElement | null>
  paused: boolean
  layout: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(0)

  useEffect(() => {
    const surface = canvas.current
    const svg = field.current
    const ctx = surface?.getContext('2d')
    if (!surface || !svg || !ctx) return
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>('[data-live] defs path'))
    if (!paths.length) return
    const first = paths[0]
    const left = Math.floor(first.getPointAtLength(0).x)
    const width = Math.ceil(first.getPointAtLength(first.getTotalLength()).x) - left
    const height = svg.clientHeight
    if (width <= 0 || height <= 0) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2, 8192 / height)
    surface.style.left = left + 'px'
    surface.style.width = width + 'px'
    surface.width = Math.ceil(width * ratio)
    surface.height = Math.ceil(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, -left * ratio, 0)

    const tracks = paths.map((path) => {
      const length = path.getTotalLength()
      const n = Math.max(2, Math.ceil(length / 2))
      const points = Array.from({ length: n }, (_, i) => path.getPointAtLength((i * length) / n))
      const phase = Number(path.dataset.phase)
      return {
        points,
        n,
        phase,
        duration: 1650 + phase * 700,
        count: path.pathLength.baseVal / 100,
        color: getComputedStyle(path).color,
      }
    })
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = 0
    function render(now: number) {
      if (last) elapsed.current += Math.min(80, now - last)
      last = now
      ctx!.clearRect(left, 0, width, height)
      for (const { n, points, phase, duration, count, color } of tracks) {
        const start = (elapsed.current / duration + phase) % 1
        for (let i = 0; i < count; i++) {
          const index = Math.floor(((start + i) * n) / count)
          const point = points[index]
          ctx!.fillStyle = color
          ctx!.globalAlpha = 0.22
          ctx!.beginPath()
          ctx!.arc(point.x, point.y, 5.5, 0, Math.PI * 2)
          ctx!.fill()
          for (let j = 1; j <= 7 && j <= index; j++) {
            const tail = points[index - j]
            ctx!.globalAlpha = (8 - j) / 8
            ctx!.fillRect(tail.x - 1, tail.y - 1, 2, 2)
          }
          ctx!.globalAlpha = 1
          ctx!.fillStyle = '#f2fff9'
          ctx!.beginPath()
          ctx!.arc(point.x, point.y, 1.85, 0, Math.PI * 2)
          ctx!.fill()
        }
      }
      if (!paused && !motion.matches && !document.hidden) frame = requestAnimationFrame(render)
    }
    function reset() {
      cancelAnimationFrame(frame)
      last = 0
      render(performance.now())
    }
    motion.addEventListener('change', reset)
    document.addEventListener('visibilitychange', reset)
    reset()
    return () => {
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [field, paused, layout])

  return <canvas ref={canvas} aria-hidden="true" className="orca-packets" />
}
