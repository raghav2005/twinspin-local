import {
  batches,
  code,
  versionsAgree,
  norm,
  type Media,
  type Options,
  type Pair,
  type Plan,
  type Selection,
  type Service,
  type Target,
} from './sync'
export type Journal = {
  pairs?: Record<string, string>
  seen: Record<string, boolean>
  cache: Record<string, { until: number; items: Media[] }>
}
export const journal = (): Journal => ({ seen: {}, cache: {} })
export const mark = (to: Service, target: Target, source: Media) =>
  JSON.stringify([to, target.category, target.listName && norm(target.listName), source.kind, source.id])
export const editions = ['original', 'remaster', 'deluxe', 'studio', 'live', 'clean', 'explicit'] as const
export function prefer(source: Media, results: Media[], o: Options) {
  const rank = (m: Media) => {
    if (o.version === 'clean') return m.explicit === false
    if (o.version === 'explicit') return m.explicit === true
    if (o.version === 'original' || o.version === 'studio') return !/live|deluxe|remaster|remix/i.test(m.name)
    return !!o.version && norm(m.name).includes(o.version)
  }
  return results.filter((m) => !o.clean || !m.explicit).sort((a, b) => Number(rank(b)) - Number(rank(a)))
}
export async function verifyWrites(pair: Pair, plan: Plan, selected: Selection, signal: AbortSignal) {
  let confirmed = 0
  const groups = batches(plan, selected)
  for (const service of ['apple', 'spotify'] as const) {
    const writes = groups.filter((g) => g.to === service)
    if (!writes.length) continue
    const lib = await pair[service].read([...new Set(writes.map((g) => g.target.category))], () => {}, signal)
    for (const { target: t, items } of writes) {
      const list = t.listName
        ? lib.playlists.find((p) => (t.listId ? p.id === t.listId : norm(p.name) === norm(t.listName!)))
        : undefined
      const rows = t.listName
        ? list?.tracks || []
        : t.category === 'playlists'
          ? []
          : lib[t.category === 'favoriteAlbums' ? 'albums' : t.category]
      if (!items.length && list) confirmed++
      if (t.repeat && list) {
        confirmed += items.filter((m, i) => list.tracks[i]?.id === m.id).length
        continue
      }
      const ids = new Set(rows.map((m) => m.id))
      const codes = new Map<string, Media[]>()
      for (const row of rows) {
        const key = code(row)
        if (!key) continue
        if (!codes.has(key)) codes.set(key, [])
        codes.get(key)!.push(row)
      }
      confirmed += items.filter(
        (m) => ids.has(m.id) || codes.get(code(m))?.some((x) => versionsAgree(x, m)),
      ).length
    }
  }
  return confirmed
}
