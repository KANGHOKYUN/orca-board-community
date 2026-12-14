import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
import { useState } from 'react'
import { MessageCircle, Sparkle, AudioLines } from 'lucide-react'
import { Sky } from './sky'
import { Dial, Figure } from './figures'

const colors=['#ffe1ab','#b1deff','#ecc5ee','#b9f3ea','#a4d7ff','#e1bcff','#ffdaad','#a2f6ec','#ffbfe9','#b7c8ff']

export function describe(space,clock,index){
  const counts=clock.agg(space.leaves)
  const {n,run,ask,look,unv,done,fail,stop}=counts
  const chat=space.leaves.filter(l=>l.chat).length
  const coord=clock.coordHub(space)
  const details=[
    space.runs && mapText.runs+' '+space.runs,
    n>chat && mapText.workers+' '+(n-chat),
    chat && mapText.chats+' '+chat,
    mapText.completed+' '+done+'/'+n,
    n>done+run && t('대기 ', 'Waiting ')+(n-done-run),
    run && mapText.running+' '+run,
    coord && mapText.coordinating,
    ask && mapText.awaiting+' '+ask,
    fail && mapText.failed+' '+fail,
    stop && mapText.stopped+' '+stop,
    look && mapText.unknown+' '+look,
    unv && mapText.unverified+' '+unv
  ].filter(Boolean).join(' · ')
  return {space,index,counts,coord,details}
}

export function StarButton({item,shape,hover,setHover,go,reduced}){
  const {space,index,counts,coord,details}=item
  const {n,run,ask,unv,done,look,fail,stop}=counts
  const minor=shape>=4
  const issue=ask?mapText.awaiting+' '+ask:unv?mapText.unverified+' '+unv:look?mapText.unknown+' '+look:fail?mapText.failed+' '+fail:stop?mapText.stopped+' '+stop:null
  const waiting=done===0&&!run&&!coord&&!issue
  const state=run?mapText.running+' '+run:coord?mapText.coordinating:issue||(waiting?t('대기 ', 'Waiting ')+n:!space.runs?mapText.chats+' '+n:done===n?mapText.completed+' '+done:mapText.completed+' '+done+'/'+n)
  return <button type="button" data-space-index={index}
    aria-label={space.name+' · '+details+t(' 열기', ' · Open')}
    className={'nm4-space nm4-slot'+shape+(run?' nm4-running':waiting?' nm4-waiting':'')+(hover===index?' nm4-over':'')}
    style={{'--color':colors[shape%colors.length],'--delay':(-index*1.17)+'s'}}
    onMouseEnter={()=>setHover(index)} onMouseLeave={()=>setHover(-1)}
    onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setHover(index)}}
    onBlur={()=>setHover(-1)} onClick={()=>go(space)}>
      {shape===0&&<Dial/>}
      <Figure shape={shape} running={run>0} reduced={reduced} level={Math.min(5,Math.floor(Math.log2(n)))}/>
      <span className="nm4-name">
        {issue&&<b>{ask?'?':'!'}</b>}
        <span>{space.name}</span>
      </span>
      {(!minor||run||coord||issue||n>1||space.runs>0)&&
        <span className={'nm4-state'+(run?' nm4-on':coord?' nm4-lead':issue?' nm4-alert':'')}>
          {run?<AudioLines size={13}/>:coord?<i/>:null}
          {state}
          {!minor&&(run||coord||issue)&&<span>{' · '+done+'/'+n}</span>}
        </span>}
  </button>
}

export default function StarMap({scope,clock,go,hover,setHover,view,active,truncated,reduced,playback}){
  const list=scope.children.map((child,i)=>describe(child,clock,i))
  const chats=scope.leaves.filter(l=>l.chat).length
  // Stable even while the timeline is seeking. Favour a live space on first entry.
  const [key]=useState(()=>(list.find(e=>e.counts.run&&e.space.runs)||list.find(e=>e.space.runs)||list[0])?.space.key)
  const main=list.find(e=>e.space.key===key)||list[0]
  const stage=[main,...list.filter(e=>e!==main&&e.space.runs>0).slice(0,3)].filter(Boolean)
  const rest=list.filter(e=>!stage.includes(e))
  const onlyChat=rest.every(e=>!e.space.runs)
  const selected=list[hover]
  const shared={hover,setHover,go,reduced}
  function follow(event){
    if(reduced||event.pointerType!=='mouse')return
    const el=event.currentTarget,rect=el.getBoundingClientRect()
    el.style.setProperty('--dx', ((event.clientX-rect.left)/rect.width-.5)*-12+'px')
    el.style.setProperty('--dy', ((event.clientY-rect.top)/rect.height-.5)*-10+'px')
  }
  return <div className="card nm4">
    <div className={'nm4-night'+(reduced?' nm4-still':'')} onPointerMove={follow}
      onPointerLeave={e=>{e.currentTarget.style.removeProperty('--dx');e.currentTarget.style.removeProperty('--dy')}}>
      <Sky reduced={reduced}/>
      <div className="nm4-head">
        <div className="nm4-title" id="map-title">
          {mapText.heading(view)} <span>{list.length}</span>
        </div>
        <div id="map-live" className={active?'nm4-hot':''} data-n={active}>
          <Sparkle size={14} fill="currentColor"/>{active?mapText.activity(active):t('실행 중인 작업 없음', 'Nothing running')}
        </div>
        <div id="map-desc">
          <span>{mapText.runs} {scope.runs}</span><span>{mapText.workers} {scope.leaves.length-chats}</span><span>{mapText.chats} {chats}</span>
          {truncated&&<span>{mapText.recentOnly}</span>}
        </div>
      </div>
      <div id="cv" className={'nm4-stage nm4-count'+stage.length+(rest.length?'':' nm4-wide')} role="group" aria-label={t('워크스페이스 별자리', 'Workspace constellations')}>
        {stage.map((item,shape)=><StarButton key={item.space.key} {...{item,shape,...shared}}/>)}
      </div>
      {rest.length>0&&<div className="nm4-belt">
        <div className="nm4-divider">
          {onlyChat?<MessageCircle size={13}/>:<Sparkle size={13}/>}
          {onlyChat?t('채팅 전용', 'Chat only'):t('다른 워크스페이스', 'Other workspaces')} {rest.length}
          {rest.some(e=>!e.counts.run&&!e.counts.done&&!e.coord&&!e.counts.ask)&&<span>· ○ {t('대기', 'Waiting')}</span>}
        </div>
        <div className="nm4-minor" style={{'--cols':Math.min(rest.length,6)}}>
          {rest.map((item,i)=><StarButton key={item.space.key} item={item} shape={4+i} {...shared}/>)}
        </div>
      </div>}
      {selected&&<div className="nm4-info">
        <strong>{selected.space.name}</strong>{selected.details}
      </div>}
    </div>
    {playback}
  </div>
}
