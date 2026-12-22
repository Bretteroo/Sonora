import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { localOut } from '../../frontend/src/lib/localOut.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'

export const PAGE_SIZE = 100
export const pageOf = (index) => Math.floor((index - 1) / PAGE_SIZE)
const CACHE_SIZE = 8

function previousQueuePages(older, newer, pinnedPage) {
  const pages = new Map(older)
  for (const [page, items] of newer) {
    if (!items) continue
    pages.delete(page)
    pages.set(page, items)
  }
  while (pages.size > CACHE_SIZE) {
    const oldest = [...pages.keys()].find((page) => page !== pinnedPage)
    pages.delete(oldest)
  }
  return pages
}

export function useQueuePages(zone) {
  const { queueEpochs } = useSystem()
  const uuid = zone?.uuid
  const queueLength = zone?.transport?.queue_length
  const epoch = queueEpochs?.[uuid] || 0
  // Same-length edits to the browser queue replace its local list without a speaker event.
  const localItems = zone?.local ? localOut.state.queue : null
  const [mutation, setMutation] = useState(0)
  const [cache, setCache] = useState(() => ({ revision: null, pages: new Map(), previousPages: new Map() }))
  const pinnedPage = useRef(-1)
  const readingRooms = useRef(new Set())
  const [readNumber, setReadNumber] = useState(0)
  const revision = useMemo(() => ({}), [uuid, epoch, mutation, queueLength, localItems])
  const liveRevision = useRef(null)
  useLayoutEffect(() => {
    liveRevision.current = revision
    return () => { liveRevision.current = null }
  }, [revision])

  const pages = cache.revision === revision ? cache.pages : null
  const cachedTotal = cache.uuid === uuid ? cache.total : null
  const total = (pages ? cachedTotal ?? queueLength : queueLength ?? cachedTotal) ?? 0
  const previousPages = useMemo(() => {
    if (cache.uuid !== uuid || cache.total !== total) return null
    return pages ? cache.previousPages : previousQueuePages(cache.previousPages, cache.pages, pinnedPage.current)
  }, [cache, uuid, total, pages])

  const loadPage = useCallback((page) => {
    // A changed queue can replace the pending page, but the speaker only gets one read at a time.
    // On completion both consumers can request whichever page they still need.
    if (!uuid || liveRevision.current !== revision || readingRooms.current.has(uuid)) return
    readingRooms.current.add(uuid)
    const offset = page * PAGE_SIZE
    const finish = (result) => {
      readingRooms.current.delete(uuid)
      if (!liveRevision.current) return
      setReadNumber((number) => number + 1)
      if (liveRevision.current !== revision) return
      setCache((previous) => {
        const rows = result?.items || []
        const total = result ? (result.total ?? offset + rows.length)
          : previous.uuid === uuid ? previous.total : queueLength
        const unchanged = previous.revision === revision && previous.total === total
        const previousPages = unchanged ? previous.previousPages
          : previous.uuid === uuid && previous.total === total
            ? previousQueuePages(previous.previousPages, previous.pages, pinnedPage.current) : new Map()
        const pages = new Map(unchanged ? previous.pages : [])
        const expected = Math.min(PAGE_SIZE, Math.max(0, total - offset))
        pages.set(page, result && rows.length >= expected ? rows : null)
        if (pages.size > CACHE_SIZE) {
          const oldest = [...pages.keys()].find((index) => index !== pinnedPage.current)
          pages.delete(oldest)
        }
        return { uuid, revision, pages, previousPages, total }
      })
    }
    api.queue(uuid, { start: offset, count: PAGE_SIZE }).then(finish, () => finish(null))
  }, [uuid, revision, queueLength])

  const retryPage = (page) => {
    setCache((previous) => {
      if (previous.revision !== revision || previous.pages.get(page) !== null) return previous
      const pages = new Map(previous.pages)
      pages.delete(page)
      return { ...previous, pages }
    })
  }

  return { revision, pages, previousPages, total, loadPage, retryPage, pinnedPage, readNumber,
    invalidate: () => setMutation((number) => number + 1) }
}
