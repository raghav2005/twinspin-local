import { type Row } from '../src/archive'
import {
  categories,
  emptyLibrary,
  norm,
  match,
  manualSpotify,
  index,
  fingerprint,
  type Pair,
  type Plan,
  type Media,
  type Target,
  type Library,
} from '../src/sync'
export async function restore(pair: Pair, rows: Row[], signal: AbortSignal): Promise<Plan> {
  if (!Array.isArray(rows) || !rows.length || rows.length > 50000)
    throw Error('Choose a non-empty Twinspin export of at most 50,000 rows.')
  const plan: Plan = { changes: [], warnings: [], present: 0 }
  const targetLib: Partial<Record<'apple' | 'spotify', Library>> = {}
  for (const service of ['apple', 'spotify'] as const) {
    const scope = [...new Set(rows.filter((r) => r.service === service).map((r) => r.category))]
    if (scope.some((c) => !Object.hasOwn(categories, c))) throw Error('Unknown backup category.')
    if (scope.length) targetLib[service] = await pair[service].read(scope, () => {}, signal)
  }
  const seen = new Set<string>()
  const indexes = new Map<Media[], ReturnType<typeof index>>()
  for (const { service: to, category, playlist, item: m } of rows) {
    const lib = targetLib[to]
    if (
      !lib ||
      !['apple', 'spotify'].includes(to) ||
      !m ||
      typeof m.name !== 'string' ||
      !m.name.trim() ||
      typeof m.artist !== 'string' ||
      m.name.length > 500 ||
      m.artist.length > 500 ||
      m.kind !==
        (category === 'artists'
          ? 'artist'
          : ['albums', 'favoriteAlbums'].includes(category)
            ? 'album'
            : 'song') ||
      (category === 'playlists' &&
        (typeof playlist !== 'string' || !playlist.trim() || playlist.length > 200))
    )
      throw Error('Invalid backup row.')
    const source: Media = {
      id: '',
      kind: m.kind,
      name: m.name,
      artist: m.artist,
      code: typeof m.code === 'string' ? m.code.slice(0, 64) : undefined,
      ms: Number(m.ms) || undefined,
      count: Number(m.count) || undefined,
    }
    const target: Target = { category }
    let existing: Media[]
    if (category === 'playlists') {
      const matches = lib.playlists.filter((p) => norm(p.name) === norm(playlist!))
      if (matches.length > 1 || matches[0]?.readOnly) {
        plan.warnings.push('Check playlist ' + playlist)
        continue
      }
      existing = matches[0]?.tracks || []
      Object.assign(target, {
        listId: matches[0]?.id,
        listName: playlist,
        fingerprint: fingerprint(existing),
      })
    } else existing = lib[category]
    const manual = to === 'spotify' && pair.spotify.file
    if (manual) {
      if (!indexes.has(existing)) indexes.set(existing, index(existing))
      if (indexes.get(existing)!(source)) {
        plan.present++
        continue
      }
    }
    const result = manual ? manualSpotify() : match(source, await pair[to].search(source, signal))
    const rowKey = JSON.stringify([to, category, playlist, result.candidates[0]?.id || source])
    if (
      seen.has(rowKey) ||
      (result.candidates[0] && existing.some((x) => x.id === result.candidates[0].id))
    ) {
      plan.present++
      continue
    }
    seen.add(rowKey)
    plan.changes.push({
      ...result,
      source,
      target,
      to,
      key: String(plan.changes.length),
      reason: 'Restore · ' + result.reason,
    })
  }
  return plan
}
