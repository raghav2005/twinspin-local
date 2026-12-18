import { format } from './filters'
import { chunks, pages, type Requester } from './http'
import { code, emptyLibrary, fingerprint, norm, type Media, type Provider } from './sync'

const catalog = (row: any) => row?.relationships?.catalog?.data?.[0]
const catalogId = (row: any) =>
  catalog(row)?.id ||
  row?.attributes?.playParams?.catalogId ||
  (['songs', 'albums', 'artists'].includes(row?.type) ? row.id : undefined)
const favorite = (row: any) => row?.attributes?.inFavorites ?? catalog(row)?.attributes?.inFavorites
const safeAppleLink = (url?: string) => (url?.startsWith('https://music.apple.com/') ? url : undefined)
export function appleMedia(row: any): Media {
  const local = row?.attributes || {},
    item = catalog(row)?.attributes || local
  const album = ['albums', 'library-albums'].includes(row?.type)
  const id = catalogId(row)
  return {
    id: id || row?.id || '',
    name: item.name || local.name || 'Unavailable track',
    artist: row?.type?.endsWith('artists')
      ? item.name
      : item.artistName || local.artistName || 'Unknown artist',
    added: local.dateAdded,
    format: format(
      item.name || '',
      item.isCompilation ? 'compilation' : item.isSingle ? 'single' : undefined,
      item.trackCount,
    ),
    art: item.artwork?.url?.replace('{w}', '96').replace('{h}', '96'),
    kind: row?.type?.endsWith('artists') ? 'artist' : album ? 'album' : 'song',
    code: album ? item.upc : item.isrc,
    ms: item.durationInMillis,
    favorite: favorite(row),
    count: item.trackCount,
    explicit: item.contentRating ? item.contentRating === 'explicit' : undefined,
    partial:
      album &&
      row.type === 'library-albums' &&
      (!catalog(row)?.attributes?.trackCount || local.trackCount !== item.trackCount),
    url: safeAppleLink(item.url),
    unavailable:
      !id ||
      !['songs', 'library-songs', 'albums', 'library-albums', 'artists', 'library-artists'].includes(
        row?.type,
      ),
  }
}

