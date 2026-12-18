import { parseCsv } from './archive'
import { norm, type Service } from './sync'
export type Play = {
  service: Service
  time: number
  artist: string
  title: string
  album: string
  ms: number
}
export function plays(raw: string, service: Service): Play[] {
  const rows = raw.trimStart().startsWith('[') ? JSON.parse(raw) : parseCsv(raw)
  const valid: Play[] = []
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue
    const stamp =
      r.ts ?? r.endTime ?? r['Event Start Timestamp'] ?? r['Play Date UTC'] ?? r['Date Played'] ?? r.timestamp
    const time = /^\d{10,13}$/.test(String(stamp))
      ? Number(stamp) * (String(stamp).length === 10 ? 1000 : 1)
      : Date.parse(String(stamp).replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d)$/, '$1T$2:00Z'))
    const artist = String(
      r.master_metadata_album_artist_name ?? r.artistName ?? r['Artist Name'] ?? r.artist ?? '',
    ).trim()
    const title = String(
      r.master_metadata_track_name ??
        r.trackName ??
        r['Song Name'] ??
        r['Track Name'] ??
        r['Track Description'] ??
        r.title ??
        '',
    ).trim()
    const album = String(r.master_metadata_album_album_name ?? r['Album Name'] ?? r.album ?? '').trim()
    const ms = Number(
      r.ms_played ??
        r.msPlayed ??
        r['Play Duration Milliseconds'] ??
        r['Play Duration In Milliseconds'] ??
        r.ms,
    )
    if (Number.isFinite(time) && title && ms > 0 && Number.isFinite(ms))
      valid.push({ time, artist, title, album, ms, service })
  }
  if (!valid.length)
    throw Error('No timed song plays found. Use an unzipped streaming history file with playback durations.')
  return valid
}
export function recap(events: Play[], year: number) {
  const unique = new Map<string, Play>()
  for (const p of events)
    if (new Date(p.time).getUTCFullYear() === year)
      unique.set(JSON.stringify([p.service, p.time, norm(p.artist), norm(p.title), p.ms]), p)
  const tracks = new Map<string, number>(),
    artists = new Map<string, number>(),
    albums = new Map<string, number>(),
    months = Array<number>(12).fill(0),
    names = new Map<string, string>()
  const total = { apple: 0, spotify: 0 }
  function add(map: Map<string, number>, name: string, ms: number) {
    const id = norm(name)
    names.set(id, name)
    map.set(id, (map.get(id) || 0) + ms)
  }
  for (const p of unique.values()) {
    total[p.service] += p.ms
    months[new Date(p.time).getUTCMonth()] += p.ms
    add(tracks, [p.title, p.artist].filter(Boolean).join(' · '), p.ms)
    if (p.artist) add(artists, p.artist, p.ms)
    if (p.album) add(albums, [p.album, p.artist].filter(Boolean).join(' · '), p.ms)
  }
  function top(map: Map<string, number>) {
    return [...map]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id, ms]) => ({ name: names.get(id)!, ms }))
  }
  return {
    year,
    events: unique.size,
    total,
    months,
    artists: top(artists),
    tracks: top(tracks),
    albums: top(albums),
  }
}
