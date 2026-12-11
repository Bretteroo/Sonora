// node frontend/src/lib/version.check.mjs
import { versionLabel, updateBuilds, updateBuildsLabel, updateForPlayer, updateTitle, updateNoticeText, speakerUpdateTitle } from './version.js'

let failed = 0
const is = (got, want, what) => {
  const ok = got === want
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `\n      got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`)
}

is(versionLabel('18.8', '97.1-80312'), '18.8 (97.1-80312)', 'release, then the build in parentheses')
is(versionLabel('11.16.1', '57.23-74170'), '11.16.1 (57.23-74170)', 'S1 reads the same way')
is(versionLabel('', '97.2-81220'), '97.2-81220', 'a build alone stands by itself')
is(versionLabel('18.8', ''), '18.8', 'a release alone stands by itself')
is(versionLabel('18.8', '18.8'), '18.8', 'the same number is not printed twice')
is(versionLabel(undefined, null), '', 'nothing known prints nothing')

const t = (key, v) => (v ? `${key} ${JSON.stringify(v)}` : key)
t.plural = (key, count, vars) => t(`${key}.${count === 1 ? 'one' : 'other'}`, { count, ...vars })
const s2 = { pending: true, version: '98.1-83231', display: '27.5', targets: [
  { uuid: 'A', version: '98.1-83231', display: '27.5' }, { uuid: 'B', version: '98.1-83231', display: '27.5' },
  { uuid: 'C', version: '98.1-83231', display: '27.5' }, { uuid: 'D', version: '86.12-83150', display: '27.5' }] }
const s1 = { pending: true, version: '57.23-83121', display: '11.16.2', targets: [{ uuid: 'E', version: '57.23-83121', display: '11.16.2' }] }

is(JSON.stringify(updateBuilds(s2)), JSON.stringify([{ label: '27.5 (98.1-83231)', count: 3 }, { label: '27.5 (86.12-83150)', count: 1 }]), 'each build with how many take it, the most first')
is(updateBuildsLabel(s2), '27.5 (98.1-83231), 27.5 (86.12-83150)', 'the builds on one line')
is(updateBuildsLabel({ version: '97.2-81220', display: '27.1', players: ['x'] }), '27.1 (97.2-81220)', 'an answer without targets names its one version')
is(updateTitle(t, [{ update: s2 }]), 'desk.update.titleMany', 'two builds make the title plural')
is(updateTitle(t, [{ update: s1 }]), 'desk.update.title', 'one build keeps it singular')
is(JSON.stringify(updateForPlayer(s2, 'D').targets), JSON.stringify([s2.targets[3]]), 'one player narrows the update to its own build')
is(updateForPlayer(s2, 'Z'), null, 'a player with nothing waiting has no update')

const both = [{ id: 'a', generation: 'S1' }, { id: 'b', generation: 'S2' }]
is(updateNoticeText(t, both, [{ household: 'a', update: s1 }, { household: 'b', update: s2 }]),
   ['desk.update.lead.other', 'S1:\ndesk.update.line.one {"count":1,"version":"11.16.2 (57.23-83121)"}',
    'S2:\ndesk.update.line.other {"count":3,"version":"27.5 (98.1-83231)"}\ndesk.update.line.one {"count":1,"version":"27.5 (86.12-83150)"}',
    'desk.update.interrupt'].join('\n\n'), 'with S1 and S2 both present, each system is headed')
is(updateNoticeText(t, [{ id: 'b', generation: 'S2' }], [{ household: 'b', update: updateForPlayer(s2, 'D') }]),
   ['desk.update.lead.one', 'desk.update.line.one {"count":1,"version":"27.5 (86.12-83150)"}', 'desk.update.interrupt'].join('\n\n'),
   'with one kind only there is no heading, and one device in all is "device"')

is(updateNoticeText(t, both, [{ household: 'b', update: updateForPlayer(s2, 'D') }], { one: true }),
   ['desk.update.lead.one', 'desk.update.version {"version":"27.5 (86.12-83150)"}', 'desk.update.interruptOne'].join('\n\n'),
   'one speaker: no system heading even with both kinds, no count, and the warning for this device')
is(speakerUpdateTitle(both, 'b', 'Den'), 'Den (S2)', "one speaker's question is titled with its system")
is(speakerUpdateTitle([{ id: 'b', generation: 'S2' }], 'b', 'Den'), 'Den', 'with one kind only, the title names no system')

if (failed) process.exit(1)
