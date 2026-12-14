import { mark, palette, rng } from '../coral/patterns.js'
import { followPointer } from '../habitat/pointer.js'
import { forestEdge } from './forestLeaves.js'

const { sin, cos, exp, abs, min, max, PI } = Math
const W = 1440, H = 800
const moonX = 807, moonY = 173

function layer(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

function halo(g, x, y, width, height, color) {
  g.save()
  g.translate(x, y)
  g.scale(width, height)
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, color)
  glow.addColorStop(1, color.slice(0, 7) + '00')
  g.fillStyle = glow
  g.fillRect(-1, -1, 2, 2)
  g.restore()
}

// 먼 나무는 빛을 받은 잎의 작은 무리를 겹쳐 그린다.
function crown(random, shade, leaf, edge) {
  const g = layer(128, 96)
  for (let i = 0; i < 39; i++) {
    const u = random() * 2 - 1
    const x = 64 + u * 47
    const y = 57 + 13 * u * u - random() * 29
    const r = 8 + random() * 12
    mark(g, x, y, r, .77 * r, shade)
    for (let j = 0; j < 34; j++) {
      const dx = random() * 2 - 1, dy = random() * 1.6 - 1
      const light = -dy + random() * .48
      const size = r * (.08 + .23 * random())
      mark(g, x + dx * r, y + dy * (1 - dx * dx * .54) * r, size, size * .81,
        light > 1.21 ? edge : light > .53 ? leaf : shade, dx * .4)
    }
  }
  return g.canvas
}

function kapok(g, random, leaves, x, y, height, color) {
  const top = y - height
  const lean = height * (.16 * random() - .08)
  g.strokeStyle = color
  for (let branch = -3; branch <= 3; branch++) {
    const dx = branch * height * .128 + lean
    const dy = height * (branch * branch * .016 + .09 * random())
    g.lineWidth = height * (branch ? .013 : .035)
    g.beginPath()
    g.moveTo(x, y)
    g.bezierCurveTo(x + lean, y - height * .86, x, top + height * .43, x + dx, top + dy)
    g.stroke()
    const r = height * (.16 + random() * .16)
    g.drawImage(leaves, x + dx - r, top + dy - r * .69, r * 2, r)
  }
}

function river(g, random, leaves, reflections) {
  const bank = []
  for (let y = 410; y <= H; y++) {
    const z = (y - 410) / (H - 410)
    const bend = .77 + z ** .56 * 10.6
    const center = 770 + (39 + 186 * z) * sin(bend)
    const half = 5 + 180 * z ** 1.31 * (1 + .36 * abs(cos(bend)))
    const left = center - half - random() * 3
    const right = center + half + random() * 3
    bank.push({ left, right, y, z })
    const surface = palette(g, left, 0, right, 0, '#062333', '#075867', '#1c9b9b', '#155173', '#081e3d')
    g.fillStyle = surface
    g.fillRect(left, y, right - left, 1)
    g.globalAlpha = .08 + .23 * random()
    g.fillStyle = '#53bbe5'
    g.fillRect(left, y, right - left, 1)
    g.globalAlpha = 1
    for (let i = 0; i < 34; i++) {
      const x = left + random() * (right - left)
      const light = exp(-(((x - moonX) / 96) ** 2))
      if (i === 0 && light > .22 && y % 5 === 0) reflections.push({ x, y, z })
      g.fillStyle = random() < .37 ? '#01244055' : light > random() ? '#99fffaa1' : '#87adff64'
      g.fillRect(x, y, (.5 + 14 * random()) * (.21 + z), .36 + .59 * random())
    }
  }
  for (const { left, right, y, z } of bank) {
    for (const side of [-1, 1]) {
      if (random() < .72) continue
      const r = (7 + z * 35) * (.5 + .8 * random())
      const x = (side < 0 ? left : right) + side * r * (.28 + random() * 1.16)
      if (random() < .043) kapok(g, random, leaves, x, y, r * 2, '#04202e')
      g.drawImage(leaves, x - r, y - r, 2 * r, r * 1.17)
    }
  }
}

