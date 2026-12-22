import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const [playwright, executablePath, scenario] = process.argv.slice(2)
if (!playwright || !executablePath || !scenario) {
  console.error('Usage: node browser-regressions.mjs <playwright-core entry> <Firefox binary> <browse-return|browse-selection-focus|duration|backspace|escape-popup|queue-move|queue-selection-focus|queue-shell-room|queue-shell-startup|queue-shell-jump|queue-shell-portrait|stale-playlist-removal|player-messages>')
  process.exit(2)
}

const frontend = fileURLToPath(new URL('../../../frontend/', import.meta.url))
const { createServer } = await import(new URL('../../../frontend/node_modules/vite/dist/node/index.js', import.meta.url))
const { firefox } = await import(pathToFileURL(resolve(playwright)).href)
const server = await createServer({
  root: frontend,
  configFile: resolve(frontend, 'vite.config.js'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, proxy: {}, hmr: false },
  plugins: (scenario.startsWith('queue-shell-') || scenario === 'player-messages') ? [] : [{
    name: 'tenfoot-browser-fixtures',
    enforce: 'pre',
    load(id) {
      if (id === resolve(frontend, 'src/lib/store.jsx')) return `
        export const useSystem = () => ({ ...window.tenfootFixture, actions: {
          async addFavoriteItem(uuid, item) {
            const response = await fetch('/api/favorites/add', {
              method: 'POST', body: JSON.stringify({ zone: uuid, ...item }),
            })
            return response.ok ? response.json() : null
          },
          async movePlaylistTrack(zone, id, index, to) {
            return (await fetch('/api/test-playlist-move', { method: 'POST', body: JSON.stringify({zone, id, index, to}) })).ok
          },
          async removePlaylistTrack(zone, id, index) {
            return (await fetch('/api/test-playlist-remove', { method: 'POST', body: JSON.stringify({zone, id, index}) })).ok
          },
          async removeFavorite(uuid, id) {
            const response = await fetch('/api/test-remove-favorite', {
              method: 'POST', body: JSON.stringify({ uuid, id }),
            })
            return response.ok
          },
          async removeFromQueue(uuid, index) {
            const response = await fetch('/api/queue/' + uuid + '/' + index, { method: 'DELETE' })
            if (response.ok) window.dispatchEvent(new Event('test-queue-change'))
            return response.ok
          },
          async reorderQueue(uuid, from, before) {
            const response = await fetch('/api/test-reorder', {
              method: 'POST', body: JSON.stringify({ uuid, from, before }),
            })
            return response.ok
          },
        } })
      `
      if (id === resolve(frontend, 'src/i18n/index.jsx')) return `
        export const I18nProvider = ({ children }) => children
        const t = (key, vars) => key === 'desk.search.in' ? vars.service : key
        t.plural = (key, count) => count + ' ' + key
        export const useI18n = () => ({ t, language: 'en-US' })
      `
    },
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url.split('?')[0] !== '/tenfoot-test') return next()
        const html = await vite.transformIndexHtml('/tenfoot-test', `<!doctype html>
          <html data-theme="tenfoot"><head><meta charset="utf-8"></head>
          <body><div id="root"></div><script type="module" src="/@fs/${fileURLToPath(new URL('./fixture.jsx', import.meta.url))}"></script></body></html>`)
        res.setHeader('content-type', 'text/html')
        res.end(html)
      })
    },
  }],
})

const search = '.tf-browse-search-row input'
const row = (id) => `[data-browse-key="${id}"]`
const open = (id) => `${row(id)} [data-library-action="open"]`
const track = (id, title) => ({ id, title, uri: `x-sonos-http:${id}?sid=42`, item_type: 'track' })
const folder = (id, title) => ({ id, title, is_container: true })
const searchResult = (id, title) => ({
  ...folder(id, title), uri: `x-rincon-cpcontainer:${id}?sid=42`, item_type: 'album',
})
const category = { id: 'albums', title: 'Albums' }

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

