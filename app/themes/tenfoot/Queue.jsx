import { usePanelNavigation } from './panelNavigation.js'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import Art from '../../frontend/src/components/Art.jsx'
import { suggestedQueueName } from '../../frontend/src/lib/playlistName.js'
import * as I from './icons.jsx'
import { IconButton, Confirm, Empty, Menu, MenuItem } from './m3.jsx'
import { StandardPanelTitle, StandardSelectionBar, StandardRowOptions, panelEntryHeaderRow, movePanelFocus, StandardRowMoveButton, preferredVisiblePanelRow, finishPendingRowFocus, revealPanelRow } from './StandardPanel.jsx'
import Scrollbar from './Scrollbar.jsx'
import { useCompactTabletPanels } from './layout.js'
import { PAGE_SIZE, pageOf } from './useQueuePages.js'
import { isConnectSession } from '../../frontend/src/lib/transport.js'

function activateCheckboxOnEnter(event) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  if (!event.repeat) event.currentTarget.click()
}

// All tracks occupy a slot in the scroll range, even before their page is loaded.
const ROW_HEIGHT = 80
const PHONE_ROW_HEIGHT = 46
const TABLET_ROW_HEIGHT = 56
const OVERSCAN = 4
const rowAt = (list, index) => list.querySelector(`.tf-qrow[data-queue-index="${index}"]`)
const focusWithoutScroll = (element) => element?.focus({ preventScroll: true })
const available = (scope, selector) => [...scope.querySelectorAll(selector)].filter((element) => !element.disabled)

function visibleRow(list, remembered) {
  return preferredVisiblePanelRow(list, list.querySelectorAll('.tf-qrow'),
    (row) => Number(row.dataset.queueIndex) === remembered, (row) => row.hasAttribute('aria-current'))
}

