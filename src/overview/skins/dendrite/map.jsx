import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
import { useLayoutEffect, useRef } from 'react'
import { useMapPage } from '../useMapPage'
import { Activity, MessageCircle, GitFork, ArrowUpRight } from 'lucide-react'
import { hoverProps } from '../../ui'
import { growth } from '../organic'
import { mountPlate } from './plate.js'

function describe(branch, clock) {
  const a = clock.agg(branch.leaves)
  const chats = branch.leaves.filter(leaf => leaf.chat).length
  const workers = a.n - chats
  const main = a.run ? mapText.running + ' ' + a.run : clock.coordHub(branch) ? mapText.coordinating
    : a.done < a.n ? (a.done ? mapText.waiting : mapText.notStarted)
    : a.fail ? mapText.failed + ' ' + a.fail : a.stop ? mapText.stopped + ' ' + a.stop : mapText.completed
  const info = [
    branch.runs && mapText.runs + ' ' + branch.runs, workers && mapText.workers + ' ' + workers, chats && mapText.chats + ' ' + chats,
    a.run && mapText.running + ' ' + a.run, clock.coordHub(branch) && mapText.coordinating,
    a.ask && mapText.awaiting + ' ' + a.ask, a.unv && mapText.unverified + ' ' + a.unv,
    a.done > a.fail + a.stop && mapText.completed + ' ' + (a.done - a.fail - a.stop),
    a.fail && mapText.failed + ' ' + a.fail, a.stop && mapText.stopped + ' ' + a.stop,
    a.n > a.done + a.run && mapText.notStarted + ' ' + (a.n - a.done - a.run),
  ].filter(Boolean).join(' · ')
  return {branch, a, chats, workers, info, main, growth: growth(a)}
}

function Plate({mount,items, hover, selected, reduced, go, setHover, start}) {
  const plate = useRef(null)
  const drawing = useRef(null)
  const effects = useRef(null)
  const scene = useRef(null)
  useLayoutEffect(() => {
    scene.current = mount(plate.current, drawing.current, effects.current)
    return () => scene.current.destroy()
  }, [])
  useLayoutEffect(() => {
    scene.current.update(items, hover, reduced, start, selected)
  })
  function pick(event) {
    const box = plate.current.getBoundingClientRect()
    return scene.current.pick(event.clientX - box.left, event.clientY - box.top)
  }
  return <div className="nm9-plate" ref={plate} aria-hidden="true"
    onPointerMove={event => {
      if (event.pointerType === 'touch') return
      const i = pick(event)
      plate.current.style.cursor = i < 0 ? '' : 'pointer'
      if (i !== hover) setHover(i)
    }}
    onPointerLeave={() => setHover(-1)}
    onClick={event => {
      const item = items[pick(event)]
      if (item) { event.stopPropagation(); go(item.branch) }
    }}>
    <canvas ref={drawing} /><canvas ref={effects} />
  </div>
}

export default function NerveMap({mount=mountPlate,tree=false,scope, clock, go, hover, setHover, selection, view, reduced, truncated, active, playback, headline}) {
  const items = scope.children.map(h => ({...describe(h, clock), background: !!selection.background?.has(h)}))
  const total = describe(scope, clock)
  const n = items.length
  const pinned = selection.pinned ?? -1
  const {current, pages, start, setPage, items: slice} = useMapPage(items, pinned, hover)
  const selected = pinned >= start && pinned < start + slice.length ? pinned - start : -1
  const local = hover >= start && hover < start + slice.length ? hover - start : -1
  const focus = slice[local] ?? slice[selected]
  return <div className={tree?'card nm9 worldtree':'card nm9'} data-still={!!reduced}>
    <div className="nm9-head">
      {headline ?? <h2>{mapText.heading(view)} <i>{n}</i></h2>}
      <span className="nm9-live" data-running={!!active}>
        <Activity size={18} strokeWidth={1.6} />
        {mapText.activity(active)}
      </span>
    </div>
    <div className="nm9-field" style={{'--map-rows':Math.ceil(slice.length / 2)}}>
      <Plate mount={mount} items={slice} start={start} reduced={reduced} hover={local} selected={selected} setHover={i => setHover(i < 0 ? -1 : i + start)} go={go}/>
      <div className="nm9-index">
        {slice.map(({branch, a, workers, chats, main, info}, i) => {
          const row = Math.floor(i / 2)
          const rows = Math.ceil((slice.length - i % 2) / 2)
          const alert = a.ask ? mapText.awaiting + ' ' + a.ask : a.unv ? mapText.unverified + ' ' + a.unv : ''
          return <button type="button" key={branch.key}
            className={'nm9-item' + (i % 2 ? ' nm9-right' : '')}
            data-space-index={i + start} data-background={slice[i].background} data-lit={!!a.run} data-marked={local === i || selected === i}
            aria-pressed={selection.pinned != null ? selection.pinned===i+start : undefined}
            data-notice={!!(alert || a.look)}
            style={{'--nm9-top': (row + .5) / rows * 100 + '%'}}
            aria-label={branch.name + ', ' + info + t(', 열기', ', Open')}
            {...hoverProps(i + start, selection)}
            onClick={() => go(branch)}>
              <span className="nm9-name">
                <i>{String(i + start + 1).padStart(2,'0')}</i>
                <b>{branch.name}</b>
              </span>
              <span className="nm9-note">
                {workers ? <GitFork size={12}/> : <MessageCircle size={12}/>}
                {workers ? mapText.workers + ' ' + workers : mapText.chats + ' ' + chats}
                <span>{alert && !a.run ? alert : main}</span>
                {!!(alert && a.run || a.look) && <strong>{a.ask ? '?' : '!'}</strong>}
              </span>
          </button>
        })}
      </div>
    </div>
    <div className="nm9-caption">
      {focus ? <><b>{focus.branch.name} <ArrowUpRight size={14}/></b><span>{focus.info}</span></>
        : <><span>{mapText.runs} <b>{scope.runs}</b>　{mapText.workers} <b>{total.workers}</b>　{mapText.chats} <b>{total.chats}</b>
            {truncated && ' · ' + mapText.recentOnly}</span>
          {pages <= 1 && <em>{tree?'Fig. 09B　Arbor Mundi':'Fig. 09　Purkinje'}</em>}</>}
      {pages > 1 && <div className="nm9-pages">
        <button type="button" disabled={!start} onClick={()=>setPage(current - 1)}>{t('이전', 'Previous')}</button>
        {current + 1} / {pages}
        <button type="button" disabled={current + 1 >= pages} onClick={()=>setPage(current + 1)}>{t('다음', 'Next')}</button>
      </div>}
    </div>
    {playback}
  </div>
}
