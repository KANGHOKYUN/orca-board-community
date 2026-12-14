import { useLayoutEffect, useState } from 'react'

// The two tree renderers have one branch site per slot. Use the same page
// boundaries when switching skins or opening a space from the inspector.
const pageSize = 20

export function useMapPage(rows, pinned, hover) {
  const pages = Math.ceil(rows.length / pageSize)
  const [page, setPage] = useState(0)
  useLayoutEffect(() => {
    if (pinned >= 0) setPage(Math.floor(pinned / pageSize))
    else setPage(previous => previous >= pages ? 0 : previous)
  }, [pinned, pages])
  const current = Math.max(0, Math.min(hover >= 0 ? Math.floor(hover / pageSize) : page, pages - 1))
  const start = current * pageSize
  return { current, pages, start, setPage, items: rows.slice(start, start + pageSize) }
}
