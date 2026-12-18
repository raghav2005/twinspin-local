import { musicDocument } from './imports'
import { quoteCsv } from './archive'
import { emptyLibrary, norm, type Library, type Media, type Provider, type Change } from './sync'

export type SpotifyImport = {
  library: Library
  importedAt: number
  skipped: number
  hasLibrary: boolean
  hasPlaylists: boolean
}
export function importSummary({ library, importedAt, skipped, hasLibrary, hasPlaylists }: SpotifyImport) {
  return {
    importedAt,
    skipped,
    hasLibrary,
    hasPlaylists,
    likes: library.favorites.length,
    albums: library.albums.length,
    artists: library.artists.length,
    playlists: library.playlists.length,
    tracks: library.playlists.reduce((n, p) => n + p.tracks.length, 0),
  }
}
type Fields = Record<string, unknown>
function object(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : {}
}
function field(v: unknown, max = 500) {
  return typeof v === 'string' && v.length <= max ? v.trim().replace(/[\uD800-\uDFFF]/gu, '\ufffd') : ''
}
function spotifyId(uri: unknown, kind: string) {
  const [scheme, type, id, ...rest] = field(uri).split(':')
  return scheme === 'spotify' && type === kind && /^[A-Za-z0-9]{22}$/.test(id || '') && !rest.length ? id : ''
}

// Only retain music metadata. Do not trust links, recording codes or catalog matches from an export.
export function parseSpotifyFiles(files: unknown, now = Date.now()): SpotifyImport {
  if (!Array.isArray(files) || !files.length || files.length > 100)
    throw Error('Choose up to 100 music files.')
  const library = emptyLibrary()
  let skipped = 0,
    hasLibrary = false,
    hasPlaylists = false,
    total = 0
  const count = () => {
    if (++total > 100000) throw Error('Choose fewer files. The limit is 100,000 entries.')
  }
  function media(value: unknown, kind: Media['kind'], date?: unknown): Media | undefined {
    count()
    const row = object(value)
    const name = field(
      kind === 'song'
        ? (row.trackName ?? row.track)
        : kind === 'album'
          ? (row.album ?? row.albumName)
          : (row.name ?? row.artist),
    )
    const artist = kind === 'artist' ? name : field(row.artistName ?? row.artist)
    const uri = field(row.trackUri ?? row.uri)
    if (!name || !artist || uri.startsWith('spotify:local:')) {
      skipped++
      return
    }
    const type = kind === 'song' ? 'track' : kind
    const id = spotifyId(uri, type)
    const added = field(date ?? row.addedDate, 40)
    return {
      name,
      artist,
      kind,
      id: id || 'file:' + JSON.stringify([kind, norm(artist), norm(name)]),
      url: id ? 'https://open.spotify.com/' + type + '/' + id : undefined,
      added: added && Number.isFinite(Date.parse(added)) ? added : undefined,
    }
  }
  function collect(rows: unknown, kind: Media['kind']) {
    if (rows !== undefined && !Array.isArray(rows)) throw Error('Invalid collection in YourLibrary.json.')
    const unique = new Map<string, Media>()
    for (const row of rows || []) {
      const item = media(row, kind)
      if (item) unique.set(item.id, item)
    }
    return [...unique.values()]
  }
  const playlistIds = new Set<string>()
  for (const value of files) {
    const file = musicDocument(value)
    const isLibrary = Array.isArray(file.tracks) || Array.isArray(file.albums) || Array.isArray(file.artists)
    if (isLibrary) {
      if (hasLibrary)
        throw Error(
          'Use one YourLibrary.json or other saved library per import. Choose playlist parts from the same export.',
        )
      hasLibrary = true
      library.favorites = collect(file.tracks, 'song')
      library.albums = collect(file.albums, 'album')
      library.artists = collect(file.artists, 'artist')
    }
    if (Array.isArray(file.playlists)) {
      for (const raw of file.playlists) {
        const p = object(raw)
        // YourLibrary can also contain playlist references without their contents.
        if (!Array.isArray(p.items) && isLibrary) continue
        if (!Array.isArray(p.items))
          throw Error('Use the Playlist JSON files with track lists from Spotify Account Data.')
        hasPlaylists = true
        count()
        const name = field(p.name, 200)
        if (!name) {
          skipped++
          continue
        }
        const tracks: Media[] = []
        for (const row of p.items) {
          const item = object(row)
          const track = media(item.track, 'song', item.addedDate)
          if (track) tracks.push(track)
        }
        // An unsupported podcast-only playlist must never become a request to create an empty list.
        if (p.items.length && !tracks.length) continue
        const key = spotifyId(p.uri, 'playlist') || JSON.stringify([norm(name), tracks.map((t) => t.id)])
        if (playlistIds.has(key)) continue
        playlistIds.add(key)
        library.playlists.push({
          id: spotifyId(p.uri, 'playlist') || 'playlist:' + library.playlists.length + ':' + norm(name),
          name,
          tracks,
          description: field(p.description, 1000) || undefined,
        })
      }
    } else if (!isLibrary)
      throw Error(
        'Choose YourLibrary.json and/or Playlist JSON files. Use listening history in Library → Your year in music.',
      )
  }
  if (
    !library.favorites.length &&
    !library.albums.length &&
    !library.artists.length &&
    !library.playlists.length
  )
    throw Error('No supported music in these files. Choose YourLibrary.json or a playlist containing songs.')
  library.warnings.push(
    'Spotify is a saved copy. Check Spotify before saving items and import new files to refresh it.',
  )
  if (!hasLibrary)
    library.warnings.push('No saved library supplied. Spotify likes, albums and artists are unknown.')
  if (!hasPlaylists)
    library.warnings.push('No playlist contents supplied. Include playlist files to compare playlists.')
  if (skipped)
    library.warnings.push(skipped + ' unsupported entries skipped, including any podcasts and local tracks.')
  return { library, importedAt: now, skipped, hasLibrary, hasPlaylists }
}

