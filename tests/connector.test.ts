import test from 'node:test'
import assert from 'node:assert/strict'
import { desktopConnector, simulateConnector, type DesktopSource } from '../server/connector'
import { demoPair } from '../src/demo'
import { decodeExports, musicDocument } from '../src/imports'
import { parseSpotifyFiles } from '../src/free'
import { parseCsv } from '../src/archive'

const noop = () => {}
const signal = new AbortController().signal
const uri = 'spotify:track:0123456789abcdefghijkl'
const backup = {
  library: {
    tracks: [
      { name: 'Home', artist: 'Band', uri, album: 'Home', code: 'untrusted' },
      { name: 'Home', artist: 'Band', uri },
    ],
    artists: [{ name: 'Band' }],
    albums: [{ album: 'Collection', artist: 'Band' }],
    shows: [{ name: 'Sensitive' }],
  },
  playlists: [
    {
      name: 'Road',
      items: [{ track: { trackName: 'Home', artistName: 'Band', trackUri: uri } }, { episode: {} }],
    },
  ],
  profile: { username: 'private' },
  searchHistory: ['private'],
  recentlyPlayed: { music: [] },
}
test('Data Porter normalizes songs, albums, artists and playlists without keeping unrelated sections', () => {
  const { docs } = decodeExports([{ name: 'music.json', text: JSON.stringify(backup) }])
  assert.doesNotMatch(JSON.stringify(docs), /private|Sensitive|untrusted/)
  const result = parseSpotifyFiles(docs, 123)
  assert.deepEqual(result, parseSpotifyFiles([backup], 123))
  assert.deepEqual(
    result.library.favorites.map((t) => t.name),
    ['Home'],
  )
  assert.equal(result.library.albums[0].name, 'Collection')
  assert.equal(result.library.artists[0].name, 'Band')
  assert.equal(result.library.playlists[0].tracks.length, 1)
  assert.equal(result.skipped, 1)
  assert.throws(() => musicDocument({ library: [] }), /Invalid/)
  assert.throws(() => musicDocument({ ...backup, tracks: [] }), /one library/)
})
test('Exportify file roles, quoted text, repeats, dates, local skips and metadata limits', () => {
  const text =
    '\uFEFFTrack URI,Track Name,Artist Name(s),Album Name,Added At,ISRC\r\n' +
    uri +
    ',"Hi, ""World""",Duo,One,2026-01-01,UNTRUSTED\r\n' +
    uri +
    ',Repeat,Duo,One,,\r\nspotify:local:x,Local,Band,One,,'
  const { docs, descriptions } = decodeExports([
    { name: 'liked_songs.csv', text },
    { name: 'Dance.csv', text },
    { name: 'saved_albums.csv', text: 'Album URI,Album Name,Album Artist Name(s),UPC\n,One,Duo,1234' },
  ])
  const data = parseSpotifyFiles(docs)
  assert.equal(descriptions.length, 3)
  assert.equal(data.library.favorites.length, 1)
  assert.equal(data.library.albums[0].code, undefined)
  assert.equal(data.library.playlists[0].name, 'Dance')
  assert.equal(data.library.playlists[0].tracks.length, 2)
  assert.equal(data.library.playlists[0].tracks[0].name, 'Hi, "World"')
  assert.equal(data.library.playlists[0].tracks[0].added, '2026-01-01')
  assert.doesNotMatch(JSON.stringify(data), /UNTRUSTED|1234"/)
  assert.equal(data.skipped, 2)
})
test('unrecognized files, duplicate libraries and oversize CSV are refused', () => {
  for (const text of ['foo\nbar', '', 'Track Name,Artist Name(s)\n"unfinished'])
    assert.throws(() => decodeExports([{ name: 'test.csv', text }]))
  assert.throws(() => parseCsv('a,b\n1,2\n3,4', 1), /limit/)
  assert.throws(() => parseCsv(','.repeat(257)), /limit/)
  const likes = { name: 'Liked Songs.csv', text: 'Track Name,Artist Name(s)\nA,B' }
  assert.throws(() => decodeExports([likes, likes]), /just one/)
  assert.throws(
    () =>
      parseSpotifyFiles(decodeExports([{ name: 'backup.json', text: JSON.stringify(backup) }, likes]).docs),
    /one YourLibrary/,
  )
})
test('connector negotiates capabilities, rejects unsupported versions, lost connections and cancelled reads', async () => {
  const { spotify } = demoPair()
  let online = true
  const d: DesktopSource = {
    version: 1,
    online: () => online,
    library: { read: spotify.read },
    categories: ['favorites'],
  }
  assert.throws(() => desktopConnector({ ...d, version: 2 }), /Unsupported/)
  const { provider, capabilities } = desktopConnector(d)
  assert.deepEqual(capabilities(), {
    online: true,
    read: true,
    search: false,
    add: false,
    categories: ['favorites'],
  })
  assert.equal(provider.remove, undefined)
  await assert.rejects(provider.read(['albums'], noop, signal), /Unsupported/)
  const { favorites } = await provider.read(['favorites'], noop, signal)
  await assert.rejects(provider.search(favorites[0], signal), /unavailable/)
  await assert.rejects(provider.write({ category: 'favorites' }, favorites, noop), /unavailable/)
  await assert.rejects(provider.read(['favorites'], noop, AbortSignal.abort()), /abort/i)
  online = false
  assert.equal(capabilities().online, false)
  await assert.rejects(provider.read(['favorites'], noop, signal), /offline/)
  const capable = desktopConnector({ ...d, library: spotify })
  await assert.rejects(capable.provider.write({ category: 'favorites' }, favorites, noop), /offline/)
  online = true
  assert.equal(capable.capabilities().online, true)
  await assert.rejects(
    capable.provider.write({ category: 'favorites', listName: 'other' }, favorites, noop),
    /unavailable/,
  )
})
test('sample connector merges both ways, verifies convergence and never contacts a service', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    throw Error('Network prohibited')
  })
  const p = await simulateConnector('preview')
  assert.equal(p.verified, 0)
  assert.equal(p.held, 1)
  assert.deepEqual(
    p.additions.map((a) => a.to),
    ['apple', 'apple', 'spotify', 'spotify'],
  )
  const r = await simulateConnector('apply')
  assert.equal(r.verified, 4)
  assert.equal(r.remaining, 0)
  assert.deepEqual(await simulateConnector('preview'), p)
  assert.equal((await simulateConnector('offline')).capabilities.online, false)
  await assert.rejects(simulateConnector('live'), /sample/)
  assert.equal(calls, 0)
})
