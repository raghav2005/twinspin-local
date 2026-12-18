import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'twinspin-ui-'))
const web = process.env.WEBKIT === '1'
const browser = web ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1280, 390]) {
    const port = 20000 + Math.floor(Math.random() * 30000)
    const proc = spawn(process.execPath, ['runtime/cli.js'], {
      env: { ...process.env, TWINSPIN_HOME: join(dir, String(width)), TWINSPIN_PORT: String(port) },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    try {
      let code
      for await (const line of createInterface({ input: proc.stdout })) {
        if (line.startsWith('Pairing code')) {
          code = line.split(': ').at(-1)
          break
        }
      }
      assert.ok(code)
      const p = await browser.newPage({ viewport: { width, height: 900 } })
      const errors = []
      console.log('Testing ' + width + 'px')
      p.on('pageerror', (e) => errors.push(e.message))
      p.setDefaultTimeout(6500)
      const btn = (name) => p.getByRole('button', { name, exact: true })
      const check = async (name) => {
        await p.evaluate(() => document.fonts.ready)
        console.log('Checked ' + name)
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
          name + ' overflow at ' + width,
        )
        if (process.env.TWINSPIN_SCREENSHOTS)
          await p.screenshot({
            path: join(process.env.TWINSPIN_SCREENSHOTS, name + width + '.png'),
            fullPage: true,
          })
      }
      await p.goto('http://127.0.0.1:' + port + '/#pair=' + code)
      await btn('Connect to Twinspin').click()
      await btn('Preview sync').waitFor()
      await check('home')
      await btn('Merge favorites & prepare downloads').click()
      await p
        .getByText(/Twinspin · Offline favorites/)
        .first()
        .waitFor()
      await btn('Sync').click()
      await p.getByText('Profiles & sync rules', { exact: true }).click()
      await p.getByPlaceholder('Profile name').fill('Favorites')
      await btn('Save profile').click()
      await p.getByText('Saved profile', { exact: true }).waitFor()
      await check('profiles')
      await btn('Preview sync').click()
      await btn('Review demo sync').waitFor()
      await check('preview')
      await btn('Review demo sync').click()
      await btn('Run demo sync').click()
      await p.getByText('Demo sync complete').waitFor()
      await btn('Schedule').click()
      await btn('Enable schedule').click()
      await btn('Run now').click()
      await p.getByText(/Run complete/).waitFor()
      await check('schedule')
      await btn('History').click()
      await p.getByText('Sync history', { exact: true }).waitFor()
      await btn('Library').click()
      await btn('Compare & back up').click()
      await btn('Export CSV').waitFor()
      await btn('Try sample recap').click()
      await p.getByText(/Sample listening time/).waitFor()
      await btn('Clear files').click()
      await p
        .locator('input[type=file]')
        .nth(1)
        .setInputFiles({
          name: 'spotify.json',
          mimeType: 'application/json',
          buffer: Buffer.from(
            JSON.stringify([
              { trackName: 'Test', artistName: 'Duo', msPlayed: 60000, endTime: '2025-05-02 14:00' },
            ]),
          ),
        })
      await p
        .locator('input[type=file]')
        .nth(2)
        .setInputFiles({
          name: 'apple.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('timestamp,title,artist,ms\n2025-06-01,Test,Duo,120000'),
        })
      await p.getByText('3 min', { exact: true }).waitFor()
      await check('library')
      await p.getByText('Advanced · reviewed removals', { exact: true }).click()
      assert.equal(await p.getByLabel('Enable removal review for this session').isChecked(), false)
      await p.getByText('Copy, merge or split playlists', { exact: true }).click()
      await p
        .getByLabel(/Night Drive/)
        .first()
        .check()
      await p.getByLabel('New playlist name').fill('Mix')
      await btn('Preview playlist copy').click()
      await btn('Review demo sync').waitFor()
      await btn('Library').click()
      await btn('Compare & back up').click()
      await btn('Export CSV').waitFor()
      await btn('Accounts and installation').click()
      await p.getByLabel('Appearance').selectOption('dark')
      await btn('Close').click()
      await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
      await p.evaluate(() => {
        for (const a of document.getAnimations())
          if (a.playState === 'running' && a.effect?.getTiming().iterations === 1) a.finish()
      })
      await check('dark')
      assert.deepEqual(errors, [])
      await p.close()
      console.log(
        'Passed ' +
          (web ? 'WebKit' : 'Chrome') +
          ' · ' +
          width +
          'px · pairing, profile, approved demo, schedule, inventory, recap, dark theme',
      )
    } finally {
      proc.kill()
    }
  }
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
