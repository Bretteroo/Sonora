// Run against a Sonora server serving the Tenfoot checkout.
// node app/themes/tenfoot/tests/osk-edit.mjs <playwright-core entry> <Firefox binary> [Sonora URL]
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [playwright, executablePath, base = 'http://localhost:50205/'] = process.argv.slice(2)
if (!playwright || !executablePath) {
  console.error('Usage: node app/themes/tenfoot/tests/osk-edit.mjs <playwright-core entry> <Firefox binary> [Sonora URL]')
  process.exit(2)
}

const { firefox } = await import(pathToFileURL(resolve(playwright)).href)
const browser = await firefox.launch({ executablePath })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  // Keep the smoke test read-only against a real household.
  await page.route('**/api/**', (route) => route.request().method() === 'GET' ? route.continue() : route.abort())
  await page.addInitScript(() => localStorage.setItem('sonora.theme', 'tenfoot'))
  await page.goto(base)
  await page.locator('.tf-player').waitFor({ state: 'visible', timeout: 15000 })

  const search = '.tf-browse-search-row input'
  const keyboard = '.tf-osk'
  const key = (name) => `${keyboard} [data-key="${name}"]`
  const focused = async (selector) => {
    await page.locator(`${selector}:focus`).waitFor({ state: 'visible', timeout: 5000 })
  }
  const press = (name) => page.keyboard.press(name)

  await press('Control+k')
  await focused(search)
  const initial = await page.locator(search).inputValue()
  await press('Enter')
  await focused(key('done'))

  // Move to the on-screen Space key and activate it with Enter.
  for (const name of ['delete', 'backspace', 'space']) {
    await press('ArrowLeft')
    await focused(key(name))
  }
  await press('Enter')
  for (const name of ['backspace', 'delete', 'done']) {
    await press('ArrowRight')
    await focused(key(name))
  }
  await press('Enter')
  await page.locator(keyboard).waitFor({ state: 'hidden' })
  await focused(search)
  const accepted = await page.locator(search).inputValue()
  assert.equal(accepted, initial + ' ', 'Done should commit the inserted space')

  await press('Enter')
  await focused(key('done'))
  await press('x')
  assert.notEqual(await page.locator(`${keyboard} input`).inputValue(), accepted, 'The draft should change before Cancel')
  for (const name of ['delete', 'backspace', 'space', 'caret-right', 'caret-left', 'cancel']) {
    await press('ArrowLeft')
    await focused(key(name))
  }
  await press('Enter')
  await page.locator(keyboard).waitFor({ state: 'hidden' })
  await focused(search)
  assert.equal(await page.locator(search).inputValue(), accepted, 'Cancel should preserve the accepted search')
  console.log('Tenfoot OSK passed: keyboard traversal, Done, Cancel, and focus return')

  const touch = await browser.newPage({ hasTouch: true, viewport: { width: 360, height: 780 } })
  await touch.route('**/api/**', (route) => route.request().method() === 'GET' ? route.continue() : route.abort())
  await touch.addInitScript(() => localStorage.setItem('sonora.theme', 'tenfoot'))
  await touch.goto(base)
  await touch.locator('[data-tenfoot-control="menu"]').tap()
  await touch.getByRole('menuitem', { name: 'Browse', exact: true }).tap()
  const touchSearch = touch.locator(search)
  const beforeTap = await touchSearch.inputValue()
  await touchSearch.tap()
  assert.equal(await touchSearch.evaluate((field) => field === document.activeElement && !field.readOnly), true)
  assert.equal(await touch.locator(keyboard).count(), 0, 'Tapping should leave text entry to the browser')

  await touch.keyboard.insertText('Tenfoot')
  assert.notEqual(await touchSearch.inputValue(), beforeTap, 'Native text input should reach the search field')
  await touch.keyboard.press('Escape')
  assert.equal(await touchSearch.inputValue(), beforeTap, 'Cancel should restore the pre-tap value')
  assert.equal(await touchSearch.evaluate((field) => field.readOnly), true)

  await touchSearch.tap()
  assert.equal(await touchSearch.evaluate((field) => !field.readOnly), true)
  await touch.keyboard.press('Enter')
  assert.equal(await touchSearch.evaluate((field) => field.readOnly), true)
  await touch.keyboard.press('Enter')
  await touch.locator(`${key('done')}:focus`).waitFor()
  console.log('Tenfoot touch entry passed: tap, native input, cancel, and Enter fallback')
} finally {
  await browser.close()
}
