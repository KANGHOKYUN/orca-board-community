import { useLayoutEffect, useState, type RefObject } from 'react'
import type { PortBox } from './wireGeometry'

function sameBoxes(previous: Map<string, PortBox>, next: Map<string, PortBox>) {
  if (previous.size !== next.size) return false
  for (const [id, box] of next) {
    const old = previous.get(id)
    if (
      !old ||
      old.left !== box.left ||
      old.top !== box.top ||
      old.right !== box.right ||
      old.bottom !== box.bottom
    )
      return false
  }
  return true
}

export function usePortLayout(ref: RefObject<SVGSVGElement | null>) {
  const [ports, setPorts] = useState(() => new Map<string, PortBox>())
  const [focus, setFocus] = useState<string | null>(null)

  useLayoutEffect(() => {
    const svg = ref.current
    const parent = svg?.parentElement
    if (!svg || !parent) return

    let elements: Element[] = []
    let rescan = true
    let frame = 0
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    const sizes = new ResizeObserver(schedule)
    const changes = new MutationObserver((records) => {
      let changed = false
      for (const record of records) {
        if (svg.contains(record.target)) continue
        changed = true
        if (record.type === 'childList' || record.attributeName === 'data-port') rescan = true
      }
      if (changed) schedule()
    })

    const measure = () => {
      frame = 0
      if (rescan) {
        rescan = false
        sizes.disconnect()
        sizes.observe(parent)
        elements = Array.from(parent.querySelectorAll('[data-port]'))
        for (const el of elements) sizes.observe(el, { box: 'border-box' })
      }

      // Keep the viewport over the scrollport even when the parent itself scrolls.
      const { scrollLeft, scrollTop } = parent
      const offset = scrollLeft || scrollTop ? `${scrollLeft}px ${scrollTop}px` : ''
      if (svg.style.translate !== offset) svg.style.translate = offset
      const matrix = svg.getScreenCTM()
      if (!matrix?.a || !matrix.d) return

      const next = new Map<string, PortBox>()
      for (const el of elements) {
        const rect = el.getBoundingClientRect()
        if (!rect.width || !rect.height) continue
        next.set(el.getAttribute('data-port')!, {
          left: (rect.left - matrix.e) / matrix.a,
          right: (rect.right - matrix.e) / matrix.a,
          top: (rect.top - matrix.f) / matrix.d,
          bottom: (rect.bottom - matrix.f) / matrix.d,
        })
      }
      setPorts((previous) => (sameBoxes(previous, next) ? previous : next))
      const active = parent.ownerDocument.activeElement
      setFocus(
        parent.contains(active) ? (active?.closest('[data-port]')?.getAttribute('data-port') ?? null) : null,
      )
    }

    changes.observe(parent, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-port', 'class', 'style', 'hidden', 'open'],
    })
    window.addEventListener('scroll', schedule, { capture: true, passive: true })
    window.addEventListener('resize', schedule)
    parent.addEventListener('transitionend', schedule)
    parent.addEventListener('focusin', schedule)
    parent.addEventListener('focusout', schedule)
    measure()

    return () => {
      cancelAnimationFrame(frame)
      changes.disconnect()
      sizes.disconnect()
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      parent.removeEventListener('transitionend', schedule)
      parent.removeEventListener('focusin', schedule)
      parent.removeEventListener('focusout', schedule)
    }
  }, [ref])

  return { ports, focus }
}
