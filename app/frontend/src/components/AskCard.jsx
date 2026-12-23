import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { guardAboutText } from '../lib/aboutGuard.js'
import icon from '../assets/sonora.png'
import './about.css'

// A question of Sonora's own, in any theme: About Sonora's window, made of the
// same parts and put in the same place, inside the theme's own root, so it is
// whatever that theme has made of About. What it was asked from stays open
// behind it.
//
// `choices` are { label, onChoose }; the last is the way out, which the close
// button and Escape take too, and which holds the keyboard as the card opens.

// The theme's root: the first thing the page draws that has a class to be
// styled by. Not there yet as a page starts, and a new one when the theme changes.
const themeRoot = () => document.querySelector('#root > [class]')
const LOOK_MS = 200

// The keys are the card's while it is up: a theme's own would act on what is
// behind it, and Escape close the page it was asked from. Some themes listen at
// the window ahead of everything in it, so this does too, from before any
// theme is drawn.
let take = null
for (const kind of ['keydown', 'keyup']) {
  window.addEventListener(kind, (event) => {
    if (!take) return
    event.stopImmediatePropagation()
    if (kind === 'keydown') take(event)
  }, true)
}

export default function AskCard({ title, lines, detail = '', choices }) {
  const [root, setRoot] = useState(themeRoot)
  useEffect(() => {
    const look = () => setRoot(themeRoot())
    look()
    const timer = setInterval(look, LOOK_MS)
    return () => clearInterval(timer)
  }, [])
  return root ? createPortal(<Card title={title} lines={lines} detail={detail} choices={choices} />, root) : null
}

function Card({ title, lines, detail, choices }) {
  const card = useRef(null)
  const out = choices[choices.length - 1]
  useLayoutEffect(() => {
    const check = () => guardAboutText(card.current)
    const late = setTimeout(check, 600)   // once the card has faded in, as About waits
    const watch = new MutationObserver(() => requestAnimationFrame(check))
    watch.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => { clearTimeout(late); watch.disconnect() }
  }, [])
  useEffect(() => {
    const before = document.activeElement
    const buttons = card.current.querySelectorAll('.about-support')
    buttons[buttons.length - 1]?.focus({ focusVisible: false })
    return () => { if (before?.isConnected) before.focus?.({ focusVisible: false }) }
  }, [])
  const onKey = useRef(null)
  onKey.current = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); out.onChoose(); return }
    const buttons = [...card.current.querySelectorAll('.about-support')]
    const at = buttons.indexOf(document.activeElement)
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (at >= 0 && !event.repeat) choices[at].onChoose()
      return
    }
    if (event.key !== 'Tab' && !event.key.startsWith('Arrow')) return
    event.preventDefault()
    const back = event.shiftKey || event.key === 'ArrowUp' || event.key === 'ArrowLeft'
    buttons[(at + (back ? buttons.length - 1 : 1)) % buttons.length]?.focus()
  }
  useEffect(() => {
    const mine = (event) => onKey.current(event)
    take = mine
    return () => { if (take === mine) take = null }
  }, [])
  // A press in the card is not a press on what it was asked from.
  const keep = (event) => event.stopPropagation()
  return (
    <div className="about-backdrop" role="presentation" onPointerDown={keep} onMouseDown={keep} onClick={keep}>
      <div className="about-card" ref={card} role="alertdialog" aria-modal="true" aria-label={title} data-ask>
        <img className="about-icon" src={icon} width="88" height="88" alt="" draggable="false" />
        <h1 className="about-name" data-about-text>{title}</h1>
        {lines.map((line) => <p key={line} className="about-tagline" data-about-text>{line}</p>)}
        {detail && <p className="about-version">{detail}</p>}
        {/* About's own button, which is a link; the themes style it as one. */}
        {choices.map(({ label, onChoose }) => (
          <a key={label} className="about-support" role="button" tabIndex={0} onClick={onChoose}>
            <span data-about-text>{label}</span>
          </a>
        ))}
      </div>
    </div>
  )
}
