import { t } from '../../../i18n.ts'
import {makeStarAnimal} from './starAnimals'
import {makeCosmos, makeComets, drift} from './cosmos'

export const stars={
  id:'stars', name:t('우주 유영', 'Spacewalk'), follower:t('별빛', 'Stars'), unit:t('개', ''),
  order:[18,19,20,21,22],
  animal:makeStarAnimal, followers:makeComets, backdrop:makeCosmos, move:drift,
}