async function setup(browser, panel, api) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const reply = await api(new URL(request.url()), request)
    if (reply) await route.fulfill(reply)
    else if (request.method() === 'GET') await route.fulfill({ json: {} })
    else await route.fulfill({ status: 501, json: { error: 'Unexpected write' } })
  })
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/tenfoot-test?panel=${panel}`, { waitUntil: 'commit', timeout: 20000 })
  return {
    page, errors,
    press: async (...keys) => { for (const key of keys) await page.keyboard.press(key) },
    focused: (selector) => page.locator(`${selector}:focus`).waitFor(),
    activate: async (selector) => {
      await page.locator(selector).focus()
      await page.keyboard.press('Enter')
    },
  }
}

function browseReply(url) {
  if (url.pathname !== '/api/services/42/browse') return
  const items = {
    root: [track('home-track', 'Home Track')],
    'matching-album': [folder('disc', 'Disc'), track('album-track', 'Album Track')],
    disc: [track('disc-track', 'Disc Track')],
  }[url.searchParams.get('item')] ?? []
  return { json: { items, total: items.length } }
}

async function openService(page) {
  await page.getByText('Test Music', { exact: true }).first().click()
  await page.locator(row('home-track')).waitFor()
}

async function browseReturn(browser) {
  for (const via of ['Backspace', 'breadcrumb']) {
    const requested = deferred()
    const release = deferred()
    const { page, press, focused, activate, errors } = await setup(browser, 'browse', async (url) => {
      if (url.pathname === '/api/services/42/search') {
        const child = url.searchParams.get('term') === 'child'
        if (child) {
          requested.resolve()
          await release.promise
        }
        const items = child ? [track('late-child', 'Late Child')] : [
          searchResult('matching-album', 'Matching Album'), track('parent-track', 'Parent Track'),
        ]
        return { json: { available: [category], categories: [{ ...category, items }] } }
      }
      return browseReply(url)
    })
    try {
      await openService(page)
      await page.locator(search).focus()
      await page.keyboard.type('parent')
      await press('Enter')
      await page.getByRole('button', { name: 'Albums', exact: true }).click()
      await page.locator(open('matching-album')).waitFor()
      const headers = page.locator('[data-browse-search-categories]')
      await headers.waitFor()
      const savedCategories = await headers.innerText()
      const savedScope = await page.locator(search).getAttribute('placeholder')
      const resultRows = page.locator('.tf-results [data-browse-key]')
      const resultKeys = () => resultRows.evaluateAll((rows) => rows.map((row) => row.dataset.browseKey))
      const savedKeys = await resultKeys()
      await activate(open('matching-album'))
      await page.locator(row('album-track')).waitFor()
      await activate(open('disc'))
      await page.locator(row('disc-track')).waitFor()

      const playDiscTrack = `${row('disc-track')} [data-library-action="now"]`
      await page.locator(playDiscTrack).focus()
      await press('ArrowUp')
      await focused('.tf-appbar-browse :is(button, input)')
      await press('ArrowDown')
      await focused(playDiscTrack)

      await page.locator(search).focus()
      await page.keyboard.type('child')
      await press('Enter')
      await Promise.race([requested.promise, page.waitForTimeout(6000).then(() => assert.fail('Child request never started'))])
      if (via === 'Backspace') {
        await activate('[data-browse-back]')
        await page.locator(row('disc-track')).waitFor()
        await page.locator(`${row('disc-track')} [data-library-action="now"]`).focus()
        await press('Backspace')
        await page.locator(row('album-track')).waitFor()
        await press('Backspace')
      } else {
        // Clearing the active query reveals the breadcrumbs without leaving the child page.
        await activate('[data-browse-back]')
        await page.locator('.tf-crumbs button').first().click()
      }
      await focused(open('matching-album'))
      const late = page.waitForResponse((response) =>
        new URL(response.url()).searchParams.get('term') === 'child', { timeout: 5000 })
      release.resolve()
      await (await late).finished()
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      assert.equal(await page.locator(search).inputValue(), 'parent')
      assert.equal(await page.locator(search).getAttribute('placeholder'), savedScope)
      assert.equal(await headers.innerText(), savedCategories)
      assert.equal(await page.getByRole('button', { name: 'Albums', exact: true }).getAttribute('aria-pressed'), 'true')
      await page.locator(row('parent-track')).waitFor()
      assert.equal(await page.locator([row('late-child'), row('disc-track'), row('album-track')].join(',')).count(), 0)
      assert.deepEqual(await resultKeys(), savedKeys)
      await focused(open('matching-album'))
      assert.equal(await page.locator(open('matching-album')).evaluate((button) => {
        const viewport = button.closest('.tf-browse-viewport').getBoundingClientRect()
        const bounds = button.getBoundingClientRect()
        return bounds.bottom > viewport.top && bounds.top < viewport.bottom
      }), true)
      assert.deepEqual(errors, [])
    } finally {
      release.resolve()
      await page.close()
    }
  }
}

async function backspace(browser) {
  const { page, press, focused, activate, errors } = await setup(browser, 'browse', browseReply)
  try {
    await openService(page)
    await page.locator(search).focus()
    await page.keyboard.type('abc')
    await press('Backspace')
    assert.equal(await page.locator(search).inputValue(), 'ab')
    await focused(search)
    await press('Escape')
    await page.locator(row('home-track')).waitFor()
    const options = `${row('home-track')} [data-library-action="options"]`
    await activate(options)
    await focused('[role="menuitem"]')
    await press('Backspace')
    await page.getByRole('menu').waitFor({ state: 'hidden' })
    await focused(options)
    await press('Backspace')
    await page.locator(row('home-track')).waitFor({ state: 'detached' })
    await page.getByText('Test Music', { exact: true }).first().waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

async function escapePopup(browser) {
  const { page, press, focused, activate, errors } = await setup(browser, 'browse', browseReply)
  try {
    await openService(page)
    const input = page.locator(search)
    const original = await input.inputValue()
    await activate(search)
    const popup = page.locator('.tf-osk[role="dialog"]')
    await focused('.tf-osk [data-key="done"]')
    await press('x')
    assert.notEqual(await popup.locator('input').inputValue(), original)
    await press('Escape')
    await popup.waitFor({ state: 'detached' })
    await focused(search)
    assert.equal(await input.inputValue(), original)
    await page.locator(row('home-track')).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

async function duration(browser) {
  for (const kind of ['scenes', 'alarms']) {
    const scene = kind === 'scenes'
    let saved
    let preview
    let newScene
    let writes = 0
    let record = scene ? {
      id: 'scene-1', name: 'Evening', groups: [{
        household: 'h1', rooms: [{
          uuid: 'room-0', name: 'Kitchen', volume: 20,
          tone: { bass: 0, treble: 0, loudness: true },
        }], sleep: 60,
        play: { kind: 'item', uri: 'x-file-cifs://library/track.flac', title: 'Test Favorite' },
      }],
    } : {
      ID: '1', Enabled: '1', StartTime: '07:30:00', room: 'Kitchen', RoomUUID: 'room-0',
      Recurrence: 'DAILY', ProgramURI: 'x-rincon-buzzer:0', Volume: '30', Duration: '01:00:00',
    }
    const { page, press, focused, activate, errors } = await setup(browser, kind, (url, request) => {
      if (request.method() === 'PUT' && url.pathname === (scene ? '/api/scenes/scene-1' : '/api/alarms/1')) {
        writes++
        saved = request.postDataJSON()
        record = scene ? { ...record, ...saved } : { ...record, Duration: saved.duration }
        return { json: scene ? record : { alarms: [record] } }
      }
      if (scene && request.method() === 'POST' && url.pathname === '/api/scenes/apply') {
        preview = request.postDataJSON()
        return { json: { set: ['Kitchen'] } }
      }
      if (scene && request.method() === 'POST' && url.pathname.endsWith('/end')) return { json: {} }
      if (scene && request.method() === 'POST' && url.pathname === '/api/scenes') {
        newScene = { ...request.postDataJSON(), id: 'scene-2' }
        return { json: newScene }
      }
      if (url.pathname === '/api/scenes') return { json: {
        scenes: newScene ? [record, newScene] : [record], active: {}, households: [{
          id: 'h1', generation: 'S2', rooms: [
            { uuid: 'room-0', name: 'Kitchen' }, { uuid: 'room-1', name: 'Office' },
          ],
        }],
      } }
      if (scene && url.pathname === '/api/favorites') return { json: { items: [
        { id: 'favorite-1', uri: 'x-file-cifs://library/track.flac', title: 'Test Favorite' },
      ] } }
      if (!scene && request.method() === 'POST' && url.pathname === '/api/alarms') {
        const definition = request.postDataJSON()
        return { json: { id: '2', alarms: [{ ...record, ID: '2', StartTime: definition.start_time }, record] } }
      }
      if (url.pathname === '/api/alarms') return { json: { alarms: [record] } }
      if (!scene && url.pathname === '/api/browse' && url.searchParams.get('object_id') === 'SQ:') {
        return { json: { items: [folder('SQ:1', 'Morning playlist')] } }
      }
      if (url.pathname === '/api/time') return { json: { time_format: '24h' } }
    })
    try {
      if (!scene) await page.locator('#tf-clock-tab-alarms').click()
      const edit = async () => {
        if (scene) {
          await page.locator('[data-scene-row="scene-1"] [name="options"]').click()
          await page.getByRole('menuitem', { name: 'scenes.edit' }).click()
        } else {
          await page.locator('[data-clock-row="1"] [name="edit"]').click()
        }
      }
      const editor = scene ? '.tf-scene-editor' : '.tf-alarm-editor'
      if (scene) {
        const form = page.locator(editor)
        const hours = form.getByRole('textbox', { name: 'scenes.hours', exact: true }).last()
        const minutes = form.getByRole('textbox', { name: 'scenes.minutes', exact: true }).last()
        const save = form.getByRole('button', { name: 'common.save', exact: true })
        await edit()
        const keepLevels = form.getByRole('button', { name: 'scenes.capture', exact: true })
        const loudness = form.getByRole('button', { name: 'desk.prefs.loudness', exact: true })
        const sliders = form.locator('.scene-levels input[type="range"]')
        const volume = sliders.first()
        const bass = sliders.nth(1)
        const hasFocus = (control) => control.evaluate((element) => element === document.activeElement)
        const name = form.getByRole('textbox', { name: 'scenes.name', exact: true })
        const groupTab = form.getByRole('tab', { name: /scenes.groupOne/ })
        const addGroup = form.getByRole('button', { name: 'scenes.addGroup', exact: true })
        await name.focus()
        await press('ArrowRight')
        assert.equal(await hasFocus(groupTab), true)
        await press('ArrowRight')
        assert.equal(await hasFocus(addGroup), true)
        await press('ArrowLeft')
        assert.equal(await hasFocus(groupTab), true)
        await press('ArrowLeft')
        assert.equal(await hasFocus(name), true)
        await loudness.waitFor()
        await keepLevels.focus()
        await press('ArrowUp')
        const tone = form.getByRole('button', { name: 'scenes.tone', exact: true })
        assert.equal(await hasFocus(tone), true)
        await press('ArrowRight')
        assert.equal(await hasFocus(loudness), true)
        await press('ArrowUp')
        assert.equal(await hasFocus(volume), true)
        await press('ArrowRight')
        assert.equal(await hasFocus(bass), true)
        await press('ArrowLeft')
        assert.equal(await hasFocus(volume), true)
        await press('Enter', 'ArrowRight')
        assert.equal(await volume.inputValue(), '21')
        await press('ArrowUp')
        assert.equal(await form.locator('.scene-pills button:focus').count(), 1)
        const music = form.getByRole('button', { name: 'scenes.chooseTitle', exact: true })
        const mode = form.locator('.scene-row').filter({
          has: page.getByText('scenes.mode', { exact: true }),
        }).getByRole('button')
        const musicType = form.getByRole('button', { name: 'scenes.music', exact: true })
        const delayHours = form.getByRole('textbox', { name: 'scenes.hours', exact: true }).first()
        await mode.focus()
        await press('ArrowDown')
        assert.equal(await hasFocus(delayHours), true)
        await musicType.focus()
        await press('ArrowDown')
        assert.equal(await mode.evaluate((button) => button === document.activeElement), true)
        assert.equal(await page.getByRole('menu').count(), 0)
        await musicType.focus()
        await press('Enter')
        const typeChoices = page.getByRole('menu')
        await typeChoices.waitFor()
        await press('Escape')
        await typeChoices.waitFor({ state: 'detached' })
        assert.equal(await musicType.evaluate((button) => button === document.activeElement), true)
        await music.focus()
        await press('ArrowDown')
        assert.equal(await mode.evaluate((button) => button === document.activeElement), true)
        assert.equal(await form.getByRole('listbox').count(), 0)
        await music.focus()
        await press('Enter')
        const musicChoices = form.getByRole('listbox')
        await musicChoices.waitFor()
        await press('Escape')
        await musicChoices.waitFor({ state: 'detached' })
        assert.equal(await music.evaluate((button) => button === document.activeElement), true)
        await hours.focus()
        await press('ArrowRight')
        assert.equal(await minutes.evaluate((input) => input === document.activeElement), true)
        await press('Enter')
        const keypad = page.locator('.tf-osk-numeric')
        await focused('.tf-osk-numeric [data-key="done"]')
        const characterKeys = await keypad.locator('[data-key^="key-"]').allTextContents()
        assert.deepEqual(characterKeys, [...'1234567890'])
        assert.equal(await keypad.locator('[data-key="symbols"]').count(), 0)
        await press('x')
        await keypad.locator('[data-key="key-3"]').click()
        await keypad.locator('[data-key="key-0"]').click()
        await keypad.locator('[data-key="key-9"]').click()
        assert.equal(await keypad.locator('input').inputValue(), '30')
        await keypad.locator('[data-key="done"]').click()
        await keypad.waitFor({ state: 'detached' })
        assert.equal(await minutes.inputValue(), '30')
        assert.equal(await hasFocus(minutes), true)
        await hours.focus()
        await press('Enter')
        await focused('.tf-osk-numeric [data-key="done"]')
        await keypad.locator('[data-key="key-2"]').click()
        await keypad.locator('[data-key="cancel"]').click()
        await keypad.waitFor({ state: 'detached' })
        assert.equal(await hours.inputValue(), '1')
        await form.getByRole('button', { name: 'scenes.try', exact: true }).focus()
        await press('Enter')
        await form.getByRole('button', { name: 'scenes.endTest', exact: true }).waitFor()
        assert.equal(preview?.groups[0].sleep, 90)
        await save.focus()
        await press('Enter')
        await form.waitFor({ state: 'detached' })
        assert.equal(saved?.groups[0].sleep, 90)

        await edit()
        assert.equal(await hours.inputValue(), '1')
        assert.equal(await minutes.inputValue(), '30')
        await minutes.focus()
        await press('Control+a', '4', '5', 'Enter')
        assert.equal(await minutes.inputValue(), '45')
        await press('Escape')
        await form.waitFor({ state: 'detached' })
        await edit()
        assert.equal(await minutes.inputValue(), '30')
        assert.equal(writes, 1)
        await addGroup.click()
        const removeGroup = form.getByRole('button', { name: 'scenes.removeGroup', exact: true })
        await removeGroup.focus()
        await press('ArrowDown')
        assert.equal(await hasFocus(form.locator('input[aria-label="scenes.hours"]:visible').first()), true)
        await press('Escape')
        await form.waitFor({ state: 'detached' })
        await page.getByRole('button', { name: 'scenes.add', exact: true }).click()
        await form.getByRole('button', { name: 'Kitchen', exact: true }).click()
        await name.focus()
        await page.keyboard.type('New Scene')
        await press('Enter')
        await save.click()
        await form.waitFor({ state: 'detached' })
        await focused('[data-scene-row="scene-2"] [name="run"]')
        assert.deepEqual(errors, [])
        continue
      }
      const inputs = page.locator(`${editor} .alarm-stack .dk-timefield-part`)
      const enterValue = async (hh, mm) => {
        await inputs.first().focus()
        await press('Control+a')
        await page.keyboard.type(hh)
        await press('ArrowRight')
        assert.equal(await inputs.last().evaluate((element) => element === document.activeElement), true)
        await press('Control+a')
        await page.keyboard.type(mm)
        await press('ArrowDown')
      }
      await edit()
      const musicButton = page.locator(`${editor} .alarm-inline .alarm-btn`)
      await musicButton.focus()
      await press('Enter')
      const playlists = page.getByRole('option', { name: 'desk.browse.playlists', exact: true })
      await playlists.focus()
      await press('Enter')
      await page.getByRole('option', { name: 'Morning playlist', exact: true }).waitFor()
      await focused('.alarm-picker-row')
      await press('Backspace')
      await playlists.waitFor()
      await focused('.alarm-picker-row')
      await press('Backspace')
      await page.locator('.alarm-picker').waitFor({ state: 'detached' })
      await focused(`${editor} .alarm-inline .alarm-btn`)

      await enterValue('01', '30')
      await inputs.last().focus()
      await press('Enter')
      await page.locator(`${editor} [data-duration-adjusting]`).waitFor()
      for (const value of ['31', '32']) {
        await press('ArrowUp')
        await page.waitForFunction((minutes) => {
          const field = document.querySelectorAll('.tf-alarm-editor .alarm-stack .dk-timefield-part')[1]
          return field?.value === minutes && field === document.activeElement
        }, value)
      }
      await press('Enter')
      await page.locator(`${editor} [data-duration-adjusting]`).waitFor({ state: 'detached' })
      await press('ArrowDown')
      assert.equal(await inputs.last().inputValue(), '32')
      assert.equal(await inputs.last().evaluate((element) => element === document.activeElement), false)
      await inputs.last().focus()
      await press('Enter', 'ArrowDown')
      await page.waitForFunction(() => {
        const field = document.querySelectorAll('.tf-alarm-editor .alarm-stack .dk-timefield-part')[1]
        return field?.value === '31' && field === document.activeElement
      })
      await press('Backspace')
      await page.locator(`${editor} [data-duration-adjusting]`).waitFor({ state: 'detached' })
      await focused(`${editor} .alarm-stack .dk-timefield-part:last-child`)
      await press('ArrowDown')
      await focused(`${editor} .alarm-stack input[type="checkbox"]`)
      assert.equal(await inputs.last().inputValue(), '31')
      assert.equal(writes, 0)
      await activate(`${editor} [data-panel-secondary] button:last-child`)
      await page.locator(editor).waitFor({ state: 'detached' })
      assert.equal(saved?.duration, '01:31:00')

      await edit()
      assert.equal(await inputs.first().inputValue(), '01')
      assert.equal(await inputs.last().inputValue(), '31')
      await enterValue('02', '45')
      await press('Backspace')
      await page.locator(editor).waitFor({ state: 'detached' })
      await edit()
      assert.equal(await inputs.first().inputValue(), '01')
      assert.equal(await inputs.last().inputValue(), '31')
      assert.equal(writes, 1)

      await press('Backspace')
      await page.locator(editor).waitFor({ state: 'detached' })
      await activate('.tf-clock-actions > button')
      await activate(`${editor} [data-panel-secondary] button:last-child`)
      await page.locator(editor).waitFor({ state: 'detached' })
      await focused('[data-clock-row="2"] input[name="enabled"]')
      assert.deepEqual(errors, [])
    } finally {
      await page.close()
    }
  }
}

async function queueMove(browser) {
  const order = Array.from({ length: 200 }, (_, index) => index + 1)
  const initialPage = deferred()
  const releaseInitialPage = deferred()
  const requested = deferred()
  const release = deferred()
  let moved = false
  let initialReadPending = false
  let overlappingRead = false
  let failed = false
  let retries = 0
  const { page, press, focused, activate, errors } = await setup(browser, 'queue', async (url, request) => {
    if (url.pathname === '/api/test-reorder') {
      const { from, before } = request.postDataJSON()
      assert.deepEqual({ from, before }, { from: 100, before: 102 })
      const [item] = order.splice(from - 1, 1)
      order.splice(before - 2, 0, item)
      moved = true
      return { json: {} }
    }
    if (url.pathname === '/api/queue/room-0') {
      const start = Number(url.searchParams.get('start'))
      const count = Number(url.searchParams.get('count'))
      if (moved && initialReadPending) overlappingRead = true
      if (!moved && start === 100) {
        initialReadPending = true
        initialPage.resolve()
        await releaseInitialPage.promise
        initialReadPending = false
        return { json: { total: 200, items: order.slice(100, 200).map((_, index) =>
          track(String(101 + index), `Track ${101 + index}`)) } }
      }
      if (moved && start === 100) {
        if (!failed) {
          requested.resolve()
          await release.promise
          failed = true
          return { status: 503, json: { message: 'Test refresh failure' } }
        }
        retries++
      }
      return { json: { total: order.length, items: order.slice(start, start + count).map((id) =>
        track(String(id), `Track ${id}`)) } }
    }
  })
  const item = (index) => `.tf-qrow[data-queue-index="${index}"]`
  const moveDown = '[data-tenfoot-queue-action="move-down"]'
  const title = (index) => page.locator(item(index)).getAttribute('aria-label')
  try {
    await page.locator(`${item(100)} ${moveDown}`).waitFor()
    await Promise.race([initialPage.promise, page.waitForTimeout(6000).then(() => assert.fail('Initial destination request never started'))])
    assert.equal(await page.locator(`${item(101)} ${moveDown}`).count(), 0)
    const write = page.waitForResponse((response) => response.url().endsWith('/api/test-reorder'))
    await activate(`${item(100)} ${moveDown}`)
    await (await write).finished()
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    assert.equal(overlappingRead, false)
    releaseInitialPage.resolve()
    await Promise.race([requested.promise, page.waitForTimeout(6000).then(() => assert.fail('Destination page was never requested'))])
    assert.equal(await title(100), 'Track 100')
    assert.equal(await page.locator(`${item(101)} ${moveDown}`).count(), 0)
    release.resolve()
    const retry = page.getByRole('button', { name: 'tf.retryQueue' })
    await retry.waitFor()
    assert.equal(await title(100), 'Track 100')
    await retry.focus()
    await press('Enter')
    await focused(`${item(101)} ${moveDown}`)
    assert.equal(await title(101), 'Track 100')
    assert.equal(await title(100), 'Track 101')
    assert.equal(await page.locator(item(101)).evaluate((row) => {
      const viewport = row.closest('#tf-player-queue-list').getBoundingClientRect()
      const bounds = row.getBoundingClientRect()
      return bounds.bottom > viewport.top && bounds.top < viewport.bottom
    }), true)
    assert.equal(retries, 1)
    assert.equal(overlappingRead, false, 'Queue refresh must wait for the pending read')
    assert.deepEqual(errors, [])
  } finally {
    releaseInitialPage.resolve()
    release.resolve()
    await page.close()
  }
}

async function browseSelectionFocus(browser) {
  const { page, errors } = await setup(browser, 'browse', (url) => {
    if (url.pathname === '/api/services/42/browse') {
      return { json: { total: 2, items: [track('home-track', 'Home Track'), track('second-track', 'Second Track')] } }
    }
  })
  try {
    await openService(page)
    await page.locator(`${row('second-track')} input[type="checkbox"]`).click()
    await page.locator(`${row('home-track')} input[type="checkbox"]`).click()
    await page.locator('[data-selection-actions]').click()
    await page.getByRole('menuitem', { name: 'desk.actions.unselectAll', exact: true }).click()
    await page.locator(`${row('home-track')}:focus-within`).waitFor()
    assert.equal(await page.locator('.tf-browse-viewport input:checked').count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }

  let favorites = [track('fav-one', 'First Favorite'), track('fav-two', 'Second Favorite')]
  const removal = await setup(browser, 'browse', (url, request) => {
    if (url.pathname === '/api/browse' && url.searchParams.get('object_id') === 'FV:2') {
      return { json: { items: favorites, total: favorites.length } }
    }
    if (url.pathname === '/api/test-remove-favorite') {
      favorites = favorites.filter(({ id }) => id !== request.postDataJSON().id)
      return { json: {} }
    }
  })
  try {
    await removal.page.getByText('desk.browse.favorites', { exact: true }).first().click()
    await removal.page.locator(`${row('fav-one')} [data-row-options]`).click()
    await removal.page.getByRole('menuitem', { name: 'desk.favorites.remove', exact: true }).click()
    await removal.page.getByRole('dialog').getByRole('button', { name: 'desk.favorites.remove', exact: true }).click()
    await removal.page.locator(row('fav-one')).waitFor({ state: 'hidden' })
    await removal.focused(`${row('fav-two')} [data-row-options]`)
    assert.deepEqual(removal.errors, [])
  } finally {
    await removal.page.close()
  }
}

async function stalePlaylistRemoval(browser) {
  let tracks = [track('track-a', 'Track A'), track('track-b', 'Track B')]
  let moved = false
  let removed
  const refresh = deferred()
  const release = deferred()
  const { page } = await setup(browser, 'browse', async (url, request) => {
    if (url.pathname === '/api/browse') {
      const object = url.searchParams.get('object_id')
      if (object === 'SQ:') return { json: { items: [{ ...folder('SQ:1', 'Test Playlist'), uri: 'file:///test', item_type: 'playlist' }], total: 1 } }
      if (object === 'SQ:1') {
        if (moved) { refresh.resolve(); await release.promise }
        return { json: { items: tracks, total: tracks.length } }
      }
    }
    if (url.pathname === '/api/test-playlist-move') {
      tracks = tracks.toReversed()
      moved = true
      return { json: {} }
    }
    if (url.pathname === '/api/test-playlist-remove') {
      removed = tracks.splice(request.postDataJSON().index - 1, 1)[0].title
      return { json: {} }
    }
  })
  try {
    await page.getByText('desk.browse.playlists', { exact: true }).first().click()
    await page.locator(open('SQ:1')).click()
    await page.locator(row('track-a') + ' [data-library-action="moveDown"]').click()
    await Promise.race([refresh.promise, page.waitForTimeout(6500).then(() => assert.fail('refresh not requested'))])
    await page.locator(row('track-a') + ' [data-row-options]').click()
    await page.getByRole('menuitem', { name: 'desk.playlists.removeSong', exact: true }).click()
    assert.equal(await page.getByRole('dialog').count(), 0)
    assert.equal(removed, undefined)

    release.resolve()
    await page.waitForFunction(() => document.querySelectorAll('[data-playlist-position]')[0]?.dataset.browseKey === 'track-b')
    await page.locator(row('track-a') + ' [data-row-options]').click()
    await page.getByRole('menuitem', { name: 'desk.playlists.removeSong', exact: true }).click()
    const hit = page.waitForResponse('**/api/test-playlist-remove')
    await page.getByRole('dialog').getByRole('button', { name: 'desk.playlists.removeSong', exact: true }).click()
    await hit
    assert.equal(removed, 'Track A')
    await page.locator(row('track-a')).waitFor({ state: 'detached' })
  } finally { release.resolve(); await page.close() }
}

async function queueSelectionFocus(browser) {
  const order = [1, 2, 3, 4, 5, 6, 7]
  const firstBulkDelete = deferred()
  const releaseBulkDelete = deferred()
  let holdDelete = false
  const favorites = []
  const { page, focused, errors } = await setup(browser, 'queue', async (url, request) => {
    if (url.pathname === '/api/favorites/add') {
      const item = request.postDataJSON()
      favorites.push(item.uri)
      return { json: { title: item.title, exists: favorites.length === 1 } }
    }
    if (url.pathname === '/api/queue/room-0') {
      return { json: { total: order.length, items: order.map((id) => track(String(id), `Track ${id}`)) } }
    }
    const removed = /^\/api\/queue\/room-0\/(\d+)$/.exec(url.pathname)
    if (removed && request.method() === 'DELETE') {
      const index = Number(removed[1])
      if (holdDelete && index === 1) {
        firstBulkDelete.resolve()
        await releaseBulkDelete.promise
      }
      order.splice(index - 1, 1)
      return { json: {} }
    }
  })
  const checkbox = (index) => `.tf-qrow[data-queue-index="${index}"] input[type="checkbox"]`
  const activateBulk = async (label) => {
    await page.locator('[data-selection-actions]').click()
    await page.getByRole('menuitem', { name: label, exact: true }).click()
  }
  try {
    await page.locator(checkbox(3)).click()
    await page.locator(checkbox(2)).click()
    const secondFavorite = page.waitForResponse((response) =>
      response.url().endsWith('/api/favorites/add') && response.request().postDataJSON().uri === track('3', '').uri)
    await activateBulk('desk.actions.addFavorite')
    await (await secondFavorite).finished()
    await focused(checkbox(2))
    assert.deepEqual(favorites, [track('2', '').uri, track('3', '').uri])
    await activateBulk('desk.actions.unselectAll')
    await focused(checkbox(2))

    await page.locator(checkbox(2)).click()
    await activateBulk('tf.removeSelected')
    await page.locator('.tf-qrow[data-queue-index="2"][aria-label="Track 3"]').waitFor()
    await focused(checkbox(2))

    const firstOptions = '.tf-qrow[data-queue-index="1"] [data-row-options]'
    await page.locator(firstOptions).click()
    await page.getByRole('menuitem', { name: 'desk.queue.removeSong', exact: true }).click()
    await page.locator('.tf-qrow[data-queue-index="1"][aria-label="Track 3"]').waitFor()
    await focused(firstOptions)

    holdDelete = true
    await page.locator(checkbox(1)).click()
    await page.locator(checkbox(3)).click()
    await activateBulk('tf.removeSelected')
    await Promise.race([firstBulkDelete.promise, page.waitForTimeout(5000).then(() => assert.fail('Second removal never started'))])
    await page.keyboard.press('Enter')
    await focused('#tf-player-queue-list')
    releaseBulkDelete.resolve()
    await page.locator('.tf-qrow[data-queue-index="2"][aria-label="Track 6"]').waitFor()
    await focused(checkbox(2))

    await page.locator('.tf-player-queue-select-all input').click()
    await activateBulk('tf.removeSelected')
    await focused('[data-tenfoot-queue-back]')
    await page.locator('.tf-qrow').first().waitFor({ state: 'hidden' })
    assert.deepEqual(order, [])
    assert.deepEqual(errors, [])
  } finally {
    releaseBulkDelete.resolve()
    await page.close()
  }
}

async function setupQueueShell(browser, { current = 1, total = 2500, onQueue = () => {}, viewport = { width: 1280, height: 720 } } = {}) {
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const reads = []
  const rooms = ['A', 'B'].map((name) => {
    const uuid = `RINCON_TEST_${name}`
    return { uuid, name: `Room ${name}`, host: 'speaker.invalid', volume: 20, group_volume: 20, online: true, transport: {
      album_art_uri: '/cover.png', source: 'queue', state: 'PAUSED_PLAYBACK', title: `Playing in ${name}`, duration: '00:03:00',
      track_number: current, queue_length: total, track_uri: `x-file-cifs://library/${name}.flac`,
      media_uri: `x-rincon-queue:${uuid}#0`,
    } }
  })
  const snapshot = {
    zones: rooms,
    households: [{ id: 'h1', generation: 'S2', zone_uuids: rooms.map(({ uuid }) => uuid) }],
    groups: rooms.map(({ uuid }) => ({ id: uuid, household: 'h1', coordinator: uuid, members: [uuid] })),
  }
  await page.addInitScript(() => {
    localStorage.setItem('sonora.theme', 'tenfoot')
    localStorage.setItem('sonora.desktop.group', 'RINCON_TEST_A')
    localStorage.setItem('sonora.tenfoot.playerSide', '1')
  })
  let socket
  await page.routeWebSocket('**/ws?*', (ws) => {
    socket = ws
    ws.send(JSON.stringify({ type: 'snapshot', data: snapshot }))
  })
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/state') return route.fulfill({ json: snapshot })
    if (url.pathname === '/api/themes') return route.fulfill({ json: { themes: [] } })
    if (url.pathname === '/api/art') return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#193e68"/></svg>',
    })
    if (url.pathname.startsWith('/api/queue/')) {
      const room = url.pathname.at(-1)
      const start = Number(url.searchParams.get('start'))
      const count = Number(url.searchParams.get('count'))
      reads.push({ room, start, count })
      await onQueue({ room, start })
      const items = Array.from({ length: Math.min(count, total - start) }, (_, index) => {
        const number = start + index + 1
        return { id: `${room}-${number}`, title: `Queue ${room} ${number}`,
          uri: `x-file-cifs://library/${room}/${number}.flac`,
          art: `/api/art?u=${encodeURIComponent('http://speaker.invalid/track.png')}` }
      })
      return route.fulfill({ json: { items, total, has_more: start + items.length < total } })
    }
    await route.fulfill({ json: {} })
  })
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'commit', timeout: 20000 })
  const updateTrack = (number, reportedNext = '') => {
    const zone = rooms[0]
    socket.send(JSON.stringify({ type: 'zone', data: { ...zone, transport: {
      ...zone.transport, track_number: number, next_title: reportedNext, track_uri: `x-file-cifs://library/A/${number}.flac`,
    } } }))
  }
  const sendNotice = () => socket.send(JSON.stringify({ type: 'playbackError', service_text: 'Test playback message' }))
  return { page, errors, reads, updateTrack, sendNotice }
}

