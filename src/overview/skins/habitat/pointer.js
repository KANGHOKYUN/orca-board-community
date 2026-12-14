// 정지 중에는 같은 입력의 빛은 고정하고, 커서를 옮겼을 때만 새 위치를 바로 비춘다.
export function followPointer(spot, pointer, t) {
  if (!pointer) return null
  const { x, y } = pointer
  if (spot && t === spot.t && spot.tx === x && spot.ty === y) return spot
  if (!spot || t <= spot.t) return { x, y, tx: x, ty: y, t }
  const follow = 1 - Math.exp(-15 * (t - spot.t))
  return {
    x: spot.x + (x - spot.x) * follow,
    y: spot.y + (y - spot.y) * follow,
    tx: x, ty: y, t,
  }
}
