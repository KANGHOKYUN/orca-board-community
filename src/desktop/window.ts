import { getCurrentWindow } from '@tauri-apps/api/window'

// Keep the WebView in a decorated window, even if the native command fails.
export function toggleWindowSize() {
  void getCurrentWindow().toggleMaximize().catch(() => {})
}

export function handleWindowKey(event: KeyboardEvent) {
  if (event.key !== 'F11' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  event.preventDefault()
  if (!event.repeat) toggleWindowSize()
}
