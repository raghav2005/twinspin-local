import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const label = 'io.github.twinspin-local'
const xml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function launchAgent(node: string, entry: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(entry)}</string><string>daemon</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer>
</dict></plist>\n`
}
const unitArg = (s: string) =>
  '"' + s.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('%', '%%').replaceAll('$', '$$') + '"'
export function systemd(node: string, entry: string) {
  return `[Unit]
Description=Twinspin local music sync
[Service]
ExecStart=${unitArg(node)} ${unitArg(entry)} daemon
Restart=on-failure
RestartSec=30
[Install]
WantedBy=default.target
`
}
export function configureService(root: string, dir: string, install: boolean) {
  const mac = process.platform === 'darwin'
  if (!mac && process.platform !== 'linux')
    throw Error('Use your OS login tasks to start node runtime/cli.js daemon.')
  if (process.env.TWINSPIN_HOME)
    throw Error('Service installation uses the default data location. Unset TWINSPIN_HOME first.')
  const folder = mac
    ? join(homedir(), 'Library', 'LaunchAgents')
    : join(homedir(), '.config', 'systemd', 'user')
  const file = join(folder, mac ? label + '.plist' : 'twinspin-local.service')
  const domain = 'gui/' + process.getuid!()
  const exec = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { stdio: 'inherit' })
  if (existsSync(file)) {
    if (mac) {
      try {
        exec('launchctl', 'bootout', domain + '/' + label)
      } catch {
        /* May already be stopped. */
      }
    } else exec('systemctl', '--user', 'disable', '--now', 'twinspin-local.service')
    unlinkSync(file)
  }
  if (!install) {
    if (!mac) exec('systemctl', '--user', 'daemon-reload')
    console.log('Login service removed. Account data remains on this computer.')
    return
  }
  const local = join(dir, 'app'),
    entry = join(local, 'runtime', 'cli.js')
  mkdirSync(folder, { recursive: true })
  mkdirSync(local, { recursive: true, mode: 0o700 })
  for (const name of ['runtime', 'dist', 'package.json'])
    cpSync(join(root, name), join(local, name), { recursive: true })
  writeFileSync(file, mac ? launchAgent(process.execPath, entry) : systemd(process.execPath, entry), {
    mode: 0o600,
  })
  if (mac) exec('launchctl', 'bootstrap', domain, file)
  else {
    exec('systemctl', '--user', 'daemon-reload')
    exec('systemctl', '--user', 'enable', '--now', 'twinspin-local.service')
  }
  console.log('Installed the login service. Run npm run pair to connect a browser.')
}