const queueRow = (number) => `.tf-qrow[data-queue-index="${number}"]`
const playerInfo = '.tf-player-info-lines'

async function queueShellStartup(browser) {
  const release = deferred()
  const { page, reads, errors } = await setupQueueShell(browser, { onQueue: () => release.promise })
  try {
    await page.locator(playerInfo).getByText('Playing in A', { exact: true }).first().waitFor({ timeout: 30000 })
    await page.locator('.tf-up-next').waitFor()
    await page.waitForFunction(() => document.querySelector('.tf-player-cover img')?.naturalWidth > 0)
    for (const action of ['next', 'previous']) {
      const command = page.waitForResponse((response) =>
        response.url().endsWith(`/api/zones/RINCON_TEST_A/transport/${action}`) &&
        response.request().method() === 'POST')
      await page.locator(`[data-tenfoot-control="${action}"]`).focus()
      await page.keyboard.press('Enter')
      assert.equal((await command).ok(), true)
    }
    release.resolve()
    await page.locator(queueRow(1)).waitFor()
    await page.waitForFunction((row) => document.querySelector(`${row} img`)?.naturalWidth > 0, queueRow(1))
    await page.locator(playerInfo).getByText('Next: Queue A 2', { exact: true }).first().waitFor()
    assert.deepEqual(reads, [{ room: 'A', start: 0, count: 100 }])
    assert.deepEqual(errors, [])
  } finally {
    release.resolve()
    await page.close()
  }
}

