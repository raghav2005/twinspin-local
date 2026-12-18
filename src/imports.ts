import { parseCsv } from './archive'

type Data = Record<string, unknown>
function record(value: unknown): Data {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {}
}

// Map Data Porter's nested music collections into the Account Data shape.
// Drop profile, recently played, podcast and search sections before submitting the preview.
export function musicDocument(value: unknown): Data {
  const doc = record(value)
  const nested = Object.hasOwn(doc, 'library')
  const lib = nested ? record(doc.library) : doc
  if (nested && ![lib.tracks, lib.albums, lib.artists].some(Array.isArray))
    throw Error('Invalid Data Porter library. Select a music export.')
  if (nested && [doc.tracks, doc.albums, doc.artists].some((x) => x !== undefined))
    throw Error('Choose one library format at a time.')
  const tracks =
    nested && Array.isArray(lib.tracks)
      ? lib.tracks.map((t) => {
          const row = record(t)
          return { track: row.name ?? row.track, artist: row.artist, uri: row.uri }
        })
      : lib.tracks
  return { tracks, albums: lib.albums, artists: lib.artists, playlists: doc.playlists }
}

// The same CSV layout represents both playlists and likes. Reserve only the
// documented filename variants, and show their interpretation before saving.
export function decodeExports(files: { name: string; text: string }[]) {
  if (!files.length || files.length > 100) throw Error('Choose up to 100 files.')
  const docs: Data[] = []
  const descriptions: string[] = []
  const lists: Data[] = []
  const collections: Data = {}
  let total = 0
  for (const { name, text } of files) {
    if (!/\.csv$/i.test(name)) {
      let raw
      try {
        raw = JSON.parse(text.replace(/^\uFEFF/, ''))
      } catch {
        throw Error('Cannot read ' + name + '. Unzip your download and select JSON or CSV files.')
      }
      docs.push(musicDocument(raw))
      descriptions.push(name + (record(raw).library ? ' · Data Porter' : ' · Spotify JSON'))
      continue
    }
    const rows = parseCsv(text, 100000 - total)
    total += rows.length
    const header = rows[0]
    if (!header) throw Error('Empty CSV. Choose a file containing music.')
    if (Object.hasOwn(header, 'Track Name') && Object.hasOwn(header, 'Artist Name(s)')) {
      const items = rows.map((r) => ({
        track: r['Track Name'],
        artist: r['Artist Name(s)'],
        uri: r['Track URI'],
        addedDate: r['Added At'],
      }))
      const title = name.slice(0, -4).trim()
      if (/^liked[ _-]songs$/i.test(title)) {
        if (collections.tracks) throw Error('Use just one Liked Songs CSV.')
        collections.tracks = items
        descriptions.push(name + ' → Liked Songs')
      } else {
        if (!title || title.length > 200) throw Error('Use a shorter playlist filename.')
        lists.push({ name: title, items: items.map((track) => ({ track, addedDate: track.addedDate })) })
        descriptions.push(name + ' → Playlist · ' + title)
      }
    } else if (
      Object.hasOwn(header, 'Album Name') &&
      Object.hasOwn(header, 'Album Artist Name(s)') &&
      !Object.hasOwn(header, 'Track Name')
    ) {
      if (collections.albums) throw Error('Use just one saved albums CSV.')
      collections.albums = rows.map((r) => ({
        album: r['Album Name'],
        artist: r['Album Artist Name(s)'],
        uri: r['Album URI'],
        addedDate: r['Added At'],
      }))
      descriptions.push(name + ' → Saved albums')
    } else throw Error('Unsupported CSV headers. Choose an Exportify track or album CSV.')
  }
  if (Object.keys(collections).length) docs.push(collections)
  if (lists.length) docs.push({ playlists: lists })
  return { docs, descriptions }
}
