import type { ReactNode } from 'react'
import { ArrowLeftRight, RefreshCw } from 'lucide-react'
import { LanguageSwitch } from './LanguageSwitch'
import { localizedPath, t } from './i18n'
import { AccountUsage, useAccountUsage } from './overview/AccountUsage'
import { desktop, logoUrl, overviewUrl } from './transport'
import './board-header.css'

type HeaderProps = {
  view: 'overview' | 'studio'
  onHome: () => void
  onRefresh?: () => void
  refreshing: boolean
  busy?: boolean
  breadcrumb?: ReactNode
  warning?: ReactNode
  children: ReactNode
  tool: ReactNode
}

export function BoardHeader({ view, onHome, onRefresh, refreshing, busy, breadcrumb, warning, children, tool }: HeaderProps) {
  const studio = view === 'studio'
  const usage = useAccountUsage()
  const overview = t('개요', 'Overview')
  const swap = studio ? t('개요로 전환', 'Switch to Overview') : t('Studio로 전환', 'Switch to Studio')
  const refresh = t('지금 갱신', 'Refresh')
  return (
    <header className={studio ? 'board-header appHeader' : 'board-header bar'} aria-busy={busy}>
      <div className="board-identity">
        <button type="button" className="board-brand" onClick={onHome}
          aria-label={studio ? t('Orca Studio 전체 맵', 'Orca Studio map') : t('Orca 개요 홈', 'Orca Overview home')}>
          <img src={logoUrl} alt="" />Orca<span>{studio ? 'Studio' : overview}</span>
        </button>
        {!desktop && (
          <a className="board-swap" href={localizedPath(studio ? overviewUrl : '/studio')} title={swap} aria-label={swap}>
            <ArrowLeftRight size={15} aria-hidden />
            {studio ? overview : 'Studio'}
          </a>
        )}
      </div>
      <div className="bar-home">{breadcrumb ?? <AccountUsage {...usage} />}</div>
      {warning}
      <div className="board-actions">
        {children}
        {onRefresh && (
          <button type="button" id="refresh-now" title={refresh} aria-label={refresh}
            disabled={refreshing || busy}
            onClick={() => {
              onRefresh()
              void usage.refresh(true)
            }}>
            <RefreshCw size={15} className={refreshing ? 'spin' : undefined} aria-hidden />
          </button>
        )}
        <LanguageSwitch />
        {tool}
      </div>
    </header>
  )
}
