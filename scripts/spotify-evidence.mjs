// Generate review material from an isolated worker. Never record a real account, pairing code or authorization.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'twinspin-review-'))
const out = resolve('docs/spotify/evidence')
mkdirSync(out, { recursive: true })
const port = 24000 + Math.floor(Math.random() * 20000),
  origin = 'http://127.0.0.1:' + port
const proc = spawn(process.execPath, ['runtime/cli.js'], {
  env: { ...process.env, TWINSPIN_PORT: String(port), TWINSPIN_HOME: dir },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  let code
  for await (const line of createInterface({ input: proc.stdout }))
    if (line.startsWith('Pairing code')) {
      code = line.split(': ').at(-1)
      break
    }
  assert.ok(code)
  const response = await fetch(origin + '/api/pair', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  const { token } = await response.json()
  assert.match(token, /^[a-f0-9]{64}$/)
  browser = await chromium.launch({ channel: 'chrome' })
  const viewport = { width: 1360, height: 960 }
  const context = await browser.newContext({
    viewport,
    recordVideo: { dir, size: viewport },
    storageState: {
      cookies: [],
      origins: [{ origin, localStorage: [{ name: 'twinspin.browser', value: token }] }],
    },
  })
  const page = await context.newPage()
  const video = page.video()
  const external = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    external.push(url.origin)
    await route.abort()
  })
  page.setDefaultTimeout(7500)
  const button = (name) => page.getByRole('button', { name, exact: true })
  async function frame(name) {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(400)
    assert.ok(!(await page.locator('body').innerText()).includes(code))
    await page.screenshot({ path: join(out, name + '.png') })
    await page.waitForTimeout(2500)
  }
  await page.goto(origin)
  await button('Connect accounts').waitFor()
  await frame('01-home')
  await button('Connect accounts').click()
  await button('No, Spotify Free').click()
  await frame('02-methods')
  await page.getByRole('button', { name: /Spicetify/ }).click()
  await button('Preview sample merge').click()
  await button('Merge sample favorites').click()
  await page.getByText('4 sample additions verified · 0 exact matches left').scrollIntoViewIfNeeded()
  await frame('09-connector')
  await page.getByRole('button', { name: /Advanced sign-in/ }).click()
  await page.getByLabel(/I authorize Twinspin/).scrollIntoViewIfNeeded()
  await frame('03-permissions')
  await button('Close').click()
  await button('Preview sync').click()
  await button('Review demo sync').waitFor()
  await frame('04-preview')
  await button('Review demo sync').click()
  await button('Run demo sync').waitFor()
  await frame('05-confirm')
  await button('Run demo sync').click()
  await page.getByText('Demo sync complete').waitFor()
  await frame('06-result')
  await button('Schedule').click()
  await page.getByText('Schedule settings', { exact: true }).waitFor()
  await frame('07-schedule')
  await page.getByLabel('Watch for library changes').check()
  await button('Enable schedule').click()
  await button('Add a demo like').click()
  await page.getByText('Comparison queued', { exact: true }).scrollIntoViewIfNeeded()
  await frame('10-queue')
  await button('Pause').click()
  await button('Enable schedule').waitFor()
  await button('Sync').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await frame('08-phone')
  await context.close()
  await video.saveAs(join(out, 'demo.webm'))
  assert.deepEqual(external, [])
  console.log('Captured ten demo screens and walkthrough without provider calls.')
} finally {
  await browser?.close()
  proc.kill()
  rmSync(dir, { recursive: true, force: true })
}
