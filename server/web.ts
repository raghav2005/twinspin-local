import { randomBytes, createHash } from 'node:crypto'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseSpotifyFiles, importSummary } from '../src/free'
import { simulateConnector } from './connector'
import { version } from '../package.json'
import { appleCredential } from './providers'
import { SpotifyLogin } from './spotify-login'
import type { Engine } from './engine'
import { issueCode, type Vault } from './vault'
import type { Status } from '../src/contracts'

const mime: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
const maxBytes = 32 * 1024 * 1024
async function body(req: IncomingMessage) {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw Error('Request is too large.')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function handler(engine: Engine, vault: Vault, root: string, origin: string, localOrigin = origin) {
  const login = new SpotifyLogin(localOrigin)
  const host = new URL(origin).host
  const mobile = origin !== localOrigin
  let failures = 0,
    windowEnd = 0
  return async (req: IncomingMessage, res: ServerResponse) => {
    login.expire()
    const respond = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(value, (key, v) => (key === 'fingerprint' ? undefined : v)))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; script-src 'self' https://js-cdn.music.apple.com",
    )
    if (req.headers.host !== host) return respond(403, { error: 'Unexpected host.' })
    const path = (req.url || '/').split('?')[0]
    if (!path.startsWith('/api/')) {
      if (
        !['GET', 'HEAD'].includes(req.method || '') ||
        !/^\/(?:[a-zA-Z0-9_.-]+|assets\/[a-zA-Z0-9_.-]+)?$/.test(path)
      )
        return respond(404, {})
      const file = join(root, path === '/' ? 'index.html' : path.slice(1))
      const type = mime[extname(file)]
      if (!type || !existsSync(file) || !statSync(file).isFile()) return respond(404, {})
      res.writeHead(200, { 'Content-Type': type })
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
      return
    }
    if (path === '/api/shortcut/run' && req.method === 'POST' && !req.headers.origin) {
      const key = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      if (!key || createHash('sha256').update(key).digest('hex') !== vault.state.shortcut)
        return respond(401, { error: 'Invalid shortcut key.' })
      try {
        const name = (await body(req)).name
        const s = engine.job(name)
        if (!s.enabled) return respond(409, { error: 'Schedule is paused.' })
        const { count, pending, error } = await engine.run('now', name)
        return respond(200, { count, pending, error })
      } catch {
        return respond(400, { error: 'Check the schedule or try again later.' })
      }
    }
    if (
      req.method !== 'POST' ||
      req.headers.origin !== origin ||
      req.headers['content-type'] !== 'application/json'
    )
      return respond(403, { error: 'The local app requires a same-origin JSON request.' })
    try {
      const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] || ''
      if (path === '/api/pair') {
        if (Date.now() > windowEnd) {
          failures = 0
          windowEnd = Date.now() + 60000
        }
        if (failures >= 8) return respond(429, { error: 'Wait one minute before trying another code.' })
        failures++
        const key = vault.pair((await body(req)).code)
        failures = 0
        return respond(200, { token: key })
      }
      if (!vault.valid(token)) return respond(401, { error: 'Pair this browser with the local service.' })
      const input = await body(req)
      if (!input || typeof input !== 'object') return respond(400, { error: 'Invalid request.' })
      const { state } = vault
      if (
        mobile &&
        [
          '/api/qr',
          '/api/spotify',
          '/api/spotify-begin',
          '/api/spotify-import',
          '/api/spotify-plan',
          '/api/connector-demo',
          '/api/sample-like',
          '/api/apple',
          '/api/disconnect',
          '/api/revoke',
          '/api/cleanup',
          '/api/download',
          '/api/remove',
          '/api/shortcut',
        ].includes(path)
      )
        return respond(403, { error: 'Manage provider accounts on the host computer.' })
      switch (path) {
        case '/api/sample-like':
          return respond(200, await engine.sampleLike(input.name))
        case '/api/connector-demo':
          return respond(200, await simulateConnector(input.mode))
        case '/api/status':
          break
        case '/api/signout':
          if (!mobile) login.reset()
          vault.signOut(token)
          return respond(200, {})
        case '/api/revoke':
          login.reset()
          vault.signOut(token, true)
          return respond(200, {})
        case '/api/spotify-begin':
          engine.assertIdle()
          return respond(200, login.begin(token, state, input))
        case '/api/spotify-plan':
          engine.assertIdle()
          if (!state.credentials.spotify || typeof input.free !== 'boolean')
            throw Error('Connect Spotify first.')
          login.reset()
          state.spotifyFree = input.free
          vault.save()
          break
        case '/api/spotify-import':
          await engine.account(async () => {
            if (state.credentials.spotify) throw Error('Disconnect Spotify before importing files.')
            if ((state.spotifyImport?.importedAt ?? null) !== input.previous)
              throw Error('Spotify changed. Check Accounts and try again.')
            state.spotifyImport = parseSpotifyFiles(input.files)
            login.reset()
            state.spotifyFree = true
          })
          break
        case '/api/spotify':
          await engine.account(() => login.finish(token, state, input), !!state.credentials.spotify)
          break
        case '/api/apple':
          await engine.account(async () => {
            state.credentials.apple = appleCredential(input.developer, input.user, localOrigin)
          })
          break
        case '/api/disconnect':
          await engine.account(async () => {
            if (input.service === 'apple') delete state.credentials.apple
            else if (input.service === 'spotify') {
              login.reset()
              engine.forgetSpotify()
              delete state.credentials.spotify
              delete state.spotifyImport
              delete state.spotifyFree
            } else throw Error('Unknown service.')
          })
          break
        case '/api/qr':
          if (!engine.lan) throw Error('Configure private HTTPS on your host first.')
          return respond(200, { url: engine.lan + '/#pair=' + issueCode(vault.dir) })
        case '/api/download':
          return respond(200, await engine.download(input))
        case '/api/availability':
          return respond(
            200,
            await engine.availability(
              input.demo,
              input.when,
              input.service,
              input.category,
              input.mediaId,
              input.listId,
            ),
          )
        case '/api/inventory':
          return respond(200, await engine.inventory(input.demo))
        case '/api/missing':
          return respond(200, state.missing?.[String(input.demo)] || [])
        case '/api/backups':
          return respond(
            200,
            (state.snapshots || [])
              .filter((s) => s.demo === input.demo)
              .map(({ when, scope }) => ({ when, scope })),
          )
        case '/api/backup':
          return respond(
            200,
            (state.snapshots || []).find((s) => s.demo === input.demo && s.when === input.when) || null,
          )
        case '/api/compose':
          return respond(200, await engine.compose(input.demo, input.mix))
        case '/api/cleanup':
          return respond(200, await engine.cleanup(input, token))
        case '/api/remove':
          return respond(200, await engine.remove(input.id, input.chosen, input.phrase, token))
        case '/api/restore':
          return respond(200, await engine.restore(input.demo, input.rows))
        case '/api/details':
          return respond(200, state.history.find((h) => h.when === input.when)?.details || [])
        case '/api/profile':
          engine.profile(input, input.remove === true)
          break
        case '/api/lists':
          return respond(200, await engine.lists(input.demo))
        case '/api/search':
          return respond(200, await engine.search(input.id, input.key, input.query))
        case '/api/shortcut': {
          const key = randomBytes(32).toString('hex')
          if (input.revoke) delete state.shortcut
          else state.shortcut = createHash('sha256').update(key).digest('hex')
          vault.save()
          return respond(200, { key: input.revoke ? '' : key })
        }
        case '/api/dismiss':
          engine.dismiss(input.name)
          break
        case '/api/schedule':
          engine.configure(input)
          break
        case '/api/run':
          return respond(200, await engine.run('now', input.name))
        case '/api/preview':
          return respond(200, await engine.inspect(input.options, input.demo))
        case '/api/cancel':
          engine.cancel()
          break
        case '/api/approve':
          return respond(200, await engine.approve(input.id, input.selection))
        case '/api/clear':
          engine.assertIdle()
          state.history = []
          vault.save()
          break
        default:
          return respond(404, { error: 'Unknown operation.' })
      }
      const status: Status = {
        version,
        mac: process.platform === 'darwin',
        origin: localOrigin,
        connected: engine.connected,
        spotifyFree: state.spotifyFree,
        spotifyAccess: login.info(state),
        spotifyImport: state.spotifyImport && importSummary(state.spotifyImport),
        history: state.history.map(({ details, undo, ...h }) => h),
        profiles: state.profiles || [],
        busy: engine.busy,
        progress: state.writing?.count,
        schedule: state.schedule,
        jobs: engine.jobs,
        inbox: state.inbox || [],
        shortcut: !!state.shortcut,
        mobile,
        expires: state.credentials.apple?.expires || null,
      }
      respond(200, status)
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      const safe =
        e instanceof SyntaxError || e instanceof TypeError || /^(ENOENT|EPERM|EACCES|ENOSPC|EISDIR)/.test(msg)
          ? 'Request failed. Check the host, network connection and account settings.'
          : msg
      respond(400, { error: safe.slice(0, 260) || 'Request failed.' })
    }
  }
}
