// Copyright (C) 2026 The Sonora contributors
//
// This file is part of Sonora's port of doomgeneric (by ozkl), which is derived
// from Chocolate Doom (Simon Howard) and Doom (id Software). This file covers only
// the page it runs in; the game and its engine are their work.
//
// This program is free software; you can redistribute it and/or modify it under the terms of
// the GNU General Public License as published by the Free Software Foundation; either version 2
// of the License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY;
// without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See
// the GNU General Public License for more details.

// The page the engine runs in: its picture, its keys, its sound, and its music. The page that
// frames this one sends keys and the volume as messages and is told when the game is ready, has
// been quit, or has failed. The two share nothing else.

/* global createDoom */
(() => {
  'use strict'

  const WAD = new URLSearchParams(location.search).get('wad') || '/api/doom/wad'
  const tell = (what, more = {}) => { if (window.parent !== window) window.parent.postMessage({ doom: what, ...more }, location.origin) }

  // --- the picture --------------------------------------------------------------------------
  const screen = document.getElementById('screen')
  const shown = screen.getContext('2d')
  shown.imageSmoothingEnabled = false
  const small = document.createElement('canvas')
  let pen = null
  let image = null
  let pixels = null
  // A saved game being given its name: the page that frames this one is told, with the name as
  // it stands, so that a controller with no keyboard can put its own on the screen; and told
  // again when the game is done with the name.
  let naming = false
  function named(M) {
    const now = Boolean(M._sonora_state() & 16)
    if (now === naming) return
    naming = now
    if (!now) { tell('name', { on: false }); return }
    // The keys are the framing page's while it types: whatever was down here is let go, the key
    // that chose the slot among them, since its lifting will not be heard.
    moving.clear()
    for (const key of [...held]) send(false, key)
    let text = ''
    for (let at = M._sonora_savename(); M.HEAPU8[at] && text.length < 24; at += 1) text += String.fromCharCode(M.HEAPU8[at])
    tell('name', { on: true, text })
  }
  function frame(M, at, width, height) {
    named(M)
    if (!image || image.width !== width || image.height !== height) {
      small.width = width
      small.height = height
      pen = small.getContext('2d')
      image = pen.createImageData(width, height)
      pixels = new Uint32Array(image.data.buffer)
    }
    // The engine's pixels are red, green, blue from the high byte down; the canvas's run the
    // other way, with the last byte opaque.
    const from = M.HEAPU32.subarray(at >> 2, (at >> 2) + width * height)
    for (let i = 0; i < from.length; i += 1) {
      const v = from[i]
      pixels[i] = 0xff000000 | ((v & 0xff) << 16) | (v & 0xff00) | ((v >> 16) & 0xff)
    }
    pen.putImageData(image, 0, 0)
    // Each pixel three across and three down, sharp; the page then fits that to its frame.
    shown.drawImage(small, 0, 0, screen.width, screen.height)
    turning()
  }

  // --- sound --------------------------------------------------------------------------------
  const Sound = window.AudioContext || window.webkitAudioContext
  const ctx = Sound ? new Sound() : null
  const master = ctx ? ctx.createGain() : null
  const effects = ctx ? ctx.createGain() : null
  const music = ctx ? ctx.createGain() : null
  if (ctx) {
    effects.connect(master)
    music.connect(master)
    master.connect(ctx.destination)
  }
  let heldHere = false
  // A browser keeps sound back until the page has been pressed or a key struck.
  const wake = () => { if (ctx && ctx.state === 'suspended' && !heldHere) ctx.resume().catch(() => {}) }
  let level = 1
  let muted = false
  const setLevel = () => { if (master) master.gain.value = muted ? 0 : level * level }

  // A sound effect as the WAD holds it: eight bytes of header (its rate at byte 2, its length at
  // byte 4), then one unsigned byte a sample, with sixteen bytes of padding at each end.
  const sounds = new Map()
  const playing = new Map()
  function effect(M, lump, at, length) {
    if (sounds.has(lump)) return sounds.get(lump)
    const data = M.HEAPU8.subarray(at, at + length)
    let made = null
    if (length > 8 + 32 && data[0] === 3 && data[1] === 0) {
      const rate = data[2] | (data[3] << 8)
      const count = Math.min((data[4] | (data[5] << 8) | (data[6] << 16) | (data[7] << 24)) >>> 0, length - 8) - 32
      if (rate >= 4000 && count > 0) {
        made = ctx.createBuffer(1, count, rate)
        const out = made.getChannelData(0)
        for (let i = 0; i < count; i += 1) out[i] = (data[8 + 16 + i] - 128) / 128
      }
    }
    sounds.set(lump, made)
    return made
  }
  // How loud (0 to 127) and where (0 at the left, 254 at the right).
  const place = (voice, vol, sep, when) => {
    voice.gain.gain.setValueAtTime(Math.max(0, Math.min(127, vol)) / 127, when)
    if (voice.pan) voice.pan.pan.setValueAtTime(Math.max(-1, Math.min(1, (sep - 127) / 127)), when)
  }
  function startEffect(M, channel, lump, at, length, vol, sep) {
    if (!ctx) return
    stopEffect(channel)
    const buffer = effect(M, lump, at, length)
    if (!buffer) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const gain = ctx.createGain()
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    source.connect(gain)
    if (pan) { gain.connect(pan); pan.connect(effects) } else gain.connect(effects)
    const voice = { source, gain, pan }
    place(voice, vol, sep, ctx.currentTime)
    source.onended = () => { if (playing.get(channel) === voice) playing.delete(channel) }
    source.start()
    playing.set(channel, voice)
  }
  function stopEffect(channel) {
    const voice = playing.get(channel)
    if (!voice) return
    playing.delete(channel)
    try { voice.source.stop() } catch { /* never started */ }
  }

  // --- music --------------------------------------------------------------------------------
  // A song in the WAD is a score: notes pressed and let go on sixteen channels, 140 ticks to
  // the second. It is played here on instruments made of oscillators and noise: no samples of
  // any instrument are used. The sixteenth channel is the drums.
  const TICK = 1 / 140
  const songs = new Map()
  let songIds = 0
  function readScore(bytes) {
    if (bytes.length < 16 || bytes[0] !== 0x4d || bytes[1] !== 0x55 || bytes[2] !== 0x53 || bytes[3] !== 0x1a) return null
    const end = Math.min(bytes.length, (bytes[6] | (bytes[7] << 8)) + (bytes[4] | (bytes[5] << 8)))
    let at = bytes[6] | (bytes[7] << 8)
    let tick = 0
    const events = []
    while (at < end) {
      const head = bytes[at]; at += 1
      const kind = (head >> 4) & 7
      const channel = head & 15
      if (kind === 0) { events.push({ tick, kind: 'off', channel, note: bytes[at] & 127 }); at += 1 }
      else if (kind === 1) {
        const note = bytes[at]; at += 1
        let volume = -1
        if (note & 128) { volume = bytes[at] & 127; at += 1 }
        events.push({ tick, kind: 'on', channel, note: note & 127, volume })
      }
      else if (kind === 2) { events.push({ tick, kind: 'bend', channel, value: bytes[at] }); at += 1 }
      else if (kind === 3) { events.push({ tick, kind: 'system', channel, value: bytes[at] & 127 }); at += 1 }
      else if (kind === 4) { events.push({ tick, kind: 'control', channel, control: bytes[at] & 127, value: bytes[at + 1] & 127 }); at += 2 }
      else if (kind === 6) break
      else if (kind === 7) at += 1
      if (head & 128) {
        let wait = 0
        for (;;) {
          const b = bytes[at]; at += 1
          wait = wait * 128 + (b & 127)
          if (!(b & 128) || at >= end) break
        }
        tick += wait
      }
    }
    return { events, length: tick }
  }

  let noise = null
  const noiseBuffer = () => {
    if (noise) return noise
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const out = noise.getChannelData(0)
    for (let i = 0; i < out.length; i += 1) out[i] = Math.random() * 2 - 1
    return noise
  }
  // An instrument, by the family its number falls in (eight to a family): the waves it is made
  // of, how bright, how fast it comes on, what it settles to while held, and how it dies away.
  const FAMILY = [
    { waves: ['triangle', 'sine'], cut: 3200, on: 0.004, fall: 0.7, hold: 0.25, off: 0.18 }, // pianos
    { waves: ['sine'], cut: 6000, on: 0.002, fall: 0.5, hold: 0.0, off: 0.3 }, // bells, mallets
    { waves: ['square', 'sine'], cut: 2200, on: 0.01, fall: 0.1, hold: 0.9, off: 0.06 }, // organs
    { waves: ['sawtooth', 'triangle'], cut: 2600, on: 0.004, fall: 0.5, hold: 0.35, off: 0.12 }, // guitars
    { waves: ['sawtooth', 'sine'], cut: 700, on: 0.004, fall: 0.3, hold: 0.6, off: 0.08 }, // basses
    { waves: ['sawtooth', 'sawtooth'], cut: 2400, on: 0.06, fall: 0.3, hold: 0.8, off: 0.22 }, // strings
    { waves: ['sawtooth', 'sawtooth'], cut: 2000, on: 0.09, fall: 0.3, hold: 0.85, off: 0.3 }, // ensembles
    { waves: ['sawtooth', 'square'], cut: 1900, on: 0.025, fall: 0.2, hold: 0.8, off: 0.1 }, // brass
    { waves: ['square'], cut: 1700, on: 0.02, fall: 0.2, hold: 0.8, off: 0.08 }, // reeds
    { waves: ['sine', 'triangle'], cut: 4000, on: 0.03, fall: 0.2, hold: 0.85, off: 0.1 }, // pipes
    { waves: ['square', 'sawtooth'], cut: 2800, on: 0.008, fall: 0.2, hold: 0.8, off: 0.1 }, // leads
    { waves: ['sawtooth', 'triangle'], cut: 1500, on: 0.18, fall: 0.5, hold: 0.8, off: 0.45 }, // pads
    { waves: ['triangle', 'sawtooth'], cut: 2500, on: 0.05, fall: 0.6, hold: 0.5, off: 0.4 }, // effects
    { waves: ['triangle'], cut: 3000, on: 0.004, fall: 0.4, hold: 0.2, off: 0.15 }, // plucked, world
    { waves: ['sine'], cut: 3000, on: 0.002, fall: 0.25, hold: 0.0, off: 0.1 }, // struck
    { waves: ['triangle'], cut: 2000, on: 0.02, fall: 0.5, hold: 0.4, off: 0.2 }, // sounds
  ]
  // The overdriven and distortion guitars, which carry most of these songs: brighter, held full.
  const DRIVEN = { waves: ['sawtooth', 'square'], cut: 2300, on: 0.004, fall: 0.25, hold: 0.8, off: 0.09 }
  const pitch = (note) => 440 * 2 ** ((note - 69) / 12)

  const player = { song: null, loop: false, base: 0, next: 0, timer: null, channels: [], voices: new Set(), paused: false, heldAt: 0 }
  const freshChannels = () => Array.from({ length: 16 }, () => ({ program: 0, volume: 100, pan: 64, bend: 0, last: 100, notes: new Map() }))

  function voiceOn(ch, index, note, velocity, when) {
    if (player.voices.size >= 40) return
    const loud = (velocity / 127) * (ch.volume / 127)
    if (loud <= 0) return
    const gate = ctx.createGain()
    const body = ctx.createGain()
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    body.connect(gate)
    if (pan) { pan.pan.value = Math.max(-1, Math.min(1, (ch.pan - 64) / 64)); gate.connect(pan); pan.connect(music) } else gate.connect(music)
    const voice = { gate, sources: [], off: 0.1, drum: index === 15, ends: 0 }
    if (index === 15) drum(voice, body, note, loud, when)
    else {
      const kind = ch.program === 29 || ch.program === 30 ? DRIVEN : FAMILY[(ch.program >> 3) & 15]
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = Math.min(kind.cut + pitch(note) * 2, 12000)
      filter.connect(body)
      kind.waves.forEach((wave, i) => {
        const osc = ctx.createOscillator()
        osc.type = wave
        osc.frequency.value = pitch(note)
        osc.detune.value = ch.bend * 100 + (i ? 7 : 0)
        const part = ctx.createGain()
        part.gain.value = i ? 0.5 : 1
        osc.connect(part)
        part.connect(filter)
        osc.start(when)
        voice.sources.push(osc)
      })
      const peak = loud * 0.11
      body.gain.setValueAtTime(0, when)
      body.gain.linearRampToValueAtTime(peak, when + kind.on)
      body.gain.setTargetAtTime(peak * kind.hold, when + kind.on, kind.fall / 3)
      voice.off = kind.off
      voice.oscs = voice.sources
    }
    player.voices.add(voice)
    if (voice.drum) { stopAt(voice, voice.ends); return }
    const old = ch.notes.get(note)
    if (old) voiceOff(old, when)
    ch.notes.set(note, voice)
  }
  function stopAt(voice, when) {
    for (const source of voice.sources) { try { source.stop(when) } catch { /* stopped already */ } }
    const last = voice.sources[voice.sources.length - 1]
    if (last) last.onended = () => { player.voices.delete(voice); voice.gate.disconnect() }
    else player.voices.delete(voice)
  }
  function voiceOff(voice, when) {
    voice.gate.gain.setValueAtTime(1, when)
    voice.gate.gain.setTargetAtTime(0, when, voice.off / 3)
    stopAt(voice, when + voice.off * 2)
  }
  // The drums: each made of a tone that falls, a burst of noise, or both.
  function drum(voice, body, note, loud, when) {
    const tone = (from, to, time, gain) => {
      const osc = ctx.createOscillator()
      osc.frequency.setValueAtTime(from, when)
      osc.frequency.exponentialRampToValueAtTime(to, when + time)
      const g = ctx.createGain()
      g.gain.setValueAtTime(gain * loud, when)
      g.gain.exponentialRampToValueAtTime(0.0008, when + time)
      osc.connect(g); g.connect(body)
      osc.start(when)
      voice.sources.push(osc)
      voice.ends = Math.max(voice.ends, when + time + 0.02)
    }
    const hiss = (type, at, time, gain) => {
      const source = ctx.createBufferSource()
      source.buffer = noiseBuffer()
      source.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = type
      filter.frequency.value = at
      const g = ctx.createGain()
      g.gain.setValueAtTime(gain * loud, when)
      g.gain.exponentialRampToValueAtTime(0.0008, when + time)
      source.connect(filter); filter.connect(g); g.connect(body)
      source.start(when, Math.random() * 0.5)
      voice.sources.push(source)
      voice.ends = Math.max(voice.ends, when + time + 0.02)
    }
    if (note === 35 || note === 36) tone(150, 42, 0.16, 0.5)
    else if (note === 38 || note === 40) { tone(210, 140, 0.09, 0.2); hiss('bandpass', 2200, 0.16, 0.3) }
    else if (note === 37 || note === 39) hiss('bandpass', 1500, 0.07, 0.25)
    else if (note === 42 || note === 44) hiss('highpass', 7500, 0.045, 0.14)
    else if (note === 46) hiss('highpass', 7000, 0.28, 0.14)
    else if (note === 49 || note === 57 || note === 52 || note === 55) hiss('highpass', 4500, 0.9, 0.16)
    else if (note === 51 || note === 53 || note === 59) hiss('highpass', 6500, 0.35, 0.1)
    else if (note >= 41 && note <= 50) { const f = 70 + (note - 41) * 16; tone(f * 1.5, f, 0.2, 0.4) }
    else hiss('bandpass', 3000, 0.05, 0.12)
  }

  function quiet(when = ctx.currentTime) {
    for (const ch of player.channels) { for (const voice of ch.notes.values()) voiceOff(voice, when); ch.notes.clear() }
  }
  function perform(event, when) {
    const ch = player.channels[event.channel]
    if (event.kind === 'on') {
      if (event.volume >= 0) ch.last = event.volume
      voiceOn(ch, event.channel, event.note, ch.last, when)
    } else if (event.kind === 'off') {
      const voice = ch.notes.get(event.note)
      if (voice) { ch.notes.delete(event.note); voiceOff(voice, when) }
    } else if (event.kind === 'bend') {
      // 128 is no bend; the ends of the range are a whole tone either way.
      ch.bend = ((event.value - 128) / 128) * 2
      for (const voice of ch.notes.values()) for (const osc of voice.oscs || []) osc.detune.setValueAtTime(ch.bend * 100, when)
    } else if (event.kind === 'control') {
      if (event.control === 0) ch.program = event.value
      else if (event.control === 3) ch.volume = event.value
      else if (event.control === 4) ch.pan = event.value
    } else if (event.kind === 'system' && (event.value === 10 || event.value === 11)) {
      for (const voice of ch.notes.values()) voiceOff(voice, when)
      ch.notes.clear()
    }
  }
  function schedule() {
    const song = player.song
    if (!song || player.paused) return
    const horizon = ctx.currentTime + 0.2
    for (;;) {
      if (player.next >= song.events.length) {
        const end = player.base + song.length * TICK
        if (end > horizon) return
        if (!player.loop || !song.length) { stopSong(); return }
        player.base = end
        player.next = 0
        continue
      }
      const event = song.events[player.next]
      const when = player.base + event.tick * TICK
      if (when > horizon) return
      perform(event, Math.max(when, ctx.currentTime))
      player.next += 1
    }
  }
  function playSong(id, loop) {
    stopSong()
    const song = songs.get(id)
    if (!ctx || !song) return
    player.song = song
    player.loop = Boolean(loop)
    player.base = ctx.currentTime + 0.06
    player.next = 0
    player.paused = false
    player.channels = freshChannels()
    player.timer = setInterval(schedule, 40)
    schedule()
  }
  function stopSong() {
    if (player.timer) clearInterval(player.timer)
    player.timer = null
    if (ctx && player.song) quiet()
    player.song = null
  }
  function pauseSong(on) {
    if (!ctx || !player.song || player.paused === Boolean(on)) return
    player.paused = Boolean(on)
    if (on) { player.heldAt = ctx.currentTime; quiet() } else player.base += ctx.currentTime - player.heldAt
  }

  // --- keys ---------------------------------------------------------------------------------
  // The engine's own codes (doomkeys.h) for the keyboard's keys; letters and digits are themselves.
  const KEY = { right: 0xae, left: 0xac, up: 0xad, down: 0xaf, use: 0xa2, fire: 0xa3, escape: 27, enter: 13, tab: 9, backspace: 0x7f, shift: 0xb6, alt: 0xb8, pause: 0xff }
  const CODES = {
    ArrowRight: KEY.right, ArrowLeft: KEY.left, ArrowUp: KEY.up, ArrowDown: KEY.down, Space: KEY.use,
    ControlLeft: KEY.fire, ControlRight: KEY.fire, Escape: KEY.escape, Enter: KEY.enter, NumpadEnter: KEY.enter, Tab: KEY.tab,
    Backspace: KEY.backspace, ShiftLeft: KEY.shift, ShiftRight: KEY.shift, AltLeft: KEY.alt, AltRight: KEY.alt, Pause: KEY.pause,
    Minus: 0x2d, Equal: 0x3d, BracketLeft: 0x5b, BracketRight: 0x5d, Comma: 0x2c, Period: 0x2e,
    F1: 0xbb, F2: 0xbc, F3: 0xbd, F4: 0xbe, F5: 0xbf, F6: 0xc0, F7: 0xc1, F8: 0xc2, F9: 0xc3, F10: 0xc4, F11: 0xd7,
  }
  const codeFor = (code) => {
    if (CODES[code]) return CODES[code]
    if (/^Key[A-Z]$/.test(code)) return code.charCodeAt(3) + 32
    if (/^Digit[0-9]$/.test(code)) return code.charCodeAt(5)
    return 0
  }
  let game = null
  const held = new Set()
  const send = (down, key) => {
    if (!game || !key) return
    if (down) { if (held.has(key)) return; held.add(key) } else if (!held.delete(key)) return
    game._sonora_key(down ? 1 : 0, key)
  }
  // Down and up again, far enough apart for the game to see both.
  const tap = (key) => { send(true, key); setTimeout(() => send(false, key), 80) }
  const state = () => (game ? game._sonora_state() : 0)
  const inLevel = () => { const s = state(); return Boolean(s & 4) && !(s & 3) }

  // A wheel turned a notch turns the player a twenty-fourth of the way round, a little each
  // frame; in a menu a notch is a row.
  const NOTCH = 341
  let owed = 0
  function turn(steps) {
    if (!game || !steps) return
    if (!inLevel()) { owed = 0; for (let i = 0; i < Math.min(4, Math.abs(steps)); i += 1) setTimeout(() => tap(steps > 0 ? KEY.down : KEY.up), i * 110); return }
    if (Math.sign(steps) !== Math.sign(owed)) owed = 0
    owed += steps * NOTCH
  }
  function turning() {
    if (!owed || !game) return
    const part = Math.sign(owed) * Math.min(Math.abs(owed), Math.max(48, Math.abs(owed) / 4))
    owed -= part
    game._sonora_turn(Math.round(part))
  }
  // The keys of a controller with no keyboard, by what they are for.
  const firing = { ok: false }
  const padded = new Map()
  function pad(name, down) {
    if (!game) return
    if (name === 'ok') {
      if (!down) { if (firing.ok) { firing.ok = false; send(false, KEY.fire) } return }
      const s = state()
      if (s & 2) tap(0x79)
      // A slider is moved by the keys for left and right; the middle key leaves it be.
      else if (s & 8) return
      else if (s & 1 || !(s & 4)) tap(KEY.enter)
      else { firing.ok = true; send(true, KEY.fire) }
    }
    else if (name === 'forward') send(down, KEY.up)
    else if (name === 'back' || name === 'use') {
      // In a menu the two keys either side of the middle one are left and right, which move a
      // menu's sliders; in a level they back up and open. Let go, a key lifts what it pressed.
      if (down) padded.set(name, inLevel() ? (name === 'back' ? KEY.down : KEY.use) : (name === 'back' ? KEY.left : KEY.right))
      if (padded.has(name)) send(down, padded.get(name))
      if (!down) padded.delete(name)
    }
    else if (name === 'weapon') { if (down) tap(0x5d) }
    else if (name === 'map') { if (down) tap(KEY.tab) }
    else if (name === 'menu') { if (down) tap(KEY.escape) }
  }
  // W, A, S, and D move the player while a level is being played (forward, step left, back,
  // step right) and E opens. The letter is sent as well, so words typed in a level still reach
  // the game; in a menu they are only letters.
  const MOVES = { KeyW: KEY.up, KeyS: KEY.down, KeyA: 0xa0, KeyD: 0xa1, KeyE: KEY.use }
  const moving = new Map()
  function press(code, down) {
    const key = codeFor(code)
    if (!key) return false
    if (MOVES[code]) {
      if (down && !moving.has(code) && inLevel()) { moving.set(code, MOVES[code]); send(true, MOVES[code]) }
      else if (!down && moving.has(code)) { send(false, moving.get(code)); moving.delete(code) }
    }
    send(down, key)
    return true
  }
  const onKey = (down) => (event) => {
    wake()
    if (press(event.code, down)) event.preventDefault()
  }
  window.addEventListener('keydown', onKey(true))
  window.addEventListener('keyup', onKey(false))
  window.addEventListener('pointerdown', () => { wake(); screen.focus() })
  window.addEventListener('blur', () => { moving.clear(); for (const key of [...held]) send(false, key) })
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || !event.data || typeof event.data !== 'object') return
    const say = event.data
    wake()
    if (say.doom === 'key') press(String(say.code || ''), Boolean(say.down))
    else if (say.doom === 'pad') pad(String(say.name || ''), Boolean(say.down))
    else if (say.doom === 'turn') turn(Number(say.steps) || 0)
    else if (say.doom === 'hold') {
      // Stopped for the page that frames this one, sound and all, whatever the game is showing,
      // and played on when it says.
      if (say.on && !heldHere && game) {
        heldHere = true
        for (const key of [...held]) send(false, key)
        owed = 0
        game._sonora_hold(1)
        if (ctx) ctx.suspend().catch(() => {})
      } else if (!say.on && heldHere) {
        heldHere = false
        game._sonora_hold(0)
        wake()
      }
    }
    else if (say.doom === 'name') {
      // The name typed on the framing page's keyboard, or nothing where it was given up.
      if (!game || !(state() & 16)) return
      const text = typeof say.text === 'string' ? say.text.trim() : ''
      if (!text) { tap(KEY.escape); return }
      game._sonora_name_clear()
      for (const ch of text) game._sonora_name_add(ch.codePointAt(0))
      tap(KEY.enter)
    }
    else if (say.doom === 'volume') { level = Math.max(0, Math.min(1, Number(say.level))); muted = Boolean(say.muted); setLevel() }
  })

  // --- the game -----------------------------------------------------------------------------
  let lastLine = ''
  let saving = false
  const keep = (M) => {
    if (saving) return
    saving = true
    M.FS.syncfs(false, () => { saving = false })
  }
  async function start() {
    let wad
    try {
      const answer = await fetch(WAD)
      if (!answer.ok) throw new Error(String(answer.status))
      wad = new Uint8Array(await answer.arrayBuffer())
    } catch (exc) {
      tell('error', { text: 'wad', detail: String(exc && exc.message) })
      return
    }
    const M = {
      arguments: ['-iwad', '/doom1.wad'],
      print: () => {},
      printErr: (line) => { lastLine = String(line) },
      preRun: [() => {
        M.FS.writeFile('/doom1.wad', wad)
        // Saved games and the settings live in the browser, and are read back before the game starts.
        M.FS.mkdirTree('/home/doom')
        M.FS.mount(M.IDBFS, {}, '/home/doom')
        M.addRunDependency('saved')
        M.FS.syncfs(true, () => M.removeRunDependency('saved'))
      }],
      onRuntimeInitialized: () => { game = M; tell('ready') },
      onExit: () => { stopSong(); M.FS.syncfs(false, () => tell('quit')) },
      onAbort: () => tell('error', { text: 'engine', detail: lastLine }),
      sonoraFrame: (at, width, height) => frame(M, at, width, height),
      sonoraSfx: (channel, lump, at, length, vol, sep) => startEffect(M, channel, lump, at, length, vol, sep),
      sonoraSfxSet: (channel, vol, sep) => { const voice = playing.get(channel); if (voice) place(voice, vol, sep, ctx.currentTime) },
      sonoraSfxStop: stopEffect,
      sonoraSfxBusy: (channel) => playing.has(channel),
      sonoraSong: (at, length) => {
        const score = readScore(M.HEAPU8.slice(at, at + length))
        if (!score) return 0
        songIds += 1
        songs.set(songIds, score)
        return songIds
      },
      sonoraSongDrop: (id) => { songs.delete(id) },
      sonoraSongPlay: playSong,
      sonoraSongStop: stopSong,
      sonoraSongPause: pauseSong,
      sonoraSongBusy: () => Boolean(player.song),
      sonoraSongVolume: (volume) => { if (music) music.gain.value = Math.max(0, Math.min(127, volume)) / 127 },
    }
    setLevel()
    setInterval(() => { if (game) keep(M) }, 5000)
    try { await createDoom(M) } catch (exc) {
      // Leaving the game ends the program, which is no failure.
      if (!exc || exc.name !== 'ExitStatus') tell('error', { text: 'engine', detail: String((exc && exc.message) || lastLine) })
    }
  }
  start()
})()
