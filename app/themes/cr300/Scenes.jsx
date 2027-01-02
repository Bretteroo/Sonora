import React, { useEffect, useMemo, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { useScenes, applyScene, trySceneBody, reportText, sceneKey, sceneName, sceneSummary, sceneSummaryLines, endSceneTest,
         SCENE_PLAY_MODES, blankGroup, blankScene, playModeLabel, playTitle } from '../../frontend/src/lib/scenes.js'
import SceneTimeLeft from '../../frontend/src/components/SceneTimeLeft.jsx'
import * as G from './glyphs.jsx'
import { Window, Confirm, ChoiceBox, Busy, Bar, Row, SetRow, Toggle, Tick, SvcImg, Slide } from './kit.jsx'
import { Page } from './pages.jsx'
import { KeyboardPage } from './Keyboard.jsx'

// Scenes: groups of rooms, their levels, and what each plays, set in one go. Each scene is a
// row of the lens: its name over its rooms and their music, and, while it is on, how long it
// has left. Pressed, a row asks what to do with it: set it (or end it), edit it, or delete it.
// A scene can span S1 and S2, so the room in hand has no say here.

export default function ScenesProgram({ zones, onMessage }) {
  const { t } = useI18n()
  const { scenesEpoch } = useSystem()
  const roomsKey = Object.values(zones).map((z) => z.name).join('|')
  const { households, scenes, active, loaded, reload } = useScenes(scenesEpoch, roomsKey)
  const [busy, setBusy] = useState('')
  const [editing, setEditing] = useState(null)   // null, or { scene }
  const [tried, setTried] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [pick, setPick] = useState(null)
  const run = async (scene, key) => {
    if (busy) return
    setBusy(key)
    try { onMessage?.(reportText(t, scene, await applyScene(t, scene))) } catch { onMessage?.(reportText(t, scene, null)) }
    setBusy('')
  }
  const end = async (scene, key) => {
    if (busy) return
    setBusy(`end:${key}`)
    try { onMessage?.(reportText(t, scene, await api.endScene(key), true)) } catch { onMessage?.(reportText(t, scene, null, true)) }
    reload()
    setBusy('')
  }
  const save = async (body) => {
    setBusy('save')
    try {
      if (editing.scene?.id) await api.updateScene(editing.scene.id, body)
      else await api.addScene(body)
      close(); reload()
    } catch { /* the editor stays open */ }
    setBusy('')
  }
  const tryIt = async (body) => {
    setBusy('try')
    try { onMessage?.(reportText(t, body, await trySceneBody(body))); setTried(true) } catch { onMessage?.(reportText(t, body, null)) }
    setBusy('')
  }
  const endTry = async () => {
    setBusy('try')
    try { onMessage?.(reportText(t, editing.scene, await endSceneTest(), true)); setTried(false) } catch { onMessage?.(reportText(t, editing.scene, null, true)) }
    setBusy('')
  }
  // A test still on when the editor goes, by Save, Cancel, or Back, ends with it.
  const close = () => { if (tried) endTry(); setEditing(null); setTried(false) }
  const remove = async (scene) => {
    setConfirm(null)
    try { await api.removeScene(scene.id); reload() } catch { /* likewise */ }
  }
  const open = (scene) => { setTried(false); setEditing({ scene }) }
  const pickedOn = pick ? Boolean(active?.[sceneKey(pick)]) : false
  return (
    <div className="c3-scenes">
      <header className="c3-header"><h1>{t('scenes.title')}</h1></header>
      {!loaded && <Busy label={t('desk.browse.loading')} />}
      {loaded && scenes.length === 0 && <p className="c3-announce c3-scenes-none"><strong>{t('scenes.none')}</strong><br />{t('scenes.noneBody')}</p>}
      {scenes.map((scene) => {
        const key = sceneKey(scene)
        const on = Boolean(active?.[key])
        // A scene of several groups of rooms is said a group at a time at the left of the
        // screen, each by itself (index.jsx, Preview), where the row has one line for them all.
        const parts = busy === key || busy === `end:${key}` ? [] : sceneSummaryLines(t, scene).map((line) => line.map((piece) => piece.text).join(''))
        return (
          <button key={key} type="button" className="c3-lens-row c3-scene-row" data-active={on || undefined} disabled={Boolean(busy) && busy !== key && busy !== `end:${key}`} onClick={() => setPick(scene)}
                  data-c3-parts={parts.length > 1 ? JSON.stringify(parts) : undefined}>
            <span className="c3-row-lead" aria-hidden="true"><G.Sparkle size={22} /></span>
            <span className="c3-row-text">
              <span className="c3-row-title">{sceneName(t, scene)}</span>
              <span className="c3-row-sub">{busy === key ? t('scenes.applying') : busy === `end:${key}` ? t('scenes.ending') : sceneSummary(t, scene)}</span>
            </span>
            {on && <span className="c3-row-trail"><SceneTimeLeft on={active[key]} className="c3-scene-time" /></span>}
          </button>
        )
      })}
      {/* A new scene is the last row of the list, under the scenes there are. */}
      {loaded && (
        <button type="button" className="c3-lens-row c3-row-add" disabled={!households.length} onClick={() => open(null)}>
          <span className="c3-row-lead" aria-hidden="true"><G.Plus size={22} /></span>
          <span className="c3-row-text"><span className="c3-row-title">{t('scenes.add')}</span></span>
        </button>
      )}
      {pick && (
        <ChoiceBox title={sceneName(t, pick)} value="" onClose={() => setPick(null)}
                   options={[
                     pickedOn ? { value: 'end', label: t('scenes.end') } : { value: 'run', label: t('scenes.apply') },
                     { value: 'edit', label: t('scenes.edit') },
                     { value: 'delete', label: t('scenes.delete') },
                   ]}
                   onPick={(what) => {
                     const scene = pick
                     setPick(null)
                     if (what === 'run') run(scene, sceneKey(scene))
                     else if (what === 'end') end(scene, sceneKey(scene))
                     else if (what === 'edit') open(scene)
                     else setConfirm(scene)
                   }} />
      )}
      {editing && (
        <SceneEditor scene={editing.scene} households={households} busy={busy === 'save' || busy === 'try'} tried={tried}
                     onClose={close} onSave={save} onTry={tryIt} onEnd={endTry} />
      )}
      {confirm && (
        <Confirm title={t('scenes.deleteTitle')} body={t('scenes.deleteBody', { name: confirm.name })}
                 action={t('scenes.delete')} danger onConfirm={() => remove(confirm)} onClose={() => setConfirm(null)} />
      )}
    </div>
  )
}

// A song from a music folder is to play in This browser, and Sonora has no login for the
// folder (lib/libraryLogin.js). Cancel leaves its songs out.
export function LibraryLoginAsk() {
  const { libraryLogin } = useSystem()
  return libraryLogin ? <LibraryLogin key={libraryLogin.folder} asked={libraryLogin} /> : null
}

function LibraryLogin({ asked }) {
  const { t } = useI18n()
  const [user, setUser] = useState(asked.username)
  const [typing, setTyping] = useState(false)
  useEffect(() => { asked.shown() }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  if (typing) {
    return (
      <KeyboardPage fields={[{ prompt: t('desk.library.username'), initial: user }, { prompt: t('desk.library.password'), secret: true }]}
                    doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')} onBack={() => setTyping(false)}
                    onDone={([name, pass]) => { setUser(name); setTyping(false); asked.submit(name, pass) }} />
    )
  }
  return (
    <Confirm title={asked.title} body={asked.error || `${asked.body} ${asked.keeps}`} action={t('common.ok')} disabled={asked.busy}
             onConfirm={() => setTyping(true)} onClose={asked.cancel} />
  )
}

// A scene that is on with every room it plays in stopped or paused, by hand or from another app,
// as the server says (backend/main.py, _watch_scenes): asked once whether to end it. No leaves
// it on.
export function SceneQuietAsk({ onMessage }) {
  const { t } = useI18n()
  const { sceneQuiet, actions } = useSystem()
  if (!sceneQuiet) return null
  const scene = { name: sceneQuiet.name }
  const end = async () => {
    actions.sceneQuietSeen()
    try { onMessage?.(reportText(t, scene, await api.endScene(sceneQuiet.key), true)) } catch { onMessage?.(reportText(t, scene, null, true)) }
    actions.scenesChanged()
  }
  return (
    <Confirm title={sceneQuiet.name} body={t('scenes.quiet.body', { name: sceneQuiet.name })}
             action={t('scenes.quiet.yes')} cancelLabel={t('scenes.quiet.no')} onConfirm={end} onClose={actions.sceneQuietSeen} />
  )
}

// --- the editor -------------------------------------------------------------------------------
// A scene is set on the controller as everything else is: a page whose name and what it will do
// stand at the left, and whose list is the lens, every line of it reached by the wheel. Each group
// of rooms has its rows under its own small heading: its system, its rooms, their levels (a slider
// to a room, taken hold of with the wheel's key), their tone, what the group plays, shuffle and
// repeat, and when it starts and stops. Under the groups: another group, the other rooms, a test,
// and Save. Back leaves without saving.

// The lengths a start delay or a play duration is chosen from, in minutes; a scene saved with
// some other length elsewhere keeps it, listed among these.
const SPANS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440]
function spanLabel(t, minutes) {
  if (minutes < 60) return t('desk.sleep.minutes', { count: minutes })
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${t.plural('desk.sleep.hours', h)} ${t('desk.sleep.minutes', { count: m })}` : t.plural('desk.sleep.hours', h)
}
function spanOptions(t, current, none) {
  const list = [...SPANS]
  if (current && !list.includes(current)) list.push(current)
  return [{ value: '', label: none }, ...list.sort((a, b) => a - b).map((m) => ({ value: String(m), label: spanLabel(t, m) }))]
}

// A level on a row of its own: the name, and the slider the wheel's key takes hold of.
function Level({ label, value, min = 0, max = 100, step = 1, onChange }) {
  return (
    <div className="c3-tone">
      <span className="c3-tone-label">{label}</span>
      <Bar min={min} max={max} step={step} wheelStep={step === 1 && max === 100 ? 2 : 1} value={value} label={label} center={min < 0} onCommit={(v) => onChange(Math.round(v))} />
    </div>
  )
}

// What a group can start: the system's Sonos Favorites, then its Sonos Playlists.
const choicesHeld = new Map()
function useMusicChoices(household) {
  const zone = household?.rooms?.[0]?.uuid || ''
  const [rows, setRows] = useState(() => (zone ? choicesHeld.get(zone) ?? null : []))
  useEffect(() => {
    let canceled = false
    if (!zone) { setRows([]); return undefined }
    setRows(choicesHeld.get(zone) ?? null)
    Promise.all([api.favorites(zone).catch(() => null), api.playlists(zone).catch(() => null)]).then(([fav, pl]) => {
      const out = []
      for (const item of fav?.items || []) if (item.uri) out.push({ ...item, group: 'favorites' })
      for (const item of pl?.items || []) if (item.uri) out.push({ ...item, group: 'playlists' })
      choicesHeld.set(zone, out)
      if (!canceled) setRows(out)
    })
    return () => { canceled = true }
  }, [zone])
  return rows
}

function SceneEditor({ scene, households, busy, tried, onClose, onSave, onTry, onEnd }) {
  const { t } = useI18n()
  const firstHh = households[0]?.id || ''
  const [form, setForm] = useState(() => {
    const base = { ...blankScene(firstHh), ...(scene || {}) }
    const groups = (scene?.groups || []).map((g) => ({ ...g, household: g.household || firstHh, rooms: (g.rooms || []).map((r) => ({ ...r })) }))
    return { ...base, groups: groups.length ? groups : [blankGroup(firstHh)] }
  })
  // What is open over the editor: the name's keyboard, a group's rooms, a room's tone, the music.
  const [open, setOpen] = useState(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const patchGroup = (i, patch) => setForm((f) => ({ ...f, groups: f.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) }))
  const patchRoom = (i, uuid, patch) => setForm((f) => ({ ...f, groups: f.groups.map((g, j) => (j === i ? { ...g, rooms: g.rooms.map((r) => (r.uuid === uuid ? { ...r, ...patch } : r)) } : g)) }))
  const roomsOf = (hh) => households.find((h) => h.id === hh)?.rooms || []
  const allRooms = useMemo(() => households.flatMap((h) => h.rooms || []), [households])
  const order = useMemo(() => allRooms.map((r) => r.uuid), [allRooms])
  const groupOf = {}
  form.groups.forEach((g, i) => g.rooms.forEach((r) => { groupOf[r.uuid] = i }))
  const used = Object.keys(groupOf).length
  const several = form.groups.length > 1
  const toggleRoom = (i, room) => {
    const group = form.groups[i]
    if (group.rooms.some((r) => r.uuid === room.uuid)) {
      patchGroup(i, { rooms: group.rooms.filter((r) => r.uuid !== room.uuid), play: group.play?.kind === 'tv' && group.play.source === room.uuid ? null : group.play })
    } else if (groupOf[room.uuid] === undefined) {
      const next = [...group.rooms, { uuid: room.uuid, name: room.name, volume: 20, tone: null, soundbar: null }]
        .sort((a, b) => (order.indexOf(a.uuid) + 1 || 999) - (order.indexOf(b.uuid) + 1 || 999))
      patchGroup(i, { rooms: next })
    }
  }
  const body = () => ({ ...form, name: form.name.trim(), groups: form.groups.filter((g) => g.rooms.length) })
  const valid = form.name.trim() && used > 0 && form.groups.every((g) => g.play?.kind !== 'item' || g.play.uri)
  const unsaveable = !form.name.trim() && !used ? t('scenes.saveNeedsBoth') : !form.name.trim() ? t('scenes.saveNeedsName') : !used ? t('scenes.saveNeedsRooms') : ''
  const canAdd = used < allRooms.length && form.groups.every((g) => g.rooms.length)
  const title = scene?.id ? t('scenes.editTitle') : t('scenes.addTitle')
  const summary = used ? sceneSummary(t, body()) : ''
  const group = open && 'group' in open ? form.groups[open.group] : null

  if (open?.kind === 'name') {
    return (
      <KeyboardPage fields={[{ prompt: t('scenes.name'), initial: form.name }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')}
                    onBack={() => setOpen(null)} onDone={([name]) => { set({ name: (name || '').slice(0, 60) }); setOpen(null) }} />
    )
  }
  return (
    <>
      <Window kind="panel" navStyle="settings" title={title} onClose={onClose} className="c3-wiz c3-roomsettings c3-eq c3-scene-editor">
        <header className="c3-wiz-head"><h2>{form.name.trim() || title}</h2></header>
        {/* At the left, what the scene will do, as its row in the list will say it. */}
        <div className="c3-side-say">
          {summary && <p>{summary}</p>}
          {form.name.trim() && <p className="c3-side-say-dim">{title}</p>}
        </div>
        <div className="c3-window-body c3-lens">
          <Row title={`${t('scenes.name')} (${form.name.trim() || '…'})`} onClick={() => setOpen({ kind: 'name' })} />
          {form.groups.map((g, i) => {
            const rooms = roomsOf(g.household)
            const soundbars = rooms.filter((r) => r.soundbar && g.rooms.some((m) => m.uuid === r.uuid))
            const lineIns = rooms.filter((r) => r.line_in)
            const kind = g.play?.kind === 'item' ? (g.play.item_kind === 'playlist' || /savedqueues\.rsq/i.test(g.play.uri || '') ? 'playlist' : 'favorite') : g.play?.kind || 'keep'
            const sources = kind === 'tv' ? soundbars : kind === 'line_in' ? lineIns : []
            const kinds = [
              { value: 'keep', label: t('scenes.play.keep') },
              { value: 'favorite', label: t('scenes.play.favorite') },
              { value: 'playlist', label: t('scenes.play.playlist') },
              ...(soundbars.length ? [{ value: 'tv', label: t('common.tv') }] : []),
              ...(lineIns.length ? [{ value: 'line_in', label: t('desk.browse.lineIn') }] : []),
              { value: 'silence', label: t('scenes.play.silence') },
            ]
            const setKind = (next) => {
              if (next === 'keep') patchGroup(i, { play: null })
              else if (next === 'tv') patchGroup(i, { play: { kind: 'tv', source: soundbars[0]?.uuid || '' } })
              else if (next === 'line_in') patchGroup(i, { play: { kind: 'line_in', source: lineIns[0]?.uuid || '' } })
              else if (next === 'silence') patchGroup(i, { play: { kind: 'silence' } })
              else { patchGroup(i, { play: { kind: 'item', uri: '', metadata: '', title: '', art: '', item_kind: next, service: '' } }); setOpen({ kind: 'music', group: i }) }
            }
            return (
              <React.Fragment key={i}>
                {several && <p className="c3-lens-head">{t('scenes.group', { n: i + 1 })}</p>}
                {households.length > 1 && (
                  <SetRow label={t('desk.rooms.system')} shown={households.find((h) => h.id === g.household)?.generation || ''} value={g.household}
                          options={households.map((h) => ({ value: h.id, label: h.generation }))} onPick={(hh) => patchGroup(i, { household: hh, rooms: [], play: null })} />
                )}
                <Row title={`${t('scenes.rooms')} (${g.rooms.length})`} sub={g.rooms.map((r) => r.name).join(', ')} trail={<span className="c3-dirtag">›</span>} onClick={() => setOpen({ kind: 'rooms', group: i })} />
                {g.rooms.length > 0 && <Toggle label={t('scenes.capture')} on={Boolean(g.keep_levels)} onChange={(on) => patchGroup(i, { keep_levels: on })} />}
                {/* Each room's level and its tone, opening under the switch when it is turned off
                    and closing back into it when it is turned on. */}
                <Slide open={!g.keep_levels && g.rooms.length > 0}>
                  {g.rooms.map((r) => <Level key={r.uuid} label={r.name || r.uuid} value={r.volume ?? 20} onChange={(v) => patchRoom(i, r.uuid, { volume: v })} />)}
                  {g.rooms.length > 0 && <Row title={t('scenes.tone')} trail={<span className="c3-dirtag">›</span>} onClick={() => setOpen({ kind: 'tones', group: i })} />}
                </Slide>
                <SetRow label={t('scenes.music')} shown={kinds.find((k) => k.value === kind)?.label || ''} value={kind} options={kinds} onPick={setKind} />
                <Slide open={kind === 'favorite' || kind === 'playlist'}>
                  <Row title={g.play?.uri ? playTitle(t, g.play) : t('scenes.choose')} trail={<span className="c3-dirtag">›</span>} onClick={() => setOpen({ kind: 'music', group: i })} />
                </Slide>
                <Slide open={sources.length > 1}>
                  <SetRow label={kind === 'tv' ? t('common.tv') : t('desk.browse.lineIn')} shown={sources.find((r) => r.uuid === g.play?.source)?.name || ''} value={g.play?.source || ''}
                          options={sources.map((r) => ({ value: r.uuid, label: r.name }))} onPick={(uuid) => patchGroup(i, { play: { ...g.play, source: uuid } })} />
                </Slide>
                <SetRow label={t('scenes.mode')} shown={playModeLabel(t, g.play_mode || '')} value={g.play_mode || ''} data-on={g.play_mode && g.play_mode !== 'NORMAL' ? '' : undefined}
                        options={[{ value: '', label: playModeLabel(t, '') }, ...SCENE_PLAY_MODES.map((m) => ({ value: m, label: playModeLabel(t, m) }))]}
                        onPick={(m) => patchGroup(i, { play_mode: m || null })} />
                <SetRow label={t('scenes.delay')} shown={g.delay ? spanLabel(t, g.delay) : t('win.alarm.off')} value={g.delay ? String(g.delay) : ''} data-on={g.delay ? '' : undefined}
                        options={spanOptions(t, g.delay, t('win.alarm.off'))} onPick={(m) => patchGroup(i, { delay: m ? Number(m) : null })} />
                <SetRow label={t('scenes.sleep')} shown={g.sleep ? spanLabel(t, g.sleep) : t('win.alarm.off')} value={g.sleep ? String(g.sleep) : ''} data-on={g.sleep ? '' : undefined}
                        options={spanOptions(t, g.sleep, t('win.alarm.off'))} onPick={(m) => patchGroup(i, { sleep: m ? Number(m) : null })} />
                {several && <Row title={t('scenes.removeGroup')} onClick={() => setForm((f) => ({ ...f, groups: f.groups.filter((_, j) => j !== i) }))} />}
              </React.Fragment>
            )
          })}
          {several && <p className="c3-lens-head c3-lens-rule" aria-hidden="true" />}
          {canAdd && (
            <Row lead={<G.Plus size={22} />} title={t('scenes.addGroup')} sub={t('scenes.addGroupHint')}
                 onClick={() => setForm((f) => ({ ...f, groups: [...f.groups, blankGroup(f.groups[f.groups.length - 1]?.household || firstHh)] }))} />
          )}
          <Toggle label={t('scenes.pauseOthers')} on={Boolean(form.pause_others)} onChange={(on) => set({ pause_others: on })} />
          {tried ? <Row title={t('scenes.endTest')} disabled={busy} onClick={onEnd} />
            : <Row title={t('scenes.try')} disabled={busy || !used} onClick={() => onTry(body())} />}
          <Row className="c3-row-go" title={t('common.save')} sub={unsaveable} disabled={busy || !valid} onClick={() => onSave(body())} />
        </div>
      </Window>
      {open?.kind === 'rooms' && group && (
        <Page title={t('scenes.rooms')} list onClose={() => setOpen(null)}>
          <div className="c3-group-list">
            {[...roomsOf(group.household), ...group.rooms.filter((r) => !roomsOf(group.household).some((x) => x.uuid === r.uuid))].map((room) => {
              const mine = group.rooms.some((r) => r.uuid === room.uuid)
              const elsewhere = !mine && groupOf[room.uuid] !== undefined
              const missing = !roomsOf(group.household).some((x) => x.uuid === room.uuid)
              return (
                <label key={room.uuid} className="c3-group-row" data-selected={mine || undefined} aria-disabled={elsewhere || undefined}>
                  <Tick checked={mine} onChange={() => { if (!elsewhere) toggleRoom(open.group, room) }} label={room.name || room.uuid} />
                  <span className="c3-group-name">{room.name || room.uuid}</span>
                  {(elsewhere || missing) && <span className="c3-row-trail">{elsewhere ? t('scenes.inGroup', { n: groupOf[room.uuid] + 1 }) : t('scenes.roomMissing')}</span>}
                </label>
              )
            })}
          </div>
        </Page>
      )}
      {/* The list of rooms stays under a room's tone while it is open, so the editor does not
          show through between the two. */}
      {(open?.kind === 'tones' || open?.kind === 'tone') && group && (
        <Page title={t('scenes.tone')} list onClose={() => setOpen(null)}
              options={group.rooms.map((r) => ({ key: r.uuid, label: r.name || r.uuid, onPick: () => setOpen({ kind: 'tone', group: open.group, room: r.uuid }) }))} />
      )}
      {open?.kind === 'tone' && group && (() => {
        const me = group.rooms.find((r) => r.uuid === open.room)
        if (!me) return null
        const soundbar = roomsOf(group.household).find((r) => r.uuid === me.uuid)?.soundbar
        const tone = me.tone || { bass: 0, treble: 0, loudness: true }
        const bar = me.soundbar || { night_mode: false, speech: false }
        const back = () => setOpen({ kind: 'tones', group: open.group })
        return (
          <Window kind="panel" navStyle="settings" title={me.name} onClose={back} className="c3-wiz c3-roomsettings c3-eq">
            <header className="c3-wiz-head"><h2>{`${me.name} - ${t('scenes.tone')}`}</h2></header>
            <div className="c3-window-body c3-lens">
              <div className="c3-stack">
                <Level label={t('desk.prefs.bass')} value={tone.bass} min={-10} max={10} onChange={(v) => patchRoom(open.group, me.uuid, { tone: { ...tone, bass: v } })} />
                <Level label={t('desk.prefs.treble')} value={tone.treble} min={-10} max={10} onChange={(v) => patchRoom(open.group, me.uuid, { tone: { ...tone, treble: v } })} />
                <Toggle label={t('desk.prefs.loudness')} on={tone.loudness} onChange={(on) => patchRoom(open.group, me.uuid, { tone: { ...tone, loudness: on } })} />
                {soundbar && <Toggle label={t('scenes.nightMode')} on={bar.night_mode} onChange={(on) => patchRoom(open.group, me.uuid, { soundbar: { ...bar, night_mode: on } })} />}
                {soundbar && <Toggle label={t('scenes.speech')} on={bar.speech} onChange={(on) => patchRoom(open.group, me.uuid, { soundbar: { ...bar, speech: on } })} />}
              </div>
            </div>
          </Window>
        )
      })()}
      {open?.kind === 'music' && group && (
        <MusicPage household={households.find((h) => h.id === group.household)} kind={group.play?.item_kind === 'playlist' ? 'playlists' : 'favorites'} value={group.play?.uri || ''}
                   onClose={() => setOpen(null)}
                   onPick={(item) => { patchGroup(open.group, { play: { kind: 'item', uri: item.uri, metadata: item.metadata || '', title: item.title, art: item.art || '', item_kind: item.kind || group.play?.item_kind || '', service: item.service_name || '' } }); setOpen(null) }} />
      )}
    </>
  )
}

// The system's favorites, or its playlists, to choose what a group starts.
function MusicPage({ household, kind, value, onClose, onPick }) {
  const { t } = useI18n()
  const choices = useMusicChoices(household)
  const rows = (choices || []).filter((row) => row.group === kind)
  if (choices === null) return <Page title={t('scenes.chooseTitle')} onClose={onClose} list><Busy label={t('desk.browse.loading')} /></Page>
  if (!rows.length) return <Page title={t('scenes.chooseTitle')} text={t('scenes.noMusic')} onClose={onClose} />
  return (
    <Page title={t('scenes.chooseTitle')} list onClose={onClose}
          options={rows.map((row) => ({ key: row.uri, label: row.title, current: row.uri === value, lead: row.art ? <span className="c3-art c3-art-row"><SvcImg src={row.art} /></span> : null, onPick: () => onPick(row) }))} />
  )
}
