import { SpotifyLogin } from '../server/spotify-login.ts'
import { blank } from '../server/vault.ts'
import { parseSpotifyFiles, fileProvider } from '../src/free.ts'
import { demoPair } from '../src/demo.ts'
import { scan, defaultOptions } from '../src/sync.ts'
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
      await btn('Connect accounts').click()
      await p.getByText('Do you have Spotify Premium?').waitFor()
      assert.equal(await p.getByPlaceholder('32-character Spotify client ID').count(), 0)
      await check('plan')
      await btn('Yes, Premium').click()
      const spice = p.getByRole('button', { name: /Spicetify/ })
      await spice.click()
      await btn('Preview sample merge').click()
      await btn('Merge sample favorites').click()
      await p.getByText('4 sample additions verified · 0 exact matches left').waitFor()
      await check('desktop-connector')
      await btn('Simulate offline').click()
      await btn('Reconnect sample').click()
      await btn('Merge sample favorites').waitFor()
      await p.getByRole('button', { name: /Advanced sign-in/ }).click()
      const standardButton = p.getByRole('button', { name: /Standard sign-in/ })
      if (await standardButton.isEnabled()) await p.getByRole('button', { name: /Advanced sign-in/ }).click()
      else assert.equal(await standardButton.isDisabled(), true)
      await p.getByPlaceholder('32-character Spotify client ID').fill('b'.repeat(32))
      assert.equal(await btn('Connect Spotify').isDisabled(), true)
      await p.getByText('Privacy notice', { exact: true }).click()
      await p.getByText('Twinspin Local privacy notice', { exact: true }).waitFor()
      await p.getByText('Privacy notice', { exact: true }).click()
      await p.getByText('User terms', { exact: true }).click()
      await p.getByText('Twinspin Local user terms', { exact: true }).waitFor()
      await p.getByText('User terms', { exact: true }).click()
      await p.getByLabel(/I agree to the user terms/).check()
      assert.equal(await btn('Connect Spotify').isDisabled(), true)
      await p.getByLabel(/I authorize Twinspin/).check()
      assert.equal(await btn('Connect Spotify').isEnabled(), true)
      await check('consent')
      // Intercept the provider navigation locally. Never submit credentials or contact Spotify.
      let challenge
      await p.route('https://accounts.spotify.com/**', async (route) => {
        const params = new URL(route.request().url()).searchParams
        challenge = params.get('code_challenge')
        const destination = params.get('redirect_uri') + '?error=access_denied&state=' + params.get('state')
        await route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<a href="' + destination + '">Cancel test authorization</a>',
        })
      })
      await btn('Connect Spotify').click()
      await p.getByText('Cancel test authorization').click()
      await p.getByText(/Spotify sign-in was cancelled/).waitFor()
      assert.ok(challenge)
      assert.equal(new URL(p.url()).search, '')
      await btn('Close').click()
      await btn('Connect accounts').click()
      await p.getByRole('button', { name: /Advanced sign-in/ }).click()
      await p.getByPlaceholder('32-character Spotify client ID').waitFor()
      await btn('No, Spotify Free').click()
      assert.equal(await p.getByPlaceholder('32-character Spotify client ID').count(), 0)
      await p.getByRole('button', { name: /Use an invited app/ }).click()
      await p.getByText(/trusted Personal app/).waitFor()
      await p.getByPlaceholder('32-character Spotify client ID').waitFor()
      await p.getByRole('button', { name: /Import my data/ }).click()
      await spice.click()
      await btn('Import music files').click()
      await check('free')
      const upload = p.getByLabel('Choose Spotify files')
      const fixture = (name, data) => ({
        name,
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(data)),
      })
      await upload.setInputFiles({
        name: 'liked_songs.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('Track Name,Artist Name(s)\nTest,Duo'),
      })
      await p.getByText('liked_songs.csv → Liked Songs').waitFor()
      await upload.setInputFiles(
        fixture('backup.json', { library: { tracks: [{ name: 'Song', artist: 'Test' }] } }),
      )
      await p.getByText('backup.json · Data Porter').waitFor()
      await upload.setInputFiles(fixture('History.json', [{ other: true }]))
      await p
        .getByRole('alert')
        .filter({ hasText: /YourLibrary/ })
        .waitFor()
      const files = [
        {
          tracks: [
            { track: 'Intro', artist: 'The xx' },
            { track: 'Midnight City', artist: 'M83' },
          ],
          artists: [{ name: 'Sample' }],
        },
        {
          playlists: [
            { name: 'Test list', items: [{ track: { trackName: 'Intro', artistName: 'The xx' } }] },
          ],
        },
      ]
      await upload.setInputFiles([fixture('YourLibrary.json', files[0]), fixture('Playlist1.json', files[1])])
      await p.getByText('2 liked songs · 0 albums · 1 artist').waitFor()
      await p.getByText('Browse music & export CSV').click()
      await p.getByLabel('Search imported music').fill('M83')
      await p.getByText('Showing 1 of 1 matches').waitFor()
      await btn('Import Spotify data').click()
      await btn('Remove import').waitFor()
      await btn('Close').click()
      // The worker stores the real test import. Substitute a synthetic Apple library without signing in.
      await p.route('**/api/status', async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        data.connected.apple = true
        await route.fulfill({ json: data })
      })
      const plan = await scan(
        { ...demoPair(), spotify: fileProvider(parseSpotifyFiles(files)) },
        defaultOptions,
        () => {},
        new AbortController().signal,
      )
      await p.route('**/api/preview', (route) => route.fulfill({ json: { plan, id: 'fixture' } }))
      await p.reload()
      await p.getByText('Imported copy', { exact: true }).waitFor()
      await btn('Preview sync').click()
      const tasks = plan.changes.filter((c) => c.status === 'manual')
      await btn('In Spotify ' + tasks.length).click()
      assert.equal(await p.locator('.proposal input[type=checkbox]').count(), 0)
      assert.equal(await btn('Search catalog').count(), 0)
      assert.match(
        await p
          .getByRole('link', { name: /in Spotify/ })
          .first()
          .getAttribute('href'),
        /^https:\/\/open\.spotify\.com\//,
      )
      await p.getByText('Move several tracks or playlists on iPhone').click()
      await p.getByText(/uses TuneMyMusic/).waitFor()
      const downloading = p.waitForEvent('download')
      await btn('Download Spotify checklist').click()
      assert.equal((await downloading).suggestedFilename(), 'spotify-checklist.csv')
      await check('checklist')
      await btn('Schedule').click()
      assert.equal(await p.getByRole('button', { name: /Auto-add exact matches/ }).isDisabled(), true)
      assert.equal(await p.getByLabel('Watch for library changes').isDisabled(), true)
      await p.unroute('**/api/status')
      await p.unroute('**/api/preview')
      await p.reload()
      await btn('Connect accounts').click()
      p.once('dialog', (dialog) => dialog.accept())
      await btn('Remove import').click()
      await p.getByText('Do you have Spotify Premium?').waitFor()
      await btn('Close').click()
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
      const watch = p.getByLabel('Watch for library changes')
      assert.equal(await watch.isChecked(), false)
      await watch.check()
      await btn('Enable schedule').click()
      await btn('Add a demo like').click()
      await p.getByText('Comparison queued', { exact: true }).waitFor()
      await check('queue')
      await btn('Run now').click()
      await p.getByText('Watching for changes', { exact: true }).waitFor()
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
      // Exercise the future Standard UX with a synthetic operator. The shipped build has no shared client.
      const simulated = new SpotifyLogin(new URL(p.url()).origin, {
        approved: true,
        clientId: 'z'.repeat(32),
        operator: 'Demo Organization',
        contact: 'demo@example.test',
      })
      const state = blank()
      await p.route('**/api/status', async (route) => {
        const body = await (await route.fetch()).json()
        body.spotifyAccess = simulated.info(state)
        await route.fulfill({ json: body })
      })
      let submitted
      await p.route('**/api/spotify-begin', async (route) => {
        submitted = route.request().postDataJSON()
        await route.fulfill({ json: simulated.begin('test', state, submitted) })
      })
      await p.route('**/api/spotify', async (route) => {
        await route.fulfill({ status: 400, json: { error: 'Cancelled simulated Standard login' } })
      })
      await p.reload()
      await btn('Connect accounts').click()
      await btn('No, Spotify Free').click()
      await p.getByText(/Operated by Demo Organization/).waitFor()
      assert.equal(await p.getByPlaceholder('32-character Spotify client ID').count(), 0)
      await p.getByLabel(/Read and follow artists/).check()
      await p.getByLabel(/I agree to the user terms/).check()
      await p.getByLabel(/I authorize Twinspin/).check()
      await btn('Sign in with Spotify').click()
      await p.getByText('Cancel test authorization').click()
      await p.getByText('Cancelled simulated Standard login').waitFor()
      assert.equal(submitted.method, 'standard')
      assert.equal(submitted.free, true)
      assert.equal(submitted.artists, true)
      assert.equal(submitted.covers, false)
      assert.ok(!('client' in submitted))
      assert.deepEqual(errors, [])
      await p.close()
      console.log(
        'Passed ' +
          (web ? 'WebKit' : 'Chrome') +
          ' · ' +
          width +
          'px · pairing, Premium, Free import, Spotify checklist, profile, approved demo, schedule, inventory, recap, dark theme',
      )
    } finally {
      proc.kill()
    }
  }
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
