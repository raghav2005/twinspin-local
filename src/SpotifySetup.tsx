import { useMemo, useState } from 'react'
import { ExternalLink, FileJson, KeyRound, Check } from 'lucide-react'
import { callback, connectSpotify } from './auth'
import { call } from './local'
import type { Status } from './contracts'
import { importSummary, parseSpotifyFiles, type SpotifyImport } from './free'
import { csv, download, flatten } from './archive'
import { emptyLibrary, norm } from './sync'

type Summary = ReturnType<typeof importSummary>
type Props = {
  status: Status
  busy: boolean
  run: (task: () => Promise<void>) => Promise<void>
  copyLine: (value: string) => React.ReactNode
}
function Counts({ data }: { data: Summary }) {
  const count = (n: number, label: string) => n.toLocaleString() + ' ' + label + (n === 1 ? '' : 's')
  return (
    <div className="file-counts">
      <strong>
        {count(data.likes, 'liked song')} · {count(data.albums, 'album')} · {count(data.artists, 'artist')}
      </strong>
      <p>
        {count(data.playlists, 'playlist')} · {count(data.tracks, 'playlist track')} · {data.skipped} skipped
      </p>
      {!data.hasLibrary && <p>Include YourLibrary.json to compare likes, albums and artists.</p>}
      {!data.hasPlaylists && <p>Include Playlist files to compare playlist contents.</p>}
    </div>
  )
}
function InspectFile({ data }: { data: SpotifyImport }) {
  const [query, setQuery] = useState('')
  const rows = useMemo(
    () =>
      flatten({
        spotify: data.library,
        apple: emptyLibrary(),
        scope: ['favorites', 'albums', 'artists', 'playlists'],
        when: data.importedAt,
        demo: false,
      }),
    [data],
  )
  const filtered = useMemo(
    () =>
      query
        ? rows.filter((r) => norm([r.playlist, r.item.name, r.item.artist].join(' ')).includes(norm(query)))
        : rows,
    [query, rows],
  )
  return (
    <details>
      <summary>Browse music &amp; export CSV</summary>
      <label>
        Search imported music
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Title, artist or playlist"
        />
      </label>
      <div className="scrollbox">
        {filtered.slice(0, 50).map((r, i) => (
          <p key={i}>
            <strong>{r.item.name}</strong> · {r.item.artist} · {r.playlist || r.category}
          </p>
        ))}
        <p>
          Showing {Math.min(50, filtered.length)} of {filtered.length} matches
        </p>
      </div>
      <button className="text-btn" onClick={() => download('spotify-library.csv', csv(rows))}>
        Export all music as CSV
      </button>
    </details>
  )
}
function ImportSpotify({ status, busy, run }: Omit<Props, 'copyLine'>) {
  const current = status.spotifyImport
  const [pending, setPending] = useState<{ files: unknown[]; data: SpotifyImport }>()
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  async function choose(files: File[]) {
    setPending(undefined)
    setError('')
    if (!files.length) return
    setReading(true)
    try {
      if (files.length > 100 || files.reduce((n, f) => n + f.size, 0) > 25 * 1024 * 1024)
        throw Error('Choose up to 100 JSON files totaling 25 MB or less.')
      const docs: unknown[] = []
      for (const file of files) {
        try {
          docs.push(JSON.parse((await file.text()).replace(/^\uFEFF/, '')))
        } catch {
          throw Error('Cannot read ' + file.name + '. Unzip the download and select the JSON files inside.')
        }
      }
      setPending({ files: docs, data: parseSpotifyFiles(docs) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check your Spotify files.')
    } finally {
      setReading(false)
    }
  }
  async function save() {
    if (!pending) return
    if (
      current &&
      !window.confirm(
        'Replace the saved copy? This pauses live schedules and clears live backups, match history and Shortcut keys. Export important backups first.',
      )
    )
      return
    await call('spotify-import', { files: pending.files, previous: current?.importedAt ?? null })
    setPending(undefined)
  }
  return (
    <>
      {current && (
        <>
          <div className="connected">
            <Check size={16} />
            Imported {new Date(current.importedAt).toLocaleString()}
          </div>
          <Counts data={current} />
        </>
      )}
      <p>
        Request <strong>Account data</strong> in{' '}
        <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noreferrer">
          Spotify privacy settings <ExternalLink size={13} />
        </a>
        . Unzip the download. Select YourLibrary.json and all the Playlist JSON parts you want to copy
        together.
      </p>
      <p>
        Preview Apple Music additions and get a Spotify checklist. Save those items in Spotify yourself.
        Import fresh files to pick up changes.
      </p>
      <label className="file-picker">
        {current ? 'Refresh Spotify files' : 'Choose Spotify files'}
        <input
          type="file"
          multiple
          accept=".json,application/json"
          disabled={reading || busy}
          onChange={(e) => {
            void choose(Array.from(e.target.files || []))
            e.target.value = ''
          }}
        />
      </label>
      {reading && <p role="status">Reading local files…</p>}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {pending && (
        <div role="region" aria-label="Review Spotify import">
          <Counts data={importSummary(pending.data)} />
          <InspectFile data={pending.data} />
          <p>
            Only import music you can copy. The local worker keeps music metadata in its encrypted vault.
            Paired devices can view it.
          </p>
          <button className="dark" disabled={busy} onClick={() => run(save)}>
            {current ? 'Replace Spotify import' : 'Import Spotify data'}
          </button>
        </div>
      )}
    </>
  )
}

export function SpotifySetup({ status, busy, run, copyLine }: Props) {
  const connected = status.connected.spotify
  const [client, setClient] = useState(localStorage.getItem('ts.client') || '')
  const [choice, setChoice] = useState<boolean | undefined>(() => {
    const saved = localStorage.getItem('ts.spotifyPlan')
    return saved === 'free' ? true : saved === 'premium' ? false : undefined
  })
  const [invite, setInvite] = useState(localStorage.getItem('ts.spotifyPath') === 'invite')
  const free = connected ? status.spotifyFree : choice
  function select(value: boolean) {
    if (connected)
      void run(async () => {
        await call('spotify-plan', { free: value })
      })
    if (value !== choice) setClient('')
    setChoice(value)
    localStorage.setItem('ts.spotifyPlan', value ? 'free' : 'premium')
  }
  if (status.spotifyImport)
    return status.mobile ? (
      <Counts data={status.spotifyImport} />
    ) : (
      <ImportSpotify status={status} busy={busy} run={run} />
    )
  if (status.mobile)
    return <p>{connected ? 'Connected on this computer' : 'Connect this service on your computer.'}</p>
  return (
    <>
      {connected && (
        <div className="connected">
          <Check size={16} />
          Connected on this computer
        </div>
      )}
      <p className="plan-title" id="spotify-plan">
        Do you have Spotify Premium?
      </p>
      <div className="plan-picker" role="group" aria-labelledby="spotify-plan">
        <button disabled={busy} aria-pressed={free === false} onClick={() => select(false)}>
          Yes, Premium
        </button>
        <button disabled={busy} aria-pressed={free === true} onClick={() => select(true)}>
          No, Spotify Free
        </button>
      </div>
      {free && !connected && (
        <>
          <div className="source-picker" role="group" aria-label="Get music from Spotify">
            <button
              aria-pressed={!invite}
              onClick={() => {
                setInvite(false)
                localStorage.setItem('ts.spotifyPath', 'files')
              }}
            >
              <FileJson size={18} />
              <span>
                Import my data<small>No developer app needed</small>
              </span>
            </button>
            <button
              aria-pressed={invite}
              onClick={() => {
                setInvite(true)
                localStorage.setItem('ts.spotifyPath', 'invite')
              }}
            >
              <KeyRound size={18} />
              <span>
                Use an invited app<small>Live two-way sync</small>
              </span>
            </button>
          </div>
          {!invite && <ImportSpotify status={status} busy={busy} run={run} />}
        </>
      )}
      {!connected && (free === false || (free && invite)) && (
        <>
          {free ? (
            <>
              <p>
                Use a trusted Personal app whose Premium owner has invited your Spotify account. Ask the owner
                to register this exact redirect URI and share the public client ID. Never share passwords or
                client secrets.
              </p>
              {copyLine(callback())}
              <p>
                Sign in with your own Free account. Library sync and schedules work with authorized access.
                Music downloads are available in Apple Music only.
              </p>
            </>
          ) : (
            <details>
              <summary>Get a Spotify client ID</summary>
              <p>
                Create a Personal app in the{' '}
                <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
                  Spotify Dashboard <ExternalLink size={13} />
                </a>{' '}
                using your Premium account. Enable Web API, then register this exact redirect URI including
                the final slash.
              </p>
              {copyLine(callback())}
              <p>
                Allow image upload for optional covers, artist follow read and modify, library read and
                modify, private playlist read, and private and public playlist modify scopes. Copy the client
                ID. Keep your client secret private.
              </p>
            </details>
          )}
          <label>
            Client ID
            <input
              autoComplete="off"
              spellCheck={false}
              value={client}
              onChange={(e) => setClient(e.target.value.trim())}
              placeholder="32-character Spotify client ID"
            />
          </label>
          <button
            className="dark"
            disabled={busy || !client}
            onClick={() => run(() => connectSpotify(client, free))}
          >
            Connect Spotify
          </button>
        </>
      )}
      {connected && free && <p>Live library sync is available. For offline music, use Apple Music.</p>}
    </>
  )
}
