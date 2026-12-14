import { sampleMap, seeded, lens, haze, stamp, backdrop } from './optics'
import { transition } from '../organic'

const TAU = Math.PI * 2
const { sin, cos, min, max } = Math
// angle, foreshortening, radius, spectrum
const rings = [
  [-42, 0.38, 1.02, 0],
  [39, 0.36, 0.99, 1],
  [9, 0.32, 1.035, 0],
  [81, 0.44, 0.83, 0],
  [-15, 0.53, 0.91, 1],
]
const initial = [0.39, 2.65, 3.45, 1.03, 5.36, 3.55, 5.82, 0.31, 4.17, 2.2]

function rotate(a, b) {
  const u = cos(a),
    v = sin(a),
    s = sin(b),
    t = cos(b)
  return (x, y, z) => [x * u + z * v, y * t - (z * u - x * v) * s, (z * u - x * v) * t + y * s]
}

// Two shell layers around a central nucleon.
function nucleus() {
  const atoms = [[0, 0, 0, 0.16, 1]]
  for (let i = 0; i < 12; i++) {
    const y = 1 - (2 * (i + 0.5)) / 12,
      l = Math.sqrt(1 - y * y),
      angle = 2.39996 * i
    atoms.push([
      0.183 * l * cos(angle),
      0.183 * y,
      0.183 * l * sin(angle),
      0.118 + (i % 3) * 0.009,
      i % 3 === 1 ? 1 : 0,
    ])
  }
  return atoms
}

