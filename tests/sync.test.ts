import test from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  autoSelection,
  batches,
  defaultOptions,
  emptyLibrary,
  libraryList,
  match,
  scan,
  type Media,
  type Provider,
  type Options,
} from '../src/sync'
import { demoPair } from '../src/demo'
const noop = () => {}
const signal = new AbortController().signal
const m: Media = { id: '1', name: 'One', artist: 'Bird', ms: 125000, kind: 'song', code: 'GB-1' }
const provider = (override: Partial<Provider> = {}): Provider => ({
  read: async () => emptyLibrary(),
  search: async (x) => [x],
  write: async () => {
    throw Error('Unapproved write')
  },
  ...override,
})
test('scan is read-only, manual and unsupported rows stay out, second scan converges', async () => {
  const pair = demoPair()
  const first = await scan(pair, defaultOptions, noop, signal)
  const selected = autoSelection(first)
  assert.ok(first.present > 0 && selected.size > 0)
  assert.equal(selected.size, first.changes.length - 2)
  assert.ok(first.changes.some((c) => c.status === 'review'))
  assert.ok(first.changes.some((c) => c.status === 'skipped'))
  assert.deepEqual(await scan(pair, defaultOptions, noop, signal), first)
  assert.equal(await apply(pair, first, selected, noop, noop), selected.size)
  assert.equal(autoSelection(await scan(pair, defaultOptions, noop, signal)).size, 0)
})
test('library songs never become likes and exclude Apple favorites', async () => {
  const options: Options = { direction: 'apple', categories: ['songs'] }
  const plan = await scan(demoPair(), options, noop, signal)
  const groups = batches(plan, autoSelection(plan))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].target.listName, libraryList)
  assert.equal(groups[0].to, 'spotify')
  assert.deepEqual(
    groups[0].items.map((x) => x.id),
    ['spotify8', 'spotify9', 'spotify10'],
  )
})
test('one way ignores other categories and reverse additions', async () => {
  const plan = await scan(demoPair(), { direction: 'spotify', categories: ['albums'] }, noop, signal)
  assert.deepEqual(
    plan.changes.map((x) => [x.source.name, x.to]),
    [['Discovery', 'apple']],
  )
})
test('version conflicts and partial albums require a decision', () => {
  assert.equal(match(m, [{ ...m, code: 'GB1' }]).status, 'ready')
  for (const change of [{ code: 'other' }, { ms: 135000 }, { kind: 'song' as const, explicit: true }]) {
    assert.equal(match({ ...m, explicit: false }, [{ ...m, ...change }]).status, 'review')
  }
  assert.equal(match({ ...m, kind: 'album', partial: true }, [{ ...m, kind: 'album' }]).status, 'review')
  assert.equal(match(m, []).status, 'skipped')
})
test('duplicate names block merges, duplicate recordings are appended once', async () => {
  const list = { id: 'a', name: 'Drive', tracks: [m, m] }
  const spotify = provider({ read: async () => ({ ...emptyLibrary(), playlists: [list] }) })
  const apple = provider({
    read: async () => ({ ...emptyLibrary(), playlists: [list, { ...list, id: 'b', name: ' drive ' }] }),
  })
  const blocked = await scan({ spotify, apple }, defaultOptions, noop, signal)
  assert.equal(blocked.changes.length, 0)
  assert.ok(blocked.warnings.length)
  const ok = await scan({ spotify, apple: provider() }, defaultOptions, noop, signal)
  assert.equal(ok.changes.length, 1)
})
test('only approved items are submitted and a failed batch stops later groups', async () => {
  const pair = demoPair()
  const plan = await scan(pair, defaultOptions, noop, signal)
  let writes = 0
  pair.apple.write = pair.spotify.write = async () => {
    writes++
    throw new Error('Interrupted')
  }
  assert.equal(await apply(pair, plan, new Map(), noop, noop), 0)
  await assert.rejects(apply(pair, plan, autoSelection(plan), noop, noop), /Interrupted/)
  assert.equal(writes, 1)
})
test('an aborted scan produces no plan', async () => {
  await assert.rejects(scan(demoPair(), defaultOptions, noop, AbortSignal.abort()), { name: 'AbortError' })
})
test('missing favorite metadata blocks only the ordinary Apple song export', async () => {
  const spotify = provider({ read: async () => ({ ...emptyLibrary(), favorites: [m] }) })
  const apple = provider({
    read: async () => ({
      ...emptyLibrary(),
      songs: [{ ...m, id: '2', code: 'other' }],
      canSeparateFavorites: false,
    }),
  })
  const plan = await scan({ apple, spotify }, defaultOptions, noop, signal)
  assert.deepEqual(
    plan.changes.map((c) => c.target.category),
    ['favorites'],
  )
})
test('a known favorite is never added to Apple twice even if omitted from library songs', async () => {
  const spotify = provider({ read: async () => ({ ...emptyLibrary(), favorites: [m] }) })
  const apple = provider({ search: async () => [{ ...m, id: 'AA', favorite: true }] })
  const plan = await scan({ apple, spotify }, defaultOptions, noop, signal)
  assert.equal(plan.changes.length, 0)
})
