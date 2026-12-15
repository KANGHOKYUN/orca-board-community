import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './studio.css'
import './studio-panel.css'
import App from './App'
import { observe } from './state'
import { desktop } from './transport'
import { handleWindowKey } from './desktop/window'
import { t } from './i18n'

if (!desktop) document.title = t('Orca Studio · 전체 관제', 'Orca Studio · Dashboard')
if (desktop) window.addEventListener('keydown', handleWindowKey)
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
const stop = observe()
if (import.meta.hot) import.meta.hot.dispose(stop)
