type Point = { x: number; y: number }
type Frame = Point & { zoom: number }

// Coordinates are relative to the plate centre. Clamp the translation to the
// extra painted margin so a fruit at the very edge cannot uncover the canvas.
export function atlasFrame(frame: Frame, point: Point | undefined, w: number, h: number, dt: number, reduced: boolean) {
  const zoom = point ? 1.5 : 1
  const blend = reduced ? 1 : 1 - Math.exp(-8 * dt)
  function step(value: number, target: number) {
    return Math.abs(target - value) < .0001 ? target : value + (target - value) * blend
  }
  const next = step(frame.zoom, zoom)
  if (next === 1) return { x: 0, y: 0, zoom: 1 }
  function move(value: number, target: number, size: number) {
    const margin = size * (next - 1) / 2
    return Math.max(-margin, Math.min(margin, step(value, -target * zoom)))
  }
  return { zoom: next, x: move(frame.x, point?.x ?? 0, w), y: move(frame.y, point?.y ?? 0, h) }
}

export function fromAtlas(frame: Frame, x: number, y: number) {
  return { x: (x - frame.x) / frame.zoom, y: (y - frame.y) / frame.zoom }
}
