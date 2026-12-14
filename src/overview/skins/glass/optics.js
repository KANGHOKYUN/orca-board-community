// Local light maps. Surface normals and optical path length determine each pixel.
export function sampleMap(size, paint) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  paint(c.getContext('2d'), size)
  return c
}

export function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

const band = (u) => 1 / (1 + u * u)

export function lens(warm, seed, size = 196) {
  const rand = seeded(seed)
  return sampleMap(size, (ctx, n) => {
    const image = ctx.createImageData(n, n)
    const pixels = image.data
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k += 4) {
        const x = ((i + 0.5) * 2) / n - 1,
          y = ((j + 0.5) * 2) / n - 1
        const r2 = x * x + y * y
        if (r2 >= 1) continue
        const z = Math.sqrt(1 - r2)
        const angle = Math.atan2(y, x)
        const key = Math.max(0, -0.5 * x - 0.75 * y + 0.43 * z)
        const rim = Math.pow(1 - z, 2.8)
        const noise =
          Math.sin(11 * x + seed + Math.cos(y * 13 + seed)) * 0.022 + Math.cos(23 * y - 6 * x) * 0.008
        const streak = Math.sin(angle * 6 + seed + z * 11) + Math.sin(13 * angle - z * 5)
        const ribbon = z + noise + 0.042 * streak
        const arc = band((ribbon - 0.53) * 48) * 0.65 + band((ribbon - 0.6) * 90) * 0.4
        const reflect = band((z - 0.34) * 33) * (0.65 + 0.35 * Math.cos(3 * angle + seed)) + 0.25 * arc
        const spec = key ** 120 * 3 + key ** 28 * 0.7 + band((y + 0.59 + x * 0.35 + z * 0.06) * 65) * key ** 9
        const pool = Math.max(0, 0.41 * x + 0.72 * y + 0.52 * z)
        const fire = pool ** 7 * (0.45 + arc + band((ribbon - 0.67) * 16) * 1.25 + rand() ** 9)
        const light = 0.06 + key ** 3 * 0.4 + rim * 1.3 + reflect + fire
        const dust = rand() ** 150 * r2 * 1.4
        const glow = spec + dust + rim * 0.6
        pixels[k] = 6 + 220 * glow + light * (warm ? 255 : 43) + fire * 58
        pixels[k + 1] = 12 + 240 * glow + light * (warm ? 129 : 178) + reflect * 30
        pixels[k + 2] = 24 + 245 * glow + light * (warm ? 50 : 232) + key ** 5 * 53
        pixels[k + 3] = Math.min(1, (1 - r2) * n * 0.24) * 255 * (0.93 + 0.07 * rim)
      }
    ctx.putImageData(image, 0, 0)
  })
}

export function haze(color) {
  return sampleMap(128, (c, n) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [p, a] of [
      [0, 1],
      [0.08, 0.8],
      [0.21, 0.38],
      [0.42, 0.14],
      [0.64, 0.052],
      [1, 0],
    ])
      g.addColorStop(p, 'rgba(' + color + ',' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, n, n)
  })
}

export function stamp(ctx, img, x, y, r, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.drawImage(img, x - r, y - r, 2 * r, 2 * r)
}

export function backdrop(c, w, h, cx, cy, r, hazeMap) {
  const rnd = seeded(451)
  c.fillStyle = '#060e19'
  c.fillRect(0, 0, w, h)
  c.globalCompositeOperation = 'lighter'
  stamp(c, hazeMap[0], cx - r * 0.28, cy - r * 0.2, 1.68 * r, 0.25)
  stamp(c, hazeMap[1], cx + r * 0.35, cy + r * 0.27, r * 1.18, 0.14)
  c.save()
  c.translate(cx, cy)
  c.rotate(-0.48)
  c.scale(1, 0.18)
  for (let i = 0; i < 26; i++) {
    stamp(
      c,
      hazeMap[0],
      (rnd() - 0.38) * r,
      (rnd() - 0.54) * r * 4,
      r * (0.85 + rnd()),
      0.009 + rnd() * 0.015,
    )
  }
  c.restore()
  for (let i = 0; i < Math.min(7500, (w * h) / 42); i++) {
    const x = rnd() * w,
      y = rnd() * h
    const depth = rnd() ** 8
    const d = Math.hypot((x - cx) / r, (y - cy) / r)
    const strength = Math.max(0, 1 - d * 0.61) * Math.min(1, y / 110, (h - y) / 60)
    c.globalAlpha = (0.055 + rnd() * 0.5) * strength
    c.fillStyle = rnd() > 0.23 ? '#a2dcff' : '#ffce96'
    c.fillRect(x, y, 0.48 + depth * 0.85, 0.48 + depth * 0.85)
    if (i % 11 === 0) stamp(c, hazeMap[i % 2], x, y, 2 + depth * 14, strength * rnd() * 0.5)
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
}
