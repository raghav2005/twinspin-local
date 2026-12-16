export type Service = 'spotify' | 'apple'
export type Category = 'favorites' | 'playlists' | 'albums' | 'songs'
export type Direction = 'both' | Service // For a one-way sync this is the source.
export type Options = { direction: Direction; categories: Category[] }
export const defaultOptions: Options = {
  direction: 'both',
  categories: ['favorites', 'playlists', 'albums', 'songs'],
}
export const services: Record<Service, string> = { spotify: 'Spotify', apple: 'Apple Music' }
export const categories: Record<Category, string> = {
  favorites: 'Liked Songs & Favorites',
  playlists: 'Playlists',
  albums: 'Albums',
  songs: 'Library songs',
}
export const libraryList = 'Twinspin · Library Songs'
export type Media = {
  id: string
  name: string
  artist: string
  kind: 'song' | 'album'
  code?: string
  ms?: number
  explicit?: boolean
  url?: string
  unavailable?: boolean
  partial?: boolean
  count?: number
  favorite?: boolean
}
export type List = { id: string; name: string; tracks: Media[]; url?: string; readOnly?: boolean }
export type Library = {
  favorites: Media[]
  songs: Media[]
  albums: Media[]
  playlists: List[]
  warnings: string[]
  canSeparateFavorites?: boolean
}
export type Target = { category: Category; listName?: string; listId?: string; fingerprint?: string }
export type Change = {
  key: string
  to: Service
  target: Target
  source: Media
  candidates: Media[]
  reason: string
  status: 'ready' | 'review' | 'skipped'
  createOnly?: boolean
}
export type Selection = Map<string, number>
export type Report = (message: string) => void
export type Provider = {
  read: (categories: Category[], report: Report, signal: AbortSignal) => Promise<Library>
  search: (source: Media, signal: AbortSignal) => Promise<Media[]>
  write: (target: Target, items: Media[], progress: (n: number) => void) => Promise<void>
}
export type Pair = Record<Service, Provider>
export const emptyLibrary = (): Library => ({
  favorites: [],
  songs: [],
  albums: [],
  playlists: [],
  warnings: [],
})
export const norm = (value: string) =>
  value.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
export const code = (m: Media) =>
  (m.code || '')
    .replace(/[\s-]/g, '')
    .toUpperCase()
    .replace(/^0+(?=\d)/, '')
const metadata = (m: Media) => JSON.stringify([m.kind, norm(m.artist), norm(m.name)])
const identity = (m: Media) => m.kind + ':' + (code(m) || m.id || metadata(m))
export const fingerprint = (tracks: Media[]) => JSON.stringify(tracks.map((t) => t.id))
export const opposite = (s: Service): Service => (s === 'apple' ? 'spotify' : 'apple')
const versionsAgree = (a: Media, b: Media) =>
  (a.explicit === undefined || b.explicit === undefined || a.explicit === b.explicit) &&
  (!a.ms || !b.ms || Math.abs(a.ms - b.ms) <= 2500) &&
  (!a.count || !b.count || a.count === b.count)

function index(items: Media[]) {
  const ids = new Set(items.map((x) => x.id))
  const codes = new Set(items.map(code).filter(Boolean))
  const names = new Map<string, Media[]>()
  for (const m of items) {
    const k = metadata(m)
    if (!names.has(k)) names.set(k, [])
    names.get(k)!.push(m)
  }
  return (m: Media, sameService = false) =>
    Boolean(
      (sameService && m.id && ids.has(m.id)) ||
        (code(m) && codes.has(code(m))) ||
        names.get(metadata(m))?.some((t) => (!code(m) || !code(t)) && versionsAgree(m, t)),
    )
}

export function match(
  source: Media,
  possibilities: Media[],
): Pick<Change, 'candidates' | 'reason' | 'status'> {
  const valid = [
    ...new Map(
      possibilities.filter((c) => c.id && !c.unavailable && c.kind === source.kind).map((c) => [c.id, c]),
    ).values(),
  ]
  if (!valid.length) return { status: 'skipped', candidates: [], reason: 'No available catalog match' }
  const exact = valid.filter((c) => code(source) && code(c) === code(source) && versionsAgree(source, c))
  const strong = valid.filter(
    (c) =>
      metadata(c) === metadata(source) &&
      versionsAgree(source, c) &&
      (!code(source) || !code(c)) &&
      (source.kind === 'album' ? source.count && c.count : source.ms && c.ms),
  )
  const preferred = exact.length ? exact : strong
  const candidates = [...new Set([...preferred, ...valid])]
  if (source.partial)
    return { status: 'review', candidates, reason: 'Partial album • saves the entire release' }
  if (exact.length || strong.length === 1)
    return {
      status: 'ready',
      candidates,
      reason: exact.length
        ? source.kind === 'album'
          ? 'Matching UPC'
          : 'Matching ISRC'
        : source.kind === 'album'
          ? 'Title, artist and track count'
          : 'Title, artist and duration',
    }
  return { status: 'review', candidates, reason: 'Check the edition or artist' }
}

