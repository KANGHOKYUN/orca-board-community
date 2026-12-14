import { locale, t as tr } from '../i18n'
import { DAY, type Branch, type Counts, type Moment, type Totals, type Model, sumTokens } from './model'
export function clip(s: string, n: number) {
  s = String(s)
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}
export function dur(s: number) {
  s = Math.max(0, Math.round(s))
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60
  return h ? h + 'h ' + (m < 10 ? '0' : '') + m + 'm' : (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
}
export function p2(n: number) {
  return (n < 10 ? '0' : '') + n
}
export function stamp(t: number) {
  const d = new Date(t * 1000)
  return p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes())
}
export function rgba(hex: string, a: number) {
  const v = parseInt(hex.slice(1), 16)
  return 'rgba(' + (v >> 16) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')'
}
export function ago(sec: number) {
  sec = Math.max(0, sec)
  return sec < 90
    ? tr('방금', 'Just now')
    : sec < 3600
      ? Math.round(sec / 60) + tr('분 전', 'm ago')
      : sec < DAY
        ? Math.round(sec / 3600) + tr('시간 전', 'h ago')
        : Math.round(sec / DAY) + tr('일 전', 'd ago')
}
const compactTokens = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export function fmtTok(n: number) {
  if (locale === 'en') return compactTokens.format(n)
  return n >= 1e8
    ? (n / 1e8).toFixed(1) + '억'
    : n >= 1e6
      ? Math.round(n / 1e4).toLocaleString('ko-KR') + '만'
      : n >= 1e4
        ? (n / 1e4).toFixed(1) + '만'
        : Math.round(n).toLocaleString('ko-KR')
}
export function exact(n: number) {
  return Math.round(n).toLocaleString(locale) + tr(' 토큰', ' tokens')
}
/* the server's cache_hit_pct formula: cache read / (new input + cache read) */
export function hitOf(o: Totals) {
  const d = o.inp + o.cache
  return d ? Math.round((o.cache / d) * 1000) / 10 : null
}
export function hitText(o: Totals) {
  const h = hitOf(o)
  return h == null ? '—' : h + '%'
}
export function leafText(n: Branch, st: Counts, T: number) {
  return st.run
    ? tr('실행 ', 'Running ') + dur(T - n.s)
    : st.done
      ? n.chat
        ? tr('마지막 활동 ', 'Last active ') + stamp(n.e)
        : (n.end === 'done' ? '✓ ' : n.end === 'failed' ? tr('✕ 실패 ', '✕ Failed ') : tr('■ 중단 ', '■ Stopped ')) + dur(n.e - n.s)
      : tr('대기', 'Waiting')
}
export function hubSub(n: Branch, st: Counts, { coordHub, t }: Moment) {
  const on = st.run > 0,
    pre = st.ask ? tr('답 대기 ', 'Awaiting reply ') + st.ask + ' · ' : ''
  if (n.kind === 'worker') return pre + n.role + ' · ' + leafText(n, st, t)
  return (
    pre +
    (coordHub(n) && !on ? tr('지휘 중 · ', 'Coordinating · ') : '') +
    (on ? tr('● 실행 ', '● Running ') + st.run + ' · ' : '') +
    st.done +
    '/' +
    st.n +
    tr(' 완료', ' done') +
    (st.fail ? tr(' · 실패 ', ' · Failed ') + st.fail : '') +
    (st.stop ? tr(' · 중단 ', ' · Stopped ') + st.stop : '')
  )
}
export function tokInfo(n: Branch) {
  const runs: Branch[] = []
  function visit(x: Branch) {
    if (x.kind === 'run') runs.push(x)
    else if (x.kind !== 'worker') x.children.forEach(visit)
  }
  visit(n)
  const workers = runs.length ? [] : n.leaves.filter((l) => !l.chat)
  const grouped = new Map<string, Model>()
  for (const run of runs)
    for (const m of run.models) {
      const key = m.name + '|' + m.role
      const other = grouped.get(key)
      grouped.set(key, other ? { ...m, ...sumTokens([other, m]) } : m)
    }
  const models = [...grouped.values()].sort((a, b) => b.steps - a.steps)
  const parts = (runs.length ? runs : workers).flatMap((x) => (x.tok ? [x.tok] : []))
  return {
    ...sumTokens(parts),
    models,
    has: parts.length,
    runs: runs.length,
    inside: !!workers.length,
    workers: workers.length,
  }
}
export function termInfo(leaves: Branch[]) {
  let fin = 0,
    left = 0
  leaves.forEach(function (l) {
    if (l.chat || l.live) return
    fin++
    if (l.left) left++
  })
  return { fin: fin, left: left }
}
/* the short usage texts of one hub: for its table row and for its card */
export function usageText(h: Branch) {
  const leaf = h.kind === 'worker',
    ti = leaf && h.chat ? null : tokInfo(h),
    te = termInfo(h.leaves)
  const term = !leaf
    ? te.fin
      ? te.left
        ? te.left + tr('개', '')
        : tr('없음', 'None')
      : '—'
    : h.chat
      ? '—'
      : h.live
        ? tr('사용 중', 'In use')
        : h.left
          ? tr('남아 있음', 'Still open')
          : h.term === 'released'
            ? tr('정리됨', 'Closed')
            : tr('기록 없음', 'No data')
  if (!ti || (!ti.runs && !ti.inside)) return { tok: '—', none: true, term: term, meta: '' }
  const bits = []
  if (leaf) bits.push(tr('모델 ', 'Model ') + (h.model || tr('기록 없음', 'No data')))
  bits.push(ti.has ? tr('새 입력 ', 'New input ') + fmtTok(ti.inp) + tr(' · 캐시 적중 ', ' · Cache hit ') + hitText(ti) : tr('토큰 기록 없음', 'No token data'))
  if (leaf) bits.push(tr('터미널 ', 'Terminal ') + term)
  else if (te.left) bits.push(tr('남은 터미널 ', 'Open terminals ') + te.left)
  return {
    tok: ti.has ? fmtTok(ti.inp) + ' · ' + hitText(ti) : tr('기록 없음', 'No data'),
    none: !ti.has,
    term: term,
    meta: bits.join(' · '),
  }
}
