import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, Settings, X } from 'lucide-react'
import { t } from '../../i18n'
import { names, type SkinId } from './choices'
import type { useMapSettings } from './useMapSettings'

type Props = ReturnType<typeof useMapSettings>
const order: SkinId[] = ['deep', '4b', 'amazon', '2', '8', '9', '9b']

function SkinPicker({ skin, choose }: Pick<Props, 'skin' | 'choose'>) {
  const [images, setImages] = useState<Record<SkinId, string>>()
  useEffect(() => {
    // Keep the controls available even if a preview cannot be loaded.
    void import('./previews').then(({ previews }) => setImages(previews)).catch(() => {})
  }, [])
  return (
    <fieldset className="skin-options">
      <legend>{t('워크스페이스 스킨', 'Workspace theme')}</legend>
      <div className="skin-grid">
        {order.map((id) => (
          <label key={id} className="skin-choice" data-selected={skin === id}>
            <input type="radio" name="map-skin" value={id} checked={skin === id} onChange={() => choose(id)} />
            {images && <img src={images[id]} alt="" />}
            <span>{names.get(id)}</span>
            <i aria-hidden="true">{skin === id && <Check size={14} strokeWidth={3} />}</i>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function MapSettings(props: Props) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className="btn" type="button" id="map-settings" title={t('개요 설정', 'Overview settings') + ' · ' + names.get(props.skin)}>
          <Settings aria-hidden /> {t('설정', 'Settings')}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="map-shade" />
        <Dialog.Content className="map-settings"
          onOpenAutoFocus={(event) => {
            const selected = document.querySelector<HTMLInputElement>('.skin-choice input:checked')
            if (selected) {
              event.preventDefault()
              selected.focus({ preventScroll: true })
            }
          }}
        >
          <header>
            <Dialog.Title>{t('개요 설정', 'Overview settings')}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="btn ghost" aria-label={t('닫기', 'Close')}><X /></button>
            </Dialog.Close>
          </header>
          <div className="map-settings-body">
            <SkinPicker skin={props.skin} choose={props.choose} />
            <label className="map-motion">
              {t('지도 애니메이션', 'Map animations')}
              <input type="checkbox" role="switch" checked={!props.reduced}
                onChange={(event) => props.pause(!event.target.checked)} />
            </label>
          </div>
          <footer>
            <Dialog.Description aria-live="polite">
              {props.temporary
                ? t('저장할 수 없어 새로고침 전까지만 적용돼요.', 'Changes could not be saved and will reset on reload.')
                : t('설정을 바꾸면 바로 저장돼요.', 'Changes are saved automatically.')}
            </Dialog.Description>
            <Dialog.Close asChild><button type="button" className="btn on">{t('완료', 'Done')}</button></Dialog.Close>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
