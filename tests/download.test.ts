import test from 'node:test'
import assert from 'node:assert/strict'
import { downloadMusic, offlineCount, downloadScript } from '../server/download'
import { offlineName } from '../src/filters'
import { emptyLibrary } from '../src/sync'
import { demoPair } from '../src/demo'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
test('Mac download requires one private non-empty managed list, sends only a count', async () => {
  const l = emptyLibrary()
  assert.throws(() => offlineCount(l))
  const tracks = (await demoPair().apple.read(['favorites'], () => {}, new AbortController().signal))
    .favorites
  const list = { name: offlineName, id: 'one', tracks, public: false }
  l.playlists = [list]
  const count = offlineCount(l)
  assert.equal(count, tracks.length)
  assert.deepEqual(
    await downloadMusic(count, async (script, n) => {
      assert.equal(n, String(count))
      assert.match(script, /download selectedList/)
      return 'requested\n'
    }),
    { requested: count },
  )
  l.playlists.push(list)
  assert.throws(() => offlineCount(l))
  l.playlists = [{ ...list, public: true }]
  assert.throws(() => offlineCount(l))
  await assert.rejects(
    downloadMusic(3, async () => ''),
    /did not confirm/,
  )
})
test(
  'native Music download command compiles without running it',
  { skip: process.platform !== 'darwin' },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'script-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    execFileSync('/usr/bin/osacompile', ['-o', join(dir, 'check.scpt'), '-e', downloadScript])
  },
)
