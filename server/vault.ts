import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { initialSchedule, type Run, type Schedule } from '../src/contracts'

export type Credentials = {
  spotify?: {
    client: string
    access: string
    refresh: string
    expires: number
    method?: import('../src/spotifyAccess').LiveMethod
    identity?: string
    features?: import('../src/spotifyAccess').Features
    authorizedAt?: number
    consent?: string
  }
  apple?: { developer: string; user: string; expires: number }
}
export type State = {
  spotifyImport?: import('../src/free').SpotifyImport
  spotifyFree?: boolean
  missing?: Record<string, import('../src/tracker').Missing[]>
  snapshots?: import('../src/archive').Snapshot[]
  jobs?: Schedule[]
  inbox?: import('../src/contracts').Inbox[]
  shortcut?: string
  journals?: Record<string, import('../src/reconcile').Journal>
  profiles?: import('../src/rules').Profile[]
  memory?: Record<string, import('../src/rules').Memory>
  format: 1
  credentials: Credentials
  schedule: Schedule
  history: Run[]
  sessions: { hash: string; expires: number }[]
  writing?: Run
}
export function blank(): State {
  return { format: 1, credentials: {}, schedule: structuredClone(initialSchedule), history: [], sessions: [] }
}

// A Standard install persists only preferences, authorization, job state and counts.
// Music and catalog-derived records used in a live review stay in worker memory.
export function diskState(state: State): State {
  if (state.credentials.spotify?.method !== 'standard') return state
  const demoOnly = <T>(record?: Record<string, T>) => (record?.true ? { true: record.true } : undefined)
  const counts = (h: Run): Run =>
    h.demo
      ? h
      : {
          ...h,
          details: undefined,
          undo: undefined,
          error: h.error ? 'Review the last run and reconnect if needed.' : undefined,
        }
  return {
    ...state,
    history: state.history.map(counts),
    writing: state.writing && counts(state.writing),
    snapshots: state.snapshots?.filter((s) => s.demo),
    missing: demoOnly(state.missing),
    memory: demoOnly(state.memory),
    journals: demoOnly(state.journals),
    inbox: state.inbox?.map((q) => (q.schedule.demo ? q : { ...q, items: [] })),
  }
}

function atomic(file: string, data: string | Buffer) {
  const tmp = file + '.' + randomUUID()
  writeFileSync(tmp, data, { mode: 0o600, flag: 'wx', flush: true })
  renameSync(tmp, file)
}
function privateDirectory(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (process.platform !== 'win32') chmodSync(dir, 0o700)
}
const hash = (v: string) => createHash('sha256').update(v).digest('hex')
export function issueCode(dir: string, now = Date.now()) {
  privateDirectory(dir)
  const code = randomBytes(6).toString('hex').toUpperCase()
  atomic(join(dir, 'pair.json'), JSON.stringify({ hash: hash(code), expires: now + 600000 }))
  return code.match(/.{4}/g)!.join('-')
}
export class Vault {
  readonly state: State
  private readonly key: Buffer
  private readonly file: string
  constructor(
    readonly dir: string,
    desktopKey?: Buffer,
  ) {
    privateDirectory(dir)
    this.file = join(dir, 'state.enc')
    const keyFile = join(dir, 'device.key')
    if (desktopKey && desktopKey.length !== 32) throw Error('Keychain key unavailable.')
    if (!desktopKey && !existsSync(keyFile) && !existsSync(this.file))
      writeFileSync(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 })
    this.key = desktopKey ?? readFileSync(keyFile)
    if (!existsSync(this.file)) {
      this.state = blank()
      this.save()
      return
    }
    const bytes = readFileSync(this.file)
    const decipher = createDecipheriv('aes-256-gcm', this.key, bytes.subarray(0, 12))
    decipher.setAuthTag(bytes.subarray(12, 28))
    this.state = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString())
    if (this.state.format !== 1) throw Error('Unsupported Twinspin data format.')
  }
  save() {
    const iv = randomBytes(12),
      cipher = createCipheriv('aes-256-gcm', this.key, iv)
    const bytes = Buffer.concat([cipher.update(JSON.stringify(diskState(this.state))), cipher.final()])
    atomic(this.file, Buffer.concat([iv, cipher.getAuthTag(), bytes]))
  }
  pair(code: string, now = Date.now()) {
    const file = join(this.dir, 'pair.json')
    const invalid = Error('Incorrect or expired code. Run npm run pair on the host.')
    if (!existsSync(file) || typeof code !== 'string') throw invalid
    const expected = JSON.parse(readFileSync(file, 'utf8'))
    if (
      now >= expected.expires ||
      !timingSafeEqual(
        Buffer.from(expected.hash),
        Buffer.from(hash(code.toUpperCase().replace(/[-\s]/g, ''))),
      )
    )
      throw invalid
    unlinkSync(file)
    const token = randomBytes(32).toString('hex')
    this.state.sessions = this.state.sessions.filter((s) => s.expires > now).slice(-9)
    this.state.sessions.push({ hash: hash(token), expires: now + 30 * 86400000 })
    this.save()
    return token
  }
  valid(token: string, now = Date.now()) {
    return Boolean(token && this.state.sessions.some((s) => s.expires > now && s.hash === hash(token)))
  }
  signOut(token: string, all = false) {
    this.state.sessions = all ? [] : this.state.sessions.filter((s) => s.hash !== hash(token))
    this.save()
  }
}
