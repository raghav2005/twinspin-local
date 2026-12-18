import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createInterface } from 'node:readline'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'ts-native-'))
const server = createServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
await new Promise((resolve) => server.close(resolve))
const p = spawn(process.execPath, ['runtime/cli.js', 'desktop'], {
  cwd: process.argv[2] || '.',
  env: { ...process.env, TWINSPIN_HOME: dir, TWINSPIN_PORT: String(port) },
  stdio: ['pipe', 'pipe', 'inherit'],
})
const timer = setTimeout(() => p.kill(), 12000)
try {
  const done = once(p, 'exit')
  p.stdin.write(randomBytes(32).toString('base64') + '\n')
  let paired = false,
    paused = false
  for await (const line of createInterface({ input: p.stdout })) {
    if (line.startsWith('Twinspin Local:')) p.stdin.write('pair\n')
    if (line.startsWith('Pairing code')) {
      paired = true
      p.stdin.write('run\n')
    }
    if (line.startsWith('Status Check the Main schedule')) {
      paused = true
      p.stdin.end()
      break
    }
  }
  assert.ok(paired && paused)
  assert.equal((await done)[0], 0)
  assert.ok(existsSync(join(dir, 'twinspin-local/state.enc')))
  assert.ok(!existsSync(join(dir, 'twinspin-local/device.key')))
  console.log('Passed desktop worker handshake, pairing command, paused-job guard and key isolation.')
} finally {
  clearTimeout(timer)
  if (p.exitCode === null) p.kill()
  rmSync(dir, { recursive: true, force: true })
}
