import { locale, t } from '../i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronDown, Gauge, RefreshCw, X } from 'lucide-react'
import { readUsage } from '../transport'
import type { UsagePacket, UsageWindow } from './schema'
import { stamp } from './format'

export function useAccountUsage() {
  const [packet, setPacket] = useState<UsagePacket>()
  const [refreshing, setRefreshing] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const refresh = useCallback(async (fresh = false) => {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setRefreshing(true)
    try {
      const data = await readUsage(fresh, controller.signal)
      if (!controller.signal.aborted) setPacket(data)
    } catch {
      if (!controller.signal.aborted) setPacket({ unavailable: true, providers: [] })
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
    poll()
    document.addEventListener('visibilitychange', poll)
    return () => {
      document.removeEventListener('visibilitychange', poll)
      pending.current?.abort()
      pending.current = null
    }
  }, [refresh])
  useEffect(() => {
    // Wait a minute after the previous response so the server's cache has expired.
    if (refreshing || !packet) return
    const timer = window.setTimeout(() => {
      if (!document.hidden) void refresh()
    }, 60_000)
    return () => window.clearTimeout(timer)
  }, [packet, refreshing, refresh])
  return { packet, refreshing, refresh }
}

function expired(row: UsageWindow, now: number) {
  return row.resetsAt !== null && row.resetsAt <= now
}

function time(ms: number) {
  return stamp(ms / 1000).replace('-', '/')
}

// server/src/usage.rs composes the group and period labels in Korean.
const windowLabels: Record<string, string> = {
  '외부 모델': 'Other models', '채팅': 'Chat', '코드 완성': 'Completions',
  '한도': 'Limit', '일간': 'Daily', '주간': 'Weekly', '월간': 'Monthly', '세션': 'Session',
}

function windowLabel(name: string) {
  if (locale === 'ko') return name
  const parts = /^(?:(Gemini|외부 모델|채팅|코드 완성) )?(한도|일간|주간|월간|세션|\d+(?:시간|분))$/.exec(name)
  if (!parts) return name
  const [, group, period] = parts
  const prefix = group ? (windowLabels[group] ?? group) + ' ' : ''
  return prefix + (windowLabels[period] ?? period.replace('시간', 'h').replace('분', 'm'))
}

function percent(value: number) {
  if (value > 0 && value < 0.1) return '<0.1%'
  if (value > 99.9 && value < 100) return '>99.9%'
  return Math.round(value * 10) / 10 + '%'
}

function Meter({ row }: { row: UsageWindow }) {
  return (
    <span className="progress" aria-hidden="true">
      <i style={{ transform: 'translateX(' + (row.usedPercent - 100) + '%)' }} />
    </span>
  )
}

export function UsageSummary({ packet, now }: { packet?: UsagePacket; now: number }) {
  if (!packet) return <>{t('조회 중', 'Loading')}</>
  if (packet.unavailable) return <>{t('조회 실패', 'Unavailable')}</>
  const available = packet.providers.filter(p => !p.failed)
    .map(p => ({ name: p.name, rows: p.windows.filter(w => !expired(w, now)) }))
    .filter(p => p.rows.length)
  if (!available.length) {
    if (packet.providers.some(p => p.windows.length)) return <>{t('갱신 대기', 'Awaiting update')}</>
    return <>{packet.providers.some(p => p.failed) ? t('조회 실패', 'Unavailable') : t('정보 없음', 'No data')}</>
  }
  const main = available.filter(p => p.name === 'Codex' || p.name === 'Claude')
  const shown = main.length ? main : available.slice(0, 1)
  return (
    <>
      {shown.map(({ name, rows }) => (
        <span className="usage-provider" key={name}>
          <span className="truncate">{name}</span>
          {rows.slice(0, 2).map(row => (
            <span key={row.name} className="usage-summary" data-high={row.usedPercent >= 80}>
              <span className="muted">{windowLabel(row.name)}</span>
              <Meter row={row} />
              <b>{percent(row.usedPercent)}</b>
            </span>
          ))}
        </span>
      ))}
      {shown.length === 1 && shown[0].rows.length === 1 && shown[0].rows[0].resetsAt !== null && (
        <span className="muted usage-reset">{t(time(shown[0].rows[0].resetsAt) + ' 초기화', 'Resets ' + time(shown[0].rows[0].resetsAt))}</span>
      )}
    </>
  )
}

export function AccountUsage({ packet, refreshing, refresh }: ReturnType<typeof useAccountUsage>) {
  // Account windows always follow wall time, including during history playback.
  const now = Date.now()
  return (
    <Dialog.Root modal={false}>
      <Dialog.Trigger asChild>
        <button className="btn ghost usage-trigger" type="button">
          <span className="usage-label"><Gauge aria-hidden />{t('사용량', 'Usage')}</span>
          <UsageSummary packet={packet} now={now} />
          <ChevronDown aria-hidden />
        </button>
      </Dialog.Trigger>
      <Dialog.Content className="card usage-panel">
        <header className="hrow between">
          <Dialog.Title>{t('계정 사용량', 'Account usage')}</Dialog.Title>
          <div className="hrow">
            <button type="button" className="btn ghost" onClick={() => void refresh(true)}
              disabled={refreshing} aria-label={t('사용량 갱신', 'Refresh usage')} title={t('사용량 갱신', 'Refresh usage')}>
              <RefreshCw className={refreshing ? 'spin' : undefined} aria-hidden />
            </button>
            <Dialog.Close asChild>
              <button className="btn ghost" type="button" aria-label={t('사용량 닫기', 'Close usage')}><X aria-hidden /></button>
            </Dialog.Close>
          </div>
        </header>
        <Dialog.Description>{t('현재 연결된 계정 기준 · 기기 시간으로 표시', 'Connected accounts · Times shown in your local time')}</Dialog.Description>
        {!packet?.providers.length && (
          <div className="muted" role="status">
            {!packet ? t('사용량을 불러오는 중입니다.', 'Loading account usage…') : packet.unavailable
              ? t('Orca에서 사용량을 가져오지 못했습니다.', 'Could not retrieve usage from Orca.') : t('표시할 사용량 정보가 없습니다.', 'No usage data available.')}
          </div>
        )}
        {packet?.providers.map(provider => (
          <section key={provider.name}>
            <div className="hrow between">
              <strong>{provider.name}</strong>
              {provider.failed ? <span className="usage-error">{t('조회 실패', 'Unavailable')}</span>
                : provider.updatedAt !== null && <span className="muted small">{t(time(provider.updatedAt) + ' 기준', 'Updated ' + time(provider.updatedAt))}</span>}
            </div>
            {provider.windows.map(row => (
              <div className="usage-row" key={row.name} data-high={row.usedPercent >= 80}>
                <div className="hrow between">
                  <span>{windowLabel(row.name)} {!expired(row, now) && <b>{percent(row.usedPercent)}</b>}</span>
                  <span className="muted small">
                    {expired(row, now) ? t('초기화 후 갱신 대기', 'Awaiting update after reset') : row.resetsAt === null
                      ? t('초기화 시각 미제공', 'Reset time unavailable') : t(time(row.resetsAt) + ' 초기화', 'Resets ' + time(row.resetsAt))}
                  </span>
                </div>
                {!expired(row, now) && <Meter row={row} />}
              </div>
            ))}
          </section>
        ))}
      </Dialog.Content>
    </Dialog.Root>
  )
}
