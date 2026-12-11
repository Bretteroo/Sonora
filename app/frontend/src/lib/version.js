// A speaker's software as one label: the release, then its build in
// parentheses, "18.8 (97.1-80312)". The S2 app's update notices name the
// build, so a release number alone could not be matched against them. Either
// half alone stands by itself (an UpdateItem carries only the build).
export function versionLabel(release, build) {
  const r = String(release || '').trim()
  const b = String(build || '').trim()
  if (r && b && r !== b) return `${r} (${b})`
  return r || b
}

// Where Sonos says what a speaker update brings. Sonos keeps release notes
// for S2 only; an S1 update has none to link to.
export const S2_RELEASE_NOTES_URL = 'https://support.sonos.com/en-us/article/release-notes-sonos-system-updates'

// The builds a system's update installs, each with how many speakers take
// it, the most first. Its players do not all go to one build: S2's legacy
// players (Play:1, Play:3) stay on a line of their own.
export function updateBuilds(update) {
  const counts = new Map()
  for (const target of update?.targets || []) {
    const label = versionLabel(target.display, target.version)
    if (label) counts.set(label, (counts.get(label) || 0) + 1)
  }
  if (!counts.size) {
    const label = versionLabel(update?.display, update?.version)
    return label ? [{ label, count: Math.max(1, (update?.players || []).length) }] : []
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count }))
}

// Those builds on one line, for a heading or a source row.
export function updateBuildsLabel(update) {
  return updateBuilds(update).map((build) => build.label).join(', ')
}

// The same update narrowed to one player, for updating that player alone.
export function updateForPlayer(update, uuid) {
  const target = (update?.targets || []).find((each) => each.uuid === uuid)
  return target ? { ...update, targets: [target], players: [target.name] } : null
}

// "Update Available", or "Updates Available" where there is more than one
// build to install. `pending` is a list of { household, update }.
export function updateTitle(t, pending) {
  const builds = (pending || []).reduce((n, each) => n + updateBuilds(each.update).length, 0)
  return t(builds > 1 ? 'desk.update.titleMany' : 'desk.update.title')
}

// The question before a speaker update, in its parts: the lead (device or
// devices, by how many in all), a section per system with an update, each
// build a line with its count, the warning, and Sonos' notes where there are
// any. A section is headed "S1:" or "S2:" only where the house has both.
// `one` is the question for a single speaker: its system is named in the
// dialog's title instead, its one build stands without a count, and the
// warning speaks of this device.
export function updateNotice(t, households, pending, { one = false } = {}) {
  const kinds = new Set((households || []).map((h) => h.generation).filter(Boolean))
  let total = 0
  let notes = ''
  const sections = (pending || []).map(({ household, update }) => {
    const system = (households || []).find((h) => h.id === household)?.generation || ''
    const lines = updateBuilds(update).map(({ label, count }) => {
      total += count
      return one ? t('desk.update.version', { version: label }) : t.plural('desk.update.line', count, { version: label })
    })
    if (system === 'S2' && lines.length) notes = S2_RELEASE_NOTES_URL
    return { heading: !one && kinds.size > 1 && system ? `${system}:` : '', lines }
  }).filter((section) => section.lines.length)
  return { lead: t(total === 1 ? 'desk.update.lead.one' : 'desk.update.lead.other'), sections,
           warning: t(one ? 'desk.update.interruptOne' : 'desk.update.interrupt'), notes }
}

// The title of a single speaker's update question: its name, and its system,
// "Den (S2)", only where the house has both S1 and S2.
export function speakerUpdateTitle(households, householdId, name) {
  const kinds = new Set((households || []).map((h) => h.generation).filter(Boolean))
  const system = (households || []).find((h) => h.id === householdId)?.generation
  return system && kinds.size > 1 ? `${name} (${system})` : name
}

// The notice as plain text, a blank line between its parts, for the screens
// that take a string.
export function updateNoticeText(t, households, pending, options = {}) {
  const { lead, sections, warning } = updateNotice(t, households, pending, options)
  return [lead, ...sections.map((section) => [section.heading, ...section.lines].filter(Boolean).join('\n')), warning].join('\n\n')
}
