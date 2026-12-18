import {
  code,
  match,
  manualSpotify,
  norm,
  opposite,
  type Media,
  type Pair,
  type Plan,
  type Service,
  type Library,
} from './sync'
import type { Snapshot } from './archive'
export type Mix = { when: number; from: Service; ids: string[]; name: string; repeat: boolean; size: number }
export type Cleanup = {
  when: number
  demo: boolean
  category: 'favorites' | 'albums'
  mode: 'mirror' | 'managed' | 'undo'
}
export type Tickets = { id: string; choices: Media[]; manual: Media[] }
export async function compose(p: Pair, s: Snapshot, m: Mix, signal: AbortSignal): Promise<Plan> {
  if (
    !s.scope.includes('playlists') ||
    !['apple', 'spotify'].includes(m.from) ||
    !Array.isArray(m.ids) ||
    !m.ids.length ||
    m.ids.length > 100 ||
    typeof m.name !== 'string' ||
    !m.name.trim() ||
    m.name.length > 80 ||
    !Number.isInteger(m.size) ||
    m.size < 0 ||
    m.size > 10000
  )
    throw Error('Choose playlists, a name and a valid split size.')
  const to = opposite(m.from),
    dest = await p[to].read(['playlists'], () => {}, signal)
  const plan: Plan = { changes: [], warnings: [], present: 0 }
  const rows = m.ids.flatMap((id) => {
    const list = s[m.from].playlists.find((l) => l.id === id && !l.readOnly)
    if (!list) throw Error('Playlist unavailable in that snapshot.')
    return list.tracks
  })
  const seen = new Set<string>()
  let n = 0
  for (const source of rows) {
    signal.throwIfAborted()
    const key = code(source) || source.id
    if (!m.repeat && seen.has(key)) continue
    seen.add(key)
    const listName = m.name.trim() + (m.size ? ' · ' + (1 + Math.floor(n / m.size)) : '')
    if (dest.playlists.some((l) => norm(l.name) === norm(listName)))
      throw Error('Choose a new playlist name. Your existing playlists will stay untouched.')
    const result =
      to === 'spotify' && p.spotify.file && !source.unavailable
        ? manualSpotify()
        : match(source, source.unavailable ? [] : await p[to].search(source, signal))
    plan.changes.push({
      ...result,
      key: String(n++),
      to,
      source,
      target: { category: 'playlists', listName, repeat: m.repeat === true },
    })
  }
  return plan
}
export function cleanupCandidates(
  s: Snapshot,
  live: Record<Service, Library>,
  c: Cleanup,
  undo: string[] = [],
) {
  if (
    !['albums', 'favorites'].includes(c.category) ||
    !['mirror', 'managed', 'undo'].includes(c.mode) ||
    !s.scope.includes(c.category)
  )
    throw Error('Choose a compatible snapshot and collection.')
  const cat = c.category
  const a = live.apple[cat],
    b = live.spotify[cat]
  if (
    c.mode !== 'undo' &&
    (!a.length ||
      (cat === 'favorites' && (live.apple.canSeparateFavorites === false || live.apple.warnings.length)) ||
      a.some((m) => !code(m) || m.unavailable))
  )
    throw Error('Apple data is incomplete or empty. No removals are available.')
  const priorA = new Set(s.apple[cat].map(code)),
    priorB = new Set(s.spotify[cat].map(code))
  const left = new Set(a.map(code)),
    right = new Set(b.map(code))
  const previouslyShared = (m: Media) => priorA.has(code(m)) && priorB.has(code(m))
  const choices = b.filter(
    (m) =>
      !m.unavailable &&
      !!code(m) &&
      (c.mode === 'undo'
        ? undo.includes(m.id)
        : !left.has(code(m)) && (c.mode === 'mirror' || previouslyShared(m))),
  )
  const manual =
    c.mode === 'managed' ? a.filter((m) => !!code(m) && previouslyShared(m) && !right.has(code(m))) : []
  return { choices, manual }
}
