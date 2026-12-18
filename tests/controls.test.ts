import test from 'node:test'
import assert from 'node:assert/strict'
import { Engine, readOptions } from '../server/engine'
import { blank } from '../server/vault'
import { demoPair } from '../src/demo'
import { autoSelection, defaultOptions, scan, type Options } from '../src/sync'
const fn = () => {},
  signal = new AbortController().signal
test('merge preserves every like and favorite and adds the union once', async () => {
  const p = demoPair(),
    app = new Engine(blank(), fn, () => p)
  const get = async () =>
    Promise.all(
      [p.apple, p.spotify].map(async (s) =>
        (await s.read(['favorites'], fn, signal)).favorites.map((m) => m.code),
      ),
    )
  const before = await get(),
    union = new Set(before.flat().filter((x) => x !== 'DEMO20'))
  const { plan, id } = await app.inspect({ ...defaultOptions, categories: ['favorites'] }, true)
  await app.approve(id, [...autoSelection(plan)])
  const after = await get()
  for (let i = 0; i < 2; i++) {
    assert.ok(before[i].every((x) => after[i].includes(x)))
    assert.ok([...union].every((x) => after[i].includes(x)))
    assert.equal(after[i].length, new Set(after[i]).size)
  }
})
test('custom ID pairs override names and category directions persist in profiles', async () => {
  const p = demoPair(),
    app = new Engine(blank(), fn, () => p)
  const o: Options = {
    ...defaultOptions,
    direction: 'spotify',
    onlyLinked: true,
    directions: { albums: 'apple' },
    routes: [{ spotify: 'focus', apple: 'coffee', direction: 'apple' }],
  }
  app.profile({ options: o, name: 'Night', demo: true })
  const plan = await scan(p, app.state.profiles![0].options, fn, signal)
  assert.ok(plan.changes.filter((c) => c.target.category === 'albums').every((c) => c.to === 'spotify'))
  assert.deepEqual(
    new Set(plan.changes.filter((c) => c.target.category === 'playlists').map((c) => c.target.listName)),
    new Set(['Deep Focus']),
  )
  assert.throws(() => readOptions({ ...o, routes: [...o.routes!, ...o.routes!] }))
})
test('manual search is server-owned, expires and remembers approved choices', async () => {
  const p = demoPair(),
    app = new Engine(blank(), fn, () => p)
  const { plan, id } = await app.inspect(defaultOptions, true)
  const c = plan.changes.find((c) => c.status === 'review')!
  await app.search(id, c.key, 'Sunset')
  await app.approve(id, [[c.key, c.candidates.length - 1]])
  await assert.rejects(app.search(id, c.key, 'Sunset'))
  assert.ok(
    !(await app.inspect(defaultOptions, true)).plan.changes.some(
      (x) => x.source.id === c.source.id && x.to === c.to,
    ),
  )
})
test('live automatic writes over limit are held for review', async () => {
  const p = demoPair(),
    state = blank()
  state.credentials = {
    apple: { developer: '', user: '', expires: 9 },
    spotify: { client: '', access: '', refresh: '', expires: 9 },
  }
  const app = new Engine(state, fn, () => p)
  app.configure({ ...state.schedule, demo: false, enabled: true, limit: 1, mode: 'exact' })
  assert.equal((await app.run()).count, 0)
})