// 고도가 낮아질수록 수관이 커지고 안개 너머의 청록색은 점점 짙어진다.
function valley(rays, reflections) {
  const random = rng(4592)
  const g = layer(W, H)
  g.fillStyle = palette(g, 0, 35, 0, 390, '#030a21', '#102656', '#1c5476', '#218778')
  g.fillRect(0, 0, W, H)
  halo(g, moonX, moonY, 520, 201, '#277eaabb')
  halo(g, 540, 231, 460, 131, '#654cbd66')
  const sky = rng(168)
  for (let i = 0; i < 420; i++) {
    const x = sky() * W, y = sky() * 260
    const size = .32 + 1.12 * sky() ** 5
    if (size > 1.25) halo(g, x, y, 11, 11, '#50cbff5a')
    mark(g, x, y, size, size, i % 3 ? '#a8eaff89' : '#fff8e1bf')
  }
  for (let i = 0; i < 140; i++) {
    const x = random() * W, y = random() * 265
    halo(g, x, y, 30 + 230 * random(), 3 + random() * 21, i % 3 ? '#2d548419' : '#7ecbea19')
  }
  halo(g, moonX, moonY, 184, 147, '#46c2e587')
  halo(g, moonX, moonY, 63, 63, '#98fffcc2')

  const colors = [
    ['#123355', '#144566', '#398191'],
    ['#0a2a47', '#0b4053', '#228575'],
    ['#052038', '#093547', '#1e6561'],
    ['#041931', '#062834', '#10534d'],
    ['#021222', '#06222a', '#0e514a'],
  ]
  let leaves
  for (const [i, [shade, leaf, rim]] of colors.entries()) {
    leaves = crown(random, shade, leaf, rim)
    const ridge = x => {
      const u = x / W
      return 226 + 66 * i - (390 + 53 * i) * (u - .55) ** 2
        + (32 - 3 * i) * sin(14 * u + 2 * i) + 18 * sin(28 * u + 5 * i) + 5 * cos(81 * u + i)
    }
    g.fillStyle = palette(g, 0, 180 + 66 * i, 0, 380 + 66 * i, shade, leaf, shade)
    g.beginPath()
    g.moveTo(0, H)
    for (let x = 0; x <= W; x += 3) g.lineTo(x, ridge(x) - 4 * random())
    g.lineTo(W, H)
    g.fill()
    const size = 5 + 1.88 * i * i
    for (let k = 0; k < 960; k++) {
      const x = random() * W, y = ridge(x) + (i === 4 ? 430 : 150) * random() ** 2
      const r = size * (.29 + random())
      if (i > 1 && random() < .034) kapok(g, random, leaves, x, y, r * 2.2, shade)
      g.drawImage(leaves, x - r, y - r * .72, r * 2, r * 1.4)
    }
    if (i === 4) {
      river(g, random, leaves, reflections)
    } else {
      for (let j = 0; j < 17; j++) {
        const x = random() * W
        halo(g, x, ridge(x) + 64 + random() * 34, 80 + random() * 270, 36 + random() * 47, '#37d8ca31')
      }
    }
  }
  kapok(g, random, leaves, 288, 588, 258, '#031724')
  kapok(g, random, leaves, 1212, 607, 290, '#021822')
  halo(g, 850, 440, 612, 131, '#0ab8a245')
  halo(g, 904, 249, 470, 315, '#3a8df027')
  g.save()
  g.globalCompositeOperation = 'lighter'
  halo(g, moonX, moonY, 98, 98, '#5ddff871')
  g.transform(1, 0, -.44, 1, moonX, moonY - 34)
  g.globalAlpha = .64
  g.drawImage(rays, -528, 0, 1056, 551)
  g.restore()
  g.fillStyle = palette(g, 0, 315, 0, H, '#03132900', '#03132b26', '#020f26ae')
  g.fillRect(0, 315, W, H - 315)
  const film = g.getImageData(0, 0, W, H)
  for (let i = 0; i < film.data.length; i += 4) {
    const grain = (random() - .5) * 6
    film.data[i] += grain
    film.data[i + 1] += grain
    film.data[i + 2] += grain
  }
  g.putImageData(film, 0, 0)
  return g.canvas
}

function moonlight() {
  const g = layer(768, 440)
  const random = rng(7134)
  g.fillStyle = palette(g, 0, 0, 0, 440, '#bfffff00', '#91d6ffab', '#46f6e278', '#35e0fe00')
  for (let i = 0; i < 94; i++) {
    const x = 384 + (random() - .5) * 278
    const dx = (x - 384) * 1.55
    const half = .3 + random() ** 3 * 33
    g.globalAlpha = (.014 + random() * .055) * exp(-(((x - 384) / 112) ** 2))
    g.beginPath()
    g.moveTo(x - half * .38, 0)
    g.lineTo(x + half * .38, 0)
    g.lineTo(x + dx + half, 440)
    g.lineTo(x + dx - half, 440)
    g.fill()
  }
  return g.canvas
}

