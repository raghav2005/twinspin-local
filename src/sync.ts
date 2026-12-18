import { mark, prefer, type Journal } from './reconcile'
import { included, offlineName } from './filters'
import { matchKey, type Memory, type Rules } from './rules'
export type Service = 'spotify' | 'apple'
export type Category = 'favorites' | 'playlists' | 'albums' | 'songs' | 'artists' | 'favoriteAlbums'
export type Direction = 'both' | Service // For a one-way sync this is the source.
export type Options = Rules & { direction: Direction; categories: Category[] }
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
  artists: 'Favorite & followed artists',
  favoriteAlbums: 'Apple favorite albums',
}
export const libraryList = 'Twinspin · Library Songs'
export type Media = {
  id: string
  name: string
  artist: string
  kind: 'song' | 'album' | 'artist'
  added?: string
  format?: string
  art?: string
  code?: string
  ms?: number
  explicit?: boolean
  url?: string
  unavailable?: boolean
  partial?: boolean
  count?: number
  favorite?: boolean
}
export type List = {
  cover?: string
  description?: string
  id: string
  name: string
  tracks: Media[]
  url?: string
  public?: boolean
  readOnly?: boolean
}
export type Library = {
  favorites: Media[]
  songs: Media[]
  artists: Media[]
  favoriteAlbums: Media[]
  albums: Media[]
  playlists: List[]
  warnings: string[]
  canSeparateFavorites?: boolean
}
export type Target = {
  cover?: string
  repeat?: boolean
  description?: string
  public?: boolean
  category: Category
  listName?: string
  listId?: string
  fingerprint?: string
}
export type Change = {
  key: string
  to: Service
  target: Target
  source: Media
  candidates: Media[]
  reason: string
  status: 'ready' | 'review' | 'skipped' | 'manual'
  createOnly?: boolean
}
export type Selection = Map<string, number>
export type Report = (message: string) => void
export type Provider = {
  file?: boolean
  free?: boolean
  notices?: string[]
  remove?: (items: Media[]) => Promise<void>
  read: (categories: Category[], report: Report, signal: AbortSignal) => Promise<Library>
  search: (source: Media, signal: AbortSignal) => Promise<Media[]>
  write: (target: Target, items: Media[], progress: (n: number) => void) => Promise<void>
}
export type Pair = Record<Service, Provider>
export const emptyLibrary = (): Library => ({
  favorites: [],
  songs: [],
  artists: [],
  favoriteAlbums: [],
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
// Look for edition labels in a subtitle, not in a song title like "Live Forever".
function edition(m: Media) {
  if (m.kind !== 'song') return ''
  const suffix = norm(m.name)
    .split(/\s+[-–—]\s+|[([]/)
    .slice(1)
    .join(' ')
  if (!suffix) return ''
  const tags =
    suffix.match(
      /\b(?:live|remix|acoustic|instrumental|karaoke|demo|remaster(?:ed)?|radio edit|sped up|slowed)\b/g,
    ) ?? []
  return [...new Set(tags.map((x) => (x === 'remastered' ? 'remaster' : x)))].sort().join('|')
}
export const versionsAgree = (a: Media, b: Media) =>
  a.kind === b.kind &&
  edition(a) === edition(b) &&
  (a.explicit === undefined || b.explicit === undefined || a.explicit === b.explicit) &&
  (!a.ms || !b.ms || Math.abs(a.ms - b.ms) <= 2500) &&
  (!a.count || !b.count || a.count === b.count)

export function index(items: Media[]) {
  const ids = new Set(items.map((x) => x.id))
  const codes = new Map<string, Media[]>()
  const names = new Map<string, Media[]>()
  for (const m of items) {
    const id = code(m)
    if (id) {
      if (!codes.has(id)) codes.set(id, [])
      codes.get(id)!.push(m)
    }
    const k = metadata(m)
    if (!names.has(k)) names.set(k, [])
    names.get(k)!.push(m)
  }
  return (m: Media, sameService = false) =>
    Boolean(
      (sameService && m.id && ids.has(m.id)) ||
      (code(m) && codes.get(code(m))?.some((t) => versionsAgree(m, t))) ||
      names.get(metadata(m))?.some((t) => (!code(m) || !code(t)) && versionsAgree(m, t)),
    )
}

const looseName = (text: string) =>
  norm(text)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[([](?:feat\.?|ft\.?|featuring)\s+.*$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

// Ranking is for review only. A fuzzy title or duration never grants write access.
function reviewScore(source: Media, candidate: Media) {
  let score = versionsAgree(source, candidate) ? 4 : 0
  if (looseName(source.artist) === looseName(candidate.artist)) score += 3
  if (looseName(source.name) === looseName(candidate.name)) score += 5
  if (source.ms && candidate.ms && Math.abs(source.ms - candidate.ms) <= 1000) score += 2
  if (code(source) && code(source) === code(candidate)) score += 16
  return score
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
  const ranked = valid
    .map((item) => ({ item, score: reviewScore(source, item) }))
    .sort((a, b) => b.score - a.score)
  const candidates = [...new Set([...preferred, ...ranked.map((r) => r.item)])]
  if (source.partial)
    return { status: 'review', candidates, reason: 'Partial album • saves the entire release' }
  const sameCode = valid.filter((c) => code(source) && code(c) === code(source))
  if (sameCode.length > 1)
    return { status: 'review', candidates, reason: 'Multiple releases share this identifier' }
  if (sameCode.length === 1 && !exact.length)
    return {
      status: 'review',
      candidates,
      reason: 'Identifier matches but edition, explicit rating or length differs',
    }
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

export function manualSpotify() {
  return { status: 'manual' as const, candidates: [], reason: 'Save manually in Spotify' }
}

export async function scan(
  pair: Pair,
  options: Options,
  report: Report,
  signal: AbortSignal,
  memory: Memory = {},
  journal?: Journal,
  capture?: (libs: Record<Service, Library>) => void,
) {
  const wanted = new Set(options.categories)
  const scope = [...wanted]
  if (options.smart || options.offline) {
    for (const c of ['favorites', 'playlists'] as const) if (!scope.includes(c)) scope.push(c)
  }
  const [apple, spotify] = await Promise.all([
    pair.apple.read(scope, report, signal),
    pair.spotify.read(scope, report, signal),
  ])
  const libraries = { apple, spotify }
  capture?.(libraries)
  const warnings = [...apple.warnings, ...spotify.warnings]
  const changes: Change[] = []
  const cache = new Map<string, Media[]>()
  let present = 0
  const directions: Service[] = ['spotify', 'apple']
  for (const from of directions) {
    const to = opposite(from),
      src = libraries[from],
      dest = libraries[to]
    const permits = (category: Category, override?: Direction | 'off') => {
      const d = override ?? options.directions?.[category] ?? options.direction
      return wanted.has(category) && (d === 'both' || d === from)
    }
    const compare = async (items: Media[], existing: Media[], target: Target, native = false) => {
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
        if (!included(source, options)) continue
        if (seen.has(identity(source))) continue
        seen.add(identity(source))
        const token = mark(to, target, source)
        if (contains(source, native)) {
          if (journal) journal.seen[token] = true
          present++
          continue
        }
        const removed = journal?.seen[token] === true
        if (removed && options.conflicts === 'respect') {
          warnings.push('Kept previous removal: ' + source.name)
          continue
        }
        const base = { source, target, to, key: String(changes.length) }
        if (source.unavailable) {
          changes.push({ ...base, status: 'skipped', reason: 'Local or unavailable item', candidates: [] })
          continue
        }
        if (to === 'spotify' && pair.spotify.file) {
          changes.push({ ...base, ...manualSpotify() })
          continue
        }
        const cacheKey = to + ':' + source.kind + ':' + source.id
        if (!native && !cache.has(cacheKey)) {
          const ref = JSON.stringify([cacheKey, source.code, source.artist, source.name, source.ms])
          const saved = journal?.cache[ref]
          const hits =
            options.incremental !== false && saved && saved.until > Date.now()
              ? saved.items
              : await pair[to].search(source, signal)
          if (journal && hits.length && !saved?.items?.includes(hits[0]))
            journal.cache[ref] = { items: hits, until: Date.now() + 86400000 }
          cache.set(cacheKey, prefer(source, hits, options))
        }
        const remembered = native ? undefined : memory[matchKey(to, source)]
        const decision = native
          ? { status: 'ready' as Change['status'], candidates: [source], reason: 'Already in this catalog' }
          : match(source, cache.get(cacheKey)!)
        if (remembered && !source.partial && (!options.clean || !remembered.explicit)) {
          if (contains(remembered, true)) {
            present++
            continue
          }
          decision.candidates = [remembered, ...decision.candidates.filter((c) => c.id !== remembered.id)]
          decision.status = 'ready'
          decision.reason = 'Your saved match'
        }
        const choice = decision.candidates[0]
        if (choice && options.strict && !native && (!code(source) || code(source) !== code(choice))) {
          decision.status = 'review'
          decision.reason = 'Strict mode · check recording ID'
        }
        if (choice && removed && options.conflicts === 'review') {
          decision.status = 'review'
          decision.reason = 'Previously present · restore or leave removed?'
        }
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
    if (permits('favorites')) await compare(src.favorites, dest.favorites, { category: 'favorites' })
    if (permits('artists')) await compare(src.artists, dest.artists, { category: 'artists' })
    if (from === 'apple' && permits('favoriteAlbums'))
      await compare(apple.favoriteAlbums, spotify.albums, { category: 'favoriteAlbums' })
    for (const name of new Set(
      [
        options.smart ? 'Twinspin · ' + options.smart : '',
        options.offline && !(to === 'spotify' && pair.spotify.free) ? offlineName : '',
      ].filter(Boolean),
    )) {
      const matches = dest.playlists.filter((p) => norm(p.name) === norm(name))
      const list = matches[0]
      if (matches.length > 1 || list?.readOnly || list?.public) {
        warnings.push('Smart playlist needs a unique private name: ' + name)
        continue
      }
      const target: Target = {
        category: 'playlists',
        listName: name,
        listId: list?.id,
        fingerprint: fingerprint(list?.tracks || []),
      }
      const existing = list?.tracks || []
      await compare(dest.favorites, existing, target, true)
      await compare(src.favorites, [...existing, ...dest.favorites], target)
    }
    if (permits('albums'))
      await compare(
        src.albums.filter((m) => !(from === 'apple' && permits('favoriteAlbums') && m.favorite)),
        dest.albums,
        { category: 'albums' },
      )
    if (permits('songs')) {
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
            public: list?.public,
            listId: list?.id,
            fingerprint: fingerprint(list?.tracks || []),
          },
        )
      } else if (from === 'spotify')
        await compare(reserved[0]?.tracks || [], apple.songs, { category: 'songs' })
    }
    if (wanted.has('playlists')) {
      for (const p of src.playlists) {
        if (p.readOnly || norm(p.name).startsWith('twinspin · ')) continue
        const route = options.routes?.find((r) => r[from] === p.id)
        if (!permits('playlists', route?.direction) || (!route && options.onlyLinked)) continue
        const link = (s: Service, id: string) => JSON.stringify([s, id])
        const pairedId = route?.[to] ?? (!route ? journal?.pairs?.[link(from, p.id)] : undefined)
        const matches = dest.playlists.filter((d) =>
          pairedId ? d.id === pairedId : norm(d.name) === norm(p.name),
        )
        if (
          (pairedId && !matches.length) ||
          (!route &&
            matches.some(
              (d) => journal?.pairs?.[link(to, d.id)] && journal.pairs[link(to, d.id)] !== p.id,
            )) ||
          matches.some((d) => options.routes?.some((r) => r !== route && r[to] === d.id))
        ) {
          warnings.push('Check the saved pairing for ' + p.name)
          continue
        }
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
        if (list && journal && !route) {
          const links = (journal.pairs ??= {})
          links[link(from, p.id)] = list.id
          links[link(to, list.id)] = p.id
        }
        const target: Target = {
          category: 'playlists',
          listName: list?.name ?? p.name,
          description: options.metadata ? p.description : undefined,
          cover: options.covers && to === 'spotify' && !list ? p.cover : undefined,
          public: list?.public,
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
            ...(to === 'spotify' && pair.spotify.file
              ? { ...manualSpotify(), reason: 'Create playlist in Spotify' }
              : {}),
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
    if (pick === undefined || c.status === 'skipped' || c.status === 'manual' || !c.candidates[pick]) continue
    const key = JSON.stringify([c.to, c.target.category, c.target.listName])
    if (!groups.has(key)) groups.set(key, { to: c.to, target: c.target, items: new Map() })
    const m = c.candidates[pick]
    if (!c.createOnly) groups.get(key)!.items.set(c.target.repeat ? c.key : m.id, m)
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
