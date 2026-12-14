import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
import {useMemo,useLayoutEffect,useRef,useState} from 'react'
import {ArrowUpRight, ChevronLeft, ChevronRight, MessageCircle, Layers3, Waves, Radio, Pause, Play, ChevronDown, CircleAlert} from 'lucide-react'
import {species,kinds} from './patterns'
import {dive,level} from './swim'
import {CameraTools} from '../habitat/controls'
import {mountHabitat} from '../habitat/scene'
import {followersAt} from '../../workspaces'
import {useMapPage} from '../useMapPage'

function Ocean({items,hover,reduced,props,habitat,controls}){
  const stage=useRef(),bg=useRef(),front=useRef(),soft=useRef(),scene=useRef(),model=useRef({})
  const buttons=useRef(new Map())
  useLayoutEffect(()=>{
    model.current={items,hover,reduced,buttons:buttons.current}
    scene.current?.update()
  })
  useLayoutEffect(()=>{
    const tank=habitat
      ?mountHabitat(stage.current,bg.current,front.current,soft.current,model,habitat)
      :dive(stage.current,bg.current,front.current,soft.current,model)
    controls.current=tank
    scene.current=tank
    return ()=>{tank.destroy();scene.current=null;controls.current=null}
  },[])
  const spot=items.find(n=>n.spot>=0)?.spot
  return <div className="reef-reef" ref={stage} tabIndex={habitat?0:undefined} data-worker-marker={spot} aria-label={habitat?t('드래그로 회전, 휠로 확대, 방향키로 회전, 0으로 초기화', 'Drag or use the arrow keys to rotate. Scroll to zoom. Press 0 to reset.'):undefined}>
    <canvas ref={bg} aria-hidden="true"/><canvas ref={front} aria-hidden="true"/><canvas ref={soft} hidden aria-hidden="true"/>
    {habitat&&<span className="habitat-worker" aria-hidden="true" hidden/>}
    {items.map(n=><button {...props(n)} key={n.h.key} data-space-index={n.i} data-stage={level(n.mass)} className="reef-fauna" onPointerDown={e=>!habitat&&e.currentTarget.setPointerCapture(e.pointerId)}
      ref={el=>{if(el)buttons.current.set(n.h.key,el);else buttons.current.delete(n.h.key)}}>
      <span data-running={!!n.a.run} data-coord={n.coord} data-ask={!!n.a.ask}>{n.i+1}
        {!!(n.a.fail+n.a.stop)&&<i style={{'--bad':(n.a.fail+n.a.stop)*100/n.a.n+'%'}}/>}
      </span>
      {hover===n.i&&<em aria-hidden="true" className="reef-bubble"><strong>{n.h.name}</strong>
        <small>{n.a.ask?mapText.awaiting+' '+n.a.ask:n.a.run?mapText.running+' '+n.a.run:n.coord?mapText.coordinating:n.a.look||n.a.unv?mapText.needsAttention:n.a.done===n.a.n?mapText.completed+' '+n.a.done:t('진행 ', 'Progress ')+n.a.done+'/'+n.a.n} · {species[n.kind].name}</small></em>}
    </button>)}
  </div>
}
function details({a,coord,h,chats}){
  return [h.runs && mapText.runs+' '+h.runs, a.n-chats && mapText.workers+' '+(a.n-chats),chats && mapText.chats+' '+chats,
    a.ask && mapText.awaiting+' '+a.ask, a.run && mapText.running+' '+a.run,coord && mapText.coordinating,
    a.done+'/'+a.n+t(' 완료', ' completed'), a.fail && mapText.failed+' '+a.fail,a.stop && mapText.stopped+' '+a.stop,
    a.look && mapText.unknown+' '+a.look, a.unv && mapText.unverified+' '+a.unv].filter(Boolean).join(' · ')
}

