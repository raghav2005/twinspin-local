import { call } from './local'
import { version } from '../package.json'
import { policyVersion, type LiveMethod, type Features } from './spotifyAccess'
export const callback = () => location.origin + '/'
export async function connectSpotify(
  input: { method: LiveMethod; client?: string; free: boolean; renew?: boolean } & Features,
) {
  const { url } = await call<{ url: string }>('spotify-begin', {
    ...input,
    consent: policyVersion,
    transfer: true,
  })
  const target = new URL(url)
  if (target.origin !== 'https://accounts.spotify.com' || target.pathname !== '/authorize')
    throw Error('Unexpected Spotify sign-in address.')
  if (input.client && input.method === 'advanced') localStorage.setItem('ts.client', input.client)
  location.assign(url)
}
export async function finishSpotify() {
  const p = new URLSearchParams(location.search)
  if (!p.has('code') && !p.has('error')) return false
  history.replaceState({}, '', location.pathname)
  sessionStorage.removeItem('ts.pkce')
  await call('spotify', { state: p.get('state'), code: p.has('error') ? null : p.get('code') })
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
    await window.MusicKit!.configure({ developerToken: developer, app: { name: 'Twinspin', build: version } })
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
    sessionStorage.removeItem('ts.pkce')
  }
}
