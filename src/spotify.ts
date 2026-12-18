import { chunks, pages, type Requester } from './http'
import { code, emptyLibrary, fingerprint, libraryList, norm, type Media, type Provider } from './sync'

export function spotifyMedia(t: any): Media {
  const album = t?.type === 'album'
  return {
    id: t?.id || t?.uri || '',
    name: t?.name || 'Unavailable track',
    artist: t?.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist',
    kind: album ? 'album' : 'song',
    code: album ? t?.external_ids?.upc : t?.external_ids?.isrc,
    ms: t?.duration_ms,
    count: t?.total_tracks,
    explicit: t?.explicit,
    url: t?.id
      ? 'https://open.spotify.com/' + (album ? 'album/' : 'track/') + encodeURIComponent(t.id)
      : undefined,
    unavailable: !t?.id || !!t.is_local || t.is_playable === false || !['album', 'track'].includes(t.type),
  }
}
export function spotifyProvider(api: Requester): Provider {
  let userId = ''
  const lists = (signal?: AbortSignal) => pages(api, '/v1/me/playlists?limit=50', 'items', signal)
  const tracks = async (id: string, signal?: AbortSignal) =>
    (await pages(api, '/v1/playlists/' + encodeURIComponent(id) + '/items?limit=50', 'items', signal)).map(
      (row) => spotifyMedia(row?.item || row?.track),
    )
  return {
    async read(categories, report, signal) {
      const lib = emptyLibrary()
      report('Reading Spotify')
      if (categories.includes('favorites'))
        lib.favorites = (await pages(api, '/v1/me/tracks?limit=50', 'items', signal)).map((row) =>
          spotifyMedia(row.track),
        )
      if (categories.includes('albums'))
        lib.albums = (await pages(api, '/v1/me/albums?limit=50', 'items', signal)).map((row) =>
          spotifyMedia(row.album),
        )
      if (categories.includes('songs') || categories.includes('playlists')) {
        userId = (await api('/v1/me', { signal })).id
        if (!userId) throw Error('Could not verify Spotify playlist ownership.')
        for (const p of await lists(signal)) {
          if (
            !p?.id ||
            !p.name ||
            (norm(p.name) === norm(libraryList)
              ? !categories.includes('songs')
              : !categories.includes('playlists'))
          )
            continue
          const readOnly = p.owner?.id !== userId
          if (!readOnly) report('Reading Spotify · ' + p.name)
          lib.playlists.push({
            id: p.id,
            name: p.name,
            public: p.public !== false,
            readOnly,
            tracks: readOnly ? [] : await tracks(p.id, signal),
            url: 'https://open.spotify.com/playlist/' + encodeURIComponent(p.id),
          })
        }
      }
      return lib
    },
    async search(m, signal) {
      const type = m.kind === 'song' ? 'track' : 'album'
      const search = async (q: string): Promise<Media[]> => {
        const page = await api('/v1/search?' + new URLSearchParams({ type, limit: '10', q }), { signal })
        return (page[type + 's']?.items || []).map(spotifyMedia).filter((x: Media) => !x.unavailable)
      }
      if (m.code) {
        const exact = await search((type === 'track' ? 'isrc:' : 'upc:') + m.code)
        if (exact.some((c) => code(c) === code(m))) return exact
      }
      return search((m.name + ' ' + m.artist).slice(0, 230))
    },
    async write(target, items, progress) {
      if (!target.listName) {
        for (const batch of chunks(items, 40)) {
          const uris = batch.map((m) => 'spotify:' + (m.kind === 'album' ? 'album:' : 'track:') + m.id)
          await api('/v1/me/library?' + new URLSearchParams({ uris: uris.join(',') }), { method: 'PUT' })
          progress(batch.length)
        }
        return
      }
      const names = (await lists()).filter((p) => p?.name && norm(p.name) === norm(target.listName!))
      let id = target.listId
      const changed = Error('Spotify playlist changed since preview. Scan again to avoid duplicates.')
      if (id) {
        if (
          names.length !== 1 ||
          names[0].id !== id ||
          !userId ||
          names[0].owner?.id !== userId ||
          fingerprint(await tracks(id)) !== target.fingerprint
        )
          throw changed
      } else {
        if (names.length) throw changed
        id = (
          await api('/v1/me/playlists', { method: 'POST', body: { name: target.listName, public: false } })
        ).id
        if (!id) throw Error('Spotify did not confirm the playlist ID. Scan again.')
        if (!items.length) progress(1)
      }
      for (const batch of chunks(items, 100)) {
        await api('/v1/playlists/' + encodeURIComponent(id) + '/items', {
          method: 'POST',
          body: { uris: batch.map((t) => 'spotify:track:' + t.id) },
        })
        progress(batch.length)
      }
    },
  }
}
