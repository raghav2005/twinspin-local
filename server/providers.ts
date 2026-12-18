import spotifyRelease from './spotify-release.json'
import { fileProvider } from '../src/free'
import { appleProvider } from '../src/apple'
import { spotifyProvider } from '../src/spotify'
import { requester } from '../src/http'
import type { Pair } from '../src/sync'
import type { Credentials, Vault } from './vault'

export async function exchange(
  client: string,
  fields: Record<string, string>,
  required: string[] = [],
): Promise<NonNullable<Credentials['spotify']>> {
  if (!/^[a-zA-Z0-9]{32}$/.test(client)) throw Error('Check the Spotify client ID.')
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    body: new URLSearchParams({ ...fields, client_id: client }),
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok) throw Error('Spotify authorization failed. Reconnect Spotify in Accounts.')
  const data = await response.json()
  if (typeof data.scope === 'string' && required.some((scope) => !data.scope.split(' ').includes(scope)))
    throw Error('Spotify authorization failed. Grant the requested permissions or choose fewer options.')
  const refresh = data.refresh_token || fields.refresh_token
  if (!data.access_token || !refresh || !Number.isFinite(data.expires_in))
    throw Error('Spotify did not issue a renewable session.')
  return { client, access: data.access_token, refresh, expires: Date.now() + 1000 * data.expires_in }
}

export function connections(vault: Vault, origin: string): Pair {
  let refreshing: Promise<string> | undefined
  async function access() {
    const prior = vault.state.credentials.spotify
    if (!prior) throw Error('Connect Spotify in Accounts.')
    if (prior.method === 'standard' && (!spotifyRelease.approved || prior.client !== spotifyRelease.clientId))
      throw Error('Spotify authorization failed. Standard sign-in is unavailable in this build.')
    if (prior.expires > Date.now() + 60000) return prior.access
    refreshing ??= exchange(prior.client, { grant_type: 'refresh_token', refresh_token: prior.refresh })
      .then((updated) => {
        if (vault.state.credentials.spotify !== prior) throw Error('Spotify account changed. Scan again.')
        vault.state.credentials.spotify = { ...prior, ...updated }
        vault.save()
        return updated.access
      })
      .finally(() => {
        refreshing = undefined
      })
    return refreshing
  }
  return {
    spotify: vault.state.spotifyImport
      ? fileProvider(vault.state.spotifyImport)
      : {
          free: vault.state.spotifyFree,
          ...spotifyProvider(
            requester('spotify', async () => ({ Authorization: 'Bearer ' + (await access()) })),
          ),
        },
    apple: appleProvider(
      requester('apple', async () => {
        const a = vault.state.credentials.apple
        if (!a || a.expires <= Date.now())
          throw Error('Apple developer token expired. Reconnect in Accounts.')
        return { Authorization: 'Bearer ' + a.developer, 'Music-User-Token': a.user, Origin: origin }
      }),
    ),
  }
}

export function appleCredential(developer: string, user: string, origin: string) {
  if (
    typeof developer !== 'string' ||
    typeof user !== 'string' ||
    !user.trim() ||
    developer.includes('PRIVATE KEY')
  )
    throw Error('Missing Apple authorization.')
  let claims
  try {
    claims = JSON.parse(Buffer.from(developer.split('.')[1], 'base64url').toString())
  } catch {
    throw Error('Invalid MusicKit token.')
  }
  if (
    !claims.iss ||
    !Number.isFinite(claims.exp) ||
    claims.exp * 1000 <= Date.now() ||
    (claims.origin && (!Array.isArray(claims.origin) || !claims.origin.includes(origin)))
  )
    throw Error('Check your developer token origin and expiry.')
  return { developer, user, expires: claims.exp * 1000 }
}