export function fileProvider(data: SpotifyImport): Provider {
  return {
    file: true,
    free: true,
    async read(scope, report, signal) {
      signal.throwIfAborted()
      report('Reading imported Spotify data')
      const lib = emptyLibrary()
      lib.warnings = data.library.warnings
      for (const key of scope) {
        if (key === 'playlists' || key === 'songs') lib.playlists = data.library.playlists
        else if (key === 'favoriteAlbums') lib.albums = data.library.albums
        else lib[key] = data.library[key]
      }
      return structuredClone(lib)
    },
    async search() {
      throw Error('Search Spotify directly when using an export.')
    },
    async write() {
      throw Error('Imported Spotify data is read-only.')
    },
  }
}
export function spotifySearch(m: Media) {
  return (
    'https://open.spotify.com/search/' +
    encodeURIComponent(m.kind === 'artist' ? m.name : m.name + ' ' + m.artist)
  )
}
export function spotifyLink(c: Change) {
  if (c.createOnly) return 'https://open.spotify.com/collection/playlists'
  return c.source.url?.startsWith('https://open.spotify.com/track/') ? c.source.url : spotifySearch(c.source)
}
export function spotifyTask(c: Change) {
  if (c.createOnly) return 'Create playlist'
  if (c.target.listName) return 'Add to playlist'
  return c.source.kind === 'artist' ? 'Follow artist' : c.source.kind === 'album' ? 'Save album' : 'Like song'
}

export function checklist(changes: Change[]) {
  return [
    'action,playlist,title,artist,spotify_url',
    ...changes
      .filter((c) => c.status === 'manual')
      .map((c) =>
        [
          spotifyTask(c),
          c.target.listName,
          c.createOnly ? '' : c.source.name,
          c.createOnly ? '' : c.source.artist,
          spotifyLink(c),
        ]
          .map(quoteCsv)
          .join(','),
      ),
  ].join('\r\n')
}
