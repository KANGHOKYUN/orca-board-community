import { palette, rng } from './patterns.js'
import { followPointer } from '../habitat/pointer.js'

const { sin, cos, exp, floor, min, max, PI } = Math

// 굴절 무늬는 처음에 한 번만 계산한다. 이후에는 수면과 빛줄기가 서로 다른 속도로 흐른다.
function texture(width, height, paint) {
  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  paint(image.getContext('2d'), width, height)
  return image
}

function waterLight() {
  const random = rng(2884)
  const grid = Float32Array.from({ length: 65536 }, random)
  function noise(x, y) {
    const i = floor(x), j = floor(y)
    const dx = x - i, dy = y - j
    const a = dx * dx * (3 - 2 * dx), b = dy * dy * (3 - 2 * dy)
    const k = (i + 256 * j) & 65535
    const top = grid[k] * (1 - a) + grid[(k + 1) & 65535] * a
    const bottom = grid[(k + 256) & 65535] * (1 - a) + grid[(k + 257) & 65535] * a
    return top * (1 - b) + bottom * b
  }

  const water = texture(840, 448, (g, w, h) => {
    const layer = g.createImageData(w, h)
    const pixels = layer.data
    for (let j = 0; j < h; j++) {
      const y = j / h
      const depth = exp(-3.6 * y)
      for (let i = 0; i < w; i++) {
        const x = i / w
        const mist = noise(7 * x, 6 * y) * .7 + noise(23 * x, 19 * y) * .3
        const blue = exp(-5 * (x - .56) ** 2 - 6 * (y - .4) ** 2) * (.85 + .3 * mist)
        const sky = depth * (.12 + exp(-10 * (x - .42) ** 2) * (.8 + .4 * mist))
        const grain = (random() - .5) * 3
        const k = (i + j * w) * 4
        pixels[k] = 2 + sky * 3 + blue * 4 + grain
        pixels[k + 1] = 8 + sky * 66 + blue * 24 + grain
        pixels[k + 2] = 22 + sky * 84 + blue * 49 + grain
        pixels[k + 3] = 255
      }
    }
    g.putImageData(layer, 0, 0)
  })

  // 수면의 먼 물결일수록 화면에서 촘촘히 모인다.
  const surface = texture(1440, 156, (g, w, h) => {
    const layer = g.createImageData(w, h)
    for (let j = 0; j < h; j++) {
      const y = j / h, z = 7 / (1.2 - y)
      for (let i = 0; i < w; i++) {
        const x = i / w
        const u = (x - .5) * z * 3.5 + 8
        const v = 2.9 * z + 2 * noise(u, z) + .7 * noise(2.4 * u, 4 * z)
        const ripple = noise(u, v) + .54 * noise(2 * u, 2.8 * v) + .27 * noise(5 * u, 5 * v)
        const shimmer = exp(-13 * (x - .5) ** 2) * (1 - y) ** 2
        const k = (i + j * w) * 4
        layer.data[k] = 135
        layer.data[k + 1] = 250
        layer.data[k + 2] = 255
        layer.data[k + 3] = 38 * shimmer * ripple ** 5
      }
    }
    g.putImageData(layer, 0, 0)
  })

  // 수면에서 갈라진 광선의 각도별 세기. 깊어지면서 서로 벌어지고 희미해진다.
  const shafts = texture(1024, 368, (g, w, h) => {
    const layer = g.createImageData(w, h)
    const light = Float32Array.from({ length: w * 3 }, (_, i) => {
      const u = i / w - 1.5
      const power = noise(12 * u, 6) + .7 * noise(36 * u, 3) + .42 * noise(99 * u, 19)
        + .3 * noise(273 * u, 22) + .17 * noise(600 * u, 64)
      return exp(-30 * u * u) * power ** 3
    })
    for (let j = 0; j < h; j++) {
      const y = j / h, fade = 28 * exp(-3.5 * y) * (1 - y * y)
      for (let i = 0; i < w; i++) {
        const u = (i - w * .5) / (.55 + .8 * y) + 1.5 * w
        const k = (i + j * w) * 4
        layer.data[k] = 48
        layer.data[k + 1] = 215
        layer.data[k + 2] = 250
        layer.data[k + 3] = fade * light[floor(u)]
      }
    }
    g.putImageData(layer, 0, 0)
  })
  return { water, surface, shafts }
}

