import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SpotifyLogin, checkRelease } from '../server/spotify-login'
import { Vault, blank } from '../server/vault'
import { Engine } from '../server/engine'
import { demoPair } from '../src/demo'
import { defaultOptions } from '../src/sync'
import { initialSchedule } from '../src/contracts'
import { policyVersion, scopes, coreScopes } from '../src/spotifyAccess'
import config from '../server/spotify-release.json'
const origin = 'http://127.0.0.1:4783'
const allowed = {
  approved: true,
  clientId: 'c'.repeat(32),
  operator: 'Test operator',
  contact: 'team@example.test',
}
const request = { method: 'standard', transfer: true, consent: policyVersion, free: true }
const disabled = { approved: false, clientId: '', operator: '', contact: '' }
const standard = () => new SpotifyLogin(origin, allowed)
test('a build must explicitly configure all Standard fields and cannot include private fields', () => {
  assert.equal(checkRelease(disabled), false)
  assert.equal(checkRelease(allowed), true)
  assert.equal(checkRelease(config), config.approved)
  for (const broken of [
    { ...disabled, approved: true },
    { ...allowed, clientId: 'oops' },
    { ...allowed, contact: '' },
    { ...allowed, operator: '' },
    { ...allowed, approved: false },
    { ...allowed, secret: 'invalid' },
  ])
    assert.throws(() => checkRelease(broken))
  const current = new SpotifyLogin(origin, disabled)
  assert.throws(() => current.begin('t', blank(), { ...request, client: allowed.clientId }), /unavailable/)
  assert.throws(
    () => new SpotifyLogin('https://192.168.0.2:4784', allowed).begin('t', blank(), request),
    /host computer/,
  )
  for (const broken of [
    { ...request, transfer: false },
    { ...request, consent: 'past' },
    { ...request, free: undefined },
    { ...request, method: 'other' },
    { ...request, method: 'advanced', client: 'bad' },
  ])
    assert.throws(() => standard().begin('t', blank(), broken))
})
test('Free and Premium Standard use the release client, PKCE and only the chosen scopes', () => {
  for (const free of [true, false])
    for (const covers of [true, false])
      for (const artists of [true, false]) {
        const url = new URL(
          standard().begin('t', blank(), { ...request, client: 'malicious', free, covers, artists }).url,
        )
        assert.equal(url.origin, 'https://accounts.spotify.com')
        assert.equal(url.pathname, '/authorize')
        const q = url.searchParams
        assert.equal(q.get('client_id'), allowed.clientId)
        assert.equal(q.get('redirect_uri'), origin + '/')
        assert.equal(q.get('code_challenge_method'), 'S256')
        assert.deepEqual(q.get('scope')?.split(' '), scopes({ artists, covers }))
        assert.equal(q.get('scope')!.includes('user-follow-modify'), artists)
        assert.equal(q.get('scope')!.includes('ugc-image-upload'), covers)
        assert.doesNotMatch(url.href, /client_secret|code_verifier|user-read-email|streaming/)
      }
})
test('sign-in attempts expire, bind to one browser and reject replay, cancellation and replacement', async () => {
  let clock = 100
  const login = new SpotifyLogin(origin, allowed, () => clock),
    data = blank()
  const start = () => new URL(login.begin('tab', data, request).url).searchParams.get('state')
  const code = 'test',
    old = start(),
    state = start()
  await assert.rejects(login.finish('tab', data, { state: old, code }), /verified/)
  await assert.rejects(login.finish('other', data, { state, code }), /verified/)
  await assert.rejects(login.finish('tab', data, { state }), /cancelled/)
  await assert.rejects(login.finish('tab', data, { state, code }), /verified/)
  const late = start()
  clock += 600000
  await assert.rejects(login.finish('tab', data, { state: late, code }), /verified/)
  assert.equal(data.credentials.spotify, undefined)
})
test('Standard checks actual access, granted scopes and identity before renewal, despite browser overrides', async (t) => {
  const login = standard(),
    data = blank()
  let returned = coreScopes.join(' '),
    user = 'sample-one',
    status = 200,
    challenge = ''
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.redirect, 'error')
    if (url === 'https://api.spotify.com/v1/me') return Response.json({ id: user }, { status })
    assert.equal(url, 'https://accounts.spotify.com/api/token')
    const body = init.body as URLSearchParams
    assert.equal(body.get('client_id'), allowed.clientId)
    assert.equal(body.has('client_secret'), false)
    assert.equal(createHash('sha256').update(body.get('code_verifier')!).digest('base64url'), challenge)
    return Response.json({ access_token: 'fake', refresh_token: 'rotate', expires_in: 3600, scope: returned })
  })
  const authorize = async (renew = false) => {
    const auth = new URL(login.begin('tab', data, { ...request, renew }).url)
    challenge = auth.searchParams.get('code_challenge')!
    const result = {
      code: 'example',
      state: auth.searchParams.get('state'),
      client: 'x',
      free: false,
      method: 'advanced',
    }
    await login.finish('tab', data, result)
    await assert.rejects(login.finish('tab', data, result), /verified/)
  }
  returned = 'user-library-read'
  await assert.rejects(authorize(), /permissions/)
  returned = coreScopes.join(' ')
  status = 403
  await assert.rejects(authorize(), /verify access/)
  assert.ok(!login.info(data).method)
  status = 200
  await authorize()
  assert.equal(login.info(data).method, 'standard')
  assert.equal(data.spotifyFree, true)
  assert.doesNotMatch(JSON.stringify(login.info(data)), /fake|rotate|sample-one|identity|clientId/)
  const first = data.credentials.spotify
  user = 'sample-two'
  await assert.rejects(authorize(true), /Different Spotify/)
  assert.equal(data.credentials.spotify, first)
  user = 'sample-one'
  await authorize(true)
  assert.notEqual(data.credentials.spotify, first)
  assert.ok(!JSON.stringify(data).includes('sample-one'))
})
test('Standard live review metadata stays off disk, expires locally, and disconnect clears only live data', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ts-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const vault = new Vault(dir),
    state = vault.state
  let clock = 1000
  state.credentials.apple = { developer: 'fake', user: 'test', expires: 100000000 }
  state.credentials.spotify = {
    method: 'standard',
    client: allowed.clientId,
    access: 'fixture',
    refresh: 'fixture',
    expires: 100000000,
    features: { artists: false, covers: false },
  }
  const pair = demoPair()
  const e = new Engine(
    state,
    () => vault.save(),
    () => pair,
    () => clock,
  )
  const schedule = { ...initialSchedule, demo: false, enabled: true }
  e.configure(schedule)
  assert.throws(() => e.configure({ ...schedule, covers: true }), /image upload/)
  await assert.rejects(e.inspect({ ...defaultOptions, categories: ['artists'] }, false), /artist access/)
  const s = await e.inventory(false)
  assert.ok(!s.scope.includes('artists'))
  e.profile({ demo: false, name: 'private', options: defaultOptions })
  e.profile({ demo: true, name: 'sample', options: defaultOptions })
  await e.run()
  assert.ok(state.snapshots?.length)
  assert.ok(state.history[0].details?.length)
  assert.ok(state.inbox?.[0].items.length)
  const disk = new Vault(dir).state
  assert.equal(disk.schedule.enabled, true)
  assert.equal(disk.snapshots?.length, 0)
  assert.equal(disk.history[0].details, undefined)
  assert.equal(disk.inbox?.[0].items.length, 0)
  assert.doesNotMatch(JSON.stringify(disk), /Night Drive|Sunset Lover|Frank Ocean/)
  clock += 1800001
  await e.tick()
  assert.equal(state.snapshots?.length, 0)
  assert.equal(state.history[0].details, undefined)
  assert.equal(state.journals?.false, undefined)
  await e.account(async () => {
    e.forgetSpotify()
    delete state.credentials.spotify
  })
  const clean = new Vault(dir).state
  assert.equal(clean.history.length, 0)
  assert.equal(clean.schedule.enabled, false)
  assert.equal(clean.inbox?.length, 0)
  assert.ok(clean.credentials.apple)
  assert.deepEqual(
    clean.profiles?.map((p) => p.name),
    ['sample'],
  )
})
