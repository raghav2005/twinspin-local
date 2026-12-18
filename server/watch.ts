import { createHash } from 'node:crypto'
import type { Schedule, PendingCheck } from '../src/contracts'
import { code, norm, libraryList, type Library, type Media, type Options } from '../src/sync'

export const checkInterval = 15 * 60000
const delays = [1, 5, 15, 60]
export function stopJob(job: Schedule) {
  job.enabled = false
  job.next = null
  delete job.queued
  delete job.checked
}
export function enqueue(job: Schedule, now: number, reason: PendingCheck['reason']) {
  if (!job.watch || !job.enabled || job.queued) return false
  job.queued = { since: now, at: now + 30000, attempt: 0, reason }
  return true
}
export function transient(error: unknown) {
  if (!(error instanceof Error)) return false
  const cause = (error.cause as { code?: string } | undefined)?.code
  return (
    error.name === 'TimeoutError' ||
    /^(ECONNRESET|ENETUNREACH|EAI_AGAIN|ENOTFOUND|ETIMEDOUT|ECONNREFUSED)$/.test(cause || '') ||
    /fetch failed|network (?:error|unavailable)|offline|timed? ?out|HTTP 5\d\d\b/i.test(error.message)
  )
}
// A retry stores a request to read current state, never a list of mutations.
export function retry(job: Schedule, now: number) {
  const attempt = job.queued?.attempt || 0
  if (attempt >= delays.length) {
    stopJob(job)
    return false
  }
  job.queued = {
    since: job.queued?.since ?? now,
    at: now + delays[attempt] * 60000,
    attempt: attempt + 1,
    reason: 'retry',
  }
  return true
}
export function watchScope(s: Options) {
  const scope = new Set(s.categories)
  if (s.offline || s.smart) {
    scope.add('favorites')
    scope.add('playlists')
  }
  return [...scope]
}
export function signature(s: Options, libs: { apple: Library; spotify: Library }) {
  const digest = createHash('sha256')
  const row = (m: Media) =>
    JSON.stringify([
      m.kind,
      m.id,
      code(m),
      m.name,
      m.artist,
      m.added,
      m.ms,
      m.count,
      m.favorite,
      m.explicit,
      m.partial,
      m.unavailable,
    ])
  const scope = watchScope(s)
  for (const service of ['apple', 'spotify'] as const) {
    const lib = libs[service]
    digest.update(service)
    for (const category of scope) {
      digest.update(category)
      if (category !== 'playlists') {
        if (category === 'songs' && service === 'apple')
          digest.update(JSON.stringify(lib.favorites.map((m) => m.id).sort()))
        const key = service === 'spotify' && category === 'favoriteAlbums' ? 'albums' : category
        for (const id of lib[key].map(row).sort()) digest.update(id)
      }
      if (category === 'playlists' || (category === 'songs' && service === 'spotify')) {
        const lists = lib.playlists.filter(
          (p) => category === 'playlists' || norm(p.name) === norm(libraryList),
        )
        for (const list of lists.sort((a, b) => a.id.localeCompare(b.id))) {
          digest.update(JSON.stringify([list.id, list.name, list.public, list.readOnly, list.description]))
          for (const item of list.tracks) digest.update(row(item))
        }
      }
    }
  }
  return digest.digest('hex')
}
