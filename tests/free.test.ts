import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handler } from '../server/web'
import { policyVersion } from '../src/spotifyAccess'
import { Engine, exactOnly } from '../server/engine'
import { blank, Vault, issueCode } from '../server/vault'
import { connections } from '../server/providers'
import { parseSpotifyFiles, fileProvider, importSummary, checklist, spotifyLink } from '../src/free'
import { autoSelection, batches, defaultOptions, scan, type Pair } from '../src/sync'
import { demoPair } from '../src/demo'
import { initialSchedule } from '../src/contracts'
import { difference, flatten, parseCsv } from '../src/archive'
import { offlineName } from '../src/filters'
import { requester } from '../src/http'
const noop = () => {},
  signal = new AbortController().signal
const uri = 'spotify:track:0123456789abcdefghijkl'
const saved = {
  track: 'Intro',
  artist: 'The xx',
  uri,
  code: 'demo5',
  url: 'javascript:alert(1)',
  art: 'https://example.org/',
}
const library = {
  tracks: [saved, saved, { artist: 'M83', track: 'Midnight City' }],
  albums: [{ artist: 'Daft Punk', album: 'Discovery' }],
  artists: [{ name: 'Clairo' }],
  playlists: [{ name: 'My playlist', uri: 'spotify:playlist:abc' }],
  private: 'ignore me',
}
const lists = {
  playlists: [
    {
      name: 'Night Drive',
      description: 'Tracks',
      items: [
        { track: { trackName: 'Intro', artistName: 'The xx', trackUri: uri }, addedDate: '2025-02-10' },
        { track: { artistName: 'The xx', trackName: 'Intro', trackUri: uri } },
        { episode: { episodeName: 'Podcast' } },
        { localTrack: { name: 'Mine' } },
      ],
    },
    { name: 'Podcasts', items: [{ episode: {} }] },
    { name: 'Empty', items: [] },
  ],
}
function setup() {
  const state = blank()
  state.spotifyImport = parseSpotifyFiles([library, lists], 12345)
  state.spotifyFree = true
  state.credentials.apple = { user: 'dummy', developer: 'test', expires: Date.now() + 60000 }
  const pair: Pair = {
    ...demoPair(),
    spotify: connections({ state } as Vault, 'http://127.0.0.1:4783').spotify,
  }
  const app = new Engine(state, noop, () => pair)
  return { pair, state, app }
}
test('Account Data files preserve playlist repeats, exclude unknown fields, and only derive safe Spotify links', async () => {
  const data = parseSpotifyFiles([library, lists, lists], 42)
  const { favorites, playlists } = data.library
  assert.deepEqual(importSummary(data), {
    likes: 2,
    albums: 1,
    artists: 1,
    tracks: 2,
    playlists: 2,
    skipped: 6,
    importedAt: 42,
    hasLibrary: true,
    hasPlaylists: true,
  })
  assert.equal(favorites[0].url, 'https://open.spotify.com/track/' + uri.slice(14))
  assert.equal(favorites[0].code, undefined)
  assert.equal(favorites[1].url, undefined)
  assert.equal(playlists[0].tracks[0].added, '2025-02-10')
  assert.equal(playlists[0].tracks[0].id, playlists[0].tracks[1].id)
  assert.equal(playlists[1].name, 'Empty')
  assert.doesNotMatch(JSON.stringify(data), /ignore me|javascript|example.org|demo5/)
  const p = fileProvider(data)
  const copy = await p.read(['favorites'], noop, signal)
  assert.equal(copy.playlists.length, 0)
  copy.favorites.length = 0
  assert.equal(data.library.favorites.length, 2)
  await assert.rejects(p.write({ category: 'favorites' }, [], noop), /read-only/)
  await assert.rejects(p.search(favorites[0], signal), /Search Spotify directly/)
  assert.equal(p.remove, undefined)
})
test('invalid, empty and mixed exports fail without inventing playable music', () => {
  for (const data of [
    [],
    [null],
    [[{ msPlayed: 12000 }]],
    [library, library],
    [library, {}],
    [{ tracks: [{ track: 'Incomplete' }] }],
    [{ playlists: [{ name: 'Bad' }] }],
    [{ playlists: [{ name: 'Pods', items: [{ episode: {} }] }] }],
    [{ tracks: [{ ...saved, uri: 'spotify:local:skip' }] }],
  ])
    assert.throws(() => parseSpotifyFiles(data))
  assert.equal(parseSpotifyFiles([lists]).hasLibrary, false)
  assert.equal(parseSpotifyFiles([library]).hasPlaylists, false)
})
test('a Free import previews the union, accepts reviewed Apple matches only and converges on rescanning', async () => {
  const { app, pair } = setup()
  const o = { ...defaultOptions, categories: ['favorites' as const] }
  const { id, plan } = await app.inspect(o, false)
  assert.equal(plan.present, 2)
  const apple = plan.changes.find((c) => c.to === 'apple')!
  assert.equal(apple.status, 'review')
  assert.equal(apple.source.name, 'Intro')
  const tasks = plan.changes.filter((c) => c.to === 'spotify')
  assert.equal(tasks.length, 4)
  assert.ok(tasks.every((c) => c.status === 'manual' && !c.candidates.length))
  assert.equal(autoSelection(plan).size, 0)
  assert.equal(exactOnly(plan).size, 0)
  assert.deepEqual(batches(plan, new Map([[tasks[0].key, 0]])), [])
  await assert.rejects(app.search(id, tasks[0].key, 'other'), /refresh/)
  await assert.rejects(app.approve(id, [[tasks[0].key, 0]]), /Invalid selection/)
  const run = await app.approve(id, [[apple.key, 0]])
  assert.equal(run.count, 1)
  assert.equal(run.confirmed, 1)
  assert.equal(run.pending, 4)
  const after = await app.inspect(o, false)
  assert.ok(after.plan.changes.every((c) => c.status === 'manual'))
  const al = await pair.apple.read(['favorites'], noop, signal)
  const sp = await pair.spotify.read(['favorites'], noop, signal)
  assert.equal(al.favorites.length, 6)
  assert.equal(sp.favorites.length, 2)
  assert.equal(difference(al.favorites, sp.favorites).filter((x) => x.apple && x.spotify).length, 2)
})
test('manual checklist handles lists, artist follows, formula escaping, URL encoding and restore', async () => {
  const { app, pair } = setup()
  const original = pair.apple.read
  pair.apple.read = async (...args) => {
    const lib = await original(...args)
    lib.artists.push({ kind: 'artist', name: '=Me & You / ?', artist: '=Me & You / ?', id: 'x' })
    lib.playlists.push({ id: 'z', name: 'Empty on Apple', tracks: [] })
    return lib
  }
  const { plan } = await app.inspect(
    {
      ...defaultOptions,
      categories: [...defaultOptions.categories, 'favoriteAlbums', 'artists'],
      smart: 'Mine',
      offline: true,
    },
    false,
  )
  assert.ok(plan.changes.some((c) => c.createOnly && c.to === 'spotify' && c.status === 'manual'))
  assert.ok(plan.changes.some((c) => c.target.listName === offlineName && c.to === 'apple'))
  assert.ok(!plan.changes.some((c) => c.target.listName === offlineName && c.to === 'spotify'))
  const manual = plan.changes.filter((c) => c.to === 'spotify')
  assert.ok(manual.every((c) => c.status === 'manual' || c.status === 'skipped'))
  const rows = parseCsv(checklist(plan.changes))
  assert.equal(rows.length, manual.filter((c) => c.status === 'manual').length)
  assert.ok(
    rows.some(
      (r) => r.action === 'Follow artist' && r.title.startsWith("'=") && r.spotify_url.includes('%26'),
    ),
  )
  assert.ok(rows.some((r) => r.action === 'Create playlist' && r.playlist === 'Empty on Apple'))
  assert.ok(rows.some((r) => r.action === 'Save album'))
  assert.ok(rows.some((r) => r.action === 'Add to playlist' && r.playlist === 'Twinspin · Library Songs'))
  assert.ok(rows.every((r) => r.spotify_url.startsWith('https://open.spotify.com/')))
  const snap = await app.inventory(false)
  const mix = await app.compose(false, {
    when: snap.when,
    ids: ['drive'],
    name: 'Another',
    size: 2,
    from: 'apple',
    repeat: false,
  })
  assert.ok(
    mix.plan.changes.length > 0 &&
      mix.plan.changes.every((c) => c.status === 'manual' && spotifyLink(c).includes('/search/')),
  )
  const backup = flatten(snap).filter((r) => r.service === 'spotify' && r.category === 'favorites')
  assert.equal((await app.restore(false, backup)).plan.changes.length, 0)
  const changed = { ...backup[0], item: { ...backup[0].item, name: 'Another title' } }
  assert.equal((await app.restore(false, [changed])).plan.changes[0].status, 'manual')
})
test('imports limit live scheduling to previews, reject removals and invalidate stale approvals on refresh', async () => {
  const { state, app } = setup()
  const schedule = { ...initialSchedule, demo: false, enabled: true, mode: 'review' as const }
  assert.throws(() => app.configure({ ...schedule, mode: 'exact' }), /preview only/)
  app.configure(schedule)
  assert.equal((await app.run()).count, 0)
  assert.ok(state.inbox?.length)
  const { id } = await app.inspect(defaultOptions, false)
  await assert.rejects(
    app.cleanup({ demo: false, category: 'favorites', when: 1, mode: 'mirror' }, 'session'),
    /unavailable/,
  )
  await app.account(async () => {
    state.spotifyImport = parseSpotifyFiles([library])
  })
  await assert.rejects(app.approve(id, [['0', 0]]), /expired/)
  assert.equal(state.schedule.enabled, false)
  assert.deepEqual(state.inbox, [])
  assert.equal(state.snapshots?.length, 0)
})
test('invited Free users retain live two-way sync, schedules and Apple offline preparation', async () => {
  const pair = demoPair()
  pair.spotify.free = true
  const plan = await scan(pair, { ...defaultOptions, offline: true }, noop, signal)
  assert.ok(!plan.changes.some((c) => c.status === 'manual'))
  assert.ok(plan.changes.some((c) => c.target.listName === offlineName && c.to === 'apple'))
  assert.ok(!plan.changes.some((c) => c.target.listName === offlineName && c.to === 'spotify'))
  const state = blank()
  state.spotifyFree = true
  state.credentials = {
    apple: { user: 'fake', developer: 'fake', expires: 123 },
    spotify: { client: 'fake', access: 'fake', refresh: 'fake', expires: 123 },
  }
  assert.equal(connections({ state } as Vault, 'http://127.0.0.1:4783').spotify.free, true)
  const app = new Engine(state, noop, () => pair)
  app.configure({ ...initialSchedule, demo: false, enabled: true, categories: ['favorites'], mode: 'exact' })
  const result = await app.run()
  assert.ok(result.count > 0)
  assert.ok(result.details?.some((d) => d.startsWith('Selected') && d.includes('→ spotify')))
  assert.ok(result.details?.some((d) => d.startsWith('Selected') && d.includes('→ apple')))
})
test('denied Spotify access includes a recovery path without a Premium upgrade', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 403 }))
  await assert.rejects(requester('spotify', async () => ({}))('/v1/me'), /invitation.*import Spotify data/)
})

