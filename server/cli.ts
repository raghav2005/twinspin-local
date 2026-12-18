import { createInterface } from 'node:readline'
import { readFileSync, existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { createServer as createTLS } from 'node:https'
import { isIPv4 } from 'node:net'
import { demoPair } from '../src/demo'
import { Vault, issueCode } from './vault'
import { Engine } from './engine'
import { connections } from './providers'
import { handler } from './web'
import { configureService } from './service'

const root = fileURLToPath(new URL('../', import.meta.url))
const dir = resolve(process.env.TWINSPIN_HOME || join(homedir(), '.local', 'share'), 'twinspin-local')
const command = process.argv[2] || 'start'
const port = Number(process.env.TWINSPIN_PORT || '4783')
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid local port.')
const origin = 'http://127.0.0.1:' + port
function printCode() {
  console.log('Pairing code (10 minutes, single use): ' + issueCode(dir))
}
function start(desktopKey?: Buffer) {
  if (!existsSync(join(root, 'dist', 'index.html'))) throw Error('Run npm run build first.')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const lock = join(dir, 'worker.pid')
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, 'utf8'))
    if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Invalid Twinspin process lock.')
    try {
      process.kill(pid, 0)
      throw Error('Twinspin is already running. Run npm run pair to connect.')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e
    }
    unlinkSync(lock)
  }
  writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 })
  process.on('exit', () => {
    try {
      if (readFileSync(lock, 'utf8') === String(process.pid)) unlinkSync(lock)
    } catch {}
  })
  const vault = new Vault(dir, desktopKey),
    sample = demoPair()
  const engine = new Engine(
    vault.state,
    () => vault.save(),
    (demo) => (demo ? sample : connections(vault, origin)),
  )
  const webRoot = join(root, 'dist')
  const server = createServer(handler(engine, vault, webRoot, origin))
  const configFile = join(dir, 'lan.json')
  if (existsSync(configFile)) {
    const { ip, port: tlsPort, cert, key } = JSON.parse(readFileSync(configFile, 'utf8'))
    if (
      !isIPv4(ip) ||
      !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) ||
      !Number.isInteger(tlsPort) ||
      tlsPort < 1024 ||
      tlsPort > 65535
    )
      throw Error('Use a private IPv4 address and an unprivileged HTTPS port in lan.json.')
    const url = 'https://' + ip + ':' + tlsPort
    const lan = createTLS(
      { cert: readFileSync(cert), key: readFileSync(key) },
      handler(engine, vault, webRoot, url, origin),
    )
    lan.on('error', () =>
      console.error('Could not start the optional private HTTPS listener. Check lan.json.'),
    )
    lan.listen(tlsPort, ip, () => {
      engine.lan = url
      console.log('Private network: ' + url)
    })
  }
  server.listen(port, process.env.TWINSPIN_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1', () => {
    console.log('Twinspin Local: ' + origin + '/')
    if (command === 'start') printCode()
    if (command === 'desktop') {
      const status = () =>
        console.log(
          'Status ' +
            (engine.busy
              ? 'Syncing'
              : (engine.state.schedule.enabled ? 'Main enabled' : 'Main paused') +
                ' · ' +
                (engine.state.inbox?.length || 0) +
                ' pending'),
        )
      desktop!.on('line', (line) => {
        if (line === 'pair') printCode()
        if (line === 'run')
          void engine
            .run()
            .then(status)
            .catch(() => console.log('Status Check the Main schedule'))
      })
      status()
      setInterval(status, 5000)
    }
    const check = () =>
      engine.tick().catch(() => {
        console.error('Schedule failed. Check the local data directory.')
        engine.pause()
      })
    setInterval(check, 15000)
    void check()
  })
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0))
}
const desktop = command === 'desktop' ? createInterface({ input: process.stdin }) : undefined
if (desktop) {
  desktop.once('line', (line) => start(Buffer.from(line, 'base64')))
  desktop.on('close', () => process.exit(0))
} else if (command === 'install' || command === 'remove') configureService(root, dir, command === 'install')
else if (command === 'pair') printCode()
else if (command === 'start' || command === 'daemon') start()
else throw Error('Use start, pair, install, remove or daemon.')
