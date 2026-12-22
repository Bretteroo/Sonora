import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Browse from '../Browse.jsx'
import ClockPage from '../Clock.jsx'
import { QueuePlayerPanel } from '../Queue.jsx'
import { useQueuePages } from '../useQueuePages.js'
import ScenesPanel from '../Scenes.jsx'
import TextEntry from '../TextEntry.jsx'
import { useTenfootNavigation } from '../navigation.js'
import '../tf.css'

const zone = {
  uuid: 'room-0', name: 'Kitchen', household: 'h1',
  transport: { source: 'queue', track_number: 100, queue_length: 200, state: 'PLAYING' },
}
const zones = { [zone.uuid]: zone }
const group = { id: 'group', coordinator: zone.uuid, members: [zone.uuid] }
const groups = [group]
window.tenfootFixture = { zones, groups, zoneList: [zone] }
const households = [{ id: 'h1', generation: 'S2', zone_uuids: [zone.uuid] }]
const servicesByHh = { h1: [{ id: 42, name: 'Test Music', capabilities: 1 }] }
const libraryByHh = { h1: true }
const accountChoice = {}

function Fixture() {
  useTenfootNavigation()
  const [queueEpoch, setQueueEpoch] = useState(0)
  useEffect(() => {
    const changed = () => setQueueEpoch((epoch) => epoch + 1)
    window.addEventListener('test-queue-change', changed)
    return () => window.removeEventListener('test-queue-change', changed)
  }, [])
  window.tenfootFixture.queueEpochs = { [zone.uuid]: queueEpoch }
  const queue = useQueuePages(zone)
  const kind = new URLSearchParams(location.search).get('panel')
  const [closed, setClosed] = useState(false)
  const onClose = () => setClosed(true)
  return <TextEntry className="tf-player">
    <div className="tf-player-drawer-panel" style={{ height: 490 }} data-tenfoot-panel={kind}>
      {!closed && kind === 'browse' && <Browse households={households} zones={zones} groups={groups}
        activeZone={zone} roomChosen servicesByHh={servicesByHh} servicesRaw={[]}
        libraryByHh={libraryByHh} accountChoice={accountChoice} servicesVersion={0} favoritesEpoch={0} systemFilter="all" onClose={onClose} />}
      {!closed && kind === 'queue' && <QueuePlayerPanel zone={zone} queue={queue} onClose={onClose} />}
      {!closed && kind === 'scenes' && <ScenesPanel zones={zones} onClose={onClose} />}
      {!closed && kind === 'alarms' && <ClockPage households={households} zones={zones}
        activeZone={zone} activeGroup={group} systemFilter="all" onClose={onClose} />}
    </div>
  </TextEntry>
}

createRoot(document.querySelector('#root')).render(<Fixture />)
