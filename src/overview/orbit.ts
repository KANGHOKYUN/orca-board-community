import { t } from '../i18n'
import { BAD, collapse, type Branch, type Counts, type Moment, stateOf, isBad } from './model'
import { rgba, clip, hubSub } from './format'

const FONT = 'system-ui,"Segoe UI","Malgun Gothic",sans-serif'
type Point = { x: number; y: number; z: number }
type Hub = Point & { n: Branch; i: number; r: number; a: number }
type Satellite = {
  hub: Hub
  n: Branch
  j: number
  m: number
  rr: number
  ph: number
  tilt: number
  spin: number
  merged: Branch[]
  leaves: Branch[]
  wx: number
  wy: number
  wz: number
}
type Scene = {
  hubs: Hub[]
  sats: Satellite[]
  dots: { sat: Satellite; leaf: Branch; ox: number; oy: number; oz: number }[]
  stars: (Point & { a: number; r: number })[]
}
type Projected = { x: number; y: number; d: number; f: number; h: Hub; st: Counts }

function buildScene(hubs: Branch[]) {
  let k = hubs.length,
    s: Scene = { hubs: [], sats: [], dots: [], stars: [] }
  let big = k > 12
  hubs.forEach(function (h, i) {
    let a = (i / k) * Math.PI * 2 - Math.PI / 2 + (k % 2 ? 0 : Math.PI / k)
    let R = big ? (i % 2 ? 1.18 : 0.8) : 1
    let H = {
      n: h,
      i: i,
      x: Math.cos(a) * R,
      y: (i % 2 ? 0.07 : -0.07) * (big ? 0.5 : 1),
      z: Math.sin(a) * R,
      r: k <= 8 ? 15 : k <= 14 ? 11 : 7.5,
      a: a,
    }
    s.hubs.push(H)
    if (h.kind === 'worker') return
    let eff = collapse(h).children,
      m = Math.min(eff.length, 16),
      rr = k <= 4 ? 0.42 : k <= 8 ? 0.33 : 0.2
    for (let j = 0; j < m; j++) {
      const S: Satellite = {
        wx: 0,
        wy: 0,
        wz: 0,
        leaves: [],
        hub: H,
        n: eff[j],
        j: j,
        m: m,
        rr: rr,
        ph: (j / m) * Math.PI * 2,
        tilt: 0.9 + (i % 3) * 0.25,
        spin: (i % 2 ? 1 : -1) * (0.1 + (i % 4) * 0.02),
        merged: j === m - 1 ? eff.slice(m - 1) : [eff[j]],
      }
      S.leaves = []
      S.merged.forEach(function (c) {
        S.leaves = S.leaves.concat(c.leaves)
      })
      s.sats.push(S)
      if (eff[j].kind === 'worker') continue
      let cnt = Math.min(S.leaves.length, 26)
      for (let d = 0; d < cnt; d++) {
        let yy = 1 - ((d + 0.5) / cnt) * 2,
          rad = Math.sqrt(1 - yy * yy),
          th = d * 2.399963
        s.dots.push({ sat: S, leaf: S.leaves[d], ox: Math.cos(th) * rad, oy: yy, oz: Math.sin(th) * rad })
      }
    }
  })
  let seed = 7
  function rnd() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let q = 0; q < 150; q++) {
    let yy2 = rnd() * 2 - 1,
      r2 = Math.sqrt(1 - yy2 * yy2),
      t2 = rnd() * 6.283
    s.stars.push({
      x: Math.cos(t2) * r2 * 3.4,
      y: yy2 * 3.4,
      z: Math.sin(t2) * r2 * 3.4,
      a: 0.15 + rnd() * 0.45,
      r: 0.5 + rnd() * 1.1,
    })
  }
  return s
}

