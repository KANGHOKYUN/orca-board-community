import {species} from './patterns'
import {t} from '../../../i18n.ts'
import {level,thresholds} from './swim'

export function roster(map,scope,{order,chatKind,id}){
  const assigned=new Set(scope.children.map(h=>map.get(h.key)))
  // Keep a space's species across filters. Use the whole school before repeating.
  const seen=id==='deep'?new Set(map.values()):assigned
  let count=0
  for(const h of scope.children){
    if(chatKind!=null&&!h.runs){map.set(h.key,chatKind);continue}
    if(!map.has(h.key)||map.get(h.key)===chatKind){
      const kind=order.find(k=>!seen.has(k))??order.find(k=>!assigned.has(k))??order[count%order.length]
      map.set(h.key,kind)
      seen.add(kind)
      assigned.add(kind)
    }
    count++
  }
  return map
}

import {Badges,hoverProps,Progress} from '../../ui'
import {usageText} from '../../format'

export function ReefDirectory({selection}){
  const {reef,scope,clock,go,hover}=selection
  return <div className="card" id="cds">
    <div className="card-header"><div className="card-title">{t(`워크스페이스 ${scope.children.length}개`, `Workspaces ${scope.children.length}`)}</div></div>
    <div className="card-content reef-directory">
      {scope.children.map((h,i)=>{
        const a=clock.agg(h.leaves)
        const usage=usageText(h)
        return <button key={h.key} type="button" {...hoverProps(i,selection)} onClick={()=>go(h)} data-highlight={i===hover}>
          <NamePlate reef={reef} h={h} i={i} a={a}/>
          <span className="reef-dir-state"><Badges h={h} a={a} clock={clock}/></span>
          <span className="reef-dir-progress"><Progress done={a.done} n={a.n}/> {a.done} / {a.n}</span>
          <span className="reef-dir-usage" title={usage.meta}>{usage.tok} · {t('남은 터미널', 'Open terminals')} {usage.term}</span>
        </button>
      })}
    </div>
  </div>
}

function NamePlate({reef,h,i,a}){
  const fish=species[reef.get(h.key)]
  const started=a.run+a.done
  const stage=started?t(`${level(started)}단계`, `Stage ${level(started)}`):t('시작 전', 'Not started')
  const label=fish.name+' · '+stage+t(` · 시작 ${started}개`, ` · Started ${started}`)
  return <>
    <span className="reef-token" style={{'--tint':fish.base}} title={label}>
      {i+1}<span className="reef-level" aria-hidden="true">{thresholds.map(v=><i key={v} data-lit={started>=v}/>)}</span>
    </span>
    <span className="truncate name" title={h.name+' · '+label}>{h.name}</span>
  </>
}
