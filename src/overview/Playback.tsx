import { t } from '../i18n'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { View } from './model'
import type { Timeline } from './timeline'
import { dur } from './format'
import { Icon } from './ui'

type Mode = 'live' | 'playing' | 'paused'
export function usePlayback(track: Timeline, view: View) {
  const [mode, setMode] = useState<Mode>('live')
  const [time, setTime] = useState(() => Date.now() / 1000)
  const live = mode === 'live',
    playing = mode === 'playing'
  const position = live ? track.length : track.positionAt(time)
  const cursor = useRef(time)

  function move(to: number) {
    cursor.current = to
    setTime(to)
  }
  function resume() {
    setMode('live')
    move(Date.now() / 1000)
  }
  // The two tabs can cover disjoint time ranges. Never seek the other tab
  // to a timestamp from the previous one.
  const previousView = useRef(view)
  useLayoutEffect(() => {
    if (previousView.current !== view) resume()
    previousView.current = view
  }, [view])
  function toggle() {
    if (playing) {
      setMode('paused')
      return
    }
    if (live || position >= track.length) move(track.timeAt(0))
    setMode('playing')
  }
  function seek(to: number) {
    setMode('paused')
    move(track.timeAt(Math.max(0, Math.min(track.length, to))))
  }
  useEffect(() => {
    if (live) {
      const id = window.setInterval(() => move(Date.now() / 1000), 500)
      return () => clearInterval(id)
    }
    if (!playing) return
    let offset = track.positionAt(cursor.current)
    let last = performance.now()
    let request = 0
    const step = (now: number) => {
      if (offset >= track.length) {
        resume()
        return
      }
      offset = Math.min(track.length, offset + (Math.max(0, Math.min(100, now - last)) * track.length) / 16000)
      last = now
      move(track.timeAt(offset))
      request = requestAnimationFrame(step)
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [track, live, playing])
  return {
    live,
    playing,
    time: live ? time : track.timeAt(position),
    position,
    toggle,
    seek,
    resume,
    length: track.length,
  }
}

export function Playback({
  live,
  playing,
  length,
  position,
  seek,
  toggle,
  resume,
  children,
}: ReturnType<typeof usePlayback> & { children?: ReactNode }) {
  const pct = length ? (position / length) * 100 : 0
  const seekAt = (e: PointerEvent<HTMLSpanElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width) seek(((e.clientX - rect.left) / rect.width) * length)
  }
  return (
    <div className="card-footer">
      <button type="button" className="btn" id="play" onClick={toggle}>
        <Icon name={playing ? 'pause' : 'play'} />
        {live ? t('기록 재생', 'Replay') : playing ? t('일시정지', 'Pause') : t('재생', 'Play')}
      </button>
      <button type="button" className={live ? 'btn on' : 'btn'} id="live" aria-pressed={live} onClick={resume}>
        {t('실시간', 'Live')}
      </button>
      {children}
      <span
        className="slider"
        id="sl"
        role="slider"
        tabIndex={0}
        aria-label={t('재생 위치', 'Playback position')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          seekAt(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) seekAt(e)
        }}
        onKeyDown={(e) => {
          const to = (
            {
              Home: 0,
              End: length,
              ArrowLeft: position - length / 50,
              ArrowRight: position + length / 50,
            } as Record<string, number>
          )[e.key]
          if (to !== undefined) {
            e.preventDefault()
            seek(to)
          }
        }}
      >
        <span className="slider-track">
          <span className="slider-range" id="sl-range" style={{ right: 100 - pct + '%' }} />
        </span>
        <span className="slider-thumb" id="sl-thumb" style={{ left: pct + '%' }} />
      </span>
      <span className="card-desc" id="pos">
        {dur(position) + ' / ' + dur(length)}
      </span>
    </div>
  )
}
