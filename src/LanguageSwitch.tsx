import { Languages } from 'lucide-react'
import { switchLanguage, t } from './i18n'
import './language.css'

export function LanguageSwitch() {
  const label = t('영어로 변경 · Switch to English', 'Switch to Korean · 한국어로 변경')
  return (
    <button type="button" className="btn ghost language-switch" onClick={switchLanguage} title={label} aria-label={label}>
      <Languages size={15} aria-hidden />{t('EN', '한국어')}
    </button>
  )
}