// Keep the original orbit projection and drawing passes separate from React's DOM.
export function createOrbit(cv: HTMLCanvasElement, scope: Branch, clock: Moment, reduced: boolean) {
  const ctx = cv.getContext('2d')!
  let Wd = 0,
    Hd = 0,
    dpr = 1,
    hover = -1
  let hubs = scope.children,
    scene = buildScene(hubs)
  const enterAt = performance.now()
  let ripples: { i: number; t0: number }[] = []
  let CEN = { x: 0, y: 0 }
  let labelOn: number[] = [],
    labelA: number[] = [],
    labelOff: number[][] = [],
    rank: number[] = []
  function updateLabels() {
    if (labelA.length !== hubs.length) {
      labelOn = hubs.map(() => 0)
      labelA = hubs.map(() => 0)
      labelOff = []
    }
    const recent = hubs.map((_, i) => i).sort((a, b) => hubs[b].e - hubs[a].e)
    recent.forEach((i, pos) => {
      rank[i] = 1 - (pos + 1) / (hubs.length + 1)
    })
  }
  updateLabels()
  function update(next: Branch, m: Moment, highlight: number, playing: boolean) {
    if ((next !== scope && m.live && clock.live) || (playing && clock.t < m.t)) {
      const active = new Set(scope.leaves.filter((l) => stateOf(l, clock.t) === 1).map((l) => l.key))
      next.children.forEach((h, i) => {
        if (h.leaves.some((l) => active.has(l.key) && stateOf(l, m.t) === 2))
          ripples.push({ i, t0: performance.now() })
      })
    }
    if (next !== scope) {
      scope = next
      hubs = scope.children
      scene = buildScene(hubs)
      updateLabels()
    }
    clock = m
    hover = highlight
  }
  let yaw = 0,
    yawUser = 0,
    lastHP: Projected[] = []
  function resize() {
    let w = cv.clientWidth
    if (!w) return
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    Wd = w
    Hd = Math.round(Math.max(320, Math.min(500, w * 0.56)))
    cv.style.height = Hd + 'px'
    cv.width = Math.round(Wd * dpr)
    cv.height = Math.round(Hd * dpr)
    draw(performance.now())
  }
  let ELEV = 0.56,
    SE = Math.sin(ELEV),
    CE = Math.cos(ELEV)
  /* camera sits above the ring plane; d > 0 means farther away than the centre */
  function proj(x: number, y: number, z: number) {
    let cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      x1 = x * cy - z * sy,
      z1 = x * sy + z * cy
    let d = -(y * SE + z1 * CE),
      f = 4.2 / (4.2 + d),
      S = Math.max(40, Math.min((Wd / 2 - 118) / 1.36, Hd * 0.5))
    return { x: Wd / 2 + x1 * S * f, y: Hd * 0.47 + (z1 * SE - y * CE) * S * f, f: f, d: d }
  }
  function glow(x: number, y: number, r: number, color: string, a: number) {
    let g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rgba(color, a))
    g.addColorStop(0.35, rgba(color, a * 0.35))
    g.addColorStop(1, rgba(color, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 6.2832)
    ctx.fill()
  }
  function labelGeom(p: Projected, flip = false) {
    let r = p.h.r * p.f,
      dx = (p.x - CEN.x) * (flip ? -1 : 1),
      dy = p.y - CEN.y,
      L = Math.hypot(dx, dy) || 1,
      right = dx >= 0
    let ax = p.x + (dx / L) * (r + 9),
      ay = p.y + (dy / L) * (r + 9) * 0.6
    return { r: r, dx: dx, dy: dy, L: L, right: right, ax: ax, ay: ay, tx: ax + (right ? 12 : -12) }
  }
  function textWidth(name: string, sub: string) {
    ctx.font = '700 12px ' + FONT
    let w = ctx.measureText(name).width
    if (sub) {
      ctx.font = '700 10.5px ' + FONT
      w = Math.max(w, ctx.measureText(sub).width)
    }
    return w
  }
  function sideGeom(p: Projected, name: string, sub: string) {
    let g = labelGeom(p),
      w = textWidth(name, sub)
    function inside(x: ReturnType<typeof labelGeom>) {
      return x.right ? x.tx + w <= Wd - 4 : x.tx - w >= 4
    }
    if (!inside(g)) {
      let f = labelGeom(p, true)
      if (inside(f)) return f
    }
    return g
  }
  function drawLabel(p: Projected, g: ReturnType<typeof labelGeom>, name: string, sub: string, alpha: number) {
    let col = p.h.n.color,
      on = p.st.run > 0
    ctx.globalAlpha = alpha
    ctx.strokeStyle = rgba(col, 0.8)
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(p.x + (g.dx / g.L) * (g.r + 6), p.y + (g.dy / g.L) * (g.r + 6))
    ctx.lineTo(g.ax, g.ay)
    ctx.lineTo(g.tx - (g.right ? 3 : -3), g.ay)
    ctx.stroke()
    ctx.textAlign = g.right ? 'left' : 'right'
    ctx.textBaseline = 'alphabetic'
    ctx.shadowColor = '#05070f'
    ctx.shadowBlur = 7
    ctx.fillStyle = '#f3f7ff'
    ctx.font = '700 12px ' + FONT
    ctx.fillText(name, g.tx, g.ay - 1)
    if (sub) {
      ctx.fillStyle = on ? '#ffffff' : 'rgba(165,182,220,.95)'
      ctx.font = (on ? '700 ' : '500 ') + '10.5px ' + FONT
      ctx.fillText(sub, g.tx, g.ay + 12)
    }
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }
  /* With many hubs the names are placed in order of importance and one that would overlap is left out. A name
     that is showing keeps its place, names fade instead of popping, and the name of a hub that runs or asks for
     a look may move up or down a little, or to the other side of its hub, to find room. */
  function placeLabels(HP: Projected[], ease: number) {
    let boxes = [{ x0: CEN.x - 62, y0: CEN.y - 44, x1: CEN.x + 62, y1: CEN.y + 66, own: -1 }]
    HP.forEach(function (p) {
      let r = p.h.r * p.f + 7
      boxes.push({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r, own: p.h.i })
    })
    let cand = HP.map(function (p) {
      let i = p.h.i,
        on = p.st.run > 0,
        hv = hover === i,
        co = clock.coordHub(p.h.n),
        look = p.st.look > 0 || p.st.unv > 0,
        ask = p.st.ask > 0
      return {
        p: p,
        hv: hv,
        two: hv || on || co || look || ask,
        pr:
          (hv ? 1000 : 0) +
          (ask ? 200 : 0) +
          (on ? 100 : 0) +
          (look ? 50 : 0) +
          (co ? 40 : 0) +
          (labelOn[i] ? 10 : 0) +
          rank[i],
      }
    }).sort(function (a, b) {
      return b.pr - a.pr
    })
    cand.forEach(function (c) {
      let p = c.p,
        i = p.h.i,
        g = null,
        name = clip(p.h.n.name, 22),
        sub = c.two ? hubSub(p.h.n, p.st, clock) : ''
      let w = textWidth(name, sub),
        box: (typeof boxes)[number],
        fits = false,
        was = labelOff[i] || [0, 0],
        tries = [was]
      if (c.pr >= 40)
        [0, 1].forEach(function (f) {
          ;[0, -18, 18, -34, 34].forEach(function (o) {
            tries.push([f, o])
          })
        })
      for (let q = 0; q < tries.length && !fits; q++) {
        g = labelGeom(p, tries[q][0] === 1)
        g.ay += tries[q][1]
        let x0 = g.right ? g.tx : g.tx - w
        box = { x0: x0 - 5, y0: g.ay - 14, x1: x0 + w + 5, y1: g.ay + (sub ? 17 : 4), own: i }
        fits =
          box.x0 >= 0 &&
          box.x1 <= Wd &&
          box.y0 >= 0 &&
          box.y1 <= Hd &&
          !boxes.some(function (b) {
            return b.own !== i && box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0
          })
        if (fits) labelOff[i] = tries[q]
      }
      if (!fits) g = labelGeom(p, false)
      labelOn[i] = fits || c.hv ? 1 : 0
      if (labelOn[i]) boxes.push(box!)
      labelA[i] += (labelOn[i] - labelA[i]) * (reduced ? 1 : 0.16)
      if (labelA[i] > 0.03) drawLabel(p, g!, name, sub, labelA[i] * ease)
    })
  }

  function draw(now: number) {
    if (!Wd) return
    let time = now / 1000
    yaw = yawUser + (reduced ? 0 : Math.sin(time * 0.22) * 0.32 + time * 0.012)
    let ease = Math.max(0, Math.min(1, (now - enterAt) / 520))
    ease = 1 - Math.pow(1 - ease, 3)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, Wd, Hd)

    /* stars */
    scene.stars.forEach(function (s) {
      let p = proj(s.x, s.y, s.z)
      if (p.d < 0.3) return
      ctx.fillStyle = 'rgba(190,210,255,' + s.a * (0.6 + 0.4 * Math.sin(time * 1.3 + s.x * 9)) + ')'
      ctx.fillRect(p.x, p.y, s.r, s.r)
    })

    let C = proj(0, 0, 0)
    CEN = C
    /* orbit rings */
    ctx.lineWidth = 1
    ctx.setLineDash([2, 6])
    ;[1, hubs.length > 12 ? 1.18 : 0.62].forEach(function (R, ri) {
      ctx.strokeStyle = 'rgba(140,175,255,' + (ri ? 0.1 : 0.2) + ')'
      ctx.beginPath()
      for (let q = 0; q <= 72; q++) {
        let a = (q / 72) * 6.2832,
          p = proj(Math.cos(a) * R * ease, 0, Math.sin(a) * R * ease)
        q ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)
      }
      ctx.stroke()
    })
    ctx.setLineDash([])

    /* positions */
    let HP = scene.hubs.map(function (h) {
      let p = proj(h.x * ease, h.y * ease, h.z * ease)
      return { ...p, h, st: clock.agg(h.n.leaves) }
    })
    let SP = scene.sats.map(function (s) {
      let a = s.ph + time * s.spin,
        ct = Math.cos(s.tilt),
        stt = Math.sin(s.tilt),
        ha = s.hub.a
      let lx = Math.cos(a) * s.rr,
        ly = Math.sin(a) * s.rr * stt,
        lz = Math.sin(a) * s.rr * ct
      let wx = s.hub.x + lx * Math.cos(ha + 1.57) - lz * Math.sin(ha + 1.57),
        wz = s.hub.z + lx * Math.sin(ha + 1.57) + lz * Math.cos(ha + 1.57),
        wy = s.hub.y + ly
      s.wx = wx * ease
      s.wy = wy * ease
      s.wz = wz * ease
      let p = proj(s.wx, s.wy, s.wz)
      return { ...p, s, st: clock.agg(s.leaves) }
    })
    let spBySat = new Map<Satellite, (typeof SP)[number]>()
    SP.forEach(function (p) {
      spBySat.set(p.s, p)
    })
    let DP = scene.dots.map(function (d) {
      let rr = 0.085,
        p = proj(d.sat.wx + d.ox * rr, d.sat.wy + d.oy * rr, d.sat.wz + d.oz * rr)
      const s = stateOf(d.leaf, clock.t)
      return { ...p, dd: d, s, bad: s === 2 && isBad(d.leaf) }
    })

    /* edges (additive) */
    ctx.globalCompositeOperation = 'lighter'
    HP.forEach(function (p) {
      let col = p.h.n.color,
        on = p.st.run > 0,
        a = on ? 0.75 : p.st.done ? 0.3 : 0.1
      let g = ctx.createLinearGradient(C.x, C.y, p.x, p.y)
      g.addColorStop(0, 'rgba(200,220,255,' + a * 0.9 + ')')
      g.addColorStop(1, rgba(col, a))
      ctx.strokeStyle = g
      ctx.lineWidth = on ? 1.8 : 1
      ctx.beginPath()
      ctx.moveTo(C.x, C.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    })
    SP.forEach(function (p) {
      let hp = HP[p.s.hub.i],
        col = p.s.hub.n.color,
        a = p.st.run ? 0.7 : p.st.done ? 0.28 : 0.09
      ctx.strokeStyle = rgba(col, a)
      ctx.lineWidth = p.st.run ? 1.4 : 0.8
      ctx.beginPath()
      ctx.moveTo(hp.x, hp.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    })
    DP.forEach(function (p) {
      let sp = spBySat.get(p.dd.sat)!,
        col = p.dd.sat.hub.n.color
      ctx.strokeStyle = rgba(col, p.s === 1 ? 0.5 : p.s === 2 ? 0.16 : 0.05)
      ctx.lineWidth = 0.6
      ctx.beginPath()
      ctx.moveTo(sp.x, sp.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    })

    /* packets along live paths */
    function packet(pts: { x: number; y: number }[], col: string, phase: number) {
      let segN = pts.length - 1,
        v = ((time * 0.55 + phase) % 1) * segN,
        si = Math.min(segN - 1, Math.floor(v)),
        fr = v - si
      for (let tr = 0; tr < 5; tr++) {
        let f2 = fr - tr * 0.035,
          s2 = si
        if (f2 < 0) {
          if (!s2) break
          s2--
          f2 += 1
        }
        let x = pts[s2].x + (pts[s2 + 1].x - pts[s2].x) * f2,
          y = pts[s2].y + (pts[s2 + 1].y - pts[s2].y) * f2
        glow(x, y, 7 - tr, tr ? col : '#ffffff', 0.9 - tr * 0.17)
      }
    }
    let budget = 90
    SP.forEach(function (p, idx) {
      if (!p.st.run || budget <= 0) return
      let hp = HP[p.s.hub.i],
        n = Math.min(3, p.st.run)
      for (let q = 0; q < n && budget > 0; q++, budget--)
        packet([C, hp, p], p.s.hub.n.color, idx * 0.37 + q / n)
    })
    HP.forEach(function (p, idx) {
      if (p.h.n.kind === 'worker' && p.st.run && budget-- > 0) {
        packet([C, p], p.h.n.color, idx * 0.29)
        packet([C, p], p.h.n.color, idx * 0.29 + 0.5)
      }
    })

    /* glows */
    DP.forEach(function (p) {
      if (p.s)
        glow(p.x, p.y, (p.s === 1 ? 9 : 5) * p.f, p.bad ? BAD : p.dd.sat.hub.n.color, p.s === 1 ? 0.8 : 0.35)
    })
    SP.forEach(function (p) {
      let col = p.s.hub.n.color
      if (p.st.run) glow(p.x, p.y, 20 * p.f, col, 0.7 + 0.2 * Math.sin(time * 5 + p.s.j))
      else if (p.st.done) glow(p.x, p.y, 11 * p.f, col, 0.32)
    })
    HP.forEach(function (p, i) {
      let col = p.h.n.color,
        on = p.st.run > 0,
        hv = hover === i
      glow(
        p.x,
        p.y,
        p.h.r * p.f * (on ? 4.4 + 0.5 * Math.sin(time * 4 + i) : hv ? 4 : 2.8),
        col,
        on ? 0.75 : p.st.done ? 0.38 : 0.12,
      )
    })
    glow(C.x, C.y, 78 * C.f, '#6f9dff', 0.5 + 0.1 * Math.sin(time * 2))
    glow(C.x, C.y, 34 * C.f, '#ffffff', 0.55)
    /* completion ripples */
    ripples = ripples.filter(function (r) {
      return now - r.t0 < 900
    })
    ripples.forEach(function (r) {
      let p = HP[r.i]
      if (!p) return
      let k = (now - r.t0) / 900
      ctx.strokeStyle = rgba(p.h.n.color, (1 - k) * 0.9)
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.h.r * p.f * (1.2 + k * 3.2), 0, 6.2832)
      ctx.stroke()
    })
    ctx.globalCompositeOperation = 'source-over'

    /* dots + satellites */
    DP.forEach(function (p) {
      ctx.fillStyle = p.bad
        ? BAD
        : p.s
          ? rgba(p.dd.sat.hub.n.color, p.s === 1 ? 1 : 0.75)
          : 'rgba(120,140,190,.35)'
      ctx.beginPath()
      ctx.arc(p.x, p.y, (p.s === 1 ? 2.1 : 1.5) * p.f, 0, 6.2832)
      ctx.fill()
    })
    SP.forEach(function (p) {
      let col = p.s.hub.n.color,
        r = (p.s.n.kind === 'worker' ? 3.4 : 5) * p.f,
        bad = !p.st.run && p.st.fail + p.st.stop > 0
      ctx.beginPath()
      ctx.arc(p.x, p.y, r, 0, 6.2832)
      /* a branch that is not running and holds a failed or stopped worker gets a red rim; a worker itself turns red */
      if (p.st.run || p.st.done) {
        ctx.fillStyle = p.st.run ? '#fff' : bad && p.s.n.kind === 'worker' ? BAD : col
        ctx.fill()
        if (p.st.run || bad) {
          ctx.strokeStyle = bad ? BAD : col
          ctx.lineWidth = 1.5
          ctx.stroke()
        }
      } else {
        ctx.strokeStyle = 'rgba(140,160,210,.45)'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    })

    /* center */
    let all = clock.agg(scope.leaves),
      cr = 24 * C.f
    ctx.fillStyle = '#171717'
    ctx.beginPath()
    ctx.arc(C.x, C.y, cr, 0, 6.2832)
    ctx.fill()
    ctx.strokeStyle = 'rgba(200,220,255,.9)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.strokeStyle = 'rgba(160,190,255,.22)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(C.x, C.y, cr + 7, 0, 6.2832)
    ctx.stroke()
    ctx.strokeStyle = '#cfe0ff'
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(C.x, C.y, cr + 7, -1.5708, -1.5708 + (6.2832 * all.done) / all.n)
    ctx.stroke()
    ctx.lineCap = 'butt'
    ctx.setLineDash([3, 7])
    ctx.strokeStyle = 'rgba(160,190,255,.4)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(C.x, C.y, cr + 15, time * 0.4, time * 0.4 + 6.2832)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff'
    ctx.font = '800 ' + Math.round(13 * C.f) + 'px system-ui,"Segoe UI",sans-serif'
    ctx.fillText(Math.round((all.done / all.n) * 100) + '%', C.x, C.y + 0.5)
    ctx.font = '700 10px system-ui,"Segoe UI",sans-serif'
    ctx.fillStyle = 'rgba(200,215,255,.85)'
    ctx.shadowColor = '#05070f'
    ctx.shadowBlur = 6
    ctx.fillText(
      clip(scope.kind === 'root' ? (clock.view === 'gone' ? t('보관', 'Archived') : t('현재', 'Current')) : scope.name, 26),
      C.x,
      C.y + cr + 30,
    )
    ctx.shadowBlur = 0

    /* hubs (far to near) */
    let many = hubs.length > 8
    HP.slice()
      .sort(function (a, b) {
        return b.d - a.d
      })
      .forEach(function (p) {
        let h = p.h,
          col = h.n.color,
          r = h.r * p.f,
          on = p.st.run > 0,
          started = p.st.run + p.st.done > 0,
          hv = hover === h.i
        let near = Math.max(0.45, Math.min(1, 1 - p.d * 0.35)),
          bad = p.st.fail + p.st.stop,
          top = -1.5708
        ctx.globalAlpha = started ? 1 : 0.55
        ctx.fillStyle = on ? col : '#171717'
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, 6.2832)
        ctx.fill()
        ctx.strokeStyle = started ? col : rgba(col, 0.6)
        ctx.lineWidth = hv ? 2.6 : 1.8
        ctx.stroke()
        /* done gauge; the failed and stopped share of it is red */
        ctx.strokeStyle = rgba(col, 0.22)
        ctx.lineWidth = 2.4
        ctx.beginPath()
        ctx.arc(p.x, p.y, r + 4.5, 0, 6.2832)
        ctx.stroke()
        if (p.st.done) {
          ctx.lineCap = 'round'
          if (p.st.done > bad) {
            ctx.strokeStyle = col
            ctx.beginPath()
            ctx.arc(p.x, p.y, r + 4.5, top, top + (6.2832 * (p.st.done - bad)) / p.st.n)
            ctx.stroke()
          }
          if (bad) {
            ctx.strokeStyle = BAD
            ctx.beginPath()
            ctx.arc(
              p.x,
              p.y,
              r + 4.5,
              top + (6.2832 * (p.st.done - bad)) / p.st.n,
              top + (6.2832 * p.st.done) / p.st.n,
            )
            ctx.stroke()
          }
          ctx.lineCap = 'butt'
        }
        /* turning dashed ring: the chat that coordinates this branch is working */
        if (clock.coordHub(h.n)) {
          ctx.setLineDash([3, 4])
          ctx.strokeStyle = 'rgba(255,255,255,.9)'
          ctx.lineWidth = 1.3
          ctx.beginPath()
          ctx.arc(p.x, p.y, r + 9.5, time * 1.3, time * 1.3 + 6.2832)
          ctx.stroke()
          ctx.setLineDash([])
        }
        ctx.fillStyle = '#fff'
        ctx.font = '800 ' + Math.max(8, Math.round(r * 0.95)) + 'px ' + FONT
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(h.i + 1), p.x, p.y + 0.5)
        /* "!": a failure nobody has looked at yet, or a running worker that cannot be verified */
        if (p.st.look || p.st.unv) {
          let bo = Math.max(r * 0.78, (r + 5) * 0.72),
            bx = p.x + bo,
            by = p.y - bo
          ctx.fillStyle = BAD
          ctx.beginPath()
          ctx.arc(bx, by, 6, 0, 6.2832)
          ctx.fill()
          ctx.strokeStyle = '#171717'
          ctx.lineWidth = 1.5
          ctx.stroke()
          ctx.fillStyle = '#fff'
          ctx.font = '800 9px ' + FONT
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('!', bx, by + 0.5)
        }
        /* "?": a worker here waits for an answer */
        if (p.st.ask) {
          let qo = Math.max(r * 0.78, (r + 5) * 0.72),
            qx = p.x - qo,
            qy = p.y - qo
          ctx.fillStyle = '#fff'
          ctx.beginPath()
          ctx.arc(qx, qy, 6.5, 0, 6.2832)
          ctx.fill()
          ctx.strokeStyle = '#171717'
          ctx.lineWidth = 1.5
          ctx.stroke()
          ctx.fillStyle = '#171717'
          ctx.font = '800 9.5px ' + FONT
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('?', qx, qy + 0.5)
        }
        ctx.globalAlpha = 1
        if (!many) {
          let nm = clip(h.n.name, 20),
            sb = hubSub(p.h.n, p.st, clock)
          drawLabel(p, sideGeom(p, nm, sb), nm, sb, (hv ? 1 : near) * ease)
        }
      })
    if (many) placeLabels(HP, ease)
    lastHP = HP
  }
  function hubAt(ev: { clientX: number; clientY: number }) {
    let b = cv.getBoundingClientRect(),
      x = ev.clientX - b.left,
      y = ev.clientY - b.top,
      best = -1,
      bd = 1e9
    lastHP.forEach(function (p) {
      let d = Math.hypot(p.x - x, p.y - y),
        lim = Math.max(16, p.h.r * p.f + 8)
      if (d < lim && d < bd) {
        bd = d
        best = p.h.i
      }
    })
    return best
  }
  return {
    update,
    draw,
    resize,
    hubAt,
    get angle() {
      return yawUser
    },
    set angle(value: number) {
      yawUser = value
    },
  }
}
