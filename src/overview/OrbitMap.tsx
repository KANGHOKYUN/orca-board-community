import { t } from '../i18n'
import { useLayoutEffect, useRef } from 'react'
import { createOrbit } from './orbit'
import type { Selection } from './ui'

export function OrbitMap({
  scope,
  clock,
  hover,
  go,
  setHover,
  playing,
  reduced,
}: Selection & { playing: boolean; reduced: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const orbit = useRef<ReturnType<typeof createOrbit> | null>(null)
  const drag = useRef<{ x: number; yaw: number; moved: number } | null>(null)
  const latest = useRef({ scope, clock })
  useLayoutEffect(() => {
    latest.current = { scope, clock }
  })
  useLayoutEffect(() => {
    const el = canvas.current!
    const scene = createOrbit(el, latest.current.scope, latest.current.clock, reduced)
    orbit.current = scene
    const sizes = new ResizeObserver(scene.resize)
    sizes.observe(el)
    scene.resize()
    let frame = 0
    function paint(now: number) {
      scene.draw(now)
      frame = requestAnimationFrame(paint)
    }
    frame = requestAnimationFrame(paint)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      orbit.current = null
    }
  }, [reduced])
  useLayoutEffect(() => {
    orbit.current?.update(scope, clock, hover, playing)
  }, [scope, clock, hover, playing])
  return (
    <canvas
      id="cv"
      ref={canvas}
      role="img"
      aria-label={t('워크스페이스, 런, 워커를 노드로 그린 지도', 'Map of workspaces, runs and workers')}
      className={hover >= 0 ? 'pt-hub' : undefined}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, yaw: orbit.current?.angle ?? 0, moved: 0 }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current,
          scene = orbit.current
        if (!scene) return
        if (d) {
          const dx = e.clientX - d.x
          d.moved = Math.max(d.moved, Math.abs(dx))
          scene.angle = d.yaw + dx * 0.008
        } else setHover(scene.hubAt(e))
      }}
      onPointerUp={(e) => {
        const d = drag.current
        drag.current = null
        if (!d || d.moved > 5) return
        const h = scope.children[orbit.current?.hubAt(e) ?? -1]
        if (h && h.kind !== 'worker') go(h)
      }}
      onPointerLeave={() => {
        if (!drag.current) setHover(-1)
      }}
      onPointerCancel={() => {
        drag.current = null
        setHover(-1)
      }}
    />
  )
}