function jump(id){
  const target=document.getElementById(id)
  if(!target)return
  target.tabIndex=-1
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

export default function ReefMap({reef,pending,setReduced,scope,clock,go,hover,setHover,view,reduced,active,truncated,playback,player,data,habitat,headline,pinned,showActivity,activityTarget,inspecting,background}){
  const controls=useRef(null)
  const paused=reduced,stop=setReduced
  const motionLabel=paused?t('움직임 켜기', 'Resume animations'):t('움직임 멈춤', 'Pause animations')
  const [fallback]=useState(()=>new Map())
  const registry=reef||fallback
  const workspaces=useMemo(()=>scope.children.map((h,i)=>{
    if(!registry.has(h.key))registry.set(h.key,kinds[registry.size%kinds.length])
    return {h,i,kind:registry.get(h.key),chats:h.leaves.filter(l=>l.chat).length}
  }),[scope,registry])
  const rows=workspaces.map(row=>{
    const a=clock.agg(row.h.leaves)
    const followers=habitat?followersAt(row.h,clock.t,activityTarget):{workers:0,activeWorkers:0,spot:-1}
    return {...row,a,background:!!background?.has(row.h),selected:row.i===pinned,inspecting,coord:clock.coordHub(row.h),mass:a.run+a.done,...followers}
  })
  const count=rows.length
  const {items,pages,current,setPage}=useMapPage(rows,pinned,hover)
  const chats=rows.reduce((sum,row)=>sum+row.chats,0)
  const workers=scope.leaves.length-chats
  const lead=items.find(n=>n.i===hover)||items.find(n=>n.selected)||
    items.find(n=>n.a.ask)||items.find(n=>n.a.run)||items.find(n=>n.a.look||n.a.unv)||items[0]
  const speciesTitle=n=>species[n.kind].name+t(` · 시작한 작업 ${n.mass}개`, ` · Tasks started ${n.mass}`)
  const props=n=>({
    type:'button',
    style:{'--tint':species[n.kind].base},
    onPointerMove:e=>{if(e.pointerType!=='touch')setHover(n.i)},onPointerLeave:()=>setHover(-1),
    onKeyDown:e=>{if(e.key==='Escape'){e.currentTarget.blur();setHover(-1)}},onFocus:()=>setHover(n.i),onBlur:()=>setHover(-1),onClick:()=>go(n.h),
    'aria-label':(n.i+1)+' '+n.h.name+' · '+details(n)+' · '+speciesTitle(n)+t(' · 열기', ' · Open'),
    'data-hot':hover===n.i,
    'data-background':n.background,
    'aria-pressed':pinned != null ? pinned===n.i : undefined,
  })
  return <div className="card reef" data-habitat={habitat?.id} data-reduced={paused}>
    <div className="reef-top">
      {headline ?? <div>
        <h2 id="map-title"><button type="button" onClick={()=>jump('cds')} className="reef-to-list" title={t('아래 워크스페이스 목록으로 이동', 'Go to the workspace list below')}>{mapText.heading(view)} <em>{count}</em>{reef&&<ChevronDown size={16}/>}</button></h2>
        <div id="map-desc" className="reef-summary">
          <span><Layers3 size={13}/>{mapText.runs} {scope.runs}</span><span>{mapText.workers} {workers}</span>
          {view==='open'&&<span><MessageCircle size={13}/>{mapText.chats} {data.chatsKnown?chats:t('미확인', 'Unknown')}{data.chatsKnown&&!data.chatsOk?t(' (이전)', ' (previous)'):''}</span>}
          {truncated&&<span>{mapText.recentOnly}</span>}
        </div>
      </div>}
      <div className="reef-actions">
        <button type="button" className="reef-freeze" onClick={()=>stop(!paused)} aria-pressed={paused} title={motionLabel} aria-label={motionLabel}>{paused?<Play size={14}/>:<Pause size={14}/>}</button>
      </div>
      {!!pending && <button type="button" className="reef-attn" onClick={()=>(showActivity??jump)('attn')}><CircleAlert size={14}/>{t(`확인 ${pending}건`, `Needs attention · ${pending}`)}</button>}
      <button type="button" onClick={()=>(showActivity??jump)('now')} title={t('실행 목록 열기', 'Show running tasks')} id="map-live" data-n={active} className={'reef-live'+(active?' reef-on':'')}>
        {active?<Radio size={16}/>:<Waves size={16}/>}{player.live?(mapText.activity(active)):t('기록 · 실행 ', 'History · Running ')+active}{reef&&<ChevronDown size={14}/>}
      </button>
    </div>
    <div className="reef-main" >
      {lead&&<div className="reef-ocean" role="group" aria-label={t('번호나 생물을 누르면 작업 구조가 열립니다', 'Select a number or creature to open the task structure.')}>
        <Ocean controls={controls} habitat={habitat} items={items} hover={hover} reduced={paused} props={props}/>
        {habitat&&<CameraTools controls={controls} habitat={habitat}/>}
        <button {...props(lead)} className="reef-detail" title={lead.h.name+' · '+details(lead)+' · '+speciesTitle(lead)}>
          <span><b className="reef-lead-id">{lead.i+1}</b><strong>{lead.h.name}</strong><ArrowUpRight size={15}/><em>{species[lead.kind].name}</em></span>
          <small>{details(lead)}{habitat&&lead.workers>0&&" · "+(species[lead.kind].follower??habitat.follower)+" "+lead.workers+(habitat.unit??t('마리', ''))}</small>
        </button>
      </div>}
        {pages>1&&<div className="reef-pager">
          <button type="button" disabled={!current} aria-label={t('이전 공간 목록', 'Previous workspaces')} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
          {current+1} / {pages}
          <button type="button" disabled={current===pages-1} aria-label={t('다음 공간 목록', 'Next workspaces')} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
        </div>}
    </div>
    {playback}
  </div>
}
