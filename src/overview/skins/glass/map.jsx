import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
import { useLayoutEffect, useRef } from 'react'
import { Activity, MessageCircle, Rotate3D, Layers3, RadioTower } from 'lucide-react'
import { hoverProps } from '../../ui'
import { growth } from '../organic'
import { createAtom } from './atom'

function describe(node, clock, i) {
  const a = clock.agg(node.leaves)
  const chats = node.leaves.filter((l) => l.chat).length
  const coord = clock.coordHub(node)
  const status = a.run
    ? mapText.running + ' ' + a.run
    : coord
      ? mapText.coordinating
      : a.done === a.n
        ? node.runs
          ? mapText.completed
          : t('대화 종료', 'Chat ended')
        : a.done
          ? mapText.waiting
          : mapText.notStarted
  const warning = a.ask
    ? mapText.awaiting + ' ' + a.ask
    : a.unv
      ? mapText.unverified + ' ' + a.unv
      : a.look
        ? mapText.unknown + ' ' + a.look
        : a.fail
          ? mapText.failed + ' ' + a.fail
          : a.stop
            ? mapText.stopped + ' ' + a.stop
            : ''
  const summary = [
    node.runs && mapText.runs + ' ' + node.runs,
    a.n - chats && mapText.workers + ' ' + (a.n - chats),
    chats && mapText.chats + ' ' + chats,
    a.run && mapText.running + ' ' + a.run,
    coord && mapText.coordinating,
    a.n - a.done - a.run && mapText.notStarted + ' ' + (a.n - a.done - a.run),
    a.done - a.fail - a.stop && (node.runs ? mapText.completed + ' ' : t('대화 종료 ', 'Chats ended ')) + (a.done - a.fail - a.stop),
    a.fail && mapText.failed + ' ' + a.fail,
    a.stop && mapText.stopped + ' ' + a.stop,
    a.ask && mapText.awaiting + ' ' + a.ask,
    a.unv && mapText.unverified + ' ' + a.unv,
    a.look && mapText.unknown + ' ' + a.look,
  ]
    .filter(Boolean)
    .join(' · ')
  return { node, i, a, coord, chats, status, warning, summary, growth: growth(a) }
}

export default function AtomCard({
  scope,
  clock,
  go,
  hover,
  setHover,
  selection,
  headline,
  view,
  active,
  reduced,
  truncated,
  playback,
}) {
  const canvas = useRef(null)
  const scene = useRef(null)
  const spaces = scope.children.map((s, i) => ({
    ...describe(s, clock, i), background: !!selection.background?.has(s),
  }))
  const chats = spaces.reduce((n, s) => n + s.chats, 0)
  const count = spaces.length
  const cut = Math.ceil(count / 2)
  const pinned = selection.pinned ?? -1
  const selected = spaces[hover] ?? spaces[pinned]
  const state = { spaces, active, reduced, hover, pinned, setHover, go }
  const latest = useRef(state)
  useLayoutEffect(() => {
    latest.current = state
    scene.current?.refresh()
  })
  useLayoutEffect(() => {
    const current = createAtom(canvas.current, latest)
    scene.current = current
    return () => {
      current.dispose()
      scene.current = null
    }
  }, [])

  function workspace({ node, i, a, coord, warning, summary, status, background }) {
    const Icon = coord ? RadioTower : node.runs ? Layers3 : MessageCircle
    const marked = a.run || coord
    return (
      <button
        type="button"
        key={node.key}
        data-space-index={i}
        data-background={background}
        aria-pressed={selection.pinned != null ? selection.pinned === i : undefined}
        aria-label={node.name + ' · ' + summary + t(' 열기', ' · Open')}
        className={'nm2-space' + (hover === i || pinned === i ? ' is-over' : '') + (a.run ? ' is-on' : '')}
        {...hoverProps(i, selection)}
        onClick={() => go(node)}
      >
        <span className="nm2-name">{node.name}</span>
        <span className="nm2-detail">
          <Icon size={12} strokeWidth={1.6} aria-hidden="true" />
          {node.runs ? a.n : mapText.chats + ' ' + a.n}
          {marked || !warning ? <em>{status}</em> : null}
          {warning && <b>{marked ? (a.ask ? '?' : '!') : warning}</b>}
        </span>
      </button>
    )
  }

  return (
    <div className="card nm2">
      <div className="nm2-head">
        {headline ?? <div>
          <div className="nm2-title">
            {mapText.heading(view)} <span>{count}</span>
          </div>
          <div className="nm2-stats">
            {scope.runs > 0 && <span>{mapText.runs} {scope.runs}</span>}
            <span>{mapText.workers} {scope.leaves.length - chats}</span>
            <span>{mapText.chats} {chats}</span>
            {truncated && <span>{mapText.recentOnly}</span>}
          </div>
        </div>}
        <div className={'nm2-live' + (active ? ' is-on' : '')}>
          <Activity size={17} aria-hidden="true" />
          {mapText.activity(active)}
        </div>
      </div>
      <div className="nm2-stage">
        <canvas className="nm2-canvas" ref={canvas} aria-hidden="true" />
        <div className="nm2-list" role="group" aria-label={t('워크스페이스 열기', 'Open workspace')}>
          <div className="nm2-rail">{spaces.slice(0, cut).map(workspace)}</div>
          <div className="nm2-rail">{spaces.slice(cut).map(workspace)}</div>
        </div>
        {selected ? (
          <div className="nm2-info">
            <strong>{selected.node.name}</strong>
            <span>{selected.summary}</span>
          </div>
        ) : (
          <div className="nm2-guide">
            <Rotate3D size={14} aria-hidden="true" />
            {t('드래그하여 회전', 'Drag to rotate')}
          </div>
        )}
      </div>
      {playback}
    </div>
  )
}
