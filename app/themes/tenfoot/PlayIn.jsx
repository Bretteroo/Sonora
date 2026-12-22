import React, { useRef, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { playTarget } from '../../frontend/src/lib/browserRoom.js'
import { groupTitle, householdOf } from './data.js'
import * as I from './icons.jsx'
import { IconButton, Sheet } from './m3.jsx'
import { usePanelListNavigation } from './usePanelListNavigation.js'
import Scrollbar from './Scrollbar.jsx'
import { StandardPanelTitle } from './StandardPanel.jsx'

const speakerOnly = /^(?:x-file-cifs|x-rincon|x-rincon-stream|x-rincon-playlist|x-rincon-queue|x-sonos-htastream|x-sonos-vli|x-sonos-spotify|spotify):/i

export function playInTargets({ groups, zones, households, activeZone, items, sourceZone, directZone }) {
  if (!items.length || items.some((item) => !item.uri)) return []
  const household = householdOf(households, sourceZone)?.id
  const activeHousehold = householdOf(households, activeZone?.uuid)?.id
  const directTarget = directZone ?? (!activeZone?.local && activeHousehold && household && activeHousehold !== household
    ? null : playTarget(activeZone, sourceZone))
  const browserEligible = items.every((item) => !speakerOnly.test(item.uri))
  return groups.flatMap((group) => {
    const zone = zones[group.coordinator]
    if (!zone || zone.online === false) return []
    if (zone.local ? !browserEligible : !household || householdOf(households, zone.uuid)?.id !== household) return []
    return [{ group, zone, direct: zone.uuid === directTarget || Boolean(group.members?.includes(directTarget)) }]
  })
}

export default function PlayIn({ title, targets, zones, onPlay, onClose }) {
  const { t } = useI18n()
  const header = useRef(null)
  const list = useRef(null)
  const pending = useRef(false)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const label = t('tf.playIn')
  const preferred = targets.find((target) => target.direct) || targets[0]
  const navigation = usePanelListNavigation({
    header, list, rowSelector: '[data-room-panel-row]', rowKey: (row) => row.dataset.roomPanelRow, activeSelector: '[aria-current]',
    onClose,
  })

  const play = async (target) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setFailed(false)
    try {
      if (await onPlay(target)) onClose()
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <Sheet kind="side" title={label} onClose={onClose} className="tf-play-in tf-player-popup">
      <div className="tf-play-in-panel" ref={navigation.panel} onFocus={navigation.onFocus} onKeyDown={navigation.onKeyDown}>
        <header ref={header}>
          <StandardPanelTitle title={label}
            start={<IconButton data-autofocus={!targets.length || undefined} label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
          <p className="tf-play-in-title">{title}</p>
        </header>
        <div className="tf-play-in-area">
          <div className="tf-play-in-list" ref={list} id={navigation.listId} aria-label={label} role="group" aria-busy={busy}>
            {targets.map((target) => {
              const { group, zone, direct } = target
              return (
                <div key={zone.uuid} data-room-panel-row={zone.uuid}>
                  <button type="button" className="tf-play-in-row" name="play"
                          data-autofocus={target === preferred || undefined}
                          aria-current={direct || undefined} aria-disabled={busy || undefined}
                          onClick={() => play(target)}>
                    <I.Speaker aria-hidden="true" />
                    <span>{groupTitle(group, zones, t) || zone.name}</span>
                  </button>
                </div>
              )
            })}
            {!targets.length && <p>{t('tf.noRooms')}</p>}
          </div>
          <Scrollbar viewportRef={list} viewportId={navigation.listId} label={label}
                     onReturn={() => navigation.focusVisible()} onArrowRight={navigation.focusHeader} />
        </div>
        {failed && <p className="tf-play-in-error" role="status">{t('tf.playInFailed')}</p>}
      </div>
    </Sheet>
  )
}
