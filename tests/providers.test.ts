import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, verify } from 'node:crypto'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { appleProvider, appleMedia } from '../src/apple'
import { spotifyProvider } from '../src/spotify'
import { requester, pages, type Requester } from '../src/http'
import { scan, defaultOptions, fingerprint, type Media } from '../src/sync'
const signal = new AbortController().signal
const noop = () => {}
const items = (n: number) =>
  Array.from(
    { length: n },
    (_, i): Media => ({ id: String(i + 1), name: 'Song ' + i, artist: 'DJ', kind: 'song' }),
  )
const track = {
  type: 'track',
  name: 'A',
  id: '42',
  artists: [{ name: 'Band' }],
  external_ids: { isrc: 'GB012' },
  duration_ms: 200001,
}
const song = {
  type: 'songs',
  id: '11',
  attributes: { name: 'A', artistName: 'Band', isrc: 'GB012', durationInMillis: 200000 },
}
const librarySong = {
  type: 'library-songs',
  id: 'i.3',
  attributes: { name: 'A', artistName: 'Band', inFavorites: true },
  relationships: { catalog: { data: [song] } },
}

test('adapters compare favorites and all personal playlists without a write or unnecessary catalog lookup', async () => {
  const apple = appleProvider(async (url, init) => {
    assert.ok(!init?.method)
    if (url.includes('storefront')) return { data: [{ id: 'gb' }] }
    if (url.includes('/library/songs')) return { data: [librarySong] }
    if (url.includes('/library/playlists?'))
      return { data: [{ id: 'p.1', attributes: { name: 'Drive', canEdit: true } }] }
    if (url.includes('/p.1/tracks')) return { data: [librarySong] }
    if (url.includes('/library/albums')) return { data: [] }
    throw Error('Unexpected lookup ' + url)
  })
  const spotify = spotifyProvider(async (url, init) => {
    assert.ok(!init?.method)
    if (url === '/v1/me') return { id: 'a' }
    if (url.includes('me/tracks')) return { items: [{ track }] }
    if (url.includes('me/albums')) return { items: [] }
    if (url.includes('me/playlists'))
      return {
        items: [
          { id: 'foreign', owner: { id: 'b' }, name: 'Followed' },
          { id: 'p', owner: { id: 'a' }, name: 'Drive' },
        ],
      }
    if (url.includes('/p/items')) return { items: [{ item: track }] }
    throw Error('Unexpected lookup ' + url)
  })
  const result = await scan({ apple, spotify }, defaultOptions, noop, signal)
  assert.equal(result.changes.length, 0)
  assert.equal(result.present, 4)
})
test('Spotify saves only approved URIs in groups of 40', async () => {
  const lengths: number[] = []
  const service = spotifyProvider(async (url, init) => {
    assert.equal(init?.method, 'PUT')
    assert.equal(url.split('?')[0], '/v1/me/library')
    const uris = new URLSearchParams(url.split('?')[1]).get('uris')!.split(',')
    assert.ok(uris.every((uri) => uri.startsWith('spotify:track:')))
    lengths.push(uris.length)
    return {}
  })
  await service.write({ category: 'favorites' }, items(83), noop)
  assert.deepEqual(lengths, [40, 40, 3])
})
test('Apple favorites and library saves use different endpoints and catalog IDs', async () => {
  const requests: string[] = []
  const service = appleProvider(async (url, init) => {
    assert.equal(init?.method, 'POST')
    requests.push(url)
    return {}
  })
  await service.write({ category: 'favorites' }, [appleMedia(librarySong)], noop)
  await service.write(
    { category: 'albums' },
    items(2).map((m) => ({ ...m, kind: 'album' })),
    noop,
  )
  await service.write({ category: 'songs' }, items(1), noop)
  assert.deepEqual(requests, [
    '/v1/me/favorites?ids[songs]=11',
    '/v1/me/library?ids[albums]=1,2',
    '/v1/me/library?ids[songs]=1',
  ])
})
test('creating a playlist sends private visibility, track order and bounded batches to each service', async () => {
  for (const s of ['apple', 'spotify']) {
    const written: string[] = []
    const api: Requester = async (url, init) => {
      if (!init?.method) return { items: [], data: [] }
      const b = init.body as any
      assert.equal(init.method, 'POST')
      if (url.endsWith('/playlists')) {
        if (s === 'apple') {
          assert.equal(b.attributes.isPublic, false)
          written.push(...b.relationships.tracks.data.map((m: any) => m.id))
          return { data: [{ id: 'p' }] }
        }
        assert.equal(b.public, false)
        return { id: 'p' }
      }
      assert.ok(url.endsWith(s === 'apple' ? '/p/tracks' : '/p/items'))
      const ids = s === 'apple' ? b.data.map((m: any) => m.id) : b.uris.map((u: string) => u.split(':')[2])
      assert.ok(ids.length <= (s === 'apple' ? 50 : 100))
      written.push(...ids)
      return {}
    }
    let count = 0
    const adapter = s === 'apple' ? appleProvider(api) : spotifyProvider(api)
    await adapter.write({ category: 'playlists', listName: 'Drive' }, items(133), (n) => {
      count += n
    })
    assert.deepEqual(
      written,
      items(133).map((m) => m.id),
    )
    assert.equal(count, 133)
  }
})
test('stale playlists block writes', async () => {
  const apple = appleProvider(async (url, init) => {
    assert.ok(!init?.method)
    if (url.includes('/tracks')) return { data: [librarySong] }
    return { data: [{ id: 'p', attributes: { name: 'Drive', canEdit: true } }] }
  })
  await assert.rejects(
    apple.write(
      { category: 'playlists', listName: 'Drive', listId: 'p', fingerprint: fingerprint([]) },
      items(1),
      noop,
    ),
    /changed/,
  )
})
test('library fragments with no catalog equivalent stay out', () => {
  assert.ok(appleMedia({ type: 'library-songs', id: 'i.local', attributes: { name: 'Local' } }).unavailable)
  assert.ok(
    appleMedia({
      type: 'library-albums',
      id: 'a',
      attributes: { trackCount: 2 },
      relationships: { catalog: { data: [{ type: 'albums', id: '1', attributes: { trackCount: 11 } }] } },
    }).partial,
  )
})
test('pagination fails closed on invalid pages and unexpected origins', async () => {
  assert.deepEqual(
    await pages(async (u) => (u === '1' ? { data: [1], next: '2' } : { data: [2] }), '1', 'data'),
    [1, 2],
  )
  await assert.rejects(
    pages(async () => ({ data: [], next: 'a' }), 'a', 'data'),
    /repeated/,
  )
  await assert.rejects(
    pages(async () => ({}), 'a', 'data'),
    /Incomplete/,
  )
  let authCalls = 0
  const api = requester('spotify', async () => {
    authCalls++
    return {}
  })
  await assert.rejects(api('https://example.com/v1/path'), /Unexpected/)
  assert.equal(authCalls, 0)
})
test('a write with a rate limit is never automatically repeated', async (t) => {
  const previous = globalThis.fetch
  const mock = t.mock.fn(async () => new Response('', { status: 429 }))
  globalThis.fetch = mock
  t.after(() => {
    globalThis.fetch = previous
  })
  await assert.rejects(
    requester('apple', async () => ({}))('/v1/me/library', { method: 'POST' }),
    /rate limit/,
  )
  assert.equal(mock.mock.callCount(), 1)
})
test('developer tokens use ES256, an origin restriction and a finite lifetime', () => {
  const dir = mkdtempSync(join(tmpdir(), 'twinspin-test-'))
  try {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const file = join(dir, 'test.p8')
    writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
    const jwt = execFileSync(
      process.execPath,
      ['scripts/apple-token.mjs', 'ABCDE12345', '12345ABCDE', file, 'https://example.org', '--stdout'],
      { encoding: 'utf8' },
    ).trim()
    const [h, p, sig] = jwt.split('.')
    assert.ok(
      verify(
        'sha256',
        Buffer.from(h + '.' + p),
        { key: publicKey, dsaEncoding: 'ieee-p1363' },
        Buffer.from(sig, 'base64url'),
      ),
    )
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString())
    assert.equal(claims.exp - claims.iat, 90 * 86400)
    assert.deepEqual(claims.origin, ['https://example.org'])
  } finally {
    rmSync(dir, { recursive: true })
  }
})