async function queueShellRoom(browser) {
  const releaseA = deferred()
  const releaseB = deferred()
  const { page, errors, updateTrack } = await setupQueueShell(browser, {
    onQueue: ({ room, start }) => room === 'B' ? releaseB.promise : start === 100 ? releaseA.promise : undefined,
  })
  try {
    const info = page.locator(playerInfo)
    await info.getByText('Next: Queue A 2', { exact: true }).first().waitFor({ timeout: 30000 })
    const pendingA = page.waitForRequest((request) => request.url().includes('/api/queue/RINCON_TEST_A?start=100'))
    updateTrack(100)
    await pendingA
    await page.locator('[data-tenfoot-control="play"]').focus()
    await page.keyboard.press('Control+]')
    await info.getByText('Playing in B', { exact: true }).first().waitFor()
    assert.doesNotMatch(await info.innerText(), /Queue A/)
    const lateA = page.waitForResponse((response) => response.url().includes('/api/queue/RINCON_TEST_A?start=100'))
    releaseA.resolve()
    await (await lateA).finished()
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    assert.doesNotMatch(await info.innerText(), /Queue A/)
    releaseB.resolve()
    await info.getByText('Next: Queue B 2', { exact: true }).first().waitFor()
    assert.deepEqual(errors, [])
  } finally {
    releaseA.resolve()
    releaseB.resolve()
    await page.close()
  }
}

