import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Engine, exactOnly } from '../server/engine'
import { blank, Vault } from '../server/vault'
import { checkInterval, signature } from '../server/watch'
import { initialSchedule, type Schedule } from '../src/contracts'
import { demoPair } from '../src/demo'
import { emptyLibrary, match, index, versionsAgree, type Media, type Pair } from '../src/sync'
import { parseSpotifyFiles } from '../src/free'

const config: Schedule = { ...initialSchedule, watch: true, enabled: true, categories: ['favorites'] }
const noop = () => {}
const signal = new AbortController().signal
function fixture(pair: Pair = demoPair()) {
  let now = +new Date(2026, 11, 18, 12, 0, 0)
  const state = blank()
  const engine = new Engine(
    state,
    noop,
    () => pair,
    () => now,
  )
  return { engine, pair, state, advance: (ms: number) => (now += ms) }
}
test('watch is opt-in, debounces multiple events per schedule and preserves regular deadlines', async () => {
  const { engine, state, advance } = fixture()
  engine.configure({ ...config, watch: false })
  await assert.rejects(engine.sampleLike('Main'), /demo watch/)
  engine.configure({ ...config, queued: { since: 1, at: 2, attempt: 9, reason: 'retry' } })
  engine.configure({ ...config, name: 'Albums', categories: ['albums'] })
  assert.ok(!engine.job().queued)
  const regular = state.schedule.next
  await engine.tick()
  assert.ok(state.schedule.checked)
  assert.equal(state.history.length, 0)
  await engine.sampleLike('Main')
  const due = engine.job().queued!.at
  advance(10000)
  await engine.sampleLike('Main')
  assert.equal(engine.job().queued!.at, due)
  assert.ok(!engine.job('Albums').queued)
  advance(19999)
  assert.equal(await engine.tick(), undefined)
  advance(1)
  const run = await engine.tick()
  assert.equal(run?.trigger, 'change')
  assert.equal(run?.count, 0)
  assert.ok(run!.pending > 0)
  assert.equal(state.schedule.next, regular)
  assert.equal(state.schedule.queued, undefined)
  assert.equal(await engine.tick(), undefined)
})
test('a changed library causes one fresh comparison and review, with no work for unchanged snapshots', async () => {
  const { engine, state, pair, advance } = fixture()
  engine.configure(config)
  await engine.tick()
  const read = pair.spotify.read
  let reads = 0
  pair.spotify.read = async (...args) => {
    reads++
    return read(...args)
  }
  advance(checkInterval - 1)
  await engine.tick()
  assert.equal(reads, 0)
  advance(1)
  await engine.tick()
  assert.equal(reads, 1)
  assert.ok(!state.schedule.queued)
  const [newSong] = await pair.spotify.search(
    { name: 'Intro', artist: '', id: '', kind: 'song', code: 'DEMO12' },
    signal,
  )
  await pair.spotify.write({ category: 'favorites' }, [newSong], noop)
  advance(checkInterval)
  await engine.tick()
  assert.equal(engine.job().queued?.reason, 'change')
  advance(30000)
  assert.ok((await engine.tick())?.details?.some((x) => x.includes('Myth')))
  advance(checkInterval)
  await engine.tick()
  assert.equal(engine.job().queued, undefined)
})
test('retry survives encrypted restart, re-reads the latest state and never stores write instructions', async (t) => {
  const path = mkdtempSync(join(tmpdir(), 'twinspin-queue-'))
  t.after(() => rmSync(path, { force: true, recursive: true }))
  const pair = demoPair(),
    read = pair.apple.read
  let time = 100000
  const open = () => {
    const vault = new Vault(path)
    return new Engine(
      vault.state,
      () => vault.save(),
      () => pair,
      () => time,
    )
  }
  const app = open()
  app.configure({ ...config, mode: 'exact' })
  pair.apple.read = async () => {
    throw new TypeError('fetch failed')
  }
  await app.tick()
  const queue = app.job().queued!
  assert.deepEqual(queue, { reason: 'retry', attempt: 1, since: time, at: time + 60000 })
  assert.equal(app.state.writing, undefined)
  const restored = open()
  assert.deepEqual(restored.job().queued, queue)
  time += 59999
  assert.equal(await restored.tick(), undefined)
  pair.apple.read = read
  const [saved] = await pair.apple.search(
    { kind: 'song', artist: '', name: '', id: '', code: 'DEMO4' },
    signal,
  )
  await pair.apple.write({ category: 'favorites' }, [saved], noop)
  time += 1
  const run = await restored.tick()
  assert.equal(run?.trigger, 'retry')
  assert.equal(run?.count, 3)
  assert.equal(run?.confirmed, 3)
  assert.equal(new Vault(path).state.schedule.queued, undefined)
  assert.equal((await restored.run()).count, 0)
})
test('bounded reconnect delays do not replay uncertain writes or renew revoked access', async () => {
  const { pair, engine, advance } = fixture()
  engine.configure(config)
  pair.spotify.read = async () => {
    throw Error('Spotify could not complete this request (HTTP 503).')
  }
  await engine.run()
  for (const [i, delay] of [1, 5, 15, 60].entries()) {
    assert.equal(engine.job().queued?.attempt, i + 1)
    advance(delay * 60000 - 1)
    assert.equal(await engine.tick(), undefined)
    advance(1)
    await engine.tick()
  }
  assert.equal(engine.job().enabled, false)
  assert.equal(engine.job().queued, undefined)
  pair.spotify.read = async () => {
    throw Error('Spotify denied access.')
  }
  engine.configure(config)
  await engine.run()
  assert.equal(engine.job().enabled, false)
  assert.equal(engine.job().queued, undefined)
  const fresh = fixture()
  fresh.engine.configure({ ...config, mode: 'exact' })
  let writes = 0
  fresh.pair.apple.write = async () => {
    writes++
    throw Error('fetch failed')
  }
  await fresh.engine.run()
  assert.equal(fresh.engine.job().enabled, false)
  assert.equal(fresh.engine.job().queued, undefined)
  fresh.advance(86400000)
  await fresh.engine.tick()
  assert.equal(writes, 1)
})
test('quiet hours delay queue work, pause cancels it, startup coalesces missed events', async () => {
  const { engine, state, pair, advance } = fixture()
  engine.configure({ ...config, quietFrom: '11:00', quietTo: '13:00' })
  engine.changed(true, ['favorites'])
  advance(60000)
  assert.equal(await engine.tick(), undefined)
  assert.equal(state.history.length, 0)
  advance(3600000)
  assert.equal((await engine.tick())?.trigger, 'change')
  engine.changed(true, ['favorites'])
  engine.configure({ ...config, enabled: false })
  assert.equal(engine.job().queued, undefined)
  engine.configure(config)
  const restarted = new Engine(
    state,
    noop,
    () => pair,
    () => advance(0),
  )
  assert.equal(restarted.job().queued?.reason, 'restart')
  advance(30000)
  assert.equal((await restarted.tick())?.trigger, 'change')
  assert.equal(await restarted.tick(), undefined)
})
test('an account change clears live queues, prevents demo writes to live data and blocks imported watches', async () => {
  const { engine, state } = fixture()
  state.credentials.apple = { user: 'fake', developer: 'fake', expires: 1 }
  state.credentials.spotify = { client: 'fake', access: 'fake', refresh: 'fake', expires: 1 }
  engine.configure({ ...config, demo: false })
  await assert.rejects(engine.sampleLike('Main'), /demo watch/)
  engine.changed(true, ['favorites'])
  assert.ok(!engine.job().queued)
  engine.changed(false, ['favorites'])
  assert.ok(engine.job().queued)
  await engine.account(async () => {
    delete state.credentials.spotify
    state.spotifyImport = parseSpotifyFiles([{ tracks: [{ track: 'A', artist: 'B' }] }])
  })
  assert.equal(engine.job().queued, undefined)
  assert.equal(engine.job().enabled, false)
  assert.throws(() => engine.configure({ ...config, demo: false }), /live connection/)
})
test('a manual addition triggers a watched job in the same library only', async () => {
  const { engine } = fixture()
  engine.configure(config)
  const { plan, id } = await engine.inspect(config, true)
  const first = plan.changes.find((c) => c.status === 'ready')!
  await engine.approve(id, [[first.key, 0]])
  assert.equal(engine.job().queued?.reason, 'change')
})
test('watch signatures ignore favorite ordering, detect playlist order, changes and edits', async () => {
  const pair = demoPair()
  const apple = await pair.apple.read([], noop, signal),
    spotify = emptyLibrary()
  const digest = (o: Schedule) => signature(o, { apple, spotify })
  const before = digest(config)
  apple.favorites.reverse()
  assert.equal(digest(config), before)
  const lists: Schedule = { ...config, categories: ['playlists'] }
  const order = digest(lists)
  apple.playlists[0].tracks.reverse()
  assert.notEqual(digest(lists), order)
  const reversed = digest(lists)
  apple.playlists[0].name = 'Renamed'
  assert.notEqual(digest(lists), reversed)
  assert.equal(digest(config), before)
})

