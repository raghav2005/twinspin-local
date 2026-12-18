import { emptyLibrary, norm, type Library, type Media, type Pair, type Provider, type Service } from './sync'

export function demoPair(): Pair {
  const tracks = [
    ['Sunset Lover', 'Petit Biscuit'],
    ['Midnight City', 'M83'],
    ['Pink + White', 'Frank Ocean'],
    ['Space Song', 'Beach House'],
    ['Sweet Disposition', 'The Temper Trap'],
    ['Intro', 'The xx'],
    ['Dreams', 'Fleetwood Mac'],
    ['Borderline', 'Tame Impala'],
    ['Show Me How', 'Men I Trust'],
    ['The Less I Know the Better', 'Tame Impala'],
    ['Seigfried', 'Frank Ocean'],
    ['Sunflower', 'Rex Orange County'],
    ['Myth', 'Beach House'],
    ['Fallingwater', 'Maggie Rogers'],
    ['Holocene', 'Bon Iver'],
    ['After Dark', 'Mr.Kitty'],
    ['In Rainbows', 'Radiohead'],
    ['Discovery', 'Daft Punk'],
    ['Currents', 'Tame Impala'],
    ['Blonde', 'Frank Ocean'],
    ['Home', 'Luna Park'],
    ['Home (Live)', 'Luna Park'],
    ['Morning tape', 'Local recording'],
  ]
  const catalog = (s: Service) =>
    tracks.map(
      ([name, artist], i): Media => ({
        id: s + i,
        name,
        artist,
        kind: i >= 16 && i < 20 ? 'album' : 'song',
        favorite: i === 19 && !s.startsWith('spotify'),
        added: new Date(1704067200000 + i * 86400000).toISOString(),
        ms: i >= 16 ? undefined : (165 + 7 * i) * 1000,
        code: 'DEMO' + i,
        unavailable: i === 22,
      }),
    )
  const provider = (s: Service): Provider => {
    const all = catalog(s)
    const pick = (...ids: number[]) => ids.map((i) => all[i])
    const spotify = s === 'spotify'
    const lib: Library = {
      ...emptyLibrary(),
      favorites: spotify ? pick(1, 2, 3, 4, 5, 20) : pick(1, 2, 3, 6, 7),
      favoriteAlbums: spotify ? [] : pick(19),
      albums: spotify ? pick(16, 17, 18) : pick(16, 18, 19),
      songs: spotify ? [] : pick(1, 2, 3, 6, 7, 8, 9, 10, 22),
      playlists: [
        { id: 'drive', name: 'Night Drive', tracks: spotify ? pick(1, 3, 5, 7, 8) : pick(1, 3, 5, 9) },
        spotify
          ? { id: 'focus', name: 'Deep Focus', tracks: pick(0, 12, 14) }
          : { id: 'coffee', name: 'Slow Mornings', tracks: pick(4, 11, 13) },
      ],
    }
    return {
      read: async () => structuredClone(lib),
      search: async (item) => {
        if (item.code === 'DEMO20' && !spotify) return pick(21)
        return all.filter((m) =>
          item.code
            ? m.code === item.code
            : m.kind === item.kind && norm(m.name + ' ' + m.artist).includes(norm(item.name)),
        )
      },
      remove: async (items) => {
        for (const k of ['albums', 'favorites'] as const)
          lib[k] = lib[k].filter((m) => !items.some((x) => x.id === m.id))
      },
      write: async (target, items, progress) => {
        if (target.listName) {
          let list = lib.playlists.find((p) => norm(p.name) === norm(target.listName!))
          if (!list) {
            list = { id: crypto.randomUUID(), name: target.listName, tracks: [] }
            lib.playlists.push(list)
          }
          list.tracks.push(...items)
        } else if (target.category !== 'playlists')
          lib[target.category === 'favoriteAlbums' ? 'albums' : target.category].push(...items)
        progress(items.length || 1)
      },
    }
  }
  return { spotify: provider('spotify'), apple: provider('apple') }
}
