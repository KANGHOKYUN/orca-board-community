/** Workspace records shared by Overview and Studio. Times are UTC epoch milliseconds. */
export type Phase = 'running' | 'done' | 'failed' | 'stopped' | 'unknown'
export interface Worker {
  id: string
  title: string
  role: string
  model: string
  phase: Phase
  start: number | null
  end: number | null
  questions: string[]
}
export interface Lane {
  id: string
  name: string
  workers: Worker[]
}
export interface Run {
  id: string
  title: string
  stage?: string
  leadId: string
  lead: string
  coordinating: boolean
  archived: boolean
  created: number | null
  lanes: Lane[]
  questions: string[]
  pending: boolean
}
export interface Chat {
  id: string
  title: string
  working: boolean
  model: string
  at: number | null
}
export interface Workspace {
  id: string
  name: string
  host: string
  kind: string
  chats: Chat[]
  runs: Run[]
  unresolved?: boolean
  sleeping?: boolean
}
export interface Snapshot {
  startup?: 'spaces' | 'details'
  spaces: Workspace[]
  archive: Run[]
  archivedSpaces?: Workspace[]
  quality: 'ready' | 'partial' | 'stale' | 'unknown'
  updated: number | null
  warnings: string[]
}
export interface Catalog {
  trees: {
    id: string
    host: string
    parent: string | null
    name: string
    kind: string
    bot: boolean
    archived: boolean
    sleeping?: boolean
  }[]
  chats: (Chat & { tree: string; host: string })[]
  truncated: boolean
}
