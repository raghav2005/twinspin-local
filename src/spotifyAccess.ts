export type LiveMethod = 'standard' | 'advanced'
export type Features = { artists: boolean; covers: boolean }
export const policyVersion = '2026-12-18'
export const coreScopes = [
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-modify-private',
  'playlist-modify-public',
]
export function scopes(features: Features) {
  return [
    ...coreScopes,
    ...(features.artists ? ['user-follow-read', 'user-follow-modify'] : []),
    ...(features.covers ? ['ugc-image-upload'] : []),
  ]
}
export type SpotifyAccess = {
  standardAvailable: boolean
  operator?: string
  contact?: string
  method?: LiveMethod | 'files'
  features?: Features
  authorizedAt?: number
  renewable?: boolean
}
