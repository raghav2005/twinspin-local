import { useMemo, useState } from 'react'
import { plays, recap, type Play } from './recap'
import { services, type Service } from './sync'
import { download } from './archive'
const mins = (ms: number) => Math.round(ms / 60000).toLocaleString()
export function Recap({ demo }: { demo: boolean }) {
  const [sample, setSample] = useState(false)
  function examples() {
    const y = new Date().getFullYear()
    const songs = [
      ['Space Song', 'Beach House', 'Depression Cherry'],
      ['Midnight City', 'M83', 'Hurry Up, We’re Dreaming'],
      ['Pink + White', 'Frank Ocean', 'Blonde'],
      ['Dreams', 'Fleetwood Mac', 'Rumours'],
      ['Intro', 'The xx', 'xx'],
    ]
    setYear(y)
    setSample(true)
    setError('')
    const now = Date.now()
    setEvents(
      Array.from({ length: 1700 }, (_, i): Play => {
        const [title, artist, album] = songs[Math.floor(((i * 13) % 101) ** 2 / 2041)]
        return {
          title,
          artist,
          album,
          ms: 85000 + ((i * 7919) % 190000),
          time: Date.UTC(y, i % 12, ((i * 7) % 27) + 1, 12, i % 57, i % 60),
          service: i % 7 < 4 ? 'spotify' : 'apple',
        }
      }).filter((p) => p.time <= now),
    )
  }
  const [events, setEvents] = useState<Play[]>([]),
    [year, setYear] = useState(new Date().getFullYear()),
    [error, setError] = useState('')
  const r = useMemo(() => recap(events, year), [events, year])
  async function load(files: File[], service: Service) {
    setError('')
    try {
      const batch: Play[] = []
      for (const file of files) for (const play of plays(await file.text(), service)) batch.push(play)
      setEvents((old) => (sample ? [] : old).concat(batch))
      setSample(false)
      if ((!events.length || sample) && batch.length)
        setYear(new Date(batch.reduce((v, p) => Math.max(v, p.time), 0)).getUTCFullYear())
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <section className="panel toolkit">
      <h2>Your year in music</h2>
      <p>
        Combine personal listening exports from both services. Files stay in this page’s memory. Your local
        recap uses playback time and may differ from Wrapped and Replay.
      </p>
      {demo && !events.length && (
        <button className="secondary" onClick={examples}>
          Try sample recap
        </button>
      )}
      <div className="grid-tools">
        {(['spotify', 'apple'] as const).map((s) => (
          <label key={s}>
            {services[s]} · {events.filter((p) => p.service === s).length.toLocaleString()} imported
            <input
              type="file"
              multiple
              accept=".csv,.json"
              onChange={(e) => {
                void load(Array.from(e.target.files || []), s)
                e.target.value = ''
              }}
            />
          </label>
        ))}
      </div>
      <p>
        Choose unzipped{' '}
        <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noreferrer">
          Spotify streaming history JSON
        </a>{' '}
        and{' '}
        <a href="https://privacy.apple.com/" target="_blank" rel="noreferrer">
          Apple Music Play Activity CSV
        </a>
        .
      </p>
      {error && <p role="alert">{error}</p>}
      {!!events.length && (
        <>
          <div className="flex">
            <select aria-label="Recap year" value={year} onChange={(e) => setYear(+e.target.value)}>
              {[...new Set(events.map((p) => new Date(p.time).getUTCFullYear()))]
                .sort()
                .reverse()
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
            <button
              className="secondary"
              onClick={() => download('year-' + year + '.json', JSON.stringify(r, null, 2))}
            >
              Save recap
            </button>
            <button
              className="text-btn"
              onClick={() => {
                setEvents([])
                setSample(false)
              }}
            >
              Clear files
            </button>
          </div>
          <div className="year">
            <h3>
              {year} · {sample ? 'Sample listening time' : 'Your listening time'}
            </h3>
            <strong>{mins(r.total.spotify + r.total.apple)} min</strong>
            <div>
              Spotify {mins(r.total.spotify)} · Apple Music {mins(r.total.apple)} ·{' '}
              {r.events.toLocaleString()} plays
            </div>
            <div className="months">
              {r.months.map((ms, i) => (
                <div key={i} title={mins(ms) + ' min'}>
                  <div style={{ height: Math.max(2, (90 * ms) / Math.max(1, ...r.months)) }} />
                  {'JFMAMJJASOND'[i]}
                </div>
              ))}
            </div>
          </div>
          <div className="grid-tools">
            {(['tracks', 'artists', 'albums'] as const).map((k) => (
              <div key={k}>
                <h3>Top {k}</h3>
                {r[k].length ? (
                  r[k].map(({ name, ms }, i) => (
                    <p key={i}>
                      {i + 1}. {name} · {mins(ms)} min
                    </p>
                  ))
                ) : (
                  <p>No {k} in these files.</p>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
