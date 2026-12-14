import { useEffect, useState } from 'react'
import { motionKey, preferenceKey, readMotion, readSkin, type SkinId } from './choices'

function stored(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function initialSkin() {
  return readSkin(location.search, stored(preferenceKey))
}

function initialMotion() {
  return readMotion(stored(motionKey), window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}

export function useMapSettings() {
  const [skin, setSkin] = useState(initialSkin)
  const [reduced, setReduced] = useState(initialMotion)
  const [temporary, setTemporary] = useState(false)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (!event.key || event.key === preferenceKey) setSkin(initialSkin())
      if (!event.key || event.key === motionKey) setReduced(initialMotion())
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotion = () => setReduced(initialMotion())
    window.addEventListener('storage', sync)
    media.addEventListener('change', syncMotion)
    return () => {
      window.removeEventListener('storage', sync)
      media.removeEventListener('change', syncMotion)
    }
  }, [])

  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Settings still apply for the lifetime of this page in a private webview.
      setTemporary(true)
    }
  }

  function choose(next: SkinId) {
    setSkin(next)
    save(preferenceKey, next)
    // A shared preview URL must not override the user's next selection on reload.
    const url = new URL(location.href)
    if (url.searchParams.has('skin')) {
      url.searchParams.delete('skin')
      history.replaceState(history.state, '', url)
    }
  }

  function pause(value: boolean) {
    setReduced(value)
    save(motionKey, value ? 'off' : 'on')
  }

  return { skin, choose, reduced, pause, temporary }
}