export function appleProvider(api: Requester): Provider {
  let store = ''
  const lists = (signal?: AbortSignal) => pages(api, '/v1/me/library/playlists?limit=100', 'data', signal)
  const tracks = async (id: string, signal?: AbortSignal) =>
    (
      await pages(
        api,
        '/v1/me/library/playlists/' + encodeURIComponent(id) + '/tracks?limit=100',
        'data',
        signal,
      )
    ).map(appleMedia)
  async function library(type: string, signal: AbortSignal) {
    const root = '/v1/me/library/' + type + '?include=catalog'
    try {
      return await pages(api, root + '&extend=inFavorites&limit=100', 'data', signal)
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes('HTTP 400')) throw e
      return pages(api, root + '&limit=100', 'data', signal)
    }
  }
  const known = new Map<string, Media>()
  const enrich = async (songs: Media[], signal: AbortSignal) => {
    const missing = [
      ...new Set(songs.filter((s) => !s.unavailable && !s.code && !known.has(s.id)).map((s) => s.id)),
    ]
    for (const ids of chunks(missing, 100)) {
      const group = await api(
        '/v1/catalog/' + store + '/songs?ids=' + ids.map(encodeURIComponent).join(','),
        { signal },
      )
      for (const item of group.data || []) known.set(item.id, appleMedia(item))
    }
    return songs.map((s) => known.get(s.id) || s)
  }
  return {
    async read(categories, report, signal) {
      const lib = emptyLibrary()
      report('Reading Apple Music')
      store = (await api('/v1/me/storefront', { signal })).data?.[0]?.id
      if (!/^[a-z]{2}$/i.test(store || '')) throw Error('Could not determine your Apple Music storefront.')
      known.clear()
      const wantSongs = categories.includes('favorites') || categories.includes('songs')
      let favoriteMetadata = false
      if (wantSongs) {
        const rows = await library('songs', signal)
        lib.songs = rows.map(appleMedia)
        for (const song of lib.songs) if (song.code && !song.unavailable) known.set(song.id, song)
        lib.favorites = rows.filter(favorite).map(appleMedia)
        favoriteMetadata = rows.some((r) => typeof favorite(r) === 'boolean')
      }
      if (categories.includes('artists')) {
        const rows = await library('artists', signal)
        lib.artists = rows.filter(favorite).map(appleMedia)
        if (rows.length && !rows.some((r) => typeof favorite(r) === 'boolean'))
          lib.warnings.push('Apple artist favorite flags unavailable. Outbound artist sync skipped.')
      }
      if (categories.includes('albums') || categories.includes('favoriteAlbums')) {
        lib.albums = (await library('albums', signal)).map(appleMedia)
      }
      lib.favoriteAlbums = lib.albums.filter((m) => m.favorite)
      if (
        categories.includes('favoriteAlbums') &&
        lib.albums.length &&
        !lib.albums.some((m) => m.favorite !== undefined)
      )
        lib.warnings.push('Apple album favorite flags unavailable.')
      if (wantSongs || categories.includes('playlists')) {
        let foundFavorites = false
        for (const list of await lists(signal)) {
          const a = list.attributes
          if (!a?.name || !list.id) continue
          const readOnly = a.canEdit !== true
          if (wantSongs && readOnly && ['favorite songs', 'favourite songs'].includes(norm(a.name))) {
            foundFavorites = true
            const songs = await enrich(await tracks(list.id, signal), signal)
            lib.favorites = [...new Map([...lib.favorites, ...songs].map((m) => [m.id, m])).values()]
          } else if (categories.includes('playlists')) {
            if (!readOnly) report('Reading Apple Music · ' + a.name)
            lib.playlists.push({
              id: list.id,
              name: a.name,
              description: a.description?.standard ?? a.description?.short,
              cover: a.artwork?.url,
              public: a.isPublic !== false,
              readOnly,
              tracks: readOnly ? [] : await enrich(await tracks(list.id, signal), signal),
            })
          }
        }
        if (wantSongs && !foundFavorites) {
          lib.warnings.push(
            favoriteMetadata
              ? 'Apple did not expose the Favorite Songs playlist. Only favorites flagged in your library could be read.'
              : 'Apple did not expose favorites. Reading Apple favorites and exporting ordinary songs are paused. You can still send Spotify likes to Apple.',
          )
          if (!favoriteMetadata) lib.canSeparateFavorites = false
        }
      }
      return lib
    },
    async search(m, signal) {
      const type = m.kind === 'artist' ? 'artists' : m.kind === 'song' ? 'songs' : 'albums'
      const root = '/v1/catalog/' + store + '/'
      if (m.code) {
        const filter = m.kind === 'song' ? 'isrc' : 'upc'
        const direct = await api(root + type + '?filter[' + filter + ']=' + encodeURIComponent(m.code), {
          signal,
        })
        const exact: Media[] = (direct.data || []).map(appleMedia)
        if (exact.some((c) => code(c) === code(m))) return exact
      }
      const result = await api(
        root + 'search?' + new URLSearchParams({ types: type, term: m.name + ' ' + m.artist, limit: '10' }),
        { signal },
      )
      return (result.results?.[type]?.data || []).map(appleMedia)
    },
    async write(target, items, progress) {
      if (!target.listName) {
        const endpoint = ['favorites', 'artists', 'favoriteAlbums'].includes(target.category)
          ? 'favorites'
          : 'library'
        const type =
          target.category === 'artists'
            ? 'artists'
            : ['albums', 'favoriteAlbums'].includes(target.category)
              ? 'albums'
              : 'songs'
        for (const batch of chunks(items, 25)) {
          await api(
            '/v1/me/' +
              endpoint +
              '?ids[' +
              type +
              ']=' +
              batch.map((m) => encodeURIComponent(m.id)).join(','),
            { method: 'POST' },
          )
          progress(batch.length)
        }
        return
      }
      const names = (await lists()).filter(
        (p) => p.attributes?.name && norm(p.attributes.name) === norm(target.listName!),
      )
      let id = target.listId
      const changed = Error('Apple Music playlist changed since preview. Scan again to avoid duplicates.')
      const data = (batch: Media[]) => batch.map((m) => ({ id: m.id, type: 'songs' }))
      const groups = chunks(items, 50)
      if (id) {
        if (
          names.length !== 1 ||
          names[0].id !== id ||
          names[0].attributes.canEdit !== true ||
          fingerprint(await tracks(id)) !== target.fingerprint
        )
          throw changed
      } else {
        if (names.length) throw changed
        const first = groups.shift() || []
        const created = await api('/v1/me/library/playlists', {
          method: 'POST',
          body: {
            attributes: { name: target.listName, description: target.description, isPublic: false },
            ...(first.length ? { relationships: { tracks: { data: data(first) } } } : {}),
          },
        })
        id = created.data?.[0]?.id
        if (!id) throw Error('Apple did not confirm the new playlist ID. Scan again.')
        progress(first.length || 1)
      }
      for (const batch of groups) {
        await api('/v1/me/library/playlists/' + encodeURIComponent(id) + '/tracks', {
          method: 'POST',
          body: { data: data(batch) },
        })
        progress(batch.length)
      }
    },
  }
}