const song: Media = {
  kind: 'song',
  id: 'A',
  code: 'GB-XY1-26-00001',
  artist: 'Beyoncé',
  name: 'Test',
  ms: 181000,
  explicit: true,
}
test('identifier collisions, edition, length and explicit rating conflicts require human review', () => {
  const exact = { ...song, id: 'B', code: 'gbxy12600001' }
  assert.equal(match(song, [exact]).status, 'ready')
  assert.equal(match(song, [exact, { ...exact, id: 'C' }]).status, 'review')
  for (const changed of [
    { name: 'Test (Live at Home)' },
    { name: 'Test - 2026 Remaster' },
    { name: 'Test [Remix]' },
    { ms: 188000 },
    { explicit: false },
  ]) {
    const other = { ...exact, ...changed }
    assert.equal(versionsAgree(song, other), false)
    assert.equal(match(song, [other]).status, 'review')
    assert.equal(index([other])(song), false)
    const proposed = {
      key: '0',
      source: song,
      to: 'apple' as const,
      target: { category: 'favorites' as const },
      status: 'ready' as const,
      reason: 'Your saved match',
      candidates: [other],
    }
    assert.equal(exactOnly({ changes: [proposed], warnings: [], present: 0 }).size, 0)
  }
  assert.ok(versionsAgree({ ...song, name: 'Live Forever' }, { ...exact, name: 'Live Forever' }))
})
test('accent and featured-artist normalization only ranks review candidates', () => {
  const source = { ...song, name: 'Test (feat. Duo)', code: undefined }
  const close = { ...song, code: undefined, name: 'Test', artist: 'Beyonce', id: 'close' }
  const result = match(source, [{ ...close, name: 'Other', artist: 'Someone', id: 'wrong' }, close])
  assert.equal(result.status, 'review')
  assert.equal(result.candidates[0].id, 'close')
})

