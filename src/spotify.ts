import { jpegCover } from './cover'
import { format } from './filters'
import { chunks, pages, type Requester } from './http'
import { code, emptyLibrary, fingerprint, libraryList, norm, type Media, type Provider } from './sync'

export function spotifyMedia(t: any): Media {
  const album = t?.type === 'album'
  return {
    id: t?.id || t?.uri || '',
    name: t?.name || 'Unavailable track',
    artist:
      t?.type === 'artist' ? t.name : t?.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist',
    format: format(t?.name || '', t?.album_type, t?.total_tracks),
    art: (t?.images || t?.album?.images)?.at(-1)?.url,
    kind: t?.type === 'artist' ? 'artist' : album ? 'album' : 'song',
    code: album ? t?.external_ids?.upc : t?.external_ids?.isrc,
    ms: t?.duration_ms,
    count: t?.total_tracks,
    explicit: t?.explicit,
    url: t?.id
      ? 'https://open.spotify.com/' +
        (t.type === 'artist' ? 'artist/' : album ? 'album/' : 'track/') +
        encodeURIComponent(t.id)
      : undefined,
    unavailable:
      !t?.id || !!t.is_local || t.is_playable === false || !['album', 'track', 'artist'].includes(t.type),
  }
}
export function spotifyProvider(api: Requester): Provider {
  const notices: string[] = []
  let userId = ''
  const lists = (signal?: AbortSignal) => pages(api, '/v1/me/playlists?limit=50', 'items', signal)
  const tracks = async (id: string, signal?: AbortSignal) =>
    (await pages(api, '/v1/playlists/' + encodeURIComponent(id) + '/items?limit=50', 'items', signal)).map(
      (row) => ({ ...spotifyMedia(row?.item || row?.track), added: row?.added_at }),
    )
  return {
    notices,
    async read(categories, report, signal) {
      const lib = emptyLibrary()
      report('Reading Spotify')
      if (categories.includes('favorites'))
        lib.favorites = (await pages(api, '/v1/me/tracks?limit=50', 'items', signal)).map((row) => ({
          ...spotifyMedia(row.track),
          added: row.added_at,
        }))
      if (categories.includes('artists'))
        lib.artists = (
          await pages(
            async (p, i) => (await api(p, i)).artists,
            '/v1/me/following?type=artist&limit=50',
            'items',
            signal,
          )
        ).map(spotifyMedia)
      if (categories.includes('albums') || categories.includes('favoriteAlbums'))
        lib.albums = (await pages(api, '/v1/me/albums?limit=50', 'items', signal)).map((row) => ({
          ...spotifyMedia(row.album),
          added: row.added_at,
        }))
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
            description: p.description,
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
      const type = m.kind === 'artist' ? 'artist' : m.kind === 'song' ? 'track' : 'album'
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
    async remove(items) {
      if (
        !items.length ||
        items.length > 40 ||
        items.some((m) => !['album', 'song'].includes(m.kind) || !/^[a-zA-Z0-9]+$/.test(m.id))
      )
        throw Error('Check removal selection.')
      const uris = items
        .map((m) => 'spotify:' + (m.kind === 'album' ? 'album' : 'track') + ':' + m.id)
        .join(',')
      await api('/v1/me/library?' + new URLSearchParams({ uris }), { method: 'DELETE' })
    },
    async write(target, items, progress) {
      if (!target.listName) {
        for (const batch of chunks(items, 40)) {
          const uris = batch.map(
            (m) =>
              'spotify:' +
              (m.kind === 'artist' ? 'artist:' : m.kind === 'album' ? 'album:' : 'track:') +
              m.id,
          )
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
          await api('/v1/me/playlists', {
            method: 'POST',
            body: { name: target.listName, description: target.description?.slice(0, 300), public: false },
          })
        ).id
        if (!id) throw Error('Spotify did not confirm the playlist ID. Scan again.')
        if (target.cover) {
          try {
            const jpeg = await jpegCover(target.cover)
            await api('/v1/playlists/' + encodeURIComponent(id) + '/images', { method: 'PUT', jpeg })
          } catch {
            notices.push('Could not copy artwork for ' + target.listName)
          }
        }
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
