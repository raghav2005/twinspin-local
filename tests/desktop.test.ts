import test from 'node:test'
import assert from 'node:assert/strict'
import { Vault } from '../server/vault'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { latest } from '../src/desktop'
test('desktop vault uses the supplied key without an adjacent key file', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'desktop-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const v = new Vault(dir, Buffer.alloc(32, 1))
  v.save()
  assert.ok(!existsSync(join(dir, 'device.key')))
  assert.throws(() => new Vault(dir, Buffer.alloc(32, 2)))
  assert.equal(new Vault(dir, Buffer.alloc(32, 1)).state.format, 1)
})
test('version check handles two-digit minor versions', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ tag_name: 'v0.10.1' }))
  assert.match(await latest('0.9.0'), /available/)
  assert.match(await latest('1.0.0'), /latest/)
})