test('failed verification pauses watches before a later scan can repeat an uncertain addition', async () => {
  const { engine, pair, advance } = fixture()
  engine.configure({ ...config, mode: 'exact' })
  pair.apple.write = async (_target, items, progress) => progress(items.length)
  const r = await engine.run()
  assert.ok(r.count > r.confirmed!)
  assert.match(r.error!, /Watching paused/)
  assert.equal(engine.job().enabled, false)
  assert.equal(engine.job().queued, undefined)
  advance(86400000)
  assert.equal(await engine.tick(), undefined)
})

test('active watch checks never overlap and a demo edit consumes an older preview', async () => {
  const { engine, pair } = fixture()
  engine.configure(config)
  const preview = await engine.inspect(config, true)
  await engine.sampleLike('Main')
  await assert.rejects(engine.approve(preview.id, [['0', 0]]), /expired/)
  engine.configure(config)
  let unblock!: () => void
  const pending = new Promise<void>((resolve) => {
    unblock = resolve
  })
  const read = pair.apple.read
  let reads = 0
  pair.apple.read = async (...args) => {
    reads++
    await pending
    return read(...args)
  }
  const checking = engine.tick()
  await engine.tick()
  assert.equal(reads, 1)
  await assert.rejects(engine.run(), /running/)
  unblock()
  await checking
  assert.equal(engine.busy, '')
})
