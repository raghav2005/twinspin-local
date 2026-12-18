import { services, type Service } from './sync'
export const base = { spotify: 'https://api.spotify.com', apple: 'https://api.music.apple.com' }
export type Requester = (
  path: string,
  init?: { method?: 'POST' | 'PUT' | 'DELETE'; body?: unknown; jpeg?: string; signal?: AbortSignal },
) => Promise<any>
export function requester(service: Service, headers: () => Promise<Record<string, string>>): Requester {
  return async (path, { method, body, jpeg, signal } = {}) => {
    const url = new URL(path, base[service])
    if (url.origin !== base[service] || !url.pathname.startsWith('/v1/'))
      throw Error('Unexpected music API address.')
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted()
      const credentials = await headers()
      const timeout = AbortSignal.timeout(35000)
      const wait = () => new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)))
      let response: Response
      try {
        response = await fetch(url, {
          method: method || 'GET',
          body: jpeg ?? (body === undefined ? undefined : JSON.stringify(body)),
          headers: {
            ...credentials,
            ...(jpeg
              ? { 'Content-Type': 'image/jpeg' }
              : body === undefined
                ? {}
                : { 'Content-Type': 'application/json' }),
          },
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        })
      } catch (e) {
        if (method || signal?.aborted || attempt >= 2) throw e
        await wait()
        continue
      }
      if (!method && [502, 503, 504].includes(response.status) && attempt < 2) {
        await response.body?.cancel()
        await wait()
        continue
      }
      if (response.ok) {
        const raw = await response.text()
        return raw.trim() ? JSON.parse(raw) : {}
      }
      const name = services[service]
      if (response.status === 429) {
        const delay = Number(response.headers.get('Retry-After') || 3)
        const details = await response.text()
        if (details.includes('QUOTA_EXCEEDED'))
          throw Error(name + ' quota reached. Try a smaller selection after it resets.')
        if (attempt || delay > 30 || !Number.isFinite(delay) || method)
          throw Error(name + ' rate limit reached. Wait and scan again.')
        await new Promise<void>((resolve, reject) => {
          const cancel = () => {
            clearTimeout(timer)
            reject(signal?.reason)
          }
          const timer = setTimeout(
            () => {
              signal?.removeEventListener('abort', cancel)
              resolve()
            },
            Math.max(1, delay) * 1000,
          )
          signal?.addEventListener('abort', cancel, { once: true })
        })
        continue
      }
      if (response.status === 403 && service === 'spotify')
        throw Error(
          'Spotify denied access. Check the app owner’s Premium status, your invitation and app permissions, or import Spotify data in Accounts.',
        )
      if ([401, 403].includes(response.status))
        throw Error(name + ' denied access. Check your subscription and reconnect in Accounts.')
      throw Error(
        name + ' could not complete this request (HTTP ' + response.status + '). Scan again before retrying.',
      )
    }
  }
}
export async function pages(api: Requester, path: string, key: 'items' | 'data', signal?: AbortSignal) {
  const result: any[] = [],
    visited = new Set<string>()
  while (path) {
    if (visited.has(path)) throw Error('The provider returned a repeated page. Please scan again.')
    visited.add(path)
    const page = await api(path, { signal })
    if (!Array.isArray(page[key]))
      throw Error('Incomplete library response. Scan again before making changes.')
    result.push(...page[key])
    path = page.next
  }
  return result
}
export function chunks<T>(items: T[], size: number) {
  const result: T[][] = []
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size))
  return result
}
