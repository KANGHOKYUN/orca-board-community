import { t } from '../i18n'
import { type Branch, BAD, type Counts, isBad, stateOf } from './model'
import { rgba } from './format'

export const NEUTRAL = '#cfe0ff'
function Arc({
  radius: r,
  from,
  share,
  color,
  width,
}: {
  radius: number
  from: number
  share: number
  color: string
  width: number
}) {
  const c = 2 * Math.PI * r
  return (
    <circle
      r={r}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={(c * share).toFixed(2) + ' ' + c.toFixed(2)}
      strokeDashoffset={(-c * from).toFixed(2)}
      transform="rotate(-90)"
    />
  )
}
function Sign({ ch, x, y }: { ch: string; x: number; y: number }) {
  const ask = ch === '?'
  return (
    <g transform={'translate(' + x + ',' + y + ')'}>
      <circle r={6} fill={ask ? '#fff' : BAD} stroke="#171717" strokeWidth={1.5} />
      <text y={3.2} textAnchor="middle" fontSize={9} fontWeight={800} fill={ask ? '#171717' : '#fff'}>
        {ch}
      </text>
    </g>
  )
}
function Turning({ r }: { r: number }) {
  return (
    <circle
      className="tv-rot"
      r={r}
      fill="none"
      stroke="rgba(255,255,255,.9)"
      strokeWidth={1.3}
      strokeDasharray="3 4"
    />
  )
}
export function Gauge({
  st,
  coord,
  no,
  color = NEUTRAL,
}: {
  st: Counts
  coord: boolean
  no?: number
  color?: string
}) {
  const focus = no === undefined,
    d = focus ? 22 : 12
  const bad = st.fail + st.stop,
    ok = (st.done - bad) / st.n,
    pct = Math.round((st.done / st.n) * 100) + '%'
  const r = focus ? 26 : 14.5,
    w = focus ? 3 : 2.4
  return (
    <svg
      className={focus ? 'orb f' : 'orb h'}
      viewBox={focus ? '-34 -34 68 68' : '-20 -20 40 40'}
      role={focus ? 'img' : undefined}
      aria-label={focus ? pct + t(' 완료', ' complete') : undefined}
      aria-hidden={!focus || undefined}
      style={!focus && st.run ? { filter: 'drop-shadow(0 0 6px ' + rgba(color, 0.85) + ')' } : undefined}
    >
      <g opacity={focus || st.run || st.done ? 1 : 0.55}>
        <circle
          r={focus ? 20 : 10}
          fill={!focus && st.run ? color : '#171717'}
          stroke={focus ? 'rgba(200,220,255,.9)' : st.run || st.done ? color : rgba(color, 0.6)}
          strokeWidth={focus ? 1.5 : 1.8}
        />
        <circle
          r={r}
          fill="none"
          stroke={focus ? 'rgba(160,190,255,.22)' : rgba(color, 0.22)}
          strokeWidth={w}
        />
        {ok > 0 && <Arc radius={r} from={0} share={ok} color={color} width={w} />}
        {bad > 0 && <Arc radius={r} from={ok} share={bad / st.n} color={BAD} width={w} />}
        {coord ? (
          <Turning r={focus ? 32 : 18.5} />
        ) : (
          focus && <circle r={32} fill="none" stroke="rgba(160,190,255,.4)" strokeDasharray="3 7" />
        )}
        <text
          y={focus ? 4.5 : 3.6}
          textAnchor="middle"
          fontSize={focus ? 12.5 : 10}
          fontWeight={800}
          fill="#fff"
        >
          {no ?? pct}
        </text>
      </g>
      {!!(st.look || st.unv) && <Sign x={d} y={-d} ch="!" />}
      {st.ask > 0 && <Sign x={-d} y={-d} ch="?" />}
    </svg>
  )
}

export function Orb({
  color,
  state,
  bad = 0,
  mark,
  coord,
  small,
}: {
  color: string
  state: number
  bad?: number
  mark?: string
  coord?: boolean
  small?: boolean
}) {
  return (
    <svg
      className={small ? 'orb d' : 'orb'}
      viewBox={small ? '-8 -8 16 16' : '-20 -10 40 20'}
      aria-hidden="true"
      style={state === 1 ? { filter: 'drop-shadow(0 0 5px ' + rgba(color, 0.9) + ')' } : undefined}
    >
      {state === 1 ? (
        <>
          <circle className="tv-pulse" r={8} fill={rgba(color, 0.35)} />
          <circle r={5} fill="#fff" stroke={color} strokeWidth={1.5} />
        </>
      ) : state === 2 ? (
        <circle
          r={bad === 2 ? 4.5 : 5}
          fill={bad === 1 ? BAD : color}
          stroke={bad === 2 ? BAD : undefined}
          strokeWidth={1.5}
        />
      ) : (
        <circle r={4.5} fill="none" stroke="rgba(140,160,210,.45)" />
      )}
      {coord && <Turning r={8.5} />}
      {mark && (
        <g transform="scale(.8)">
          <Sign x={-9} y={-9} ch={mark} />
        </g>
      )}
    </svg>
  )
}
export function Dots({ node, color, t }: { node: Branch; color: string; t: number }) {
  const leaves = node.leaves.slice(0, 12)
  return (
    <svg
      className="tv-dots"
      width={leaves.length * 8}
      height={8}
      viewBox={'0 0 ' + leaves.length * 8 + ' 8'}
      aria-hidden="true"
    >
      {leaves.map((l, i) => {
        const st = stateOf(l, t)
        return (
          <circle
            key={l.key}
            cx={i * 8 + 4}
            cy={4}
            r={st === 1 ? 2.8 : 2.2}
            fill={!st ? 'none' : st === 1 ? '#fff' : isBad(l) ? BAD : rgba(color, 0.8)}
            stroke={!st ? 'rgba(140,160,210,.5)' : st === 1 ? color : 'none'}
          />
        )
      })}
    </svg>
  )
}
