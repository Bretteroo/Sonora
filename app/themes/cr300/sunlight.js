// Which way the sun is from the earth at a moment, for a picture that has the earth in it (pictures.js,
// u_sun). It is worked out here, with no network, to about a tenth of a degree.

const RAD = Math.PI / 180

/** The direction to the sun from the middle of the earth at `ms` (epoch milliseconds), one unit long: how
 *  much of it is toward the equator at 90 degrees east, toward the north pole, and toward the equator at
 *  Greenwich. */
export function sunlight(ms) {
  const days = ms / 86400000 - 10957.5 // since noon UTC on 2000-01-01
  const anomaly = (357.5291 + 0.98560028 * days) * RAD
  const ecliptic = (280.4665 + 0.98564736 * days + 1.9146 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD
  const north = Math.sin(23.4365 * RAD) * Math.sin(ecliptic)
  // How far the sun is behind the clock, in days: up to a quarter of an hour either way, by the time of year.
  const late = 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * ecliptic)
  const east = -2 * Math.PI * (days - late)
  const level = Math.sqrt(1 - north * north)
  return [level * Math.sin(east), north, level * Math.cos(east)]
}
