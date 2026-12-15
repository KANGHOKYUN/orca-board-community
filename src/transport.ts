import { invoke } from '@tauri-apps/api/core'
import type { OverviewPacket, UsagePacket } from './overview/schema'

export const desktop = import.meta.env?.MODE === 'desktop'
export const overviewUrl = desktop ? '/' : '/overview'
export const studioUrl = desktop ? '/studio.html' : '/studio'
export const logoUrl = '/orca.svg'

export function linkedRun(search: string) {
  const ids = new URLSearchParams(search).getAll('run')
  return ids.length === 1 && /^[a-z0-9_][a-z0-9_-]{0,63}$/i.test(ids[0]) ? ids[0] : undefined
}

export async function readUsage(fresh: boolean, signal: AbortSignal): Promise<UsagePacket> {
  if (!desktop) {
    const response = await fetch('/api/usage' + (fresh ? '?fresh=1' : ''), { cache: 'no-store', signal })
    if (!response.ok) throw Error(String(response.status))
    return response.json()
  }
  signal.throwIfAborted()
  const packet = await invoke<UsagePacket>('account_usage', { fresh })
  signal.throwIfAborted()
  return packet
}

export async function readBoard(fresh: boolean, signal: AbortSignal): Promise<OverviewPacket> {
  if (!desktop) {
    const params = new URLSearchParams()
    if (fresh) params.set('fresh', '1')
    const id = linkedRun(location.search)
    if (id) params.set('run', id)
    const response = await fetch('/api/overview' + (params.size ? '?' + params : ''), { cache: 'no-store', signal })
    if (!response.ok) throw Error(String(response.status))
    return response.json()
  }
  signal.throwIfAborted()
  const packet = await invoke<OverviewPacket>('board_data', { fresh })
  signal.throwIfAborted()
  return packet
}
