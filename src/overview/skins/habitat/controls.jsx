import {Minus, Plus, RotateCcw, Scan, Move3D} from 'lucide-react'
import {t} from '../../../i18n.ts'

export function CameraTools({controls,habitat}){
  function send(command){controls.current?.command(command)}
  return <div className="habitat-tools" role="group" aria-label={habitat.name+t(' 카메라', ' camera')}>
    <span className="habitat-hint"><Move3D size={14}/>{t('드래그로 회전 · 휠로 확대', 'Drag to rotate · Scroll to zoom')}</span>
    <button type="button" onClick={()=>send('out')} aria-label={t('축소', 'Zoom out')} title={t('축소 (−)', 'Zoom out (−)')}><Minus size={16}/></button>
    <output className="habitat-zoom" aria-label={t('확대 비율', 'Zoom level')} aria-live="off">100%</output>
    <button type="button" onClick={()=>send('in')} aria-label={t('확대', 'Zoom in')} title={t('확대 (+)', 'Zoom in (+)')}><Plus size={16}/></button>
    <button type="button" onClick={()=>send('reset')} aria-label={t('카메라 초기화', 'Reset camera')} title={t('처음 위치로 (0)', 'Reset view (0)')}><RotateCcw size={15}/></button>
    <button type="button" onClick={()=>send('expand')} aria-label={t('크게 보기 전환', 'Toggle expanded view')} title={t('크게 보기 · Esc로 복귀', 'Expand view · Esc to exit')}><Scan size={16}/></button>
  </div>
}
