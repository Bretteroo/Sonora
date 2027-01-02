// The login of a music folder is asked for once for all its songs, comes to `given` when the folder
// opens, is not asked for again by a list going on by itself once the reader has declined, and is
// told of by a notice where the theme shows no such question.
const asked = []
let answer = { ok: true }
globalThis.fetch = async (url, { body }) => { asked.push([url, JSON.parse(body)]); return { json: async () => answer } }
const { askLogin, beingAsked, onLoginAsked, wantsLogin, worded } = await import('./libraryLogin.js')

let failures = 0
const is = (got, want, what) => { const [a, b] = [JSON.stringify(got), JSON.stringify(want)]; if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) } }
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const t = (key, named = {}) => `${key}${named.server ? ` ${named.server}` : ''}`
let shown = null
const off = onLoginAsked((question) => { shown = worded(question, t); shown?.shown() })
const wants = (folder, reason = 'library-login') => ({ reason, folder, server: 'NAS', username: 'sam' })

is(wantsLogin({ url: 'x', passed: [{ reason: 'gone' }, wants('//NAS/a')] })?.folder, '//NAS/a', 'a song that was passed over for it')
is([wantsLogin({ reason: 'library-away' }), wantsLogin(null), wantsLogin({ url: 'x' })], [null, null, null], 'nothing else waits on a login')

{
  const first = askLogin(wants('//NAS/a'), true)
  const second = askLogin(wants('//NAS/a'))
  await wait(5)
  is([shown.folder, shown.username, shown.body, shown.error, beingAsked('//NAS/a')], ['//NAS/a', 'sam', 'local.login.body NAS', '', true], 'what is asked')
  answer = { ok: false, reason: 'library-login-refused' }
  is(await shown.submit('sam', 'wrong'), 'local.login.refused NAS', 'a login that is refused is told of')
  is([shown.error, shown.busy], ['local.login.refused NAS', false], 'and the question stays')
  answer = { ok: true }
  is(await shown.submit('sam', 'right'), '', 'the right one')
  is([await first, await second, shown, beingAsked('//NAS/a')], ['given', 'given', null, false], 'opens the folder for every song that waited')
  is(asked, [['/api/library/login', { folder: '//NAS/a', username: 'sam', password: 'wrong' }], ['/api/library/login', { folder: '//NAS/a', username: 'sam', password: 'right' }]], 'the server is told once each')
}
{
  const first = askLogin(wants('//NAS/b', 'library-login-refused'), true)
  const other = askLogin(wants('//NAS/c'), true)
  await wait(5)
  is([shown.folder, shown.body], ['//NAS/b', 'local.login.again NAS'], 'one question at a time')
  shown.cancel()
  is(await first, 'declined', 'declined')
  await wait(5)
  is(shown.folder, '//NAS/c', 'then the next')
  shown.cancel()
  await other
  is(await askLogin(wants('//NAS/b')), 'declined', 'a list going on by itself does not ask again')
  const pressed = askLogin(wants('//NAS/b'), true)
  await wait(5)
  is(shown?.folder, '//NAS/b', 'a song picked by hand does')
  shown.cancel()
  await pressed
}
off()
is(await askLogin(wants('//NAS/d'), true), 'unseen', 'a theme that shows no question')

if (failures) process.exit(1)
console.log('libraryLogin: all passed')