test('a simulated invited PKCE login stores only the session and Free choice, and refuses file overlap', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'twinspin-plan-'))
  const vault = new Vault(dir)
  const key = vault.pair(issueCode(dir))
  const app = new Engine(
    vault.state,
    () => vault.save(),
    () => connections(vault, origin),
  )
  const server = createServer()
  t.after(() => {
    server.closeAllConnections()
    server.close()
    rmSync(dir, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as { port: number }).port
  server.on('request', handler(app, vault, dir, origin))
  const localFetch = globalThis.fetch
  async function post(path: string, body: unknown, status = 200) {
    const response = await localFetch(origin + '/api/' + path, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { origin, 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    })
    assert.equal(response.status, status)
    return response.json()
  }
  let exchanges = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === 'https://api.spotify.com/v1/me') return Response.json({ id: 'fixture' })
    assert.equal(url, 'https://accounts.spotify.com/api/token')
    const fields = init.body as URLSearchParams
    assert.match(fields.get('code_verifier')!, /^[a-zA-Z0-9_-]{64}$/)
    assert.equal(fields.get('redirect_uri'), origin + '/')
    assert.equal(fields.has('client_secret'), false)
    exchanges++
    return Response.json({ access_token: 'test_access', refresh_token: 'test_refresh', expires_in: 3600 })
  })
  const config = {
    client: 'b'.repeat(32),
    method: 'advanced',
    free: true,
    transfer: true,
    consent: policyVersion,
  }
  const start = await post('spotify-begin', config)
  const details = { code: 'fixture', state: new URL(start.url).searchParams.get('state') }
  const connected = await post('spotify', details)
  assert.equal(connected.connected.spotify, true)
  assert.equal(connected.spotifyFree, true)
  assert.doesNotMatch(JSON.stringify(connected), /test_access|test_refresh|verifier/)
  assert.equal(new Vault(dir).state.spotifyFree, true)
  await post('spotify-import', { previous: null, files: [library] }, 400)
  assert.equal((await post('spotify-plan', { free: false })).spotifyFree, false)
  assert.equal(vault.state.credentials.spotify?.refresh, 'test_refresh')
  await post('disconnect', { service: 'spotify' })
  await post('spotify-import', { previous: null, files: [library] })
  await post('spotify', details, 400)
  assert.equal(exchanges, 1)
  assert.ok(!vault.state.credentials.spotify)
  assert.ok(vault.state.spotifyImport)
})