export async function scan(pair: Pair, options: Options, report: Report, signal: AbortSignal) {
  const wanted = new Set(options.categories)
  const [apple, spotify] = await Promise.all([
    pair.apple.read(options.categories, report, signal),
    pair.spotify.read(options.categories, report, signal),
  ])
  const libraries = { apple, spotify }
  const warnings = [...apple.warnings, ...spotify.warnings]
  const changes: Change[] = []
  const cache = new Map<string, Media[]>()
  let present = 0
  const directions: Service[] = options.direction === 'both' ? ['spotify', 'apple'] : [options.direction]
  for (const from of directions) {
    const to = opposite(from),
      src = libraries[from],
      dest = libraries[to]
    const compare = async (items: Media[], existing: Media[], target: Target) => {
      const contains = index(existing)
      const seen = new Set<string>()
      const planned = new Set<string>()
      for (const [i, source] of items.entries()) {
        signal.throwIfAborted()
        if (i % 10 === 0)
          report(
            'Checking ' +
              (target.listName || categories[target.category]) +
              ' · ' +
              (i + 1) +
              ' of ' +
              items.length,
          )
        if (seen.has(identity(source))) continue
        seen.add(identity(source))
        if (contains(source)) {
          present++
          continue
        }
        const base = { source, target, to, key: String(changes.length) }
        if (source.unavailable) {
          changes.push({ ...base, status: 'skipped', reason: 'Local or unavailable item', candidates: [] })
          continue
        }
        const cacheKey = to + ':' + source.kind + ':' + source.id
        if (!cache.has(cacheKey)) cache.set(cacheKey, await pair[to].search(source, signal))
        const decision = match(source, cache.get(cacheKey)!)
        const choice = decision.candidates[0]
        if (
          decision.status === 'ready' &&
          (contains(choice, true) ||
            planned.has(choice.id) ||
            (target.category === 'favorites' && choice.favorite))
        ) {
          present++
          continue
        }
        if (decision.status === 'ready') planned.add(choice.id)
        decision.candidates = decision.candidates.filter(
          (c) => !contains(c, true) && !(target.category === 'favorites' && c.favorite),
        )
        if (!decision.candidates.length && decision.status !== 'skipped') {
          present++
          continue
        }
        changes.push({ ...base, ...decision })
      }
    }
    if (wanted.has('favorites')) await compare(src.favorites, dest.favorites, { category: 'favorites' })
    if (wanted.has('albums')) await compare(src.albums, dest.albums, { category: 'albums' })
    if (wanted.has('songs')) {
      const reserved = spotify.playlists.filter((p) => norm(p.name) === norm(libraryList))
      if (reserved.length > 1 || reserved[0]?.readOnly) {
        warnings.push('Library songs skipped. The reserved Spotify playlist has a duplicate or is read-only.')
      } else if (from === 'apple' && apple.canSeparateFavorites !== false) {
        const favorite = index(apple.favorites)
        const list = reserved[0]
        await compare(
          apple.songs.filter((m) => !favorite(m, true)),
          list?.tracks || [],
          {
            category: 'songs',
            listName: libraryList,
            listId: list?.id,
            fingerprint: fingerprint(list?.tracks || []),
          },
        )
      } else if (from === 'spotify')
        await compare(reserved[0]?.tracks || [], apple.songs, { category: 'songs' })
    }
    if (wanted.has('playlists')) {
      for (const p of src.playlists) {
        if (p.readOnly || norm(p.name) === norm(libraryList)) continue
        const matches = dest.playlists.filter((d) => norm(d.name) === norm(p.name))
        if (
          !norm(p.name) ||
          matches.length > 1 ||
          matches[0]?.readOnly ||
          src.playlists.filter((s) => norm(s.name) === norm(p.name)).length > 1
        ) {
          warnings.push(
            'Skipped “' + p.name + '” because its name is ambiguous or the destination is read-only.',
          )
          continue
        }
        const list = matches[0]
        const target: Target = {
          category: 'playlists',
          listName: p.name,
          listId: list?.id,
          fingerprint: fingerprint(list?.tracks || []),
        }
        if (!list && !p.tracks.length) {
          const source: Media = { id: p.id, kind: 'song', name: p.name, artist: 'Empty playlist', url: p.url }
          changes.push({
            key: String(changes.length),
            to,
            target,
            source,
            status: 'ready',
            candidates: [source],
            createOnly: true,
            reason: 'Create empty playlist',
          })
        } else await compare(p.tracks, list?.tracks || [], target)
      }
    }
  }
  signal.throwIfAborted()
  return { changes, warnings: [...new Set(warnings)], present }
}
export type Plan = Awaited<ReturnType<typeof scan>>
export function autoSelection(plan: Plan): Selection {
  return new Map(plan.changes.filter((x) => x.status === 'ready').map((c) => [c.key, 0]))
}
export function batches(plan: Plan, selected: Selection) {
  const groups = new Map<string, { to: Service; target: Target; items: Map<string, Media> }>()
  for (const c of plan.changes) {
    const pick = selected.get(c.key)
    if (pick === undefined || c.status === 'skipped' || !c.candidates[pick]) continue
    const key = JSON.stringify([c.to, c.target.category, c.target.listName])
    if (!groups.has(key)) groups.set(key, { to: c.to, target: c.target, items: new Map() })
    const m = c.candidates[pick]
    if (!c.createOnly) groups.get(key)!.items.set(m.id, m)
  }
  return [...groups.values()].map((g) => ({ ...g, items: [...g.items.values()] }))
}
export async function apply(
  pair: Pair,
  plan: Plan,
  selected: Selection,
  report: Report,
  progress: (n: number) => void,
) {
  let count = 0
  for (const { to, target, items } of batches(plan, selected)) {
    report('Adding to ' + services[to] + ' · ' + (target.listName || categories[target.category]))
    await pair[to].write(target, items, (n) => {
      count += n
      progress(count)
    })
  }
  return count
}
