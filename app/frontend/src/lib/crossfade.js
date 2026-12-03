import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// A picture that changes fades across to the next one. The way of it: a copy
// of the element as it stands is laid exactly over it, the element under the
// copy takes its new picture, and the copy fades away. Nothing about the
// element's own markup changes, so each theme's rules for it go on applying,
// to the copy as well.

export const FADE_MS = 450

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// The copy of `node`, in place over it, or null where there is nothing to
// copy or the copy would not sit where the element does (the change is then
// made at once, as it always was). `go` starts the fade, `drop` takes the
// copy away unfaded.
export function ghostOf(node) {
  const parent = node?.parentNode
  if (!parent || !node.isConnected || typeof node.animate !== 'function' || still()) return null
  const box = node.getBoundingClientRect()
  if (!box.width || !box.height) return null
  const made = getComputedStyle(node)
  const copy = node.cloneNode(true)
  copy.removeAttribute('id')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('data-ghost', '')
  Object.assign(copy.style, {
    position: 'absolute', left: '0px', top: '0px', right: 'auto', bottom: 'auto', margin: '0',
    width: made.width, height: made.height, pointerEvents: 'none', transition: 'none',
  })
  node.after(copy)
  // An ancestor may be drawn scaled, and a box's edges are then not in the
  // units its own left and top are.
  const frame = parent.getBoundingClientRect()
  const scale = parent.offsetWidth ? frame.width / parent.offsetWidth || 1 : 1
  const off = (at) => ({ x: box.left - at.left, y: box.top - at.top })
  const first = off(copy.getBoundingClientRect())
  copy.style.left = `${first.x / scale}px`
  copy.style.top = `${first.y / scale}px`
  const left = off(copy.getBoundingClientRect())
  const landed = copy.getBoundingClientRect()
  if (Math.abs(left.x) > 1.5 || Math.abs(left.y) > 1.5
      || Math.abs(landed.width - box.width) > 1.5 || Math.abs(landed.height - box.height) > 1.5) {
    copy.remove()
    return null
  }
  // An ancestor that clips the element (a rounded frame around a cover) does
  // not clip the copy when the copy is placed against a box further out, and
  // the copy then showed square over the rounded picture. It is given that
  // ancestor's shape itself.
  for (let up = parent; up && up !== copy.offsetParent && up.nodeType === 1; up = up.parentNode) {
    const style = getComputedStyle(up)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    const clip = up.getBoundingClientRect()
    const edge = (n) => `${Math.max(0, n) / scale}px`
    const radii = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius]
      .map((r) => r.split(' ')[0]).join(' ')
    copy.style.clipPath = `inset(${edge(clip.top - landed.top)} ${edge(landed.right - clip.right)} ${edge(landed.bottom - clip.bottom)} ${edge(clip.left - landed.left)} round ${radii})`
    break
  }
  let gone = false
  const drop = () => { gone = true; copy.remove() }
  const go = (over) => {
    // The picture underneath may need a moment to be drawn; the copy covers
    // it until it has.
    const ready = typeof over?.decode === 'function' ? over.decode().catch(() => {}) : Promise.resolve()
    ready.then(() => {
      if (gone || !copy.isConnected) return
      const fade = copy.animate([{ opacity: 0 }], { duration: FADE_MS, easing: 'ease-in-out', fill: 'forwards' })
      fade.onfinish = drop
      fade.oncancel = drop
    })
  }
  return { go, drop }
}

// `value` as it should be drawn on the element `ref` holds: the same value,
// one step late, so that the element can be copied as it stood before the
// value changes it. With `on` false it is `value` itself.
export function useCrossfade(ref, value, on = true) {
  const [shown, setShown] = useState(value)
  const ghost = useRef(null)
  useEffect(() => {
    if (!on || Object.is(value, shown)) return
    ghost.current?.drop()
    ghost.current = ghostOf(ref.current)
    setShown(value)
  }, [value, on])   // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const made = ghost.current
    ghost.current = null
    made?.go(ref.current)
  }, [shown])       // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => ghost.current?.drop(), [])
  return on ? shown : value
}

// A picture's address once the picture has arrived, and the last one until
// then: a new track's cover takes a moment to load, even when it is the same
// cover under another address. One that will not load is passed on as it is.
export function useLoadedPicture(url) {
  const [shown, setShown] = useState(url)
  useEffect(() => {
    if (!url) { setShown(''); return undefined }
    let live = true
    const picture = new Image()
    const done = () => { if (live) setShown(url) }
    picture.onload = done
    picture.onerror = done
    picture.src = url
    if (picture.complete) done()
    return () => { live = false }
  }, [url])
  return shown
}

// Of a track's pictures (the speaker's copy first, the service's own after
// it), the address of whichever arrives first, and the last track's until
// one has. A speaker starting a track can take seconds over its copy while
// the service's is there at once, and the two are the same cover. The choice
// stands for the track, so nothing drawn from it changes twice.
export function useFirstPicture(urls) {
  const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean)
  const lead = list[0] || ''
  const [got, setGot] = useState({ lead, url: lead })
  const settled = got.lead === lead
  const wanted = list.join('\n')
  useEffect(() => {
    if (!lead) { setGot({ lead: '', url: '' }); return undefined }
    if (settled) return undefined
    let live = true
    let lost = 0
    const take = (url) => { if (live) setGot((g) => (g.lead === lead ? g : { lead, url })) }
    for (const url of list) {
      const picture = new Image()
      picture.fetchPriority = 'high'
      picture.onload = () => take(url)
      // One that will not load is passed on as it is, once none will.
      picture.onerror = () => { lost += 1; if (lost === list.length) take(lead) }
      picture.src = url
    }
    return () => { live = false }
  }, [wanted, settled])   // eslint-disable-line react-hooks/exhaustive-deps
  return got.url
}
