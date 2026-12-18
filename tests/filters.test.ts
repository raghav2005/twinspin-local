import test from 'node:test'
import assert from 'node:assert/strict'
import { included, format, offlineName, filterOptions } from '../src/filters'
import { demoPair } from '../src/demo'
import { scan, defaultOptions, autoSelection, apply, type Media } from '../src/sync'
import { spotifyProvider } from '../src/spotify'
import { appleProvider } from '../src/apple'
const fn = () => {},
  signal = new AbortController().signal
test('filter dates, exact exclusions, explicit flags and release types', () => {
  const item: Media = {
    name: 'Dream',
    artist: 'Duo',
    kind: 'album',
    id: 'a',
    format: format('Dream - EP'),
    added: '2024-02-29T21:00:00Z',
    explicit: true,
  }
  for (const filter of [
    { clean: true },
    { excludeArtists: 'hello\ndUo' },
    { excludeTitles: 'dream' },
    { before: '2024-02-28' },
    { formats: ['single'] },
    { days: 2 },
  ])
    assert.equal(included(item, filter, Date.parse('2024-04-01')), false)
  assert.ok(included(item, { after: '2024-02-29', before: '2024-02-29', formats: ['ep'] }))
  assert.throws(() => filterOptions({ after: 'tomorrow' }))
})
test('smart and offline playlists combine favorites, stay separate and converge', async () => {
  const pair = demoPair(),
    o = { ...defaultOptions, smart: 'Morning', offline: true }
  const plan = await scan(pair, o, fn, signal)
  await apply(pair, plan, autoSelection(plan), fn, fn)
  for (const p of Object.values(pair)) {
    const l = await p.read(['playlists'], fn, signal)
    for (const name of [offlineName, 'Twinspin · Morning']) {
      const list = l.playlists.find((x) => x.name === name)!
      assert.ok(list.tracks.length >= 7)
      assert.equal(new Set(list.tracks.map((t) => t.id)).size, list.tracks.length)
    }
  }
  assert.equal(autoSelection(await scan(pair, o, fn, signal)).size, 0)
})
test('artist follows use the correct URI and favorite endpoint', async () => {
  const calls: string[] = []
  const a = appleProvider(async (url, init) => {
    if (init?.method) {
      calls.push(url)
      return {}
    }
    return {
      data: url.includes('storefront')
        ? [{ id: 'us' }]
        : [{ id: '1', type: 'artists', attributes: { name: 'Duo', inFavorites: true } }],
    }
  })
  const s = spotifyProvider(async (url, init) => {
    if (init?.method) {
      calls.push(decodeURIComponent(url))
      return {}
    }
    return { artists: { items: [{ type: 'artist', id: '2', name: 'Duo' }] } }
  })
  for (const p of [a, s]) {
    const lib = await p.read(['artists'], fn, signal)
    assert.equal(lib.artists[0].kind, 'artist')
    await p.write({ category: 'artists' }, lib.artists, fn)
  }
  assert.deepEqual(calls, ['/v1/me/favorites?ids[artists]=1', '/v1/me/library?uris=spotify:artist:2'])
})
