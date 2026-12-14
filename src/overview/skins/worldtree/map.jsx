import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
import {useLayoutEffect, useRef, useState} from 'react'
import {BookOpen, Box, ChevronLeft, ChevronRight, Sprout} from 'lucide-react'
import NerveMap from '../dendrite/map'
import {CameraTools} from '../habitat/controls'
import {mountTree} from './tree'
import {mountGrove} from './grove'
import {livingBranch} from './growth'
import {useMapPage} from '../useMapPage'

function Grove({items, reduced, setHover, go, unavailable, controls, pinned}){
  const stage=useRef(),back=useRef(),front=useRef()
  const buttons=useRef(new Map()), model=useRef({})
  useLayoutEffect(()=>{
    model.current={items,pinned,reduced,buttons:buttons.current}
    controls.current?.update()
  })
  useLayoutEffect(()=>{
    const grove=mountGrove(stage.current,back.current,front.current,model,unavailable)
    controls.current=grove
    return ()=>{grove?.destroy();controls.current=null}
  },[])
  return <div className="reef-reef arbor-stage" tabIndex={0} ref={stage}
      aria-label={t('세계수 돌려 보기. 방향키로 회전, 더하기와 빼기로 확대와 축소, 0으로 초기화', 'World Tree. Use the arrow keys to rotate, plus and minus to zoom, and 0 to reset.')}>
    <canvas ref={back} aria-hidden/><canvas ref={front} aria-hidden/>
    {items.map(row=><button type="button" key={row.key}
      ref={el=>{if(el)buttons.current.set(row.key,el);else buttons.current.delete(row.key)}}
      className="arbor-fruit" data-growth={row.growth} data-space-index={row.i} data-growing={row.active>0}
      aria-pressed={pinned != null ? pinned===row.i : undefined}
      data-hot={row.hot} data-alert={!!row.counts.ask} data-background={row.background}
      aria-label={row.h.name+' · '+row.label+t(` · 시작 ${row.started}개 · 열기`, ` · Started ${row.started} · Open`)}
      onPointerEnter={()=>setHover(row.i)} onPointerLeave={()=>setHover(-1)}
      onFocus={()=>setHover(row.i)} onBlur={()=>setHover(-1)} onClick={()=>go(row.h)}>
      {row.i+1}
    </button>)}
  </div>
}

function LivingTree({scope,clock,hover,setHover,go,truncated,reduced,playback,unavailable,view,pinned=-1,inspecting,background}){
  const controls=useRef(null)
  const n=scope.children.length
  const {current,pages,start,setPage,items:spaces}=useMapPage(scope.children,pinned,hover)
  const items=spaces.map((h,j)=>({...livingBranch(h,j+start,clock,hover),inspecting,background:!!background?.has(h)}))
  const focus=items.find(row=>row.hot)??items.find(row=>row.i===pinned)
  return <>
    <div className="reef-main">
      <div className="reef-ocean arbor-space">
        <Grove {...{items,reduced,setHover,go,unavailable,controls,pinned}}/>
        <CameraTools controls={controls} habitat={{name:t('세계수', 'World Tree')}}/>
        <div className="arbor-caption">
          {focus?<><b>{focus.i+1}　{focus.h.name}</b><span>{focus.label} · {t('시작', 'Started')} {focus.started} / {focus.counts.n}</span></>
            :<><b>{mapText.heading(view)} {n}</b>
              <span>{mapText.runs} {scope.runs} · {mapText.workers} {scope.leaves.filter(l=>!l.chat).length} · {mapText.chats} {scope.leaves.filter(l=>l.chat).length}
              {truncated&&' · ' + mapText.recentOnly}</span></>}
        </div>
      </div>
      {pages>1&&<div className="reef-pager">
        <button type="button" disabled={!current} onClick={()=>setPage(current-1)} aria-label={t('이전 가지', 'Previous branches')}><ChevronLeft size={16}/></button>
        {current+1} / {pages}
        <button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)} aria-label={t('다음 가지', 'Next branches')}><ChevronRight size={16}/></button>
      </div>}
    </div>
    {playback}
  </>
}

export default function WorldTree(props) {
  const {scope,clock,active}=props
  const [flat,setFlat]=useState(()=>new URLSearchParams(location.search).get('tree')==='atlas')
  const [fallback,setFallback]=useState(false)
  const atlas=flat||fallback
  const {run,done}=clock.agg(scope.leaves)
  const count=scope.children.filter(h=>h.leaves.some(l=>l.s<=clock.t)).length
  function choose(next){
    const url=new URL(location.href)
    if(next)url.searchParams.set('tree','atlas')
    else url.searchParams.delete('tree')
    history.replaceState(history.state,'',url)
    setFlat(next)
  }
  return <div className={'card tree-book'+(atlas?' tree-atlas':' reef')} data-habitat={atlas?undefined:'grove'}>
    <div className="arbor-bar">
      <div className="arbor-title"><Sprout size={18}/><strong>{t('세계수', 'World Tree')}</strong>
        <span>{t(`가지 ${count} · 시작 ${run+done}개`, `Branches ${count} · Started ${run+done}`)}{active>0&&' · '+mapText.running+' '+active}</span>
      </div>
      <div className="tabs" role="group" aria-label={t('세계수 보기', 'World Tree view')}>
        <button type="button" aria-pressed={!atlas} onClick={()=>choose(false)} disabled={fallback}><Box size={14}/>{t('4D 성장', '4D growth')}</button>
        <button type="button" aria-pressed={atlas} onClick={()=>choose(true)}><BookOpen size={14}/>{t('도감', 'Atlas')}</button>
      </div>
    </div>
    {fallback&&<div className="arbor-fallback" role="status">{t('이 환경에서는 세계수의 성장을 도감으로 표시해요.', 'This device shows World Tree growth in the atlas.')}</div>}
    {!atlas && props.headline}
    {atlas?<NerveMap {...props} mount={mountTree} tree/>:<LivingTree {...props} unavailable={()=>setFallback(true)}/>}
  </div>
}
