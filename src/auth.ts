import { call } from './local'
const stateKey = 'ts.pkce'
const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join('')
export const callback = () => location.origin + '/'
export async function connectSpotify(client: string, free = false) {
  if (!/^[a-zA-Z0-9]{32}$/.test(client))
    throw Error('Enter the 32-character Spotify client ID from your app settings.')
  const verifier = random(),
    state = random()
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  sessionStorage.setItem(stateKey, JSON.stringify({ client, free, state, verifier, started: Date.now() }))
  localStorage.setItem('ts.client', client)
  const params = new URLSearchParams({
    client_id: client,
    response_type: 'code',
    redirect_uri: callback(),
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope:
      'ugc-image-upload user-follow-read user-follow-modify user-library-read user-library-modify playlist-read-private playlist-modify-private playlist-modify-public',
  })
  location.assign('https://accounts.spotify.com/authorize?' + params)
}
export async function finishSpotify() {
  const p = new URLSearchParams(location.search)
  if (!p.has('code') && !p.has('error')) return false
  history.replaceState({}, '', location.pathname)
  const saved = JSON.parse(sessionStorage.getItem(stateKey) || 'null')
  sessionStorage.removeItem(stateKey)
  if (!saved || !saved.state || p.get('state') !== saved.state || Date.now() - saved.started > 600000)
    throw Error('This sign-in could not be verified. Start again in this same Safari window.')
  if (!p.get('code') || p.has('error')) throw Error('Spotify sign-in was cancelled. You can try again.')
  await call('spotify', {
    client: saved.client,
    code: p.get('code'),
    verifier: saved.verifier,
    free: saved.free === true,
  })
  return true
}

type MusicInstance = { authorize(): Promise<string>; unauthorize(): Promise<void>; musicUserToken?: string }
declare global {
  interface Window {
    MusicKit?: { configure(config: unknown): Promise<MusicInstance>; getInstance(): MusicInstance }
  }
}
let currentToken = ''
let loading: Promise<void> | undefined
export function validateDeveloperToken(jwt: string) {
  try {
    const parts = jwt.split('.')
    const claims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (parts.length !== 3 || !claims.iss || !claims.exp || !parts[2]) throw Error()
    if (claims.exp * 1000 < Date.now()) return 'Your Apple developer token has expired. Generate a new one.'
    if (claims.origin && (!Array.isArray(claims.origin) || !claims.origin.includes(location.origin)))
      return 'Generate a token that allows ' + location.origin
    return ''
  } catch {
    return 'Enter a signed developer token. Never paste your .p8 private key.'
  }
}
export async function prepareApple(developer: string) {
  const issue = validateDeveloperToken(developer)
  if (issue) throw Error(issue)
  if (!window.MusicKit) {
    loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js'
      script.async = true
      const timer = window.setTimeout(
        () => reject(Error('MusicKit took too long. Reload and try again.')),
        25000,
      )
      document.addEventListener(
        'musickitloaded',
        () => {
          clearTimeout(timer)
          resolve()
        },
        { once: true },
      )
      script.onerror = () => {
        clearTimeout(timer)
        reject(Error('Could not load MusicKit from Apple. Check your connection.'))
      }
      document.head.append(script)
    }).catch((error) => {
      loading = undefined
      throw error
    })
    await loading
  }
  if (currentToken !== developer) {
    await window.MusicKit!.configure({ developerToken: developer, app: { name: 'Twinspin', build: '1.0.0' } })
    currentToken = developer
  }
}
export async function authorizeApple() {
  if (!currentToken || !window.MusicKit) throw Error('Prepare MusicKit before signing in.')
  const kit = window.MusicKit.getInstance()
  const user = (await kit.authorize()) || kit.musicUserToken
  if (!user) throw Error('Apple Music did not grant library access.')
  await call('apple', { developer: currentToken, user })
}
export async function disconnect(s: 'apple' | 'spotify') {
  await call('disconnect', { service: s })
  if (s === 'apple' && window.MusicKit) {
    currentToken = ''
    await window.MusicKit.getInstance().unauthorize()
  } else if (s === 'spotify') {
    localStorage.removeItem('ts.client')
    sessionStorage.removeItem(stateKey)
  }
}
