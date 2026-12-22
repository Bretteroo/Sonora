import { focusPlayerPanel } from './panelNavigation.js'
import { isManagedTextField } from './textEntry.js'
import { useEffect } from 'react'

const DIRECTIONS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="button"][tabindex]',
  '[role="menuitem"][tabindex]',
].join(',')

const VERTICAL_NAV_TEXT_ENTRY = [
  'input:not([type])',
  'input[type="text"]',
  'input[type="search"]',
  'input[type="email"]',
  'input[type="password"]',
  'input[type="tel"]',
  'input[type="url"]',
].join(',')

const TEXT_ENTRY = [
  'input:not([type])',
  'input[type="text"]',
  'input[type="search"]',
  'input[type="email"]',
  'input[type="password"]',
  'input[type="tel"]',
  'input[type="url"]',
  'input[type="number"]',
  'input[type="date"]',
  'input[type="datetime-local"]',
  'input[type="month"]',
  'input[type="week"]',
  'input[type="radio"]',
  'textarea',
  'select',
].join(',')

function isFocusable(element) {
  if (element.tabIndex < 0 || element.matches(':disabled') ||
      (element.matches('[aria-disabled="true"]') && !element.hasAttribute('data-tenfoot-focus-disabled')) ||
      element.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  const style = window.getComputedStyle(element)
  return style.visibility !== 'hidden' && style.display !== 'none' && element.getClientRects().length > 0
}

function center(element) {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

function candidates(scope, selector = FOCUSABLE) {
  return Array.from(scope.querySelectorAll(selector)).filter(isFocusable)
}

export function topTenfootLayer() {
  return [...document.querySelectorAll('.tf-layer > .tf-sheet, .tf-menu, .scene-menu')].findLast((layer) =>
    layer.getClientRects().length > 0)
}

export function isTenfootTextEntry(element) {
  return element instanceof HTMLElement && (element.isContentEditable || (element.matches(TEXT_ENTRY) && !element.matches('.tf-tp-box[readonly]') && !isManagedTextField(element)))
}

function renderedRows(elements) {
  const sorted = elements.filter(isFocusable).sort((a, b) => center(a).y - center(b).y || center(a).x - center(b).x)
  const rows = []
  for (const element of sorted) {
    const y = center(element).y
    let row = rows.find((current) => Math.abs(current.y - y) <= 10)
    if (!row) {
      row = { y, elements: [] }
      rows.push(row)
    }
    row.elements.push(element)
  }
  return rows.sort((a, b) => a.y - b.y).map((row) => row.elements.sort((a, b) => center(a).x - center(b).x))
}

export function renderedControlRows(scope) {
  return renderedRows(candidates(scope))
}

function moveHorizontal(event, elements, active, wrap = false) {
  const row = elements.filter(isFocusable).sort((a, b) => center(a).x - center(b).x)
  const index = row.indexOf(active)
  if (index < 0 || row.length < 2) return false
  const next = index + (event.key === 'ArrowRight' ? 1 : -1)
  const target = row[next] || (wrap ? row[(next + row.length) % row.length] : null)
  if (!target) return false
  event.preventDefault()
  target.focus()
  return true
}

function playerRowMemoryKey(active) {
  if (active.closest('.tf-player-bottom-row [data-tenfoot-control]')) return 'bottom'
  if (active.closest('.tf-player-action-row [data-tenfoot-control]')) return 'actions:last'
  return null
}

function focusRemembered(player, memory, key, row, fallback) {
  const remembered = memory.get(player)?.get(key)
  const target = row.includes(remembered) && isFocusable(remembered) ? remembered : fallback
  if (!target) return false
  target.focus()
  return true
}

function usePlayerNavigation(event, player, active, focus, rowMemory) {
  const bottomControls = candidates(player, '.tf-player-bottom-row [data-tenfoot-control]')
  const controls = candidates(player, '.tf-player-action-row [data-tenfoot-control]')
  const focusLastBottom = () => focusRemembered(player, rowMemory, 'bottom', bottomControls, bottomControls[0])
  const focusLastAction = () => {
    const remembered = rowMemory.get(player)?.get('actions:last')
    const target = controls.includes(remembered) && isFocusable(remembered) ? remembered : controls[0]
    return focus(target)
  }

  const bottomControl = active.closest('.tf-player-bottom-row [data-tenfoot-control]')
  const action = active.closest('.tf-player-action-row [data-tenfoot-control]')
  if (bottomControl) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      return moveHorizontal(event, bottomControls, active, true)
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      focusLastAction()
      return true
    }
  }

  if (action) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const row = renderedRows(controls).find((elements) => elements.includes(action))
      return moveHorizontal(event, row || controls, action, true)
    }
    if (event.key === 'ArrowUp' && focusPlayerPanel(player)) {
      event.preventDefault()
      return true
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      focusLastBottom()
      return true
    }
  }

  return false
}

