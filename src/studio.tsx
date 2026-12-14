import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './studio.css'
import './studio-panel.css'
import App from './App'
import { observe } from './state'
import { t } from './i18n'

document.title = t('Orca Studio · 전체 관제', 'Orca Studio · Dashboard')
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
const stop = observe()
if (import.meta.hot) import.meta.hot.dispose(stop)
