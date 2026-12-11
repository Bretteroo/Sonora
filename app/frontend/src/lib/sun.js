// Whether the sun is down where this browser's clock is set, worked out on the page with no
// network: the time zone names a place (sunZones.js), and the sunrise equation gives that place's
// sunrise and sunset for the day. A zone can span many degrees, so this is the hour at its
// principal city, which is close enough to light a key by.
import { useEffect, useState } from 'react'
import { SUN_ZONES } from './sunZones.js'

const RAD = Math.PI / 180
const J2000 = 2451545
const sin = (degrees) => Math.sin(degrees * RAD)
const cos = (degrees) => Math.cos(degrees * RAD)

let table = null
function places() {
  if (!table) {
    table = new Map()
    for (const entry of SUN_ZONES.split(';')) {
      const [name, at] = entry.split(':')
      const [latitude, longitude] = at.split(',').map(Number)
      table.set(name, { latitude, longitude })
    }
  }
  return table
}

/** The zone's standard offset from UTC in minutes, east positive: the smaller of its January and
 *  July offsets, so daylight saving time is left out. */
function standardOffset(date) {
  const year = date.getFullYear()
  return -Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset())
}

/** Where a time zone is. A zone the table lacks (UTC, a fixed offset) is placed on the equator at
 *  the longitude its standard offset implies, which gives days of about twelve hours. */
export function placeOf(zone, date = new Date()) {
  return places().get(zone) || { latitude: 0, longitude: Math.max(-180, Math.min(180, standardOffset(date) / 4)) }
}

/** Sunrise and sunset, as epoch milliseconds, for the solar day numbered `day` (days since noon UTC
 *  on 2000-01-01) at a place. `always` is 'up' or 'down' when the sun does neither that day. */
function solarDay(day, { latitude, longitude }) {
  const mean = day - longitude / 360
  const anomaly = (357.5291 + 0.98560028 * mean) % 360
  const center = 1.9148 * sin(anomaly) + 0.02 * sin(2 * anomaly) + 0.0003 * sin(3 * anomaly)
  const ecliptic = (anomaly + center + 180 + 102.9372) % 360
  const transit = J2000 + mean + 0.0053 * sin(anomaly) - 0.0069 * sin(2 * ecliptic)
  const declination = Math.asin(sin(ecliptic) * sin(23.4397)) / RAD
  // -0.833 degrees: the sun's upper edge on the horizon, with the usual allowance for refraction.
  const hour = (sin(-0.833) - sin(latitude) * sin(declination)) / (cos(latitude) * cos(declination))
  const toMs = (julian) => (julian - 2440587.5) * 86400000
  if (hour < -1) return { always: 'up', rise: toMs(transit - 0.5), set: toMs(transit + 0.5) }
  if (hour > 1) return { always: 'down' }
  const half = Math.acos(hour) / RAD / 360
  return { rise: toMs(transit - half), set: toMs(transit + half) }
}

/** The sunrise and sunset nearest a moment at a place, for display or testing. */
export function sunTimes(date, place) {
  const day = Math.round(date.getTime() / 86400000 + 2440587.5 - J2000 + place.longitude / 360)
  return solarDay(day, place)
}

/** True between sunset and sunrise at a place. */
export function sunIsDown(date, place) {
  const now = date.getTime()
  const day = Math.round(now / 86400000 + 2440587.5 - J2000 + place.longitude / 360)
  for (const d of [day - 1, day, day + 1]) {
    const { rise, set, always } = solarDay(d, place)
    if (always !== 'down' && now >= rise && now < set) return false
  }
  return true
}

function browserZone() {
  try { return new Intl.DateTimeFormat().resolvedOptions().timeZone || '' } catch { return '' }
}

/** True while the sun is down in this browser's time zone; checked again every minute. */
export function useSunDown() {
  const read = () => { const now = new Date(); return sunIsDown(now, placeOf(browserZone(), now)) }
  const [down, setDown] = useState(read)
  useEffect(() => {
    const timer = setInterval(() => setDown(read()), 60000)
    return () => clearInterval(timer)
  }, [])
  return down
}
