import test from 'node:test'
import assert from 'node:assert/strict'
import { blank } from '../server/vault'
import { Engine } from '../server/engine'
import { demoPair } from '../src/demo'
import { autoSelection, batches, defaultOptions } from '../src/sync'
import { spotifyProvider } from '../src/spotify'
import { cleanupCandidates } from '../src/studio'
const fn = () => {},
  signal = new AbortController().signal
async function setup() {
  let time = 200
  const pair = demoPair(),
    state = blank(),
    engine = new Engine(
      state,
      fn,
      () => pair,
      () => time++,
    )
  const snap = await engine.inventory(true)
  const config = { when: snap.when, category: 'favorites' as const, demo: true, mode: 'mirror' as const }
  return {
    pair,
    engine,
    state,
    snap,
    config,
    expire: () => {
      time += 300000
    },
  }
}
test('merge, repeat and split produce new private ordered lists with no overwrite', async () => {
  const { engine, snap } = await setup()
  const mix = {
    when: snap.when,
    from: 'spotify' as const,
    ids: ['drive', 'drive'],
    name: 'Running',
    repeat: true,
    size: 6,
  }
  const { plan, id } = await engine.compose(true, mix)
  const groups = batches(plan, autoSelection(plan))
  assert.deepEqual(
    groups.map((x) => x.items.length),
    [6, 4],
  )
  assert.equal(groups[0].items[0].id, groups[0].items[5].id)
  await engine.approve(id, [...autoSelection(plan)])
  await assert.rejects(engine.compose(true, mix), /new playlist name/)
  assert.equal((await engine.compose(true, { ...mix, name: 'Single', repeat: false })).plan.changes.length, 5)
})
test('cleanup requires a fresh session-bound single use preview, explicit count and selected items', async () => {
  const { engine, state, config, expire, pair } = await setup()
  let deletes = 0
  const remove = pair.spotify.remove!
  pair.spotify.remove = async (m) => {
    deletes++
    await remove(m)
  }
  await assert.rejects(engine.remove('wrong', [0], 'REMOVE 1', 'owner'))
  engine.configure({ ...state.schedule, enabled: true, mode: 'exact' })
  await engine.run()
  assert.equal(deletes, 0)
  const ticket = await engine.cleanup(config, 'owner')
  assert.ok(ticket.choices.length)
  await assert.rejects(engine.remove(ticket.id, [0], 'REMOVE 1', 'other'))
  await assert.rejects(engine.remove(ticket.id, [0], '', 'owner'))
  await assert.rejects(engine.remove(ticket.id, [0, 0], 'REMOVE 2', 'owner'))
  expire()
  await assert.rejects(engine.remove(ticket.id, [0], 'REMOVE 1', 'owner'))
  const next = await engine.cleanup(config, 'owner')
  await engine.remove(next.id, [0], 'REMOVE 1', 'owner')
  assert.equal(deletes, 1)
  assert.equal(state.schedule.enabled, false)
  assert.equal(state.history[0].removed, 1)
  await assert.rejects(engine.remove(next.id, [0], 'REMOVE 1', 'owner'))
})
test('managed comparison requires previous overlap, reports unsupported direction, blocks incomplete data', async () => {
  const { snap, config } = await setup(),
    live = structuredClone(snap)
  live.apple.favorites.shift()
  live.spotify.favorites.splice(1, 1)
  const diff = cleanupCandidates(snap, live, { ...config, mode: 'managed' })
  assert.equal(diff.choices.length, 1)
  assert.equal(diff.manual.length, 1)
  live.apple.warnings.push('No complete list')
  assert.throws(() => cleanupCandidates(snap, live, config))
})
test('undo is limited to additions from an eligible Spotify run and rechecks before removal', async () => {
  const { config, engine, pair } = await setup()
  const { plan, id } = await engine.inspect(
    { ...defaultOptions, categories: ['favorites'], direction: 'apple' },
    true,
  )
  await engine.approve(id, [...autoSelection(plan)])
  const t = await engine.cleanup({ ...config, mode: 'undo' }, 'owner')
  assert.deepEqual(
    t.choices.map((c) => c.code),
    ['DEMO6', 'DEMO7'],
  )
  await pair.spotify.remove!([t.choices[0]])
  await assert.rejects(engine.remove(t.id, [0], 'REMOVE 1', 'owner'), /changed/)
})
test('Spotify removal is limited to approved album or track URIs', async () => {
  const { snap } = await setup()
  const provider = spotifyProvider(async (path, init) => {
    assert.equal(init?.method, 'DELETE')
    assert.match(decodeURIComponent(path), /uris=spotify:track:spotify1$/)
    return {}
  })
  await provider.remove!([snap.spotify.favorites[0]])
  await assert.rejects(provider.remove!([]))
})
