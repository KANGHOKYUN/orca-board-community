import { palette, rng } from '../coral/patterns.js'

const { sin, cos, PI } = Math
const fronds = [
  ['#020f21', '#053034', '#10a18a'],
  ['#041323', '#074246', '#35c99a'],
  ['#040e22', '#092337', '#1a8093'],
  ['#281342', '#b03586', '#ffc594'],
]

// 잎의 한 면에는 달빛을, 잎맥과 가장자리에는 희미한 형광을 얹는다.
function blade(g, random, x, y, angle, length, width, tone) {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  const [shadow, green, tip] = fronds[tone]
  const arc = (random() - .77) * length * .36
  const mid = u => 4 * u * (1 - u) * arc
  const spread = u => width * sin(u * PI) ** .74 * (1.24 - u * .48)
  const broad = width > 15
  for (const side of [-1, 1]) {
    g.fillStyle = side > 0 ? palette(g, 0, 0, length, 0, shadow, shadow, green)
      : palette(g, 0, 0, length, 0, shadow, green, tip)
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(length / 2, 2 * arc, length, 0)
    for (let i = 31; i > 0; i--) {
      const u = i / 32
      g.lineTo(u * length, mid(u) + side * spread(u) * (.93 + .11 * random()))
      if (broad && i > 6 && i < 28 && random() < .12) {
        g.lineTo((u - .095) * length, mid(u - .095) + side * spread(u) * .19)
      }
    }
    g.closePath()
    g.fill()
    if (side < 0) {
      g.strokeStyle = tone === 3 ? '#ffb695bb' : '#4ffadd55'
      g.lineWidth = broad ? 1.25 : .72
      g.stroke()
    }
    if (broad) {
      g.strokeStyle = '#73efdf42'
      g.lineWidth = .74
      g.beginPath()
      for (let i = 1; i < 30; i++) {
        const u = i / 30, base = u * .88
        g.moveTo(length * base, mid(base))
        g.quadraticCurveTo(length * base, mid(u) + .58 * spread(u) * side, u * length, mid(u) + spread(u) * side)
      }
      g.stroke()
    }
  }
  g.strokeStyle = tone === 3 ? '#ffddaeaa' : '#5af6d07f'
  g.lineWidth = width * .038
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(length / 2, 2 * arc, length, 0)
  g.stroke()
  g.restore()
}

function palm(g, random, x, y, angle, length) {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.strokeStyle = '#196158'
  g.lineWidth = 3.2
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(length * .5, -length * .34, length, 0)
  g.stroke()
  for (let i = 2; i < 37; i++) {
    const u = i / 37
    for (const side of [-1, 1]) {
      const tilt = side * (1.42 - .76 * u) + 1.36 * (u - .5)
      const l = length * (.21 + random() * .1) * sin(PI * u) ** .47
      blade(g, random, length * u, -.68 * length * u * (1 - u), tilt, l, l * .082, side < 0 ? 1 : 0)
    }
  }
  g.restore()
}

function bromeliad(g, random, x, y, size) {
  for (let i = 0; i < 23; i++) {
    const angle = random() * 3.1 - 3.2
    const length = size * (.4 + .7 * random())
    blade(g, random, x, y, angle, length, .063 * length, i % 3)
  }
  for (let i = 0; i < 15; i++) {
    const angle = -1.34 + (i % 2 ? 1 : -1) * (.85 - i * .047)
    const length = size * (.31 - i * .011)
    blade(g, random, x + size * .005 * i, y - i * .022 * size, angle, length, .18 * length, 3)
  }
}

export function forestEdge(left) {
  const canvas = document.createElement('canvas')
  canvas.width = 540
  canvas.height = 940
  const g = canvas.getContext('2d')
  const random = rng(left ? 2134 : 785)
  for (let i = 0; i < 16; i++) {
    const x = 80 + random() * (left ? 320 : 246)
    const len = 95 + random() ** 2 * 472
    const bow = (random() - .4) * 86
    g.strokeStyle = i % 4 ? '#031a2b' : '#16615c'
    g.lineWidth = .46 + random() ** 2 * 3.3
    g.beginPath()
    for (let y = 0; y < len; y += 3) {
      const u = y / len
      g.lineTo(x + bow * u + 6 * sin(12 * u + i), y)
    }
    g.stroke()
    if (i % 3 === 0) {
      // 늘어진 덩굴 끝에 맺힌 이슬.
      g.save()
      g.shadowColor = '#39ffcf'
      g.shadowBlur = 9
      g.fillStyle = '#81ffde'
      g.beginPath()
      g.ellipse(x + bow + 6 * sin(12 + i), len, 1.65, 3.2, 0, 0, 2 * PI)
      g.fill()
      g.restore()
    }
    if (i % 3 === 1) {
      let side = 1
      for (let y = 30; y < len; y += 12 + 12 * random()) {
        const u = y / len, size = 9 + (1 - u) * 34 * (.5 + .5 * random())
        const tilt = PI * .5 + side * (.65 + .6 * random())
        blade(g, random, x + bow * u + 6 * sin(12 * u + i), y, tilt, size, size * .33, i % 3)
        side *= -1
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = 286 + random() * 164, drop = 120 + random() * 223
    g.lineWidth = .6 + random() * 2
    g.strokeStyle = i % 2 ? '#093438' : '#041626'
    g.beginPath()
    g.moveTo(81, 67)
    g.bezierCurveTo(134, drop, x - 48, drop * .91, x, 0)
    g.stroke()
  }
  // 고목의 몸통과 위로 뻗은 가지.
  g.fillStyle = palette(g, 0, 0, 165, 0, '#031022', '#031422', '#0f4946')
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(481, 0)
  g.bezierCurveTo(216, 122, 123, 61, 117, 411)
  g.bezierCurveTo(107, 674, 154, 826, 232, 940)
  g.lineTo(0, 940)
  g.fill()
  g.save()
  g.clip()
  for (let i = 0; i < 125; i++) {
    const x = random() * 155
    g.beginPath()
    g.moveTo(x + 174, 0)
    g.bezierCurveTo(x - random() * 31, 209, x + random() * 57, 445, x + 67, 940)
    g.strokeStyle = i % 4 ? '#0c5c6433' : '#020d1d8f'
    g.lineWidth = 1 + random() ** 2 * 8
    g.stroke()
  }
  g.restore()
  for (let i = 0; i < 31; i++) {
    const angle = -1.6 + random() * 2.7
    const length = 77 + random() * 162
    const y = i < 18 ? 844 + random() * 82 : 27 + random() * 68
    blade(g, random, 34 + 163 * random(), y, angle, length, length * .21, i % 3)
  }
  palm(g, random, 97, 136, left ? -.13 : .3, left ? 279 : 354)
  palm(g, random, 67, 881, left ? -.44 : -.73, left ? 401 : 319)
  bromeliad(g, random, left ? 143 : 169, left ? 699 : 735, left ? 167 : 191)
  for (let i = 0; i < 8; i++) {
    blade(g, random, 133, 914, -.34 - random() * 1.23, 168 + random() * 173, 31 + random() * 38, i % 3)
  }
  return canvas
}
