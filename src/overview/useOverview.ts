import { t as tr } from '../i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { trees } from './model'
import type { OverviewPacket } from './schema'
import { stamp } from './format'
import { desktop, readBoard } from '../transport'

interface Data {
  roots: ReturnType<typeof trees>
  truncated: boolean
  directory: boolean
  partialTrees: boolean
  chatsOk: boolean
  chatsKnown: boolean
  staleSince: string | null
  missing: string[]
  failed: number
  restoring: number
  updated: number
}

export function useOverview() {
  const [data, setData] = useState<Data>()
  const [failed, setFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const previous = useRef<OverviewPacket | null>(null)
  const refresh = useCallback(async (force = false) => {
    if (pending.current) {
      if (!force) return
      pending.current.abort()
    }
    const controller = new AbortController()
    pending.current = controller
    setRefreshing(force)
    try {
      const packet = await readBoard(
        force,
        AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]),
      )
      if (controller.signal.aborted) return
      if (packet.missing.includes('runs') && !packet.entries.length && !packet.chats?.length)
        throw Error(tr('런 목록 확인 중', 'Checking runs'))
      const old = previous.current
      const chatsOk = !!packet.chats
      packet.chats ??= old?.chats ?? null
      let errors = packet.restoreFailed ?? 0
      for (const entry of packet.entries) {
        if (entry.run.id === entry.detail.selected_run && !entry.detail.stale_since) continue
        errors++
        const saved = old?.entries.find((e) => e.run.id === entry.run.id)
        if (saved) entry.detail = saved.detail
      }
      const now = Date.now() / 1000
      const roots = trees(packet, now)
      previous.current = packet
      setData({
        roots,
        directory: !!packet.trees,
        partialTrees: !!packet.partialTrees,
        chatsOk,
        chatsKnown: !!packet.chats,
        truncated: packet.truncated,
        failed: errors,
        restoring: packet.restoring ?? 0,
        updated: now,
        staleSince: packet.staleSince,
        missing: packet.missing,
      })
      setFailed(false)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setRefreshing(false)
      }
    }
  }, [])
  useEffect(() => {
    const poll = () => {
      if (!document.hidden) void refresh()
    }
    const timer = window.setInterval(poll, data?.restoring ? 3000 : 15000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [refresh, !!data?.restoring])
  useEffect(() => {
    void refresh()
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [refresh])
  const alert = failed
    ? {
        title: tr('Orca에서 런 목록을 받지 못했습니다', 'Could not get runs from Orca'),
        description:
          (data
            ? tr('마지막으로 받은 ' + stamp(data.updated).slice(6) + ' 화면을 그대로 보여 주고 있습니다. ', 'Showing the last update from ' + stamp(data.updated) + '. ')
            : '') + (desktop ? tr('Orca가 실행 중인지 확인해 주세요.', 'Check that Orca is running.') : tr('보드 서버와 Orca가 실행 중인지 확인해 주세요.', 'Check that Orca and the board server are running.')),
      }
    : data?.failed
      ? {
          title: tr('일부 런의 기록을 받지 못했습니다', 'Some run records are unavailable'),
          description: tr('런 ' + data.failed + '개는 이전에 받은 내용으로 보여 주거나 지도에서 빠져 있습니다.', 'Runs with cached or missing details · ' + data.failed),
        }
      : undefined
  return { data, alert, refresh, refreshing }
}
