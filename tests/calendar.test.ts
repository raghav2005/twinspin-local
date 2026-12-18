import assert from 'node:assert/strict'
import test from 'node:test'
import { Engine } from '../server/engine'
import { blank } from '../server/vault'
import { demoPair } from '../src/demo'
import { calendar, due, quiet } from '../server/calendar'
import { initialSchedule } from '../src/contracts'
const config = { ...initialSchedule, enabled: true }
test('independent jobs, inbox refresh, pause, startup and wake', async () => {
  const state = blank(),
    p = demoPair()
  let now = 10000
  const e = new Engine(
    state,
    () => {},
    () => p,
    () => now,
  )
  e.configure({ ...config, name: 'Other', startup: true, wake: true })
  e.configure({ ...config, hours: 1 })
  assert.equal((await e.tick())?.job, 'Other')
  assert.equal(state.inbox?.length, 1)
  e.dismiss('Other')
  assert.equal(state.inbox?.length, 0)
  now += 100000
  assert.equal((await e.tick())?.job, 'Other')
  e.configure({ ...config, name: 'Other', enabled: false })
  now += 3600000
  assert.equal((await e.tick())?.job, 'Main')
  await assert.rejects(e.run('now', 'Other'))
})
test('wall clock jobs use local weekdays, including quiet windows crossing midnight', () => {
  const s = { ...config, time: '08:15', weekdays: [1], quietFrom: '22:00', quietTo: '06:30' }
  const t = new Date(2026, 11, 18, 23, 0)
  assert.ok(quiet(s, +t))
  assert.ok(!quiet(s, due(s, +t)))
  assert.equal(due(s, +t), +new Date(2026, 11, 21, 8, 15))
  assert.throws(() => calendar({ ...s, time: '24:00' }))
})
