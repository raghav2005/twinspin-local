import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { Vault, issueCode, blank } from '../server/vault'
import { handler } from '../server/web'
import { Engine } from '../server/engine'
import { demoPair } from '../src/demo'
import { spotifyProvider } from '../src/spotify'
import { appleProvider } from '../src/apple'
import { jpegCover } from '../src/cover'
import {
  defaultOptions,
  emptyLibrary,
  autoSelection,
  scan,
  type Media,
  type Pair,
  type Provider,
} from '../src/sync'
import { journal } from '../src/reconcile'
import { track } from '../src/tracker'
const fn = () => {},
  signal = new AbortController().signal
test('desktop QR is single-use and the paired phone cannot invoke sensitive operations', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ts-phone-')),
    vault = new Vault(dir)
  const token = vault.pair(issueCode(dir)),
    engine = new Engine(
      vault.state,
      () => vault.save(),
      () => demoPair(),
    )
  async function serve(local?: string) {
    const server = createServer()
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + (server.address() as { port: number }).port
    server.on('request', handler(engine, vault, dir, origin, local))
    t.after(() => {
      server.closeAllConnections()
      server.close()
    })
    return origin
  }
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const host = await serve(),
    phone = await serve(host)
  engine.lan = 'https://192.168.1.2:4784'
  const send = (origin: string, key: string, action: string, input = {}) =>
    fetch(origin + '/api/' + action, {
      method: 'POST',
      headers: { Origin: origin, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  const qr = (await (await send(host, token, 'qr')).json()).url
  assert.ok(qr.startsWith(engine.lan + '/#pair='))
  const code = qr.split('=')[1],
    mobile = (await (await send(phone, '', 'pair', { code })).json()).token
  assert.equal((await send(phone, '', 'pair', { code })).status, 400)
  assert.ok((await (await send(phone, mobile, 'status')).json()).mobile)
  for (const op of [
    'qr',
    'shortcut',
    'disconnect',
    'download',
    'cleanup',
    'remove',
    'spotify',
    'spotify-import',
    'connector-demo',
    'sample-like',
    'spotify-plan',
    'spotify-begin',
    'apple',
    'revoke',
  ])
    assert.equal((await send(phone, mobile, op)).status, 403)
})
test('approved Apple cover uses a bounded credential-free JPEG and a new Spotify list only', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.hostname, 'is1-ssl.mzstatic.com')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'error')
    return new Response(Uint8Array.from([255, 216, 255, 217]), { headers: { 'content-type': 'image/jpeg' } })
  })
  await assert.rejects(jpegCover('https://example.org/art.jpg'))
  const api = spotifyProvider(async (path, init) => {
    if (!init?.method) return { items: [] }
    if (path === '/v1/me/playlists') return { id: 'test' }
    assert.equal(path, '/v1/playlists/test/images')
    assert.equal(init?.jpeg, '/9j/2Q==')
    return {}
  })
  await api.write(
    { category: 'playlists', listName: 'Mine', cover: 'https://is1-ssl.mzstatic.com/art/{w}x{h}.jpg' },
    [],
    fn,
  )
  assert.deepEqual(api.notices, [])
})
test('new matches leave the persistent retry list and automatic playlist ID links survive renames', async () => {
  const pair = demoPair(),
    j = journal(),
    plan = await scan(pair, defaultOptions, fn, signal, {}, j)
  const first = track([], plan, 10)
  assert.ok(first.length)
  assert.equal(track(first, plan, 20)[0].attempts, 2)
  const skipped = plan.changes.find((c) => c.status === 'skipped')!
  skipped.status = 'ready'
  assert.equal(track(first, plan, 30).length, first.length - 1)
  const read = pair.apple.read
  pair.apple.read = async (...args) => {
    const l = await read(...args)
    l.playlists[0].name = 'Renamed'
    return l
  }
  const second = await scan(pair, defaultOptions, fn, signal, {}, j)
  assert.ok(second.changes.some((c) => c.target.listName === 'Renamed' && c.target.listId === 'drive'))
  assert.ok(!second.changes.some((c) => c.target.listName === 'Renamed' && !c.target.listId))
})
test('bulk two-way union converges across 3,000 distinct IDs and 1,000 shared songs', async () => {
  const provider = (prefix: string, start: number): Provider => {
    const lib = emptyLibrary()
    lib.favorites = Array.from(
      { length: 2000 },
      (_, i): Media => ({
        kind: 'song',
        id: prefix + (start + i),
        name: 'Track ' + (start + i),
        artist: 'Demo',
        code: 'CODE' + (start + i),
      }),
    )
    return {
      read: async () => structuredClone(lib),
      search: async (m) => [{ ...m, id: prefix + m.code!.slice(4) }],
      write: async (_, items, done) => {
        lib.favorites.push(...items)
        done(items.length)
      },
    }
  }
  const pair: Pair = { apple: provider('a', 0), spotify: provider('s', 1000) }
  const e = new Engine(blank(), fn, () => pair)
  const o = { ...defaultOptions, categories: ['favorites' as const] }
  const { id, plan } = await e.inspect(o, true)
  const run = await e.approve(id, [...autoSelection(plan)])
  assert.equal(run.count, 2000)
  assert.equal(run.confirmed, 2000)
  assert.equal((await e.inspect(o, true)).plan.changes.length, 0)
  for (const p of Object.values(pair))
    assert.equal(new Set((await p.read(['favorites'], fn, signal)).favorites.map((m) => m.code)).size, 3000)
})
test('Apple optional favorite fields fall back without losing read-only favorites', async () => {
  const a = appleProvider(async (path) => {
    if (path.includes('storefront')) return { data: [{ id: 'us' }] }
    if (path.includes('extend=')) throw Error('Apple Music could not complete this request (HTTP 400).')
    if (path.includes('library/playlists?'))
      return { data: [{ id: 'liked', attributes: { name: 'Favorite Songs', canEdit: false } }] }
    if (path.includes('liked/tracks'))
      return { data: [{ id: 'track', type: 'songs', attributes: { name: 'One', isrc: 'A' } }] }
    return { data: [] }
  })
  assert.equal((await a.read(['favorites'], fn, signal)).favorites[0].name, 'One')
})
test('cross-catalog lookup only accepts a source row from the selected snapshot', async () => {
  const p = demoPair(),
    e = new Engine(blank(), fn, () => p),
    snap = await e.inventory(true)
  const match = await e.availability(true, snap.when, 'apple', 'favorites', 'apple6')
  assert.equal(match.candidates[0].id, 'spotify6')
  await assert.rejects(e.availability(true, snap.when, 'apple', 'favorites', 'unseen'))
  await assert.rejects(e.availability(false, snap.when, 'apple', 'favorites', 'apple6'))
})
