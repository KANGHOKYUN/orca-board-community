import type { ComponentType, ReactNode } from 'react'
import type { usePlayback } from '../Playback'
import type { Timeline } from '../timeline'
import type { View } from '../model'
import type { Selection } from '../ui'
import type { useOverview } from '../useOverview'
import type { SkinId } from './choices'

export type MapProps = {
  headline?: ReactNode
  selection: Selection
  data: NonNullable<ReturnType<typeof useOverview>['data']>
  view: View
  timeline: Timeline
  player: ReturnType<typeof usePlayback>
  reduced: boolean
  setReduced: (paused: boolean) => void
  pending: number
}

export const Figure: ComponentType<{ shape: number; level: number; reduced: boolean; running: boolean }>

export const views: Record<SkinId, ComponentType<MapProps & Selection & {
  active: number
  playing: boolean
  playback: ReactNode
  truncated: boolean
}>>
