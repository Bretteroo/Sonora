// The login of a music folder, asked for when a song from it is first to play in this browser.
//
// A speaker never gives away the login it was handed with a folder, so for a folder that was
// not added through Sonora the reader is asked once, in the theme's own dialog. The theme finds
// the question in the store (`useSystem().libraryLogin`) and says that it shows it (`shown`): one
// made before there was such a question never does, and the song is then told of in a notice.

let question = null
let turn = Promise.resolve()
const open = new Map()
const declined = new Set()
const listeners = new Set()
const tell = () => { for (const listener of listeners) listener(question) }

// How long a theme has to show a question.
const UNSEEN_MS = 1500

/** Hear of each question as it is asked, answered, and over (null). */
export function onLoginAsked(listener) {
  listeners.add(listener)
  listener(question)
  return () => listeners.delete(listener)
}

/** The folder an answer of the server's waits on the login of, with why: of the song asked for,
 * or of one it was passed over for. Null where it waits on none. */
export function wantsLogin(answer) {
  return [answer, ...(answer?.passed || [])].find((found) => /^library-login/.test(found?.reason || '')) || null
}

/** Whether a folder's login is being asked for now, or is about to be. */
export const beingAsked = (folder) => open.has(folder)

/** Ask for it. Comes to `given`, `declined`, or `unseen`. Where the reader has declined, only a song
 * they pick themselves (`pressed`) asks again. */
export function askLogin(wants, pressed = false) {
  const { folder } = wants
  if (pressed) declined.delete(folder)
  if (open.has(folder)) return open.get(folder)
  if (declined.has(folder)) return Promise.resolve('declined')
  const asked = turn.then(() => put(wants)).finally(() => open.delete(folder))
  open.set(folder, asked)
  turn = asked.catch(() => {})
  return asked
}

function put({ folder, server, reason, username = '' }) {
  return new Promise((done) => {
    let seen = false
    const over = (how) => {
      if (question?.folder !== folder) return
      question = null
      if (how === 'declined') declined.add(folder)
      tell()
      done(how)
    }
    const change = (more) => { if (question?.folder === folder) { question = { ...question, ...more }; tell() } }
    question = {
      folder, server, username, refused: reason === 'library-login-refused', busy: false, error: '',
      shown: () => { seen = true },
      cancel: () => over('declined'),
      submit: async (user, password) => {
        if (question?.folder !== folder || question.busy) return ''
        change({ busy: true, error: '' })
        const answer = await fetch('/api/library/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folder, username: user, password }),
        }).then((got) => got.json()).catch(() => null)
        if (answer?.ok) { over('given'); return '' }
        const reason = answer?.reason || 'failed'
        change({ busy: false, error: reason })
        return reason
      },
    }
    tell()
    setTimeout(() => { if (!seen) over('unseen') }, UNSEEN_MS)
  })
}

const ERRORS = { 'library-login-refused': 'local.login.refused', 'library-away': 'local.cannotPlay.libraryAway',
                 'library-closed': 'local.cannotPlay.libraryClosed', gone: 'local.login.gone' }

/** The question as a theme shows it, in the reader's language: `title`, `body`, what becomes of the
 * login (`keeps`), and what was wrong with the last one (`error`), if anything was. `submit` comes to
 * the same, or to '' once the folder opened. Themes of other people's rely on every name here
 * (tests/theme_engine_build.py). */
export function worded(asked, t) {
  if (!asked) return null
  const { folder, server, username, busy, shown, cancel } = asked
  const named = { folder, server }
  const wrong = (reason) => (reason ? t(ERRORS[reason] || 'local.login.failed', named) : '')
  return { folder, server, username, busy, shown, cancel, title: t('local.login.title'),
           body: t(asked.refused ? 'local.login.again' : 'local.login.body', named), keeps: t('local.login.keeps'),
           error: wrong(asked.error), submit: (user, password) => asked.submit(user, password).then(wrong) }
}
