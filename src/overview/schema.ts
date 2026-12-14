import type { StateData, StateRun } from '../data/normalize.js'
import type { Catalog } from '../types'

export interface Trace {
  input_tokens?: number
  cache_read_tokens?: number
  output_tokens?: number
  steps?: number
  latest_model?: string | null
  short_model?: string
  model?: string
  role?: string
}
export type OverviewRun = StateRun & { workspace_open?: boolean }
type Row<K extends keyof StateData> = NonNullable<StateData[K]> extends Array<infer V> ? V : never
export interface OverviewDetail extends StateData {
  stage?: string
  agy_trace?: { models?: Trace[] }
  workers?: (Row<'workers'> & { terminalState?: string; agy_trace?: Trace | null })[]
  messages?: (Row<'messages'> & { id?: string })[]
}
export interface Conversation {
  id: string
  agent: string
  title: string
  working: boolean
  workspace: string
  tree?: string
  host?: string
  at: number | null
}
export interface UsageWindow {
  name: string
  usedPercent: number
  resetsAt: number | null
}

export interface UsageProvider {
  name: string
  windows: UsageWindow[]
  updatedAt: number | null
  failed: boolean
}

export interface UsagePacket {
  providers: UsageProvider[]
  unavailable: boolean
}

export interface OverviewPacket {
  trees?: Catalog['trees']
  partialTrees?: boolean
  restoring?: number
  restoreFailed?: number
  entries: { run: OverviewRun; detail: OverviewDetail }[]
  chats: Conversation[] | null
  truncated: boolean
  staleSince: string | null
  missing: string[]
}
