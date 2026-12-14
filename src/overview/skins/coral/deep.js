import { t } from '../../../i18n.ts'
import { makeFish } from './animals'
import { makeDeepAnimal } from './deepAnimals'
import { makeRayOctopus } from './rayOctopus'
import { makePelagic } from './pelagic'
import { makeReefTrio } from './reefTrio'
import { marine } from './patterns'
import { makeWater } from './deepWater'
import { makeFollowers } from './followers'
import { growth } from './swim'
import { separateSubjects } from '../habitat/formation'

const {min,max,cos,sin,sqrt,PI}=Math
const {manta,octopus,orca,whaleShark,dolphin,beluga,puffer,seahorse,angler,marlin}=marine
// Body lengths are in scene units. The radii describe the silhouette used for
// the camera fit and pointer targets, including upright bodies and spread wings.
const tropical={turn:.283,beat:4.6,base:51,gain:87,roll:0,height:.248}
const profiles={
  0:{turn:.166,beat:2.6,base:87,gain:91,roll:.72,height:.42},
  8:{turn:.138,beat:1.8,base:146,gain:106,roll:.4,height:.248,cruise:true},
  9:{turn:.212,beat:3.4,base:130,gain:94,roll:0,height:.248,cruise:true},
  10:{turn:.121,beat:2.5,base:90,gain:53,roll:0,height:.52,width:.315},
  [manta]:{build:makeRayOctopus,turn:.145,beat:1.55,base:113,gain:85,roll:.82,height:.58,width:.58,cruise:true},
  [octopus]:{build:makeRayOctopus,turn:.15,beat:1.92,base:113,gain:81,roll:.06,height:.41,width:.50},
  [orca]:{build:makePelagic,turn:.174,beat:2.35,base:144,gain:106,roll:.28,height:.31,cruise:true},
  [marlin]:{build:makePelagic,turn:.243,beat:4.15,base:171,gain:113,roll:.14,height:.208,cruise:true},
  [whaleShark]:{build:makePelagic,turn:.115,beat:1.9,base:158,gain:112,roll:.34,height:.255,cruise:true},
  [dolphin]:{build:makePelagic,turn:.247,beat:3.3,base:125,gain:92,roll:.35,height:.235,cruise:true},
  [beluga]:{build:makePelagic,turn:.154,beat:2.15,base:137,gain:92,roll:.33,height:.235,cruise:true},
  [puffer]:{build:makeReefTrio,turn:.172,beat:4.6,base:94,gain:65,roll:0,height:.24,width:.49},
  [seahorse]:{build:makeReefTrio,turn:.115,beat:2.4,base:101,gain:68,roll:0,height:.52,width:.31},
  [angler]:{build:makeReefTrio,turn:.127,beat:2.2,base:116,gain:76,roll:0,height:.44,width:.52},
}
// Each lane has its own altitude and distance from the viewer. The creature swims an
// elliptical course, banking into the turn instead of mirroring its body.
const lanes=[
  [.28,.38,.16,1,.18],[.73,.28,.19,-1,-.08],[.82,.72,.09,1,.08],[.39,.77,.205,-1,.02],
  [.53,.48,.19,-1,-.1],[.12,.16,.11,1,-.08],[.12,.71,.08,1,.024],[.56,.178,.13,1,.012],
  [.655,.78,.18,-1,.02],[.91,.47,.12,-1,-.04]
]
const smooth=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt))
function move(state,node,i,count,w,h,dt,t,pin){
  const kind=node.kind,jelly=kind===10
  const profile=profiles[kind]??tropical
  const phase=state.phase,age=growth(node.mass)
  const activity=node.activeWorkers?1:node.a.run?.72:node.coord?.25:0
  state.heat=!dt?activity:smooth(state.heat??activity,activity,3,dt)
  state.age=!dt?age:smooth(state.age??age,age,3,dt)
  const heat=state.heat
  // The sparse lanes use at most two rows. Keep their bodies readable
  // when the overview shortens the pool, within frameSubject's limits.
  const sparse=count<4
  const scale=max(.53,min(w/800,h/(sparse?195:390),1.08))
  const selected=Number(!!node.selected)
  state.focus=dt?smooth(state.focus??0,selected,6,dt):selected
  const {turn,beat,base,gain,cruise}=profile
  const pace=(1+heat*1.65)*(1-.48*(state.drift?.caution??0))
  state.speed=smooth(state.speed??1,pin?.03:pace,6,dt)
  // A mantle contraction propels the octopus, followed by a quiet glide.
  const thrust=kind===octopus?.65+.93*Math.max(0,sin(state.beat??phase))**2:1
  // Stagger neighbouring turns, starting broadside even with motion disabled.
  const start=sparse?0:(i%3-1)*.33+(i%2)*PI
  state.u=(state.u??start)+dt*turn*state.speed*thrust
  state.beat=(state.beat??phase)+dt*beat*(1+.93*heat)*(pin?.42:1)
  let [cx,cy,ax,dir,layer]=lanes[i%lanes.length]
  if(i>=lanes.length){cx=1-cx;cy=1-cy;dir=-dir;layer-=.12}
  if(sparse)[cx,cy,ax,dir,layer]=count===1?[.5,.49,.24,1,.015]:[[.3,.3,.18,1,0],[.7,.62,.174,-1,0],[.26,.76,.14,1,0]][i]
  const u=state.u,vertical=sin(1.78*u+phase),depth=min(w*.24,h*.56)
  const rx=ax*w*(kind===seahorse?.54:1),rz=depth*(cruise?.61:.405)
  const size=(base+gain*sqrt(state.age))*scale
  const body=min(size*(count===1?1.32:1),w*.46)
  const rawX=(cx-.5)*w+rx*sin(u)*dir
  const rawZ=layer*w*.57+rz*(cos(u)-.62)*dir
  const z=rawZ+depth*.095*sin(2*u+phase)
  const x=max(-w*.48+body*.46,min(w*.48-body*.46,rawX))
  const bob=jelly||kind===seahorse?.13:kind===dolphin?.16:.085
  const y=h*(.5-cy)+h*bob*vertical+8
  const heading=Math.atan2((kind===seahorse?.17:1)*rz*sin(u)*dir,rx*cos(u)*dir)
  const yaw=jelly?.24*sin(phase+t*.8):heading
  let pitch=.17*cos(1.78*u+phase)*cos(yaw)+.035*cos(state.beat)
  let roll=profile.roll+.105*cos(state.beat*.49+phase)
  if(jelly)pitch=.117*vertical
  if(kind===seahorse)pitch=-.04+.08*vertical
  if(kind===dolphin){
    pitch*=1.65
    // One smooth barrel roll on the rising part of each lap.
    const arc=min(1,max(0,((1.78*u+phase)%(2*PI)-4.8)/1.18))
    roll+=2*PI*arc*arc*(3-2*arc)
  }
  const puff=kind===puffer?state.focus:0
  return {x,y,z,yaw,pitch,roll,phase,beat:state.beat,heat,age:state.age,focus:state.focus,size:body,
    lane:i,drift:state.drift??={x:0,y:0},
    widthRatio:(profile.width??0)+.04*puff,heightRatio:profile.height+.185*puff,rest:node.mass?0:1}
}

