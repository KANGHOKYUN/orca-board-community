import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Atom, Brain, Pause, Play, RefreshCw, Sparkles, Waves, Trees, Leaf, Waypoints } from 'lucide-react'
import { useOverview } from '../../src/overview/useOverview'
import { Branch, keysOf, nodeAt, moment, pathOf } from '../../src/overview/model'
import { timeline } from '../../src/overview/timeline'
import { Playback, usePlayback } from '../../src/overview/Playback'
import { Tree, Legend } from '../../src/overview/Tree'
import { Activity, activity } from '../../src/overview/Activity'
import { Hubs } from '../../src/overview/Hubs'
import { Summary } from '../../src/overview/Summary'
import { names, preferenceKey, readSkin } from './choices'
import Glass from '../../src/overview/skins/glass/map'
import { stars } from '../../src/overview/skins/voyage/map'
import Cortex from '../../src/overview/skins/cortex/map'
import Dendrite from '../../src/overview/skins/dendrite/map'
import WorldTree from '../../src/overview/skins/worldtree/map'
import Coral from '../../src/overview/skins/coral/map'
import { amazon } from '../../src/overview/skins/amazon/jungle'
import { deepSea } from '../../src/overview/skins/coral/deep'
import { ReefDirectory, roster } from '../../src/overview/skins/coral/directory'

const skins = {2: Glass, '4b': Coral, 8: Cortex, 9: Dendrite, '9b': WorldTree, deep: Coral, amazon: Coral}
const habitats = {'4b': stars, deep: deepSea, amazon}
const icons = {2: Atom, '4b': Sparkles, 8: Brain, 9: Waypoints, '9b': Trees, deep: Waves, amazon: Leaf}
function fromUrl() {
  let saved
  try { saved = localStorage.getItem(preferenceKey) } catch { /* Private window. */ }
  return readSkin(location.search, saved)
}

function Picker({skin, choose}) {
  return <nav className="tabs skin-picker" aria-label="워크스페이스 지도 스킨">
    {[...names].map(([id, label]) => {
      const Icon = icons[id]
      return <button type="button" key={id} data-skin={id} aria-pressed={skin===id} onClick={()=>choose(id)}>
        <Icon size={16} aria-hidden/>{label}
      </button>
    })}
  </nav>
}

export default function Shelf({back}) {
  const {data, alert, refreshing, refresh} = useOverview()
  const [skin, setSkin] = useState(fromUrl)
  const [route, setRoute] = useState(()=>history.state?.shelf || {view:'open',keys:['root']})
  const {view,keys}=route
  const [hover, setHover] = useState(-1)
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [fish]=useState(()=>new Map())
  const [seen,setSeen]=useState({})
  const root=data?.roots[view]
  const scope=root?.children.length ? nodeAt(root,keys) : undefined
  const track=useMemo(()=>timeline(scope || new Branch('root','root','Orca')),[scope])
  const player=usePlayback(track)
  const clock=moment(player.time,player.live,view,seen)
  const home=scope?.kind==='root'
  const habitat=habitats[skin]
  const group=skin+'-'+view
  if(!fish.has(group))fish.set(group,new Map())
  const reef=home&&habitat?roster(fish.get(group),scope,habitat):null
  const Card=skins[skin]
  const selection={scope,clock,go,hover,setHover,reef}
  const active=scope?clock.agg(scope.leaves).run:0
  const title=names.get(skin)

  useEffect(()=>{
    function restore(){
      setSkin(fromUrl())
      setRoute(history.state?.shelf || {view:'open',keys:['root']})
      setHover(-1)
    }
    window.addEventListener('popstate',restore)
    return ()=>window.removeEventListener('popstate',restore)
  },[])
  useEffect(()=>{document.title=title+' · Orca Board'},[title])
  function navigate(next, node, worker) {
    const to={view:next,keys:node?keysOf(node):['root']}
    history.pushState({shelf:to},'')
    setRoute(to)
    setHover(worker?node.children.findIndex(h=>h===worker||h.leaves.includes(worker)):-1)
    window.scrollTo(0,0)
  }
  function go(node){navigate(view,node)}
  function choose(id){
    const url=new URL(location.href)
    url.searchParams.set('skin',id)
    history.replaceState(history.state,'',url)
    try {localStorage.setItem(preferenceKey,id)} catch { /* The URL still records the selection. */ }
    setSkin(id)
    setHover(-1)
  }

  return <div className="page skin-shelf">
    <header className="skin-bar">
      {back&&<a className="btn ghost" href={back}><ArrowLeft size={15}/>시안 전체</a>}
      <strong>지도 스킨</strong>
      <div className="tabs" role="group" aria-label="기록 구분">
        {['open','gone'].map(v=><button type="button" key={v} aria-pressed={v===view} onClick={()=>navigate(v)}>
          {v==='open'?'현재':'보관'} {data?.roots[v].children.length}
        </button>)}
      </div>
      <span className="skin-clock" id="clock">{player.live?'실시간':'기록 재생'}</span>
      {!reef&&<button type="button" className="btn skin-motion" aria-pressed={reduced} onClick={()=>setReduced(!reduced)}
        aria-label={reduced?'움직임 켜기':'움직임 멈추기'}>{reduced?<Play/>:<Pause/>}</button>}
      <button type="button" className="btn" aria-label="지금 갱신" disabled={refreshing} onClick={()=>refresh()}><RefreshCw/></button>
    </header>
    {(!scope||home)&&<Picker skin={skin} choose={choose}/>}
    {alert&&<div role="alert" className="alert">{alert.title} {alert.description}</div>}
    {data?.staleSince&&<div role="status">일부 데이터가 이전 시점입니다.</div>}
    {!data&&!alert&&<div className="card">워크스페이스를 불러오는 중…</div>}
    {data&&!scope&&<div className="card">표시할 워크스페이스가 없습니다.</div>}
    {scope&&<div id="v-main" className="stack">
      {home?<Card key={view+skin} habitat={habitat} {...selection} data={data} view={view} selection={selection} timeline={track}
          player={player} playback={<Playback {...player}/>} playing={player.playing}
          reduced={reduced} setReduced={setReduced} truncated={data.truncated} active={active}/>
        :<div className="card">
          <div className="card-header"><div className="skin-crumb">
            <button type="button" className="btn" onClick={()=>navigate(view)}><ArrowLeft/>{title}</button>
            {pathOf(scope).slice(1).map(node=><span key={node.key}>{node.name}</span>)}
          </div></div>
          <div className="card-content"><Tree selection={selection} reduced={reduced}/><Legend scope={scope} clock={clock}/></div>
          <Playback {...player}/>
        </div>}
      {reef?<ReefDirectory selection={selection}/>:
        <Hubs key={JSON.stringify(route)} selection={selection} timeline={track} position={player.position}/>}
      <Activity report={activity(data.roots.open,clock,data.chatsOk)} clock={clock} chatsOk={data.chatsOk} chatsKnown={data.chatsKnown}
        jump={(node,worker)=>navigate('open',node,worker)} ack={key=>setSeen(old=>({...old,[key]:Date.now()/1000}))}/>
      <Summary scope={scope} clock={clock} timeline={track} position={player.position}/>
    </div>}
  </div>
}
