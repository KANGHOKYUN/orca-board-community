import { t } from '../../../i18n.ts'
import {makeForest} from './forest'
import {makeBird} from './birds'
import {makeButterfly,makeSwarm} from './butterflies'
import {makeGroundAnimal} from './groundAnimals'
import {makeTerrain} from './terrain'
import {growth} from '../coral/swim'
import {locomotion} from './motion'

function move(state,node,i,count,w,h,dt,t,pin,target){
  const energy=node.activeWorkers?1:node.a.run?.8:node.coord?.22:0
  return locomotion(state,node.kind,i,count,w,h,dt,t,pin,target,
    growth(node.mass),energy,node.mass===0)
}

export const amazon={
  id:'amazon',name:t('아마존 정글', 'Amazon Rainforest'),follower:t('반딧불이', 'Fireflies'),
  // Only one walking animal fits on each riverbank.
  order:[11,12,16,17,14,13,15,14,13,15,12,14,13,15,11,14,13,15,14,13],
  animal:kind=>kind>=16?makeGroundAnimal(kind):kind>=14?makeButterfly(kind):makeBird(kind),
  followers:makeSwarm,backdrop:makeForest,landscape:makeTerrain,move,
}