function QueueList({ zone, queue, rows, total, rowHeight, onEdited, onMessage, onFavoritesChanged, onAddToPlaylist, selection, onSelectionChange, selectionMenu, setSelectionMenu, editInFlight, onMove, onSelectionAction, busy }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const inUse = (tr.source === 'queue' && !isConnectSession(tr)) || tr.source === 'external_session'
  const current = inUse ? (tr.track_number || 0) : 0
  const updateSelection = onSelectionChange

  useLayoutEffect(() => {
    if (selectionMenu && (!selectionMenu.isConnected || !selection.size || busy)) {
      if (selectionMenu.isConnected) focusWithoutScroll(selectionMenu)
      setSelectionMenu(null)
    }
  })

  const play = async (n) => {
    const done = await actions.seekTrack(zone.uuid, n)
    if (done !== null && tr.state !== 'PLAYING') actions.play(zone.uuid)
  }
  const remove = async (n, after = null) => {
    if (editInFlight.current) return
    editInFlight.current = true
    try {
      const targets = selection.has(n) ? [...selection.keys()].sort((a, b) => b - a) : [n]
      const removed = []
      for (const index of targets) {
        if (!await actions.removeFromQueue(zone.uuid, index)) break
        removed.push(index)
      }
      const remaining = total - removed.length
      queue.reload(after && {
        ...after,
        index: Math.min(remaining, after.index - removed.filter((index) => index < after.index).length),
        waitForFresh: true,
      })
      onEdited?.()
    } finally {
      editInFlight.current = false
    }
  }
  const toggle = (n, item) => updateSelection((previous) => {
    const next = new Map(previous)
    if (next.has(n)) next.delete(n)
    else next.set(n, item)
    return next
  })
  const addFavorites = async (items) => {
    const added = []
    const existing = []
    for (const item of items) {
      const result = await actions.addFavoriteItem(zone.uuid, {
        uri: item.uri,
        metadata: item.metadata || '',
        title: item.title,
        art: item.art || '',
        description: item.description || '',
      })
      if (result) (result.exists ? existing : added).push(result.title || item.title)
    }
    const report = (key, titles) => {
      if (titles.length) onMessage?.(t(key, { title: titles.length === 1 ? titles[0] : t.plural('common.items', titles.length) }))
    }
    report('desk.info.alreadyFavorite', existing)
    report('desk.info.addedFavorite', added)
    if (added.length) onFavoritesChanged?.()
  }
  const selectedItems = selectionMenu ? [...selection].sort(([a], [b]) => a - b).map(([, item]) => item) : []
  const canAddSelected = !zone?.local && selectedItems.length > 0 && selectedItems.every((item) => item.uri)
  const closeSelectionMenu = (deferFocus = false) => {
    const index = [...selection.keys()].at(-1)
    setSelectionMenu(null)
    onSelectionAction(index, deferFocus)
    return { index, action: 'select', origin: document.activeElement }
  }

  if (!zone) return null
  return (
    <div className="tf-qlist" style={{ height: total * rowHeight, '--tf-queue-row-height': `${rowHeight}px` }}>
      {rows.map(({ index: n, item }) => {
        const top = (n - 1) * rowHeight
        if (!item) return <div key={n} className="tf-queue-placeholder" style={{ top }} aria-hidden="true"><span /></div>
        const isCurrent = n === current
        const moveUpDisabled = n === 1
        const moveDownDisabled = n === total
        return (
          <div key={n} className="tf-qrow" role="group" tabIndex={0} style={{ top }}
               aria-label={item.title} data-queue-index={n} aria-current={isCurrent || undefined} data-checked={selection.has(n) || undefined}
               onClick={(event) => focusWithoutScroll(event.currentTarget)}>
            <span className="tf-qrow-select" onClick={(event) => event.stopPropagation()}>
              <label className="tf-check">
                <input type="checkbox" checked={selection.has(n)} onChange={() => toggle(n, item)} onKeyDown={activateCheckboxOnEnter}
                       aria-label={`${t('desk.browse.select')}: ${item.title}`} />
                <span aria-hidden="true"><I.Check /></span>
              </label>
            </span>
            <IconButton size="xs" label={t('common.play')} data-tenfoot-queue-action="play"
                        onClick={(event) => { event.stopPropagation(); play(n) }}><I.Play /></IconButton>
            <span className="tf-qrow-art">
              <Art src={item.art} size={40} fallback="track" />
              {isCurrent && <span className="tf-bars" data-on={tr.state === 'PLAYING' || undefined} aria-hidden="true"><i /><i /><i /><i /></span>}
            </span>
            <span className="tf-qrow-text">
              <span className="tf-qrow-title">{item.title}</span>
              <span className="tf-qrow-sub">{[item.artist, item.album].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="tf-qrow-tools" onClick={(event) => event.stopPropagation()}>
              <StandardRowMoveButton direction={1} unavailable={moveDownDisabled} data-tenfoot-queue-action="move-down"
                onMove={(origin) => onMove(n, n + 2, { index: n + 1, action: 'move-down', origin })} />
              <StandardRowMoveButton direction={-1} unavailable={moveUpDisabled} data-tenfoot-queue-action="move-up"
                onMove={(origin) => onMove(n, n - 1, { index: n - 1, action: 'move-up', origin })} />
              <StandardRowOptions data-tenfoot-queue-action="options" suspended={busy} actions={[
                { id: 'playlist', label: t('desk.favorites.addToSonosPlaylist'), icon: <I.Playlist />,
                  disabled: !onAddToPlaylist || zone.local || !item.uri,
                  select: () => onAddToPlaylist?.(item) },
                { id: 'favorite', label: t('desk.actions.addFavorite'), icon: <I.Star />,
                  disabled: zone.local || !item.uri, select: () => addFavorites([item]) },
                { id: 'remove', label: t(item.kind === 'podcast' ? 'desk.queue.removeEpisode' : 'desk.queue.removeSong'),
                  icon: <I.Trash />, danger: true, buttonProps: { 'data-tenfoot-queue-action': 'remove' }, select: (origin) => remove(n, { index: n, action: 'options', origin }) },
              ]} />
            </span>
          </div>
        )
      })}
      {selectionMenu && (
        <Menu className="tf-standard-selection-menu" anchor={selectionMenu} title={t('tf.selected', { count: selectedItems.length })} onClose={() => setSelectionMenu(null)}>
          <MenuItem icon={<I.Close />} onSelect={() => {
            closeSelectionMenu()
            updateSelection(new Map())
          }}>{t('desk.actions.unselectAll')}</MenuItem>
          <MenuItem icon={<I.Playlist />} disabled={!onAddToPlaylist || !canAddSelected} onSelect={() => {
            closeSelectionMenu()
            onAddToPlaylist(selectedItems)
          }}>{t('desk.favorites.addToSonosPlaylist')}</MenuItem>
          <MenuItem icon={<I.Star />} disabled={!canAddSelected} onSelect={() => {
            const picks = selectedItems
            closeSelectionMenu()
            addFavorites(picks)
          }}>{t('desk.actions.addFavorite')}</MenuItem>
          <MenuItem icon={<I.Trash />} danger onSelect={() => {
            const after = closeSelectionMenu(true)
            remove(after.index, after)
          }}>{t('tf.removeSelected', { count: selectedItems.length })}</MenuItem>
        </Menu>
      )}
    </div>
  )
}

export function QueuePlayerPanel({ zone, queue, compactPhone, onBack, onClose, onMessage, onFavoritesChanged, onAddToPlaylist, onEdited }) {
  const { t } = useI18n()
  const { actions } = useSystem()
  const panelRef = useRef(null)
  const listRef = useRef(null)
  const selectAllRef = useRef(null)
  const lastFocusedRow = useRef(null)
  const waitingForVisibleRow = useRef(false)
  const lastAction = useRef(null)
  const pending = useRef(null)
  const initialReveal = useRef(true)
  const openingFocus = useRef(null)
  const editInFlight = useRef(false)
  const [moveRequest, setMoveRequest] = useState(null)
  const liveRevision = useRef(null)
  const rowHadFocus = useRef(false)
  const [viewport, setViewport] = useState({ first: 1, count: 1 })
  const compactTablet = useCompactTabletPanels()
  const rowHeight = compactPhone ? PHONE_ROW_HEIGHT : compactTablet ? TABLET_ROW_HEIGHT : ROW_HEIGHT
  const previousRowHeight = useRef(rowHeight)
  const [pinned, setPinned] = useState(0)
  const [target, setTarget] = useState(0)
  const [selection, setSelection] = useState(() => new Map())
  const [selectionMenu, setSelectionMenu] = useState(null)

  const tr = zone?.transport || {}
  const inUse = (tr.source === 'queue' && !isConnectSession(tr)) || tr.source === 'external_session'
  const current = inUse ? (tr.track_number || 0) : 0
  const uuid = zone?.uuid
  const { revision, pages, previousPages, total, loadPage, retryPage, pinnedPage, readNumber, invalidate } = queue
  const first = Math.max(1, Math.min(viewport.first, total - viewport.count + 1))
  const start = Math.max(1, first - OVERSCAN)
  const end = Math.min(total, first + viewport.count + OVERSCAN)
  const desiredPages = new Set()
  if (target > 0 && target <= total) desiredPages.add(pageOf(target))
  if (initialReveal.current && current > 0 && current <= total) {
    desiredPages.add(pageOf(current))
  } else {
    desiredPages.add(pageOf(first))
    for (let page = pageOf(start); page <= pageOf(end); page++) desiredPages.add(page)
  }
  if (pinned > 0 && pinned <= total) desiredPages.add(pageOf(pinned))
  const refreshingMove = moveRequest?.refreshing && moveRequest.uuid === uuid
  if (refreshingMove && moveRequest.index <= total) desiredPages.add(pageOf(moveRequest.index))
  const nextPage = [...desiredPages].find((page) => !pages?.has(page))
  const failedMovePage = refreshingMove ? [...desiredPages].find((page) => pages?.get(page) === null) : undefined
  // Keep the previous rows together until the visible pages and focus destination have refreshed.
  const holdRows = refreshingMove && (nextPage !== undefined || failedMovePage !== undefined)
  const displayPage = (page) => {
    if (holdRows && previousPages?.get(page)) return previousPages.get(page)
    return pages?.has(page) ? pages.get(page) : previousPages?.get(page)
  }
  const itemAt = (index) => displayPage(pageOf(index))?.[(index - 1) % PAGE_SIZE]
  const visibleFailure = displayPage(pageOf(first)) === null
  const visibleLoading = !itemAt(first) && !visibleFailure && (total > 0 || !pages?.has(0))
  const targetFailure = target > 0 && displayPage(pageOf(target)) === null
  const targetLoading = target > 0 && !itemAt(target) && !targetFailure
  const staleRows = [...desiredPages].some((page) => !pages?.has(page) && previousPages?.has(page))
  const queueBusy = Boolean(moveRequest) || staleRows

  useLayoutEffect(() => {
    liveRevision.current = revision
    setSelection(new Map())
    return () => { liveRevision.current = null }
  }, [revision])

  useLayoutEffect(() => { setSelection(new Map()) }, [total])
  useLayoutEffect(() => () => { pinnedPage.current = -1 }, [pinnedPage])

  useEffect(() => {
    if (nextPage !== undefined) loadPage(nextPage)
  }, [loadPage, nextPage, readNumber])

  const readViewport = () => {
    const list = listRef.current
    if (!list) return
    const first = Math.floor(list.scrollTop / rowHeight) + 1
    const count = Math.max(1, Math.ceil(list.clientHeight / rowHeight))
    setViewport((previous) => previous.first === first && previous.count === count ? previous : { first, count })
  }

  useLayoutEffect(() => {
    const list = listRef.current
    if (previousRowHeight.current !== rowHeight) {
      // Keep the same queue position when crossing the portrait breakpoint.
      list.scrollTop *= rowHeight / previousRowHeight.current
      previousRowHeight.current = rowHeight
    }
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; readViewport() })
    }
    const observer = new ResizeObserver(readViewport)
    observer.observe(list)
    list.addEventListener('scroll', onScroll)
    readViewport()
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [rowHeight])

  useLayoutEffect(() => {
    const list = listRef.current
    const enterVisibleRow = () => {
      initialReveal.current = false
      const row = visibleRow(list, lastFocusedRow.current)
      waitingForVisibleRow.current = !row
      focusWithoutScroll(row || list)
    }
    list.addEventListener('tenfoot:focus-visible-row', enterVisibleRow)
    return () => list.removeEventListener('tenfoot:focus-visible-row', enterVisibleRow)
  }, [])

  useLayoutEffect(() => {
    if (!waitingForVisibleRow.current || document.activeElement !== listRef.current) return
    const row = visibleRow(listRef.current, lastFocusedRow.current)
    if (row) {
      waitingForVisibleRow.current = false
      focusWithoutScroll(row)
    }
  })

  const centerRow = (index) => {
    const list = listRef.current
    list.scrollTop = (index - 1) * rowHeight - (list.clientHeight - rowHeight) / 2
    readViewport()
  }

  useLayoutEffect(() => {
    if (initialReveal.current && total > 0 && listRef.current.clientHeight) {
      initialReveal.current = false
      if (current > 0 && current <= total) {
        centerRow(current)
      }
    }
  }, [total, current, viewport.count])

  const cancelPending = () => {
    if (!pending.current) return
    pending.current = null
    setTarget(0)
  }

  const focusRow = (row, action) => {
    const controls = available(row, '[data-tenfoot-queue-action]')
    const control = action === 'select' ? row.querySelector('input[type="checkbox"]')
      : action === 'options' ? row.querySelector('[data-row-options]:not(:disabled)')
        : action === 'last' ? controls.at(-1) : controls.find((button) => button.dataset.tenfootQueueAction === action)
    revealPanelRow(listRef.current, row)
    readViewport()
    focusWithoutScroll(control || row)
  }

  const enterRow = (index, action, origin, retry = false, restore = false) => {
    if (index < 1 || index > total) {
      if (retry) retryPage(0)
      return
    }
    const row = rowAt(listRef.current, index)
    if (row) {
      cancelPending()
      focusRow(row, action)
      return
    }
    if (retry) retryPage(pageOf(index))
    pending.current = { index, action, origin, revision, uuid, restore }
    setTarget(index)
  }

  const focusQueueBack = () => focusWithoutScroll(panelRef.current?.querySelector('[data-tenfoot-queue-back]'))
  const focusSelectionRow = (index, deferFocus = false) => {
    if (!total) return focusQueueBack()
    const list = listRef.current
    focusWithoutScroll(list)
    if (!deferFocus) enterRow(Math.min(total, index), 'select', list, true)
  }

  const focusLastPlay = (opening) => {
    const list = listRef.current
    if (opening) focusQueueBack()
    if (!total) {
      const back = panelRef.current.querySelector('[data-tenfoot-queue-back]')
      focusWithoutScroll(back)
      openingFocus.current = opening ? back : null
      return
    }
    openingFocus.current = null
    initialReveal.current = false
    if (opening && current > 0 && current <= total) {
      centerRow(current)
      enterRow(current, 'play', document.activeElement, true)
      return
    }
    const remembered = lastFocusedRow.current
    const visible = visibleRow(list, remembered)
    const index = remembered > 0 && remembered <= total ? remembered
      : Number(visible?.dataset.queueIndex) || Math.min(total, Math.ceil(list.scrollTop / rowHeight) + 1)
    enterRow(index, 'play', document.activeElement, true)
  }

  usePanelNavigation(panelRef, { focusEntry: focusLastPlay, back: onBack })
  useLayoutEffect(() => {
    if (openingFocus.current && document.activeElement !== openingFocus.current) openingFocus.current = null
    if (openingFocus.current && total) focusLastPlay(true)
  })

  useLayoutEffect(() => {
    const request = pending.current
    if (request) {
      const index = request.waitForFresh ? Math.min(total, request.index) : request.index
      if (request.waitForFresh && !index && document.activeElement === request.origin) {
        cancelPending()
        focusQueueBack()
        return
      }
      if (request.waitForFresh && index > 0 && target !== index) setTarget(index)
      const row = request.waitForFresh && !pages?.get(pageOf(index)) ? null : rowAt(listRef.current, index)
      const retryFocused = targetFailure && document.activeElement?.closest('.tf-queue-status')
      // Restoring focus after a refresh must survive later updates to the same queue.
      finishPendingRowFocus(request, row, {
        valid: (!request.uuid || request.uuid === uuid) &&
          (!request.revision || request.revision === revision || request.restore) && index <= total,
        alternateFocus: retryFocused,
        cancel: cancelPending,
        focus: focusRow,
      })
    }
    // A queue edit can remove the focused row before its replacement is available.
    if (rowHadFocus.current && document.activeElement === document.body) {
      const index = lastFocusedRow.current
      const action = lastAction.current?.index === index ? lastAction.current.action : null
      const list = listRef.current
      focusWithoutScroll(list)
      if (index > 0 && index <= total) enterRow(index, action, list, false, true)
    }
  })

  useLayoutEffect(() => {
    if (!moveRequest || (moveRequest.uuid === uuid && (!refreshingMove || holdRows))) return
    const { index, action, origin } = moveRequest
    editInFlight.current = false
    setMoveRequest(null)
    if (refreshingMove && document.activeElement === origin) enterRow(index, action, origin)
  })

  const move = async (from, insertBefore, after) => {
    if (editInFlight.current || !pages) return
    editInFlight.current = true
    const request = { ...after, uuid }
    setMoveRequest(request)
    let refreshing = false
    try {
      if (!await actions.reorderQueue(uuid, from, insertBefore) || !panelRef.current || liveRevision.current === null) return
      invalidate()
      setMoveRequest((current) => current === request ? { ...request, refreshing: true } : current)
      refreshing = true
      onEdited?.()
    } catch {
      // The shared queue action reports write failures.
    } finally {
      if (!refreshing) {
        editInFlight.current = false
        setMoveRequest((current) => current === request ? null : current)
      }
    }
  }

  const preventProvisionalAction = (event) => {
    if (!queueBusy || !event.target.closest('.tf-qrow, .tf-player-queue-select-all, .tf-player-queue-head-actions')) return
    event.preventDefault()
    event.stopPropagation()
  }

  const onManualScroll = () => {
    initialReveal.current = false
    if (document.activeElement?.closest('.tf-qrow') && listRef.current.contains(document.activeElement)) {
      focusWithoutScroll(listRef.current)
    }
    cancelPending()
  }

  const reload = (after = null) => {
    if (!panelRef.current) return
    const list = listRef.current
    const restore = after && document.activeElement === after.origin
    if (list.contains(document.activeElement) && document.activeElement !== list) focusWithoutScroll(list)
    cancelPending()
    if (restore) {
      if (!after.index) focusQueueBack()
      else {
        pending.current = { ...after, origin: list }
        setTarget(after.index)
      }
    }
    invalidate()
  }

  const actionOf = (element) => element.matches('input[type="checkbox"]') ? 'select' : element.dataset.tenfootQueueAction

  const onFocus = (event) => {
    const active = event.target
    if (!event.currentTarget.contains(active)) return
    if (active !== pending.current?.origin && !active.closest('.tf-queue-status')) cancelPending()
    const row = active.closest('.tf-qrow')
    rowHadFocus.current = Boolean(row)
    if (row) {
      const index = Number(row.dataset.queueIndex)
      lastFocusedRow.current = index
      pinnedPage.current = pageOf(index)
      setPinned(index)
      if (active !== row) lastAction.current = { index, action: actionOf(active) }
    }
  }

  const onBlur = (event) => {
    if (event.target === listRef.current) waitingForVisibleRow.current = false
    const next = event.relatedTarget
    if (next && !event.currentTarget.contains(next) && !next.closest?.('.tf-menu')) {
      rowHadFocus.current = false
      cancelPending()
    }
  }

  const headerRows = (header) => {
    const controls = available(header, '[data-tenfoot-queue-header-control]').filter((element) => element.getClientRects().length)
    const top = (element) => element.getBoundingClientRect().top
    const rowTop = Math.min(...controls.map(top))
    const topRow = controls.filter((element) => Math.abs(top(element) - rowTop) < 8)
    const bottomRow = controls.filter((element) => !topRow.includes(element))
    const byLeft = (a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left
    const bulkRow = available(header, '.tf-standard-selection-bar button')
      .filter((element) => element.getClientRects().length)
    return compactPhone ? [topRow.sort(byLeft), (bulkRow.length ? bulkRow : bottomRow).sort(byLeft)]
      : [topRow.sort(byLeft), bottomRow.sort(byLeft), bulkRow]
  }

  // Sideways navigation enters the lower header row when it has controls.
  const focusHeaderRowEnd = (header, atStart = false) => {
    const row = panelEntryHeaderRow(headerRows(header))
    focusWithoutScroll(atStart ? row[0] : row[row.length - 1])
  }

  const onKeyDown = (event) => {
    const active = event.target
    const panel = event.currentTarget
    if (event.defaultPrevented || !panel.contains(active)) return
    const section = active.closest('[data-tenfoot-queue-section]')
    const row = active.closest('.tf-qrow')
    const key = event.key
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    if (key === 'Escape' || key === 'Backspace') {
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      cancelPending()
      onBack()
      return
    }
    if (key === 'ArrowDown' && section?.dataset.tenfootQueueSection === 'header' && active === section) {
      event.preventDefault()
      event.stopPropagation()
      const list = listRef.current
      const remembered = lastFocusedRow.current
      if (total > 0) {
        const firstVisible = Math.min(total, Math.ceil(list.scrollTop / rowHeight) + 1)
        enterRow(remembered > 0 && remembered <= total ? remembered : firstVisible, null, active, !event.repeat)
      } else {
        focusWithoutScroll(list)
      }
      return
    }
    if (key === 'Enter') {
      if (active === listRef.current && (editInFlight.current || pending.current?.waitForFresh)) {
        event.preventDefault()
        return
      }
      if (queueBusy && row) { event.preventDefault(); return }
      if (event.repeat || active === row || active === listRef.current) event.preventDefault()
      if (event.repeat) return
      if (active === row) {
        const control = lastAction.current?.index === Number(row.dataset.queueIndex) ? lastAction.current.action : 'play'
        focusRow(row, control, Number(row.dataset.queueIndex))
      } else if (active === listRef.current) {
        listRef.current.dispatchEvent(new Event('tenfoot:focus-visible-row'))
      }
      return
    }
    if (!horizontal && !vertical && key !== 'Home' && key !== 'End') return
    event.preventDefault()
    if (section === listRef.current) {
      if (key === 'Home' || key === 'End') enterRow(key === 'Home' ? 1 : total, null, active, true)
      else if (row && vertical) {
        const index = Number(row.dataset.queueIndex)
        movePanelFocus({
          key, target: active, headerRows: headerRows(panel.querySelector('[data-tenfoot-queue-section="header"]')),
          rowControls: [active], firstRow: index === 1,
          moveRow: (delta) => enterRow(index + delta, actionOf(active), active, !event.repeat),
        })
      } else if (horizontal) {
        const bulkActions = key === 'ArrowLeft' && row && active.matches('input[type="checkbox"]:checked')
          ? panel.querySelector('[data-selection-actions]:not(:disabled)')
          : null
        if (bulkActions) {
          focusWithoutScroll(bulkActions)
          return
        }
        const controls = row && active !== row ? available(row, 'input[type="checkbox"], [data-tenfoot-queue-action]') : []
        const position = controls.indexOf(active)
        if (position !== -1 && key === 'ArrowLeft' && position > 0) focusWithoutScroll(controls[position - 1])
        else if (position !== -1 && key === 'ArrowRight' && position < controls.length - 1) focusWithoutScroll(controls[position + 1])
        else if (key === 'ArrowLeft') focusHeaderRowEnd(panel.querySelector('[data-tenfoot-queue-section="header"]'))
        else focusWithoutScroll(panel.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb'))
      } else if (vertical && active === listRef.current) {
        listRef.current.dispatchEvent(new Event('tenfoot:focus-visible-row'))
      }
    } else if (section?.dataset.tenfootQueueSection === 'header' && active !== section) {
      const thumb = panel.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb')
      movePanelFocus({
        key, target: active, headerRows: headerRows(section), thumb,
        enterList: () => {
          const remembered = lastFocusedRow.current
          if (total > 0) {
            const firstVisible = Math.min(total, Math.ceil(listRef.current.scrollTop / rowHeight) + 1)
            const index = remembered > 0 && remembered <= total ? remembered : firstVisible
            const action = key === 'ArrowDown' && lastAction.current?.index === index ? lastAction.current.action : 'select'
            enterRow(index, action, active, !event.repeat)
          } else focusWithoutScroll(listRef.current)
        },
      })
    }
  }

  const rows = []
  for (let index = start; index <= end; index++) rows.push({ index, item: itemAt(index) })
  for (const index of new Set([pinned, target, refreshingMove ? moveRequest.index : 0])) {
    if (index > 0 && index <= total && (index < start || index > end)) {
      const item = itemAt(index)
      if (item) rows.push({ index, item })
    }
  }
  rows.sort((a, b) => a.index - b.index)

  const loaded = useMemo(() => {
    const items = new Map()
    for (const [page, entries] of pages || []) {
      entries?.forEach((item, index) => items.set(page * PAGE_SIZE + index + 1, item))
    }
    return items
  }, [pages])
  const shownSelection = moveRequest ? new Map() : selection
  const allSelected = useMemo(() => loaded.size > 0 && shownSelection.size >= loaded.size &&
    [...loaded.keys()].every((index) => shownSelection.has(index)), [loaded, shownSelection])
  const partiallySelected = shownSelection.size > 0 && !allSelected
  useLayoutEffect(() => {
    selectAllRef.current.indeterminate = partiallySelected
  }, [partiallySelected])
  const playerQueue = { total, reload }

  const position = current > 0 && current <= total ? `${current}/${total}` : t.plural('desk.queue.songs', total)
  return (
    <div ref={panelRef} className="tf-up-next" data-compact-phone={compactPhone || undefined} role="group" aria-label={t('common.queue')}
         onFocus={onFocus} onBlur={onBlur} onKeyDown={onKeyDown} onClickCapture={preventProvisionalAction}>
      <div className="tf-player-queue-head" data-has-selection={shownSelection.size > 0 || undefined} data-tenfoot-queue-section="header">
        <StandardPanelTitle className="tf-player-queue-title" title={compactPhone
          ? <h2>{t('common.queue')} <small className="tf-player-queue-count">{position}</small></h2>
          : t('common.queue')}
          start={<IconButton label={t('common.back')} onClick={onBack} data-tenfoot-queue-back data-tenfoot-queue-header-control><I.Back /></IconButton>}
          end={<IconButton label={t('common.close')} onClick={onClose} data-tenfoot-queue-exit data-tenfoot-queue-header-control><I.Close /></IconButton>} />
        <div className="tf-player-queue-selection">
          <label className="tf-check tf-player-queue-select-all">
            <input ref={selectAllRef} type="checkbox" data-tenfoot-queue-header-control checked={allSelected} onKeyDown={activateCheckboxOnEnter}
                   onChange={() => { if (loaded.size) setSelection(allSelected ? new Map() : new Map([...selection, ...loaded])) }}
                   aria-checked={partiallySelected ? 'mixed' : allSelected}
                   aria-label={t(allSelected ? 'desk.actions.unselectAll' : 'tf.selectLoadedQueue')} aria-disabled={!loaded.size || undefined} />
            <span aria-hidden="true"><I.Check /></span>
          </label>
          <IconButton label={t('tf.jumpToNowPlaying')} data-tenfoot-queue-header-control
                      aria-controls="tf-player-queue-list" disabled={current <= 0 || current > total}
                      onClick={(event) => {
                        onManualScroll()
                        const origin = event.currentTarget
                        focusWithoutScroll(origin)
                        centerRow(current)
                        enterRow(current, 'play', origin, true)
                      }}><I.Pin /></IconButton>
        </div>
        {(!compactPhone || (zone && !inUse)) && <div className="tf-player-queue-summary">
          {!compactPhone && <span>{position}</span>}
          {zone && !inUse && <span>{t('desk.queue.notInUse')}</span>}
        </div>}
        <div className="tf-player-queue-head-actions">
          <QueueActions zone={zone} queue={playerQueue} onMessage={onMessage} onEdited={onEdited} editInFlight={editInFlight} />
        </div>
        <StandardSelectionBar count={shownSelection.size} open={Boolean(selectionMenu)}
          onOpen={setSelectionMenu} disabled={queueBusy} onClear={() => {
            focusSelectionRow([...shownSelection.keys()].at(-1))
            setSelectionMenu(null)
            setSelection(new Map())
          }} />
      </div>
      <div className="tf-player-queue-area">
        <div className="tf-player-queue" ref={listRef} id="tf-player-queue-list" tabIndex={-1} role="group"
             aria-label={t('common.queue')} aria-busy={queueBusy || undefined} data-tenfoot-queue-section="queue"
             onWheel={onManualScroll} onTouchMove={onManualScroll}>
          <QueueList zone={zone} queue={playerQueue} rows={rows} editInFlight={editInFlight}
                     total={total} rowHeight={rowHeight} onMove={move} onEdited={onEdited} onMessage={onMessage} onFavoritesChanged={onFavoritesChanged} busy={queueBusy}
                     onAddToPlaylist={onAddToPlaylist} selection={shownSelection} onSelectionChange={setSelection}
                     selectionMenu={selectionMenu} setSelectionMenu={setSelectionMenu} onSelectionAction={focusSelectionRow} />
          {!total && !visibleLoading && !visibleFailure &&
            <Empty icon={<I.Queue />} title={t('common.queueIsEmpty')} body={t('tf.queueEmptyBody')} />}
        </div>
        <Scrollbar viewportRef={listRef} viewportId="tf-player-queue-list" label={t('common.queue')} content={total}
                   disabled={!total}
                   onArrowLeft={() => {
                     const remembered = lastFocusedRow.current
                     const row = visibleRow(listRef.current, remembered)
                     const index = Number(row?.dataset.queueIndex) || Math.min(total, Math.ceil(listRef.current.scrollTop / rowHeight) + 1)
                     enterRow(index, 'last', document.activeElement, true)
                   }}
                   onArrowRight={() => focusHeaderRowEnd(panelRef.current.querySelector('[data-tenfoot-queue-section="header"]'), true)}
                   onReturn={() => listRef.current?.dispatchEvent(new Event('tenfoot:focus-visible-row'))} onManualScroll={onManualScroll} />
        <div className="tf-queue-status" role="status">
          {failedMovePage !== undefined ? (
            <button type="button" onClick={() => {
              const list = listRef.current
              focusWithoutScroll(list)
              setMoveRequest({ ...moveRequest, origin: list })
              retryPage(failedMovePage)
            }}>{t('tf.retryQueue')}</button>
          ) : (visibleFailure || targetFailure) ? (
            <button type="button" onClick={() => {
              const index = targetFailure ? target : first
              const request = pending.current
              focusWithoutScroll(listRef.current)
              enterRow(index, request?.restore && request.index === index ? request.action : null, listRef.current, true, request?.restore)
            }}>{t('tf.retryQueue')}</button>
          ) : (visibleLoading || targetLoading || staleRows) ? t('desk.browse.loading') : null}
        </div>
      </div>
    </div>
  )
}

function QueueActions({ zone, queue, onMessage, onEdited, editInFlight }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const [confirmClear, setConfirmClear] = useState(false)
  const [saving, setSaving] = useState(false)
  const canEdit = Boolean(zone && queue.total)
  const disabledProps = { 'aria-disabled': !canEdit || undefined }
  return (
    <>
      <IconButton label={t('desk.queue.save')} {...disabledProps} data-tenfoot-queue-header-control
                  onClick={() => { if (canEdit) setSaving(true) }}><I.Playlist /></IconButton>
      <IconButton label={t('desk.queue.clear')} {...disabledProps} data-tenfoot-queue-header-control
                  onClick={() => { if (canEdit) setConfirmClear(true) }}><I.Trash /></IconButton>
      {confirmClear && (
        <Confirm title={t('desk.queue.clear')} body={t('win.queue.confirmClear')} action={t('win.queue.clearAction')} danger icon={<I.Trash />}
                 onClose={() => setConfirmClear(false)}
                 onConfirm={async () => {
                   setConfirmClear(false)
                   if (editInFlight.current) return
                   editInFlight.current = true
                   try {
                     if (await actions.clearQueue(zone.uuid)) {
                       queue.reload()
                       onEdited?.()
                     }
                   } finally {
                     editInFlight.current = false
                   }
                 }} />
      )}
      {saving && (
        <Confirm title={t('desk.queue.saveTitle')} body={t('desk.queue.saveBody')} action={t('desk.queue.save')} icon={<I.Playlist />}
                 input={{ initial: suggestedQueueName(t, zone), explicitEdit: true, placeholder: t('desk.queue.saveHint'), allowSame: true, label: t('desk.queue.saveHint') }}
                 onClose={() => setSaving(false)}
                 onConfirm={async (title) => {
                   setSaving(false)
                   const done = await actions.saveQueue(zone.uuid, title)
                   if (done) onMessage?.(t('tf.queueSaved', { title }))
                 }} />
      )}
    </>
  )
}
