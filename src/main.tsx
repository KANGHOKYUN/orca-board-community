import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './overview/overview.css'
import { Overview } from './overview/Overview'
import './overview/skins/settings.css'
import { desktop } from './transport'
import { handleWindowKey } from './desktop/window'
import { t } from './i18n'

const root = createRoot(document.getElementById('root')!)
if (!desktop) document.title = t('Orca Board 개요', 'Orca Board Overview')
function start() {
  root.render(<Overview />)
}

if (desktop) {
  window.addEventListener('keydown', handleWindowKey)
  void import('./desktop/Connect').then(({ Connect }) => root.render(<Connect start={start} />))
} else {
  start()
}
