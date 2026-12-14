import { t } from '../../i18n.ts'

export const names = new Map([
  ['2', t('유리 원자', 'Glass Atom')],
  ['4b', t('우주 유영', 'Spacewalk')],
  ['8', t('빛의 피질', 'Luminous Cortex')],
  ['9', t('수상돌기', 'Dendrites')],
  ['9b', t('세계수', 'World Tree')],
  ['deep', t('입체 바다', '3D Ocean')],
  ['amazon', t('아마존 정글', 'Amazon Rainforest')],
] as const)

export type SkinId = Parameters<typeof names.get>[0]
export const preferenceKey = 'orca-board.saved-map.v1'
export const motionKey = 'orca-board.map-motion.v1'

function known(value?: string | null): value is SkinId {
  const supported: ReadonlyMap<string, string> = names
  return value != null && supported.has(value)
}

export function readSkin(search: string, stored?: string | null): SkinId {
  const key = new URLSearchParams(search).get('skin')
  return known(key) ? key : known(stored) ? stored : 'deep'
}

export function readMotion(saved: string | null, systemReduced: boolean) {
  return saved === 'off' || (saved !== 'on' && systemReduced)
}
