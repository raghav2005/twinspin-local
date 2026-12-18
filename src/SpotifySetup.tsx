import { ConnectorPreview } from './ConnectorPreview'
import { decodeExports } from './imports'
import { useMemo, useState } from 'react'
import { ExternalLink, FileJson, KeyRound, Check, CircleUserRound, Plug } from 'lucide-react'
import { Legal } from './Legal'
import type { LiveMethod } from './spotifyAccess'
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
      {!data.hasLibrary && <p>Include a library export to compare saved music.</p>}
      {!data.hasPlaylists && <p>Include playlist files to compare playlist contents.</p>}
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
  const [pending, setPending] = useState<{ files: unknown[]; data: SpotifyImport; descriptions: string[] }>()
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  async function choose(files: File[]) {
    setPending(undefined)
    setError('')
    if (!files.length) return
    setReading(true)
    try {
      if (files.length > 100 || files.reduce((n, f) => n + f.size, 0) > 25 * 1024 * 1024)
        throw Error('Choose up to 100 music files totaling 25 MB or less.')
      const { docs, descriptions } = decodeExports(
        await Promise.all(files.map(async (file) => ({ name: file.name, text: await file.text() }))),
      )
      setPending({ files: docs, data: parseSpotifyFiles(docs), descriptions })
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
      <details>
        <summary>Data Porter JSON or Exportify CSV</summary>
        <p>
          Choose an existing Data Porter music backup, or Exportify CSV files. Name your likes file
          liked_songs.csv. Other track files become playlists named after the file. Album CSVs become saved
          albums. Check the roles below before saving.
        </p>
      </details>
      <p>
        Preview Apple Music additions and get a Spotify checklist. Save those items in Spotify yourself.
        Import fresh files to pick up changes.
      </p>
      <label className="file-picker">
        {current ? 'Refresh Spotify files' : 'Choose Spotify files'}
        <input
          type="file"
          multiple
          accept=".json,.csv,application/json,text/csv"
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
          <div className="scrollbox">
            {pending.descriptions.map((d, i) => (
              <p key={i}>{d}</p>
            ))}
          </div>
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
  const access = status.spotifyAccess
  const standard = !!access?.standardAvailable
  const defaultPath = (isFree?: boolean) => (standard ? 'standard' : isFree ? 'files' : 'advanced')
  const [path, setPath] = useState<LiveMethod | 'files' | 'spicetify'>(() => defaultPath(choice))
  const free = connected ? status.spotifyFree : choice
  function select(value: boolean) {
    if (connected)
      void run(async () => {
        await call('spotify-plan', { free: value })
      })
    if (value !== choice) {
      setClient('')
      setPath(defaultPath(value))
    }
    setChoice(value)
    localStorage.setItem('ts.spotifyPlan', value ? 'free' : 'premium')
  }
  if (status.spotifyImport)
    return status.mobile ? (
      <>
        <p>Imported Spotify copy</p>
        <Counts data={status.spotifyImport} />
      </>
    ) : (
      <ImportSpotify status={status} busy={busy} run={run} />
    )
  if (status.mobile)
    return <p>{connected ? 'Connected on this computer' : 'Set up Spotify on your computer.'}</p>
  const live = access?.method === 'standard' ? 'standard' : 'advanced'
  return (
    <>
      {connected && (
        <div className="connected">
          <Check size={16} />
          {live === 'standard' ? 'Standard' : 'Advanced'} sign-in · Connected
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
      {connected && (
        <>
          {free && <p>For offline music, use Apple Music.</p>}
          {access?.authorizedAt && (
            <p>
              Authorized {new Date(access.authorizedAt).toLocaleDateString()}. Artist access{' '}
              {access.features?.artists ? 'on' : 'off'} · Image uploads{' '}
              {access.features?.covers ? 'on' : 'off'}.
            </p>
          )}
          {access?.renewable ? (
            <details>
              <summary>Renew Spotify access</summary>
              <p>
                Use the same account to keep your schedules, profiles and history. Check paused schedules
                after renewal. Disconnect first to change accounts or permissions.
              </p>
              <LiveForm status={status} method={live} free={!!free} busy={busy} run={run} renew />
            </details>
          ) : (
            <p>To change access, disconnect and sign in again. Export important backups first.</p>
          )}
          <a
            className="access-link"
            href="https://www.spotify.com/account/apps/"
            target="_blank"
            rel="noreferrer"
          >
            Manage access at Spotify <ExternalLink size={13} />
          </a>
        </>
      )}
      {!connected && free !== undefined && (
        <>
          <div className="source-picker" role="group" aria-label="Spotify connection method">
            <button
              disabled={!standard || busy}
              aria-pressed={path === 'standard'}
              onClick={() => setPath('standard')}
            >
              <CircleUserRound size={18} />
              <span>
                Standard sign-in
                <small>
                  {standard
                    ? 'Sign in with Spotify · No client ID needed'
                    : 'Unavailable until Spotify approves Twinspin'}
                </small>
              </span>
            </button>
            <button disabled={busy} aria-pressed={path === 'advanced'} onClick={() => setPath('advanced')}>
              <KeyRound size={18} />
              <span>
                Advanced sign-in<small>{free ? 'Use an invited app' : 'Use your own client ID'}</small>
              </span>
            </button>
            <button disabled={busy} aria-pressed={path === 'files'} onClick={() => setPath('files')}>
              <FileJson size={18} />
              <span>
                Import my data<small>Local files · Manual Spotify updates</small>
              </span>
            </button>
            <button disabled={busy} aria-pressed={path === 'spicetify'} onClick={() => setPath('spicetify')}>
              <Plug size={18} />
              <span>
                Spicetify<small>Desktop preview · Sample music only</small>
              </span>
            </button>
          </div>
          {path === 'spicetify' ? (
            <ConnectorPreview files={() => setPath('files')} />
          ) : path === 'files' ? (
            <ImportSpotify status={status} busy={busy} run={run} />
          ) : (
            <>
              {path === 'advanced' && (
                <>
                  {free ? (
                    <>
                      <p>
                        Use a trusted Personal app whose Premium owner has invited your Spotify account. Ask
                        them to register this redirect URI. Sign in with your own account.
                      </p>
                      {copyLine(callback())}
                    </>
                  ) : (
                    <details>
                      <summary>Get a Spotify client ID</summary>
                      <p>
                        Create a Personal Web API app in the{' '}
                        <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
                          Spotify dashboard <ExternalLink size={13} />
                        </a>{' '}
                        with Premium. Register this exact redirect URI including the final slash.
                      </p>
                      {copyLine(callback())}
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
                  <p>Use the public client ID only. Never enter a secret or password here.</p>
                </>
              )}
              <LiveForm
                key={path + String(free)}
                status={status}
                method={path}
                client={path === 'advanced' ? client : undefined}
                free={free}
                busy={busy}
                run={run}
              />
            </>
          )}
        </>
      )}
    </>
  )
}

function LiveForm({
  status,
  method,
  client,
  free,
  busy,
  run,
  renew = false,
}: Omit<Props, 'copyLine'> & { method: LiveMethod; client?: string; free: boolean; renew?: boolean }) {
  const access = status.spotifyAccess
  const [artists, setArtists] = useState(renew && !!access?.features?.artists)
  const [covers, setCovers] = useState(renew && !!access?.features?.covers)
  const [terms, setTerms] = useState(false)
  const [transfer, setTransfer] = useState(false)
  return (
    <div className="live-access">
      {method === 'standard' && (
        <p>
          Operated by {access?.operator} · {access?.contact}. Review data stays in memory. Export a backup
          before closing the worker.
        </p>
      )}
      <p>
        Twinspin reads your saved music and playlists. It can save tracks and albums and edit your own public
        and private playlists. Automatic additions require a separate opt-in. Disconnect in Accounts.
      </p>
      {!renew && (
        <fieldset>
          <legend>Optional access</legend>
          <label>
            <input type="checkbox" checked={artists} onChange={(e) => setArtists(e.target.checked)} /> Read
            and follow artists
          </label>
          <label>
            <input type="checkbox" checked={covers} onChange={(e) => setCovers(e.target.checked)} /> Upload
            covers I have permission to use
          </label>
        </fieldset>
      )}
      <Legal />
      <label>
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /> I agree to the
        user terms and have read the privacy notice.
      </label>
      <label>
        <input type="checkbox" checked={transfer} onChange={(e) => setTransfer(e.target.checked)} /> I
        authorize Twinspin to match and transfer my music metadata between Spotify and Apple Music under the
        rules I choose.
      </label>
      <button
        className="dark"
        disabled={busy || !terms || !transfer || (!renew && method === 'advanced' && !client)}
        onClick={() => run(() => connectSpotify({ method, free, client, artists, covers, renew }))}
      >
        {renew ? 'Continue to Spotify' : method === 'standard' ? 'Sign in with Spotify' : 'Connect Spotify'}
      </button>
    </div>
  )
}