// 양쪽 아래에서 물살에 휘는 해초. 먼 군락과 가까운 군락을 따로 그려 시차를 준다.
function seagrass(seed, dark) {
  return texture(720, 420, (g, w, h) => {
    const random = rng(seed)
    g.fillStyle = palette(g, 0, 0, 0, h, dark ? '#021633' : '#053056', dark ? '#010619' : '#02142c')
    for (let i = 0; i < 45; i++) {
      const root = random() * w
      const length = h * (1 - root / w) ** 1.6 * (.18 + .98 * random())
      for (let j = 0; j < 8; j++) {
        const x = root + random() * 30
        const y = h + 4 - length * (.35 + random() * .65)
        const lean = (.5 - random()) * length * .65
        const wave = random() * length * .22
        const broad = 1 + random() * length * .065
        g.beginPath()
        g.moveTo(x, h)
        g.bezierCurveTo(x + wave, h - length * .26, x + lean - wave, y + length * .3, x + lean, y)
        g.bezierCurveTo(x + lean - wave + broad, y + length * .3, x + wave + broad, h - length * .26, x + broad * .6, h)
        g.fill()
      }
    }
  })
}

function glow(color, core, size) {
  return texture(size, size, g => {
    g.scale(size / 128, size / 128)
    const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    fill.addColorStop(0, core)
    fill.addColorStop(.15, color)
    fill.addColorStop(.5, color.slice(0, 7) + '27')
    fill.addColorStop(1, color.slice(0, 7) + '00')
    g.fillStyle = fill
    g.fillRect(0, 0, 128, 128)
  })
}

function rays(g, shafts, x, width, height, slant, opacity) {
  g.save()
  g.transform(1, 0, slant, 1, x, 0)
  g.globalAlpha = opacity
  g.drawImage(shafts, -width / 2, 0, width, height)
  g.restore()
}

