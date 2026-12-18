import { createHash, randomBytes } from 'node:crypto'
import {
  policyVersion,
  scopes,
  type LiveMethod,
  type Features,
  type SpotifyAccess,
} from '../src/spotifyAccess'
import config from './spotify-release.json'
import { exchange } from './providers'
import type { Credentials, State } from './vault'

type Session = NonNullable<Credentials['spotify']>
type Attempt = {
  session: string
  state: string
  verifier: string
  until: number
  client: string
  free: boolean
  method: LiveMethod
  features: Features
  prior?: Session
}
const sha = (s: string) => createHash('sha256').update(s).digest('base64url')
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9]{32}$/.test(id)
export function checkRelease(value: typeof config) {
  if (Object.keys(value).sort().join(',') !== 'approved,clientId,contact,operator')
    throw Error('Unexpected release field. Never supply a client secret.')
  if (value.approved === false && value.clientId === '' && value.contact === '' && value.operator === '')
    return false
  if (
    value.approved !== true ||
    !validId(value.clientId) ||
    typeof value.operator !== 'string' ||
    !value.operator.trim() ||
    typeof value.contact !== 'string' ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.contact)
  )
    throw Error(
      'Incomplete Spotify release configuration. Leave the default disabled file unchanged until approval.',
    )
  return true
}

export class SpotifyLogin {
  private current?: Attempt
  private timer?: NodeJS.Timeout
  readonly available: boolean
  constructor(
    private origin: string,
    private release = config,
    private now = Date.now,
  ) {
    this.available = checkRelease(release)
  }
  reset() {
    clearTimeout(this.timer)
    this.current = undefined
  }
  expire() {
    if (this.current && this.now() >= this.current.until) this.reset()
  }
  info(data: State): SpotifyAccess {
    const s = data.credentials.spotify
    return {
      standardAvailable: this.available,
      operator: this.available ? this.release.operator : undefined,
      contact: this.available ? this.release.contact : undefined,
      method: data.spotifyImport ? 'files' : s ? (s.method ?? 'advanced') : undefined,
      features: s?.features,
      authorizedAt: s?.authorizedAt,
      renewable:
        !!s?.identity && (s.method !== 'standard' || (this.available && s.client === this.release.clientId)),
    }
  }
  begin(session: string, data: State, input: Record<string, unknown>) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(this.origin))
      throw Error('Start Spotify sign-in on the host computer.')
    if (data.spotifyImport) throw Error('Remove the Spotify import before signing in.')
    if (input.consent !== policyVersion || input.transfer !== true)
      throw Error('Read the terms and authorize music transfers before signing in.')
    const prior = data.credentials.spotify
    if (prior && (!this.info(data).renewable || input.renew !== true))
      throw Error('Disconnect Spotify before changing accounts.')
    if (!prior && input.renew === true) throw Error('Spotify account changed. Reopen Accounts.')
    const method = prior?.method ?? input.method
    if (method !== 'standard' && method !== 'advanced') throw Error('Choose a Spotify sign-in method.')
    if (method === 'standard' && !this.available)
      throw Error('Standard sign-in is unavailable in this release. Use Advanced or import files.')
    const client = method === 'standard' ? this.release.clientId : (prior?.client ?? input.client)
    if (!validId(client)) throw Error('Enter the 32-character Spotify client ID.')
    const free = prior ? data.spotifyFree : input.free
    if (typeof free !== 'boolean') throw Error('Choose your Spotify plan.')
    const features = prior?.features ?? { artists: input.artists === true, covers: input.covers === true }
    const verifier = randomBytes(48).toString('base64url'),
      state = randomBytes(32).toString('hex')
    this.reset()
    this.timer = setTimeout(() => this.reset(), 600000).unref()
    this.current = {
      state,
      verifier,
      method,
      features,
      free,
      session: sha(session),
      client,
      prior,
      until: this.now() + 600000,
    }
    const params = new URLSearchParams({
      client_id: client,
      response_type: 'code',
      redirect_uri: this.origin + '/',
      state,
      code_challenge_method: 'S256',
      code_challenge: sha(verifier),
      scope: scopes(features).join(' '),
    })
    return { url: 'https://accounts.spotify.com/authorize?' + params }
  }
  async finish(session: string, data: State, input: Record<string, unknown>) {
    const a = this.current
    if (
      !a ||
      a.session !== sha(session) ||
      a.state !== input.state ||
      this.now() >= a.until ||
      data.spotifyImport ||
      a.prior !== data.credentials.spotify
    )
      throw Error('This sign-in could not be verified. Start again on this computer.')
    this.reset()
    const code = input.code
    if (typeof code !== 'string' || !code || code.length > 8192)
      throw Error('Spotify sign-in was cancelled. You can try again.')
    const next = await exchange(
      a.client,
      { grant_type: 'authorization_code', code, redirect_uri: this.origin + '/', code_verifier: a.verifier },
      scopes(a.features),
    )
    const res = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: 'Bearer ' + next.access },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok)
      throw Error(
        res.status === 403 && a.method === 'advanced'
          ? 'Spotify denied access. Check the app owner’s Premium status and your invitation, or import Spotify data.'
          : 'Spotify could not verify access. Reopen Accounts and retry.',
      )
    const profile = await res.json()
    if (typeof profile.id !== 'string' || !profile.id) throw Error('Spotify could not verify your account.')
    const identity = sha(profile.id)
    if (a.prior && a.prior.identity !== identity)
      throw Error('Different Spotify account. Sign in with the original account or disconnect first.')
    data.credentials.spotify = {
      ...next,
      identity,
      method: a.method,
      features: a.features,
      authorizedAt: this.now(),
      consent: policyVersion,
    }
    data.spotifyFree = a.free
  }
}