// Separate projected silhouettes in the default view. Keep the actual depth
// and the common orbit, so rotating the camera still reveals the school in 3D.
export function spaceSwimmers(fish,w,h,dt,view){
  const mixed=fish.some(f=>f.background)&&fish.some(f=>!f.background)
  for(const f of fish){
    const drift=f.drift
    // Spread the rear school over the upper and lower water column, with
    // room to bob. Blend the target as a space starts or finishes work.
    const depth=1-f.z/max(580,w*.91)
    const room=max(0,(h-128)*.5*depth-f.size*f.heightRatio)
    const middle=10*depth
    const band=f.lane%2?-1:1
    const target=!mixed?f.y:f.background
      ?middle+band*.72*room+(f.y-middle)*.24
      :middle+(f.y-middle)*.64
    f.y=drift.level=dt?smooth(drift.level??target,target,4,dt):target
    // Turn broadside on selection. A subsequent camera drag is independent.
    if(f.selected && drift.facing==null){
      drift.facing=view.yaw+Math.round((f.yaw-view.yaw)/PI)*PI
    }
    if(!f.selected)drift.facing=null
    const goal=f.selected?drift.facing+.105*sin(.6*f.beat):f.yaw
    const heading=drift.yaw??f.yaw
    const delta=goal-heading
    f.yaw=drift.yaw=dt?heading+Math.atan2(sin(delta),cos(delta))*(1-Math.exp(-dt*8)):goal
  }
  separateSubjects(fish,w,h,dt,true)
}

export const deepSea={
  id:'deep',name:t('입체 바다', '3D Ocean'),follower:t('작은 물고기', 'Small fish'),
  overviewZoom(count,workers){
    return 1-min(.15,max(0,count-5)*.009+min(workers,180)*.0002)
  },
  order:[manta,octopus,orca,marlin,puffer,seahorse,whaleShark,dolphin,angler,beluga,0,9,10,8,4,2,5,1,6,7,3],
  animal(id){
    const build=profiles[id]?.build??(id>=8?makeDeepAnimal:makeFish)
    return build(id)
  },
  followers:makeFollowers,
  backdrop:makeWater,
  arrange:spaceSwimmers,
  move
}