export function makeWater(canvas) {
  const g = canvas.getContext('2d')
  const backdrop = document.createElement('canvas')
  const sea = backdrop.getContext('2d', { alpha: false })
  const { water, shafts, surface } = waterLight()
  const far = seagrass(139, false), near = seagrass(982, true)
  const light = glow('#159dbf93', '#40ccdcac', 128), mote = glow('#a3e1ffa6', '#ffffff', 32)
  const random = rng(8191)
  const dust = Array.from({ length: 860 }, () => ({
    x: random(), y: random(), z: random() ** 2,
    phase: random() * 2 * PI, size: .3 + random() ** 3,
  }))
  let w = 0, h = 0, spot = null, cached = null

  function resize(width, height, dpr) {
    w = width
    h = height
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    const scale = min(dpr, 960 / w, 540 / h)
    backdrop.width = Math.round(w * scale)
    backdrop.height = Math.round(h * scale)
    sea.setTransform(backdrop.width / w, 0, 0, backdrop.height / h, 0, 0)
    cached = null
    spot = null
  }

  function drawBackdrop(t, turn, tilt, zoom) {
    // 수면과 해초는 움직임이 느리다. 시점이 바뀌면 즉시, 그 외에는 초당 18회까지 갱신한다.
    const frame = floor(t * 18)
    if (cached && cached.frame === frame && cached.turn === turn && cached.tilt === tilt && cached.zoom === zoom) return
    cached = { frame, turn, tilt, zoom }
    const center = w * (.417 + .062 * turn + .01 * sin(t * .2))
    const reach = h * (1.14 - .21 * tilt + (zoom - 1) * .09)
    sea.drawImage(water, w * (-.06 + .046 * turn), h * (-.05 - .04 * tilt), w * 1.12, h * 1.1)
    sea.save()
    sea.globalCompositeOperation = 'lighter'
    rays(sea, shafts, center, w * 1.16, reach, -.33 + .042 * cos(t * .32), .72)
    rays(sea, shafts, center + w * (.16 + .02 * sin(t * .32)), w * .77, reach, -.13 + .07 * sin(t * .36), .39)
    sea.globalAlpha = .62 + .1 * sin(t * .55)
    sea.drawImage(surface, center - .64 * w, 0, w * 1.28, reach * .19)
    sea.globalAlpha = .24
    sea.drawImage(surface, center - (.53 + .04 * sin(t * .39)) * w, 0, w * 1.41, reach * (.16 + .02 * cos(t * .46)))
    sea.restore()

    for (const side of [1, -1]) {
      for (const bank of [far, near]) {
        const depth = bank === near ? 1 : .54
        const scale = (1 + .14 * (zoom - 1)) * (1 + .19 * tilt)
        const width = min(w * .67, h * 1.1) * scale * (1 - .1 * side)
        const height = h * (.77 - .31 * depth) * scale * (1 + .12 * side)
        const sway = .045 * sin(t * .51 + side + depth)
        sea.save()
        sea.globalAlpha = bank === near ? .84 : .5
        sea.translate(side === 1 ? 0 : w, h)
        sea.transform(side, 0, sway, 1, 0, 0)
        sea.drawImage(bank, width * (-.18 - .044 * side + .1 * side * turn * depth), -height, width, height)
        sea.restore()
      }
    }
  }

  function draw(t, { yaw, pitch, zoom, pointer }) {
    const turn = sin(yaw), tilt = sin(pitch)
    spot = followPointer(spot, pointer, t)
    drawBackdrop(t, turn, tilt, zoom)
    g.drawImage(backdrop, 0, 0, w, h)
    g.save()
    g.globalCompositeOperation = 'lighter'
    const radius = max(100, min(w * .45, h * .46, 330))
    if (spot) {
      const { x, y } = spot
      const slant = -.18 + .18 * (x / w - .5) + .03 * sin(t * .35)
      const source = x - slant * y
      rays(g, shafts, source, radius * 2.85, y + radius * 2.4, slant, .55)
      g.globalAlpha = .39
      g.drawImage(surface, source - radius * 1.7, 0, radius * 3.4, h * .19)
      g.globalAlpha = .54
      g.drawImage(light, x - radius, y - radius * .83, radius * 2, radius * 1.66)
    }
    const count = min(dust.length, 160 + w * h / 1450)
    for (let i = 0; i < count; i++) {
      const p = dust[i], speed = .24 + p.z, phase = p.phase
      const u = p.x + speed * (.18 * turn + t * .003 + .022 * sin(.42 * t + phase))
      const v = p.y - speed * (.21 * tilt + t * .012 + .006 * cos(t * .49 + phase))
      const scale = 1.28 * (1 + .41 * (zoom - 1) * speed)
      const x = w * (.5 + (u - floor(u) - .5) * scale)
      const y = h * (.5 + (v - floor(v) - .5) * scale)
      if (x < -15 || x > w + 15 || y < -15 || y > h + 15) continue
      const local = spot ? exp(-5 * ((x - spot.x) ** 2 + (y - spot.y) ** 2) / radius ** 2) : 0
      const pulse = .5 + .5 * sin(t * (1 + p.z) + phase)
      const size = (1.7 + p.size * (1.5 + p.z * 6)) * (1 + .65 * local)
      g.globalAlpha = (.11 + .24 * pulse + .51 * local) * (1 - .36 * p.z)
      g.drawImage(mote, x - size, y - size, size * 2, size * 2)
    }
    g.restore()
  }

  function dispose() {
    for (const image of [backdrop, water, shafts, surface, far, near, light, mote]) image.width = 0
  }

  return { resize, draw, dispose }
}
