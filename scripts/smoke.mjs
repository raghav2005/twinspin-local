import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'

const home = mkdtempSync(join(tmpdir(), 'twinspin-smoke-'))
const socket = createServer()
socket.listen(0, '127.0.0.1')
await once(socket, 'listening')
const port = socket.address().port
await new Promise((resolve) => socket.close(resolve))
const origin = 'http://127.0.0.1:' + port
const root = resolve(process.argv[2] || '.')
let child
async function boot() {
  child = spawn(process.execPath, ['runtime/cli.js'], {
    cwd: root,
    env: { ...process.env, TWINSPIN_HOME: home, TWINSPIN_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const timer = setTimeout(() => child.kill(), 15000)
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      const code = line.match(/: ([0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4})$/)?.[1]
      if (code) return code
    }
    throw Error('Local service did not start.')
  } finally {
    clearTimeout(timer)
  }
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const done = once(child, 'exit')
    child.kill('SIGTERM')
    await done
  }
}
let token = ''
async function request(path, data = {}, status = 200, source = origin) {
  const res = await fetch(origin + '/api/' + path, {
    method: 'POST',
    headers: { Origin: source, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  assert.equal(res.status, status, path + ' returned ' + res.status)
  return res.json()
}
try {
  const code = await boot()
  assert.match(await (await fetch(origin)).text(), /Twinspin/)
  assert.equal((await fetch(origin + '/device.key')).status, 404)
  assert.equal((await fetch(origin + '/api/status')).status, 403)
  await request('status', {}, 401)
  await request('connector-demo', { mode: 'preview' }, 401)
  await request('pair', { code }, 403, 'https://example.org')
  token = (await request('pair', { code })).token
  await request('pair', { code }, 400)
  const status = await request('status')
  assert.equal(status.schedule.enabled, false)
  assert.ok(!('credentials' in status))
  assert.equal(typeof status.spotifyAccess.standardAvailable, 'boolean')
  assert.ok(!('clientId' in status.spotifyAccess))
  const auth = { method: 'standard', free: true, consent: '2026-12-18', transfer: true }
  await request('spotify-begin', { ...auth, transfer: false }, 400)
  if (!status.spotifyAccess.standardAvailable) await request('spotify-begin', auth, 400)
  await request('spotify-begin', { ...auth, method: 'spicetify' }, 400)
  await request('connector-demo', { mode: 'live' }, 400)
  const simulation = await request('connector-demo', { mode: 'apply' })
  assert.equal(simulation.verified, 4)
  assert.equal(simulation.remaining, 0)
  assert.deepEqual(await request('status'), status)
  const pending = await request('spotify-begin', { ...auth, method: 'advanced', client: 'a'.repeat(32) })
  const target = new URL(pending.url)
  assert.equal(target.origin, 'https://accounts.spotify.com')
  assert.equal(target.searchParams.get('redirect_uri'), origin + '/')
  assert.ok(!target.searchParams.has('code_verifier'))
  await request('spotify', { state: target.searchParams.get('state'), code: null }, 400)
  await request('spotify', { state: target.searchParams.get('state'), code: 'replay' }, 400)
  await request('download', { demo: true, confirm: true }, 400)
  await request('remove', { id: 'forged', chosen: [0], phrase: 'REMOVE 1' }, 400)
  await request('qr', {}, 400)
  const config = { ...status.schedule, enabled: true, hours: 1, demo: true, mode: 'review' }
  await request('schedule', config)
  assert.equal((await request('run')).pending, 20)
  const shortcut = await request('shortcut')
  async function trigger(key) {
    return (
      await fetch(origin + '/api/shortcut/run', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key },
        body: JSON.stringify({ name: 'Main' }),
      })
    ).status
  }
  assert.equal(await trigger('invalid'), 401)
  assert.equal(await trigger(shortcut.key), 200)
  await request('shortcut', { revoke: true })
  assert.equal(await trigger(shortcut.key), 401)
  await request('sample-like', { name: 'Main' }, 400)
  const inventory = await request('inventory', { demo: true })
  assert.equal(inventory.apple.favorites.length, 5)
  assert.ok((await request('backups', { demo: true })).length)
  assert.equal((await request('backups', { demo: false })).length, 0)
  const preview = await request('preview', { demo: true, options: config })
  assert.equal(preview.plan.changes.length, 20)
  assert.ok(!JSON.stringify(preview).includes('fingerprint'))
  const selection = preview.plan.changes.filter((c) => c.status === 'ready').map((c) => [c.key, 0])
  assert.equal((await request('approve', { id: preview.id, selection })).count, 18)
  await request('approve', { id: preview.id, selection }, 400)
  const files = [
    {
      tracks: [
        { track: 'My test track', artist: 'Test Artist', uri: 'spotify:track:1234567890123456789012' },
      ],
    },
  ]
  await request('spotify-import', { files: [{}], previous: null }, 400)
  const imported = await request('spotify-import', { files, previous: null })
  assert.equal(imported.spotifyImport.likes, 1)
  assert.equal(imported.spotifyFree, true)
  assert.ok(!JSON.stringify(imported).includes('My test track'))
  await request('spotify-import', { files, previous: null }, 400)
  await request('spotify-plan', { free: false }, 400)
  await stop()
  await boot()
  const restored = await request('status')
  assert.equal(restored.spotifyImport.likes, 1)
  assert.equal(restored.connected.spotify, true)
  const replaced = await request('spotify-import', {
    files: [{ albums: [{ artist: 'Example', album: 'Album' }] }],
    previous: restored.spotifyImport.importedAt,
  })
  assert.equal(replaced.spotifyImport.albums, 1)
  assert.equal(replaced.spotifyImport.likes, 0)
  const cleared = await request('disconnect', { service: 'spotify' })
  assert.equal(cleared.connected.spotify, false)
  assert.ok(!cleared.spotifyImport)
  assert.equal(restored.history.length, 3)
  assert.equal(restored.schedule.enabled, true)
  await request('schedule', { ...config, mode: 'exact' })
  assert.equal((await request('run')).count, 18)
  assert.equal((await request('run')).count, 0)
  await request('schedule', { ...config, watch: true, categories: ['favorites'] })
  await request('sample-like', { name: 'Main' })
  const queued = (await request('status')).schedule.queued
  assert.equal(queued.reason, 'change')
  if (process.env.TWINSPIN_REALTIME_TEST === '1') {
    const started = Date.now()
    let status
    do {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      status = await request('status')
    } while (status.schedule.queued && Date.now() - started < 65000)
    assert.equal(status.schedule.queued, undefined)
    assert.equal(status.history[0].trigger, 'change')
    assert.equal(status.history[0].count, 0)
    assert.ok(status.history[0].pending > 0)
    assert.ok(status.history[0].when >= queued.at)
    console.log(
      'Real-time event reached the review inbox after ' +
        Math.round((Date.now() - started) / 1000) +
        ' seconds.',
    )
    await request('sample-like', { name: 'Main' })
  }
  const beforeRestart = (await request('status')).schedule.queued
  await stop()
  await boot()
  assert.deepEqual((await request('status')).schedule.queued, beforeRestart)
  assert.equal((await request('run')).count, 0)
  assert.equal((await request('status')).schedule.queued, undefined)
  await request('schedule', { enabled: false })
  await request('run', {}, 400)
  await request('signout')
  await request('status', {}, 401)
  await request('connector-demo', { mode: 'preview' }, 401)
  console.log(
    'Passed local HTTP smoke test including pairing, Spotify import, restart, review, automatic sync and sign-out.',
  )
} finally {
  await stop()
  rmSync(home, { recursive: true, force: true })
}