function genericNavigation(event, active, scope, allowVerticalTextNavigation = false) {
  const verticalTextNavigation = allowVerticalTextNavigation &&
    (event.key === 'ArrowUp' || event.key === 'ArrowDown') && active.matches(VERTICAL_NAV_TEXT_ENTRY)
  if (active instanceof HTMLElement && (
    active.isContentEditable
    || (isTenfootTextEntry(active) && !verticalTextNavigation)
    || (active.matches('input[type="range"]') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight'))
  )) return
  const available = candidates(scope)
  if (available.length === 0) return
  if (!(active instanceof HTMLElement) || !available.includes(active)) {
    event.preventDefault()
    available[0].focus()
    return
  }
  const origin = center(active)
  const delta = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
  }[event.key]
  let nearest = null
  let nearestScore = Infinity
  for (const candidate of available) {
    if (candidate === active) continue
    const point = center(candidate)
    const dx = point.x - origin.x
    const dy = point.y - origin.y
    const primary = dx * delta.x + dy * delta.y
    if (primary <= 1) continue
    const cross = Math.abs(dx * delta.y - dy * delta.x)
    const score = primary + cross * 2
    if (score < nearestScore) {
      nearest = candidate
      nearestScore = score
    }
  }
  if (nearest) {
    event.preventDefault()
    nearest.focus()
  }
}

export function useTenfootNavigation() {
  useEffect(() => {
    let mainFocus = null
    const rowMemory = new WeakMap()
    const rememberMainFocus = (event) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const player = target.closest('.tf-player')
      if (player && isFocusable(target)) {
        const key = playerRowMemoryKey(target)
        if (key) {
          let remembered = rowMemory.get(player)
          if (!remembered) { remembered = new Map(); rowMemory.set(player, remembered) }
          remembered.set(key, target)
        }
      }
      if (!target.matches(FOCUSABLE) || target.closest('[data-tenfoot-panel], .tf-player-side')) return
      if (player && isFocusable(target)) {
        mainFocus = target
      }
    }

    const focus = (element) => {
      if (!element || !isFocusable(element)) return false
      element.focus()
      return true
    }

    const focusMain = (side) => {
      const player = side.closest('.tf-player')
      if (!player) return
      if (mainFocus && player.contains(mainFocus) && !side.contains(mainFocus) && focus(mainFocus)) return
      focus(candidates(player, '.tf-player-main button, .tf-player-main input, .tf-player-main [tabindex]')[0])
    }

    const focusPlayerControl = (event) => {
      const player = event.target
      if (!(player instanceof HTMLElement) || !player.matches('.tf-player')) return
      if (event.detail === 'main' && mainFocus && player.contains(mainFocus) && focus(mainFocus)) return
      const controls = candidates(player, '.tf-player-action-row [data-tenfoot-control]')
      focusRemembered(player, rowMemory, 'actions:last', controls, controls[0])
    }

    const onKeyDown = (event) => {
      const active = document.activeElement
      if (!(active instanceof HTMLElement) || event.defaultPrevented || event.isComposing) return
      // Menus and sheets own dismissal. The player fallback is only for a
      // panel that lost focus, such as when a refreshed row was removed.
      if (event.key === 'Backspace') {
        if (isTenfootTextEntry(active) || topTenfootLayer()) return
        const player = document.querySelector('.tf-player')
        if (active !== document.body || !player?.querySelector('[data-tenfoot-panel]')) return
        event.preventDefault()
        if (!event.repeat) player.dispatchEvent(new Event('tenfoot:panel-back'))
        return
      }
      if (!DIRECTIONS.has(event.key) || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return

      const specialScope = topTenfootLayer() || active.closest('[role="menu"], [aria-modal="true"]')
      if (specialScope && !specialScope.matches('.tf-player')) {
        genericNavigation(event, active, specialScope)
        return
      }

      const player = active.closest('.tf-player')
      if (player && usePlayerNavigation(event, player, active, focus, rowMemory)) return
      const browse = active.closest('[data-tenfoot-panel="browse"]')
      if (browse) {
        genericNavigation(event, active, browse, true)
        return
      }
      if (player && active.closest('.tf-player-side') && event.key === 'ArrowUp') {
        event.preventDefault()
        focusMain(active.closest('.tf-player-side'))
        return
      }
      const scope = specialScope || document.querySelector('[aria-modal="true"]') || document.body
      genericNavigation(event, active, scope)
    }

    document.addEventListener('focusin', rememberMainFocus)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('tenfoot:focus-player-control', focusPlayerControl)
    return () => {
      document.removeEventListener('focusin', rememberMainFocus)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('tenfoot:focus-player-control', focusPlayerControl)
    }
  }, [])
}
