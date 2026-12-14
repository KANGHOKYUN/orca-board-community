import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
import { useLayoutEffect, useRef } from 'react'
import { Activity, Rotate3d, MessagesSquare, Layers3 } from 'lucide-react'
import { hoverProps } from '../../ui'
import { growth } from '../organic'
import { mount } from './scene'

function summarize(h,clock) {
  const a=clock.agg(h.leaves)
  const chat=h.leaves.filter(l=>l.chat).length
  const size=[h.runs && mapText.runs+' '+h.runs,a.n-chat && mapText.workers+' '+(a.n-chat),chat && mapText.chats+' '+chat].filter(Boolean).join(' · ')
  const status=a.run?mapText.running+' '+a.run:clock.coordHub(h)?mapText.coordinating:a.done===a.n?
    (a.fail+a.stop===a.n?(a.fail?mapText.failed:mapText.stopped):mapText.completed):a.done?mapText.waiting:mapText.notStarted
  const flags=[a.ask && mapText.awaiting+' '+a.ask,a.unv && mapText.unverified+' '+a.unv,
    a.fail && mapText.failed+' '+a.fail,a.stop && mapText.stopped+' '+a.stop,a.look && mapText.unknown+' '+a.look].filter(Boolean)
  return {h,a,size,chat,status,flags,growth:growth(a),full:[h.name,size,status,...flags].join(' · ')}
}

export default function NeuralMap({scope,clock,go,hover,selection,view,active,truncated,reduced,playback,headline}) {
  const frame=useRef(null),engine=useRef(null)
  const spaces=scope.children.map(h=>({...summarize(h,clock),background:!!selection.background?.has(h)}))
  const n=spaces.length,chats=spaces.reduce((sum,s)=>sum+s.chat,0)
  const pinned=selection.pinned ?? -1
  useLayoutEffect(()=>{
    const instance=mount(frame.current,n)
    engine.current=instance
    return ()=>{engine.current=null;instance.dispose()}
  },[n])
  useLayoutEffect(()=>{
    engine.current?.update(spaces.map(({a})=>Number(!!a.run)),hover,reduced,pinned,spaces.map(s=>s.growth.buds))
  })
  const chosen=spaces[hover] ?? spaces[pinned]
  const all=clock.agg(scope.leaves)
  const warnings=[all.ask && mapText.awaiting+' '+all.ask,all.look && mapText.unknown+' '+all.look,all.unv && mapText.unverified+' '+all.unv,all.fail && mapText.failed+' '+all.fail,all.stop && mapText.stopped+' '+all.stop].filter(Boolean)
  function accent({a}) {
    return a.ask||a.look||a.unv?'alert':a.run?'run':a.done?'quiet':'waiting'
  }
  return <div className="card nm8" data-still={reduced}>
    <div className="nm8-head">
      {headline ?? <div className="nm8-title">{mapText.heading(view)} <span>{n}</span></div>}
      <div className="nm8-live" data-on={active>0}><Activity size={16}/>{active?t('실행 중 ', 'Running ')+active:mapText.activity(0)}</div>
      {!headline && <div className="nm8-meta">{mapText.runs} {scope.runs}　{mapText.workers} {scope.leaves.length-chats}　{mapText.chats} {chats}{truncated?'　·　'+mapText.recentOnly:''}</div>}
    </div>
    <div className="nm8-frame" ref={frame} style={{'--rows':Math.ceil(n/2)}}>
      <div className="nm8-globe">
        <canvas key={n} aria-label={t('신경 연결 지도. 드래그로 회전, 두 번 클릭해 초기화', 'Neural map. Drag to rotate or double-click to reset.')}/>
        <svg className="nm8-wires" aria-hidden="true">
          {spaces.map((s,i)=><path className="nm8-wire" key={i} data-background={s.background} data-tone={accent(s)} data-lit={hover===i || pinned===i}/>)}
        </svg>
        {spaces.map((s,i)=><button type="button" tabIndex={-1} className="nm8-core" key={i}
          aria-label={s.full} data-background={s.background} data-tone={accent(s)} data-lit={hover===i || pinned===i} data-run={!!s.a.run}
          aria-pressed={selection.pinned != null ? pinned===i : undefined}
          style={{'--core':4+s.growth.size*1.35+'px'}} {...hoverProps(i,selection)} onClick={()=>go(s.h)}>
          <span/>
          <i aria-hidden="true" className="nm8-satellites">
            {Array.from({length:s.growth.buds},(_,j)=>
              <i key={j} style={{transform:'rotate('+j*137.51+'deg) translateX('+(12+Math.sqrt(j)*3)+'px)'}}/>)}
          </i>
        </button>)}
      </div>
      <div className="nm8-index">
        {spaces.map(({h,a,chat,status,full},i)=>
          <button type="button" key={i} data-space-index={i} data-background={spaces[i].background} className="nm8-label"
            aria-pressed={selection.pinned != null ? selection.pinned===i : undefined}
            data-tone={accent(spaces[i])} data-lit={hover===i || pinned===i} title={full} aria-label={full}
            {...hoverProps(i,selection)} onClick={()=>go(h)}>
            <span className="nm8-name">{h.name}</span>
            <span className="nm8-sub">{h.runs?<Layers3 size={12}/>:<MessagesSquare size={12}/>}
              {h.runs?mapText.runs+' '+h.runs:mapText.chats+' '+chat}
              <span>{a.ask?mapText.awaiting+' '+a.ask:a.look?mapText.unknown+' '+a.look:a.unv?mapText.unverified+' '+a.unv:status}</span>
            </span>
          </button>)}
      </div>
    </div>
    <div className="nm8-info">
      {chosen?<span>{chosen.full}</span>:<>
        <button type="button" onClick={()=>engine.current?.reset()} title={t('처음 각도로 되돌리기', 'Reset rotation')}><Rotate3d size={16}/> {t('드래그로 회전', 'Drag to rotate')}</button>
        <span>{warnings.length?warnings.join('　'):t('이름이나 빛을 눌러 열기', 'Select a name or light to open')}</span>
      </>}
    </div>
    {playback}
  </div>
}
