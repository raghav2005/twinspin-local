import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Engine, exactOnly } from '../server/engine'
import { blank, Vault, issueCode } from '../server/vault'
import { initialSchedule } from '../src/contracts'
import { demoPair } from '../src/demo'
import { autoSelection, defaultOptions, type Pair } from '../src/sync'
import { launchAgent, systemd } from '../server/service'
import { connections, appleCredential } from '../server/providers'

const config = { ...initialSchedule, enabled: true, hours: 1 }
function simulation(pair: Pair = demoPair()) {
  let time = 10_000
  const state = blank()
  const app = new Engine(
    state,
    () => {},
    () => pair,
    () => time,
  )
  return {
    state,
    app,
    advance: (delta: number) => {
      time += delta
    },
  }
}
test('disabled by default, catches up once after sleep and never writes on review', async () => {
  const { state, app, advance } = simulation()
  assert.equal(await app.tick(), undefined)
  app.configure(config)
  advance(3599999)
  assert.equal(await app.tick(), undefined)
  advance(22 * 3600000)
  const result = await app.tick()
  assert.equal(result?.count, 0)
  assert.equal(result?.pending, 20)
  assert.equal(await app.tick(), undefined)
  assert.equal(state.history.length, 1)
  assert.equal((await app.inspect(defaultOptions, true)).plan.changes.length, 20)
  app.configure({ ...config, enabled: false })
  advance(3600001)
  assert.equal(await app.tick(), undefined)
  assert.equal(state.schedule.next, null)
})
test('automatic mode writes exact items once and invalidates outstanding previews', async () => {
  const { app, advance } = simulation()
  const { id, plan } = await app.inspect(defaultOptions, true)
  app.configure({ ...config, mode: 'exact' })
  advance(3600000)
  const run = await app.tick()
  assert.equal(run?.count, 18)
  assert.equal(run?.pending, 2)
  await assert.rejects(app.approve(id, [...autoSelection(plan)]), /expired/)
  assert.equal((await app.run()).count, 0)
})
test('automatic mode excludes name-only, partial, ambiguous and empty matches', async () => {
  const { app } = simulation()
  const { plan } = await app.inspect(defaultOptions, true)
  const first = plan.changes[0]
  const candidate = first.candidates[0]
  for (const changed of [
    { source: { ...first.source, code: undefined } },
    { source: { ...first.source, partial: true } },
    { candidates: [candidate, { ...candidate, id: 'b' }] },
    { createOnly: true },
  ]) {
    assert.equal(exactOnly({ ...plan, changes: [{ ...first, ...changed }] }).size, 0)
  }
})
test('overlap is prevented and schedule options are validated', async () => {
  const { app } = simulation()
  assert.throws(() => app.configure({ ...config, demo: false }), /Connect/)
  assert.throws(() => app.configure({ ...config, hours: -2 }), /Invalid/)
  assert.throws(() => app.configure({ ...config, categories: [] }), /direction/)
  app.configure(config)
  const first = app.run()
  await assert.rejects(app.run(), /running/)
  await assert.rejects(app.inspect(defaultOptions, true), /running/)
  await first
})
test('caller may only approve a single fresh server-side plan once', async () => {
  const { app, advance } = simulation()
  const { id } = await app.inspect(defaultOptions, true)
  await assert.rejects(app.approve(id, [['0', 999]]), /Invalid/)
  advance(1800000)
  await assert.rejects(app.approve(id, [['0', 0]]), /expired/)
  const next = await app.inspect(defaultOptions, true)
  assert.equal((await app.approve(next.id, [['0', 0]])).count, 1)
  await assert.rejects(app.approve(next.id, [['0', 0]]), /expired/)
})
test('an uncertain write pauses future runs and recovery never replays it', async () => {
  const pair = demoPair()
  pair.apple.write = async (_t, _m, progress) => {
    progress(1)
    throw Error('unexpected sensitive provider message')
  }
  const { state, app } = simulation(pair)
  app.configure({ ...config, mode: 'exact' })
  const run = await app.run()
  assert.equal(run.count, 1)
  assert.ok(!run.error?.includes('sensitive'))
  assert.equal(state.schedule.enabled, false)
  state.writing = { ...run, trigger: 'manual', mode: 'approved' }
  state.schedule.enabled = true
  const recovered = new Engine(
    state,
    () => {},
    () => pair,
  )
  assert.equal(await recovered.tick(), undefined)
  assert.equal(state.schedule.enabled, false)
  assert.equal(state.history[0].trigger, 'manual')
  assert.match(state.history[0].error!, /Interrupted/)
})
test('pairing expires, is single-use, persists across restarts and can be revoked', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'twinspin-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const vault = new Vault(dir)
  const expired = issueCode(dir, 0)
  assert.throws(() => vault.pair(expired, 600000), /expired/)
  const code = issueCode(dir)
  assert.throws(() => vault.pair('wrong'), /Incorrect/)
  const token = vault.pair(code)
  assert.throws(() => vault.pair(code), /expired/)
  vault.state.credentials.apple = { developer: 'DEVELOPER', user: 'SENSITIVE', expires: 1 }
  vault.state.schedule = config
  vault.save()
  const again = new Vault(dir)
  assert.equal(again.state.schedule.enabled, true)
  assert.ok(again.valid(token))
  assert.equal(again.valid(token, Date.now() + 31 * 86400000), false)
  again.signOut(token)
  assert.equal(new Vault(dir).valid(token), false)
  const file = join(dir, 'state.enc')
  const bytes = readFileSync(file)
  assert.equal(bytes.includes('SENSITIVE'), false)
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600)
  bytes[bytes.length - 1] ^= 1
  writeFileSync(file, bytes)
  assert.throws(() => new Vault(dir))
})
test('Spotify refresh rotation persists and never sends refresh tokens to the catalog', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'twinspin-'))
  const vault = new Vault(dir)
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
    rmSync(dir, { recursive: true, force: true })
  })
  vault.state.credentials.spotify = {
    client: 'b'.repeat(32),
    access: 'old',
    refresh: 'old-secret',
    expires: 0,
  }
  let calls = 0
  globalThis.fetch = async (input, init) => {
    calls++
    if (String(input).startsWith('https://accounts.spotify.com/')) {
      assert.match(String(init?.body), /old-secret/)
      return Response.json({ access_token: 'fresh', refresh_token: 'rotated', expires_in: 3600 })
    }
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fresh')
    return Response.json({ items: [] })
  }
  await connections(vault, 'http://127.0.0.1:4783').spotify.read(
    ['albums', 'favorites'],
    () => {},
    new AbortController().signal,
  )
  assert.equal(calls, 3)
  assert.equal(new Vault(dir).state.credentials.spotify?.refresh, 'rotated')
})
test('Apple checks expiry and the local origin', () => {
  const jwt = (exp: number) =>
    'h.' +
    Buffer.from(JSON.stringify({ iss: 'team', exp, origin: ['http://127.0.0.1:4783'] })).toString(
      'base64url',
    ) +
    '.s'
  assert.throws(() => appleCredential(jwt(1), 'music', 'http://127.0.0.1:4783'), /expiry/)
  assert.throws(() => appleCredential(jwt(9999999999), 'music', 'https://example.org'), /origin/)
})
test('login services use absolute executable arguments and escape paths', () => {
  assert.match(launchAgent('/node', '/a & b/cli.js'), /a &amp; b/)
  assert.match(systemd('/usr/bin/node', '/a b/cli.js'), /ExecStart="\/usr\/bin\/node" "\/a b\/cli.js" daemon/)
})
