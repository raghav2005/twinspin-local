import assert from 'node:assert/strict'
import test from 'node:test'
import { Engine } from '../server/engine'
import { blank } from '../server/vault'
import { demoPair } from '../src/demo'
import { csv, difference, duplicates, flatten, importRows, parseCsv } from '../src/archive'
import { plays, recap } from '../src/recap'
import { defaultOptions, autoSelection } from '../src/sync'
test('compare, snapshot and revalidate restore against provider catalog', async () => {
  const pair = demoPair(),
    state = blank(),
    app = new Engine(
      state,
      () => {},
      () => pair,
    )
  const s = await app.inventory(true)
  assert.equal(
    difference(s.apple.favorites, s.spotify.favorites).filter((r) => r.apple && r.spotify).length,
    3,
  )
  assert.equal(duplicates([...s.apple.favorites, ...s.apple.favorites]).length, s.apple.favorites.length)
  const rows = flatten(s)
  assert.equal(importRows(csv(rows)).length, rows.length)
  const row = rows.find((x) => x.category === 'favorites' && x.service === 'apple')!
  const before = await app.restore(true, [row])
  assert.equal(before.plan.changes.length, 0)
  row.item = { ...s.spotify.favorites.find((m) => m.code === 'DEMO4')!, id: 'do-not-trust' }
  const { id, plan } = await app.restore(true, [row])
  assert.equal(plan.changes[0].candidates[0].id, 'apple4')
  await app.approve(id, [...autoSelection(plan)])
  assert.ok(state.history[0].details?.length)
  await assert.rejects(app.restore(true, [{ ...row, service: 'bad' as 'apple' }]))
  for (let i = 0; i < 9; i++) await app.inspect(defaultOptions, true)
  assert.equal(state.snapshots?.length, 8)
})
test('CSV parser handles quoted commas, escaped quotes and line breaks', () => {
  assert.deepEqual(parseCsv('a,b\r\n"hello, ""you""","a\nb"'), [{ a: 'hello, "you"', b: 'a\nb' }])
  assert.throws(() => parseCsv('a\n"no'))
})
test('combined listening exports deduplicate repeats and separate years and services', () => {
  const spotify = plays(
    JSON.stringify([
      {
        ts: '2025-02-01T01:00:00Z',
        master_metadata_track_name: 'Blue',
        master_metadata_album_artist_name: 'Trio',
        ms_played: 60000,
      },
      { endTime: '2024-12-31 23:59', trackName: 'Outside', msPlayed: 1000 },
    ]),
    'spotify',
  )
  const apple = plays(
    'Event Start Timestamp,Song Name,Artist Name,Play Duration Milliseconds\n2025-03-02T12:00:00Z,Blue,Trio,90000',
    'apple',
  )
  const result = recap([...spotify, ...apple, ...spotify], 2025)
  assert.equal(result.events, 2)
  assert.equal(result.tracks[0].ms, 150000)
  assert.deepEqual(result.total, { spotify: 60000, apple: 90000 })
  assert.equal(result.months[2], 90000)
  assert.throws(() => plays('bad,csv', 'apple'))
})
