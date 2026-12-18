import assert from 'node:assert/strict'
import test from 'node:test'
import { journal, prefer } from '../src/reconcile'
import { scan, defaultOptions, autoSelection, type Media } from '../src/sync'
import { demoPair } from '../src/demo'
import { blank } from '../server/vault'
import { Engine } from '../server/engine'
import { requester } from '../src/http'
const fn = () => {},
  signal = new AbortController().signal
test('restore, ignore and review use previous membership, caching only lookups', async () => {
  const pair = demoPair(),
    j = journal(),
    read = pair.apple.read
  let searches = 0
  const search = pair.apple.search
  pair.apple.search = async (...args) => {
    searches++
    return search(...args)
  }
  await scan(pair, defaultOptions, fn, signal, {}, j)
  pair.apple.read = async (...args) => {
    const lib = await read(...args)
    lib.favorites = lib.favorites.filter((m) => m.code !== 'DEMO1')
    return lib
  }
  const see = async (conflicts: 'merge' | 'respect' | 'review') =>
    (await scan(pair, { ...defaultOptions, conflicts }, fn, signal, {}, j)).changes.find(
      (c) => c.source.code === 'DEMO1' && c.target.category === 'favorites',
    )
  assert.equal((await see('merge'))?.status, 'ready')
  const count = searches
  assert.equal((await see('review'))?.status, 'review')
  assert.equal(await see('respect'), undefined)
  assert.equal(count, searches)
})
test('verification counts actual destination acknowledgements separately', async () => {
  const p = demoPair()
  p.apple.write = async (_, items, done) => done(items.length)
  const app = new Engine(blank(), fn, () => p)
  const { id, plan } = await app.inspect(
    { ...defaultOptions, direction: 'spotify', categories: ['favorites'] },
    true,
  )
  const run = await app.approve(id, [...autoSelection(plan)])
  assert.ok(run.count > 0)
  assert.equal(run.confirmed, 0)
  assert.ok(run.warnings)
})
test('edition ordering can prioritize clean and studio versions', () => {
  const m: Media = { id: '1', kind: 'song', artist: 'Artist', name: 'Title (Live)', explicit: true }
  const studio = { ...m, name: 'Title', explicit: false }
  for (const version of ['studio', 'clean'] as const)
    assert.equal(prefer(m, [m, studio], { ...defaultOptions, version })[0], studio)
})
test('a transient read retries, an uncertain write does not', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () =>
    ++calls === 2 ? Response.json({ ok: true }) : new Response('', { status: 503 }),
  )
  const api = requester('spotify', async () => ({}))
  assert.ok((await api('/v1/me')).ok)
  await assert.rejects(api('/v1/me', { method: 'POST' }))
  assert.equal(calls, 3)
})