export function createAtom(canvas, latest) {
  const c = canvas.getContext('2d', { alpha: false })
  const blue = '69,185,255',
    gold = '255,137,57',
    green = '42,255,218'
  const halo = [blue, gold, green, '213,247,255'].map(haze)
  const glass = [lens(false, 7), lens(true, 4), lens(false, 11), lens(true, 9)]
  const balls = nucleus()
  const rnd = seeded(111)
  const grains = Array.from({ length: 720 }, (_, i) => ({
    ring: i % 5,
    phase: TAU * rnd(),
    offset: (rnd() - 0.5) * rnd() * 0.15,
    bright: rnd(),
    speed: 0.02 + rnd() * 0.11,
  }))
  let w, h, cx, cy, r, dpr, sky
  let yaw = 0,
    pitch = 0,
    driftX = 0,
    driftY = 0,
    aimX = 0,
    aimY = 0,
    time = 0,
    spin = 0
  let frame = 0,
    last = 0,
    visible = true,
    drag = null,
    handled = false,
    pointed = null,
    targets = [],
    orbits = [],
    electrons = []
  let staticState = ''
  const positions = new Map()

  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    dpr = min(2, max(1.5, window.devicePixelRatio || 1))
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    cx = w * 0.5
    cy = h * 0.5 + (w < 610 ? 16 : 30)
    r = min(w * (w < 610 ? 0.411 : 0.287), (h - cy - (w < 610 ? 8 : 28)) * 0.86)
    sky = sampleMap(1, (g) => {
      g.canvas.width = canvas.width
      g.canvas.height = canvas.height
      g.scale(dpr, dpr)
      backdrop(g, w, h, cx, cy, r, halo)
    })
    draw(0)
  }
  function dot(x, y, radius, color, alpha = 1) {
    c.globalAlpha = alpha
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, radius, 0, TAU)
    c.fill()
  }

  function flare(x, y, size, tone, factor) {
    c.globalCompositeOperation = 'lighter'
    stamp(c, halo[tone], x, y, size * 6, factor * 0.78)
    stamp(c, halo[3], x, y, size * 1.45, factor)
    c.save()
    c.translate(x, y)
    c.scale(1, 0.035)
    stamp(c, halo[tone], 0, 0, size * 9, factor * 0.73)
    c.restore()
  }

  function core(transform, energy) {
    const set = balls
      .map(([x, y, z, rad, tone], id) => {
        const [a, b, d] = transform(x, y, z)
        return { x: a * r, y: b * r, z: d * r, size: rad * r * (1 + d * 0.5), tone, id }
      })
      .sort((a, b) => a.z - b.z)
    c.globalCompositeOperation = 'lighter'
    stamp(c, halo[0], -r * 0.12, -r * 0.09, r * 0.8, 0.8)
    stamp(c, halo[1], r * 0.09, r * 0.07, r * 0.7, 0.85)
    for (let i = 0; i < set.length; i++) {
      const { x, y, z, size, tone, id } = set[i]
      c.globalCompositeOperation = 'source-over'
      stamp(c, glass[tone + 2 * (id % 2)], x, y, size)
      c.globalCompositeOperation = 'lighter'
      stamp(c, halo[tone], x + size * 0.56, y + size * 0.67, size * 0.79, 0.45)
      stamp(c, halo[3], x - size * 0.48, y - size * 0.76, size * 0.38, 0.44)
      if (z > 0 && id % 3 === 0) flare(x - size * 0.48, y - size * 0.76, size * 0.15, tone, 0.65)
    }
    flare(0, 0, r * (0.051 + 0.012 * sin(spin * 7) + energy * 0.02), 1, 0.72)
    stamp(c, halo[1], 0, 0, r * 0.43, 0.34 + energy * 0.21)
    stamp(c, halo[0], -r * 0.15, -r * 0.16, r * 0.4, 0.33)
    // Tightly bound inner paths catch the reflected light of the nucleus.
    c.save()
    c.rotate(spin * 0.42)
    for (let i = 0; i < 12; i++) {
      c.rotate(2.4)
      const phase = i * 5 + spin * 0.21
      c.beginPath()
      c.ellipse(0, 0, r * (0.344 + 0.038 * sin(i)), r * (0.311 + 0.038 * cos(i)), 0, phase, phase + 1.36)
      c.strokeStyle = i % 4 ? '#9de3ff' : '#ffb982'
      c.lineWidth = i % 3 ? 0.46 : 0.85
      c.globalAlpha = 0.14 + 0.13 * sin(i)
      c.stroke()
    }
    c.restore()
  }

  function plane([angle, inc, radius, tone], index, transform) {
    const t = (angle * TAU) / 360
    const a = transform(cos(t), sin(t), 0)
    const b = transform(-sin(t) * inc, cos(t) * inc, Math.sqrt(1 - inc * inc))
    const size = radius * r
    function project(u, offset = 0) {
      const X = cos(u),
        Y = sin(u)
      const z = a[2] * X + b[2] * Y
      const s = size * (1 + offset) * (1 + z * 0.1)
      return { x: (a[0] * X + b[0] * Y) * s, y: (a[1] * X + b[1] * Y) * s, z }
    }
    return { index, project, tone, split: Math.atan2(-a[2], b[2]) }
  }

  function path(project, from, to, step, offset, alpha, width, color) {
    c.globalAlpha = alpha
    c.lineWidth = width
    c.strokeStyle = color
    c.beginPath()
    for (let k = 0; k <= step; k++) {
      const u = from + ((to - from) * k) / step
      const pt = project(u, offset)
      c.lineTo(pt.x, pt.y)
    }
    c.stroke()
  }

  function orbitLines(front, selected) {
    c.globalCompositeOperation = 'lighter'
    for (const { project, tone, index, split } of orbits) {
      const start = split + (front ? 0 : Math.PI)
      const focus = selected?.ring === index
      const fade = (focus ? 1.4 : selected ? 0.18 : 1) * (front ? 1 : 0.49)
      const line = tone === 1 ? '#ffad66' : '#64ceff'
      const hi = tone === 1 ? '#ffe1bf' : '#c3f4ff'
      path(project, start, start + Math.PI, 88, 0, 0.04 * fade, 9, line)
      path(project, start, start + Math.PI, 88, 0, 0.12 * fade, 3, line)
      path(project, start, start + Math.PI, 88, 0, 0.66 * fade, focus ? 1.55 : 0.95, hi)
      for (let j = 0; j < 7; j++) {
        const shift = (j % 2 ? 1 : -1) * (0.013 + j * 0.007)
        const from = start + (0.5 + 0.47 * sin(j * 4 + index + time * 0.22)) * 0.9
        path(project, from, from + 1.8, 54, shift, fade * (0.44 - j * 0.059), 0.54, line)
      }
    }
    for (const g of grains) {
      const ring = orbits[g.ring]
      const pt = ring.project(g.phase + g.speed * time, g.offset)
      if (pt.z >= 0 !== front) continue
      const alpha = (selected && selected.ring !== g.ring ? 0.14 : 1) * (0.54 + 0.35 * pt.z) * g.bright
      dot(pt.x, pt.y, 0.31 + 0.64 * g.bright, ring.tone ? '#ffbf8e' : '#b8edff', alpha)
      if (g.bright > 0.87) stamp(c, halo[ring.tone], pt.x, pt.y, 3 + pt.z * 2, alpha * 0.68)
    }
  }

  function electron(e, chosen) {
    const { x, y, z, phase, ring, space, speed, growth, buds } = e
    const { a } = space
    const { project, tone } = orbits[ring]
    const run = a.run > 0
    const focus = chosen === e
    const distant = space.background && !focus
    const pinned = space.i === latest.current.pinned
    const tint = run ? 2 : tone
    const trail =
      (3.5 + growth + (run ? 2 : 0) + (focus ? 2 : 0)) *
      (1 + z * 0.31) *
      min(1.12, r / 210) * (distant ? .69 : 1)
    const size = pinned ? min(24, max(12, r * (0.078 + 0.006 * growth) * (1 + z * 0.12))) : trail
    e.hitRadius = max(23, size + (pinned ? 15 : 10))
    const k = pinned ? 1 : (chosen && !focus ? 0.44 : 1) * (0.8 + 0.2 * z) * (distant ? .48 : 1)
    const line = run ? '#6affdb' : tone ? '#ffc28c' : '#86eeff'
    c.globalCompositeOperation = 'lighter'
    const arc = (run ? 1.8 : distant ? .52 : .85) * Math.sign(speed)
    for (let j = 0; j < 13; j++) {
      const from = phase - (arc * j) / 13
      const brightness = (1 - j / 13) ** 2 * k
      path(project, from, from - arc / 13, 5, 0, brightness * 0.14, trail * 1.35, line)
      path(project, from, from - arc / 13, 5, 0, brightness * 0.62, trail * 0.48, line)
      path(project, from, from - arc / 13, 5, 0, brightness, 1.45, '#e3fdff')
    }
    // More populated workspaces leave a finer fan of reflected particles.
    const sparks = Math.ceil(growth * 6) + (run ? 16 : 0)
    for (let j = 0; j < sparks; j++) {
      const f = (j / sparks + time * 0.27) % 1
      const spread = sin(j * 24.1 + phase) * (0.009 + 0.034 * f)
      const p = project(phase - arc * f, spread)
      dot(p.x, p.y, 0.36 + 0.46 * (1 - f), line, (1 - f) * k)
    }
    stamp(c, halo[tint], x, y, size * (run ? 8 : 6), k * 0.81)
    c.globalCompositeOperation = 'source-over'
    stamp(c, glass[tone], x, y, size, k)
    if (pinned) {
      flare(x - size * 0.44, y - size * 0.6, size * 0.38, tint, 0.95)
    } else {
      flare(x, y, size, tint, k * 0.88)
      dot(x, y, 0.4 * size, 'white', k)
    }
    // Each new shell condenses around the workspace, even away from the centre.
    for (let j = 0; j < buds; j++) {
      const angle = time * (j % 2 ? 0.34 : -0.41) + j * 2.4 + ring
      const distance = size * (j % 2 ? 2.3 : 1.58) + 4
      const dx = x + cos(angle) * distance
      const dy = y + sin(angle) * distance * (j % 2 ? 0.79 : 0.96)
      const radius = max(1.2, size * (0.17 + 0.035 * (j % 3)))
      const alpha = k * min(1, buds - j)
      c.globalCompositeOperation = 'lighter'
      stamp(c, halo[tint], dx, dy, radius * 3.6, alpha)
      c.globalCompositeOperation = 'source-over'
      stamp(c, glass[tone + 2], dx, dy, radius, alpha)
      dot(dx - radius * 0.4, dy - radius * 0.52, radius * 0.26, '#f5ffff', alpha)
    }
    if (space.coord || (focus && !pinned) || a.ask || a.look || a.unv) {
      c.strokeStyle = a.ask || a.look || a.unv ? '#ff9266' : '#adfffa'
      c.lineWidth = 1
      c.globalAlpha = 0.86
      c.beginPath()
      if (space.coord) c.setLineDash([2, 3])
      c.lineDashOffset = -time * 6
      c.arc(x, y, size + 6, 0, TAU)
      c.stroke()
      c.setLineDash([])
    }
  }

  // Draw last so the selected workspace stays findable on the far side of the nucleus.
  function tracker({ x, y, hitRadius }) {
    const radius = hitRadius - 6
    c.save()
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    c.beginPath()
    c.arc(x, y, radius, 0, TAU)
    c.lineWidth = 4
    c.strokeStyle = '#031b2ac9'
    c.stroke()
    c.lineWidth = 1.65
    c.strokeStyle = '#c8fff7'
    c.shadowColor = '#39e9cf'
    c.shadowBlur = 7 * dpr
    c.stroke()
    c.strokeStyle = '#5affdf'
    c.lineCap = 'round'
    for (const angle of [0, Math.PI]) {
      c.beginPath()
      c.arc(x, y, radius + 4, angle - 0.52, angle + 0.52)
      c.stroke()
    }
    c.restore()
  }

  function draw(dt) {
    if (!w || !h || !sky) return
    const { spaces, active, hover, pinned, reduced } = latest.current
    if (reduced) dt = 0
    time += dt
    const energy = min(1, Math.sqrt(active) * 0.42)
    spin += dt * (0.15 + energy * 0.31)
    if (pointed === null) {
      driftX += (aimX + 0.084 * sin(time * 0.19) - driftX) * min(1, dt * 5)
      driftY += (aimY + 0.095 * sin(time * 0.24) - driftY) * min(1, dt * 5)
    }
    const turn = rotate(yaw + driftX, pitch + driftY)
    orbits = rings.map((def, i) => plane(def, i, turn))
    const move = transition(dt, reduced)
    electrons = spaces.map((space) => {
      const { node, i, a } = space
      const previous = positions.get(node.key)
      const ring = i % 5
      // Active workspaces take about 12–17 seconds per orbit.
      const speed = (ring % 2 ? -1 : 1) * (0.18 + 0.018 * ring) * (a.run ? 2 : 1)
      const phase =
        (previous?.phase ?? initial[i % 10] + Math.floor(i / 10) * 1.26) +
        (node.key === pointed ? 0 : dt * speed)
      const growth = move(previous?.growth ?? space.growth.size, space.growth.size)
      const buds = move(previous?.buds ?? space.growth.buds, space.growth.buds)
      positions.set(node.key, { phase, growth, buds })
      return { ...orbits[ring].project(phase), ring, speed, space, phase, growth, buds }
    })
    const selected = electrons[pinned]
    const highlight = selected ?? electrons[hover]
    // Hidden workspaces keep their phases but cannot intercept a click.
    const displayed = selected ? [selected] : electrons.sort((a, b) =>
      Number(b.space.background) - Number(a.space.background) || a.z - b.z)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
    c.drawImage(sky, 0, 0)
    c.setTransform(dpr, 0, 0, dpr, cx * dpr, cy * dpr)
    orbitLines(false, highlight)
    for (const e of displayed) if (e.z < 0 && e !== selected) electron(e, highlight)
    core(rotate(spin + yaw + driftX, pitch + 0.35 * sin(spin * 0.84) + driftY), energy)
    if (selected) {
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 0.58
      c.drawImage(sky, -cx, -cy, w, h)
    }
    orbitLines(true, highlight)
    for (const e of displayed) if (e === selected || e.z >= 0) electron(e, highlight)
    if (selected) tracker(selected)
    targets = displayed.filter((e) => e === selected || e.z >= 0 || Math.hypot(e.x, e.y) > r * 0.3)
  }

  function hit(ev) {
    const box = canvas.getBoundingClientRect()
    const x = ev.clientX - box.left - cx,
      y = ev.clientY - box.top - cy
    let key = null, nearest = Infinity
    for (const e of targets) {
      const distance = Math.hypot(e.x - x, e.y - y)
      if (distance <= e.hitRadius && distance <= nearest) {
        key = e.space.node.key
        nearest = distance
      }
    }
    return key
  }
  function pick(key) {
    pointed = key
    const i = key === null ? -1 : latest.current.spaces.findIndex(s => s.node.key === key)
    canvas.style.cursor = i < 0 ? 'grab' : 'pointer'
    if (i !== latest.current.hover) latest.current.setHover(i)
  }
  function down(ev) {
    if (!ev.isPrimary || ev.button !== 0) return
    pick(hit(ev))
    drag = { x: ev.clientX, y: ev.clientY, yaw, pitch, hit: pointed, moved: false }
    canvas.setPointerCapture(ev.pointerId)
    canvas.style.cursor = 'grabbing'
  }
  function move(ev) {
    if (!ev.isPrimary) return
    if (drag) {
      const dx = ev.clientX - drag.x,
        dy = ev.clientY - drag.y
      if (Math.hypot(dx, dy) > 4) drag.moved = true
      if (!drag.moved) return
      yaw = drag.yaw + dx * 0.008
      pitch = drag.pitch + dy * 0.008
      if (pointed !== null) pick(null)
      canvas.style.cursor = 'grabbing'
      if (latest.current.reduced) draw(0)
    } else {
      pick(hit(ev))
      aimX = (ev.offsetX / w - 0.5) * 0.16
      aimY = (ev.offsetY / h - 0.5) * 0.13
    }
  }
  function up(ev) {
    if (!ev.isPrimary || !drag) return
    const node = latest.current.spaces.find(s => s.node.key === drag.hit)?.node
    const click = node && !drag.moved
    handled = !!node || drag.moved
    drag = null
    pick(null)
    if (click) latest.current.go(node)
  }
  function leave() {
    if (drag) return
    aimX = aimY = 0
    pick(null)
  }
  function cancel() {
    drag = null
    leave()
  }
  const events = {
    click(ev) {
      if (handled) ev.stopPropagation()
    },
    pointermove: move,
    pointerdown: down,
    pointerup: up,
    pointercancel: cancel,
    pointerleave: leave,
  }
  for (const [event, fn] of Object.entries(events)) canvas.addEventListener(event, fn)
  const sizes = new ResizeObserver(resize)
  sizes.observe(canvas)
  function animate(now) {
    frame = 0
    if (!visible || latest.current.reduced) return
    if (now - last >= 1000 / 45) {
      draw(last ? min(0.2, (now - last) / 1000) : 0)
      last = now
    }
    frame = requestAnimationFrame(animate)
  }
  function refresh() {
    const { reduced, hover, pinned, spaces } = latest.current
    const keys = new Set(spaces.map(({ node }) => node.key))
    if (pointed !== null && !keys.has(pointed)) pick(null)
    for (const key of positions.keys()) if (!keys.has(key)) positions.delete(key)
    if (reduced) {
      last = 0
      const next = JSON.stringify([
        hover, pinned,
        spaces.map(({ a, coord, node, background }) => [node.key, a.done, a.run, a.ask, a.look, a.unv, coord, background]),
      ])
      if (next !== staticState) draw(0)
      staticState = next
    } else if (visible && !frame) {
      staticState = ''
      frame = requestAnimationFrame(animate)
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) refresh()
    else last = 0
  })
  observer.observe(canvas)
  resize()
  refresh()
  return {
    refresh,
    dispose() {
      visible = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      sizes.disconnect()
      for (const [event, fn] of Object.entries(events)) canvas.removeEventListener(event, fn)
      for (const img of [sky, ...halo, ...glass, canvas]) if (img) img.width = img.height = 0
      positions.clear()
    },
  }
}