export function makeForest(canvas) {
  const g = canvas.getContext('2d')
  const rays = moonlight(), glow = layer(128, 128), reflections = []
  const hills = valley(rays, reflections), left = forestEdge(true), right = forestEdge(false)
  halo(glow, 64, 64, 64, 64, '#24e9b873')
  halo(glow, 64, 64, 23, 23, '#89ffccbc')
  halo(glow, 64, 64, 9, 9, '#fffecb')
  const random = rng(9021)
  const pollen = Array.from({ length: 138 }, () => ({
    x: random(), y: random(), z: .28 + random() ** 2, phase: 2 * PI * random(),
  }))
  let w, h, spot

  function resize(width, height, dpr) {
    w = width
    h = height
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    spot = null
  }

  function draw(t, { yaw, pitch, zoom, pointer }) {
    const dx = sin(yaw), dy = sin(pitch), z = zoom - 1
    spot = followPointer(spot, pointer, t)

    const aspect = max(1, 1.35 * h / w)
    const sw = w * (1.12 + z * .09) * aspect, sh = h * (1.14 + z * .09)
    const sx = (w - sw) * .51 + w * dx * .04, sy = (h - sh) * .5 - h * dy * .05
    g.drawImage(hills, sx, sy, sw, sh)
    // 달은 화면 비율에 따라 타원이 되지 않도록 원경을 그린 뒤 정원으로 얹는다.
    const r = sh * 27 / H, cx = sx + sw * moonX / W, cy = sy + sh * moonY / H
    g.save()
    mark(g, cx, cy, r, r, '#e2ffff')
    g.clip()
    const shadow = g.createRadialGradient(cx + .34*r, cy - .28*r, 0, cx, cy, 1.27*r)
    shadow.addColorStop(0, '#246098')
    shadow.addColorStop(.72, '#62b8cc')
    shadow.addColorStop(1, '#d3fcfa')
    mark(g, cx + .36*r, cy - .3*r, 1.04*r, 1.04*r, shadow)
    g.restore()
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (const { x, y, z } of reflections) {
      const glint = (.5 + .5 * sin(t * 2.6 + x)) ** 4
      g.globalAlpha = glint * .71
      const size = 5 + z * 11
      g.drawImage(glow.canvas, sx + sw * x / W - size, sy + sh * y / H - 1.2, size * 2, 2.4)
    }
    g.restore()

    const reach = min(.42 * w, .72 * h) * (1 + z * .12)
    const lift = h * (-.12 - .114 * dy)
    for (const side of [1, -1]) {
      const near = spot ? max(0, 1 - (side > 0 ? spot.x : w - spot.x) / reach) : 0
      g.save()
      g.translate(side > 0 ? 0 : w, 0)
      g.scale(side, 1)
      g.drawImage(side > 0 ? left : right,
        reach * (-.115 + side * .101 * dx + .012 * sin(t * .58 + side) - near * .048),
        lift + h * .008 * cos(t * .48 + side), reach, h * 1.26)
      g.restore()
    }

    g.save()
    g.globalCompositeOperation = 'lighter'
    const radius = min(w * .44, h * .45, 321)
    if (spot) {
      const { x, y } = spot
      const tilt = -.28 + .22 * (x / w - .5)
      g.save()
      g.transform(1, 0, tilt, 1, x - tilt * y, 0)
      g.globalAlpha = .59
      g.drawImage(rays, -radius * 1.2, 0, radius * 2.4, y + radius)
      g.restore()
      g.globalAlpha = .19
      g.drawImage(glow.canvas, x - radius, y - radius, radius * 2, radius * 2)
    }
    for (const p of pollen) {
      const u = p.x + p.z * (dx * .19 + .009 * t + .028 * sin(t * .66 + p.phase))
      const v = p.y - p.z * (dy * .16 + .006 * t + .031 * cos(t * .54 + p.phase))
      const x = (u - Math.floor(u)) * w, y = (v - Math.floor(v)) * h
      const heat = spot ? exp(-4 * ((x - spot.x) ** 2 + (y - spot.y) ** 2) / (radius * radius)) : 0
      const size = (2.6 + 4.8 * p.z) * (1 + heat)
      g.globalAlpha = .12 + .51 * (.5 + .5 * cos(t * 1.36 + p.phase)) ** 3 + heat * .35
      g.drawImage(glow.canvas, x - size, y - size, 2 * size, 2 * size)
    }
    g.restore()
  }

  function dispose() {
    for (const image of [hills, left, right, rays, glow.canvas]) image.width = 0
  }

  return { resize, draw, dispose }
}
