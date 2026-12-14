import { Component, Suspense, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { t } from '../../i18n'
import { Playback } from '../Playback'
import { names, type SkinId } from './choices'
import { views, type MapProps } from './views'

class MapBoundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="stack">
        <div role="status" className="alert">
          {t('스킨을 불러올 수 없어 기본 지도를 표시합니다. 설정에서 다른 스킨을 선택할 수 있습니다.',
            'The theme could not load. The default map is showing. Choose another theme in Settings.')}
        </div>
        {this.props.fallback}
      </div>
    )
  }
}

export function WorkspaceMap({ skin, fallback, ...props }: MapProps & { skin: SkinId; fallback: ReactNode }) {
  const { player, selection, data, pending } = props
  const { scope, clock } = selection
  const leads = data.chatsOk ? scope.children.reduce((total, space) =>
    total + (clock.coordHub(space) ? space.coordOn : 0), 0) : 0
  const View = views[skin]
  const attention = t(`확인 ${pending}건`, `Needs attention · ${pending}`)
  const habitat = skin === 'deep' || skin === '4b' || skin === 'amazon'
  return (
    <MapBoundary fallback={fallback}>
      <Suspense fallback={<div className="map-loading card" role="status">
        {t(`${names.get(skin)} 불러오는 중…`, `Loading ${names.get(skin)}…`)}
      </div>}>
        <View
          {...props}
          {...selection}
          truncated={data.truncated}
          active={clock.agg(scope.leaves).run + leads}
          playing={player.playing}
          playback={
            <Playback {...player}>
              {!habitat && pending > 0 && (
                selection.showActivity
                  ? <button type="button" className="btn" onClick={() => selection.showActivity?.('attn')}><CircleAlert />{attention}</button>
                  : <a className="btn" href="#attn"><CircleAlert />{attention}</a>
              )}
            </Playback>
          }
        />
      </Suspense>
    </MapBoundary>
  )
}
