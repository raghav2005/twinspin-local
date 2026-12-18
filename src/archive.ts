import { code, norm, type Library, type Media, type Service, type Category } from './sync'
export type Snapshot = { when: number; demo: boolean; scope: Category[]; apple: Library; spotify: Library }
export type Row = { service: Service; category: Category; playlist?: string; item: Media }
export function flatten(s: Snapshot) {
  const rows: Row[] = []
  for (const service of ['apple', 'spotify'] as const) {
    const lib = s[service]
    for (const category of s.scope) {
      if (category === 'playlists') {
        for (const list of lib.playlists.filter((p) => !p.readOnly))
          for (const item of list.tracks) rows.push({ service, category, playlist: list.name, item })
      } else for (const item of lib[category]) rows.push({ service, category, item })
    }
  }
  return rows
}
export const key = (m: Media) => JSON.stringify([m.kind, code(m) || [norm(m.artist), norm(m.name)]])
export function difference(a: Media[], b: Media[]) {
  // Account Data lacks ISRCs/UPCs. Use names only where the other collection lacks an identifier.
  const title = (m: Media) => JSON.stringify([m.kind, norm(m.artist), norm(m.name)])
  const byTitle = new Map<string, Set<string>>()
  for (const item of [...a, ...b]) {
    const t = title(item)
    if (!byTitle.has(t)) byTitle.set(t, new Set())
    byTitle.get(t)!.add(code(item))
  }
  const index = (items: Media[]) =>
    new Map(
      items.map((x) => {
        const codes = byTitle.get(title(x))!
        return [codes.has('') && codes.size === 2 ? title(x) : key(x), x]
      }),
    )
  const left = index(a),
    right = index(b)
  const all = new Set([...left.keys(), ...right.keys()])
  return [...all].map((k) => ({ apple: left.get(k), spotify: right.get(k) }))
}
export function duplicates(items: Media[]) {
  const seen = new Set<string>()
  return items.filter((m) => {
    const k = key(m)
    if (seen.has(k)) return true
    seen.add(k)
    return false
  })
}
const headers = ['service', 'category', 'playlist', 'name', 'artist', 'kind', 'code', 'ms', 'count']
export const quoteCsv = (v: unknown) =>
  '"' +
  String(v ?? '')
    .replace(/^([\s]*[=+@-])/, "'$1")
    .replaceAll('"', '""') +
  '"'
export function csv(rows: Row[]) {
  return [
    headers.join(','),
    ...rows.map(({ service, category, playlist, item: m }) =>
      [service, category, playlist, m.name, m.artist, m.kind, m.code, m.ms, m.count].map(quoteCsv).join(','),
    ),
  ].join('\r\n')
}
export function parseCsv(data: string, maxRows = 100000) {
  const rows: string[][] = []
  let row: string[] = [],
    value = '',
    quoted = false
  data = data.replace(/^\uFEFF/, '')
  for (let i = 0; i < data.length; i++) {
    if (row.length > 256 || rows.length > maxRows + 1) throw Error('CSV exceeds the row or column limit.')
    const c = data[i]
    if (c === '"') {
      if (quoted && data[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && c === ',') {
      row.push(value)
      value = ''
    } else if (!quoted && (c === '\n' || c === '\r')) {
      if (row.length || value) rows.push([...row, value])
      row = []
      value = ''
    } else value += c
  }
  if (quoted) throw Error('Unclosed CSV quote.')
  if (value || row.length) rows.push([...row, value])
  const titles = rows.shift() || []
  if (rows.length > maxRows || titles.length > 256) throw Error('CSV exceeds the row or column limit.')
  return rows.map((values) => Object.fromEntries(titles.map((t, i) => [t.trim(), values[i] ?? ''])))
}
export function importRows(data: string): Row[] {
  if (data.trimStart().startsWith('[')) return JSON.parse(data)
  return parseCsv(data).map((r) => ({
    service: r.service as Service,
    category: r.category as Category,
    playlist: r.playlist,
    item: {
      id: '',
      name: r.name,
      artist: r.artist,
      kind: r.kind as Media['kind'],
      code: r.code,
      ms: Number(r.ms) || undefined,
      count: Number(r.count) || undefined,
    },
  }))
}
export function download(name: string, text: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