async function queueShellJump(browser) {
  const { page, reads, errors, updateTrack } = await setupQueueShell(browser)
  try {
    await page.locator(queueRow(1)).waitFor({ timeout: 30000 })
    updateTrack(2050, 'Reported next track')
    await page.locator(playerInfo).getByText('Next: Reported next track', { exact: true }).first().waitFor()
    assert.deepEqual(reads, [{ room: 'A', start: 0, count: 100 }])
    await page.getByRole('button', { name: 'Jump to now playing', exact: true }).click()
    await page.locator(`${queueRow(2050)}[aria-current]`).waitFor()
    assert.deepEqual(reads, [{ room: 'A', start: 0, count: 100 }, { room: 'A', start: 2000, count: 100 }])
    const currentPlay = `${queueRow(2050)} [data-tenfoot-queue-action="play"]`
    await page.locator('[data-tenfoot-control="play"]').focus()
    await page.keyboard.press('ArrowUp')
    await page.locator(`${currentPlay}:focus`).waitFor()

    await page.keyboard.press('Control+g')
    await page.locator('[data-tenfoot-panel="queue"]').waitFor({ state: 'detached' })
    await page.keyboard.press('Control+g')
    await page.locator(`${currentPlay}:focus`).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

async function queueShellPortrait(browser) {
  const { page, errors } = await setupQueueShell(browser, { viewport: { width: 390, height: 844 } })
  try {
    await page.locator(playerInfo).getByText('Playing in A', { exact: true }).first().waitFor({ timeout: 30000 })
    const menu = page.locator('[data-tenfoot-control="menu"]')
    await menu.focus()
    await page.keyboard.press('Control+g')
    await page.locator(queueRow(1) + ' [data-tenfoot-queue-action="play"]:focus').waitFor()
    await page.keyboard.press('Control+g')
    await page.locator('[data-tenfoot-panel="queue"]').waitFor({ state: 'detached' })
    await menu.and(page.locator(':focus')).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

async function playerMessages(browser) {
  const { page, errors, sendNotice } = await setupQueueShell(browser)
  const menu = page.locator('[data-tenfoot-control="menu"]')
  const dedicated = page.locator('[data-tenfoot-control="messages"]')
  const dismiss = page.locator('.tf-snack-close')
  const press = (key) => page.keyboard.press(key)
  try {
    await page.locator(playerInfo).getByText('Playing in A', { exact: true }).first().waitFor({ timeout: 30000 })
    for (const [width, height] of [[390, 844], [800, 1280], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await menu.waitFor()
      assert.equal(await dedicated.count(), 0)
      assert.equal(await menu.locator('.tf-menu-notice-dot').count(), 0)
      sendNotice()
      if (width < 900) {
        await menu.locator('.tf-menu-notice-dot').waitFor()
        assert.equal(await dedicated.count(), 0)
        await menu.focus()
        await press('Enter')
        const item = page.getByRole('menuitem', { name: 'Messages', exact: true })
        await item.focus()
        await press('Enter')
      } else {
        await dedicated.waitFor()
        await menu.focus()
        await press('ArrowLeft')
        await page.locator('[data-tenfoot-control="messages"]:focus').waitFor()
        assert.equal(await dedicated.evaluate((el) => el === document.activeElement), true)
        await press('Enter')
      }
      await page.locator('.tf-snack-close:focus').waitFor()
      await press('Enter')
      await dismiss.waitFor({ state: 'hidden' })
      await page.locator('[data-tenfoot-control="menu"]:focus').waitFor()
      assert.equal(await dedicated.count(), 0)
      assert.equal(await menu.locator('.tf-menu-notice-dot').count(), 0)
    }
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

const scenarios = { 'browse-return': browseReturn, 'browse-selection-focus': browseSelectionFocus, duration, backspace, 'escape-popup': escapePopup, 'queue-move': queueMove, 'queue-selection-focus': queueSelectionFocus,
  'stale-playlist-removal': stalePlaylistRemoval, 'queue-shell-portrait': queueShellPortrait, 'queue-shell-room': queueShellRoom, 'queue-shell-startup': queueShellStartup, 'queue-shell-jump': queueShellJump, 'player-messages': playerMessages }
assert.ok(scenarios[scenario], `Unknown scenario ${scenario}`)
let browser
try {
  await server.listen()
  browser = await firefox.launch({ executablePath })
  await scenarios[scenario](browser)
  console.log(`Tenfoot browser regression passed: ${scenario}`)
} finally {
  await browser?.close()
  await server.close()
}
