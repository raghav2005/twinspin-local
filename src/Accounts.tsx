import type { Status } from './contracts'
import { QRCodeSVG } from 'qrcode.react'
import { appearance, latest } from './desktop'
import { call, signOut } from './local'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Settings2, X, ExternalLink, ShieldCheck } from 'lucide-react'
import { authorizeApple, callback, connectSpotify, disconnect, prepareApple } from './auth'
import { Badge } from './Records'
import { services, type Service } from './sync'

export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Something went wrong. Please try again.'
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <div className="modal-header">
        <h2>{title}</h2>
        <button className="square" aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <div className="modal-inner">{children}</div>
    </dialog>
  )
}
function CopyLine({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="copyline">
      <code>{value}</code>
      <button
        className="square"
        aria-label="Copy to clipboard"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
          } catch {
            window.prompt('Copy this text', value)
          }
        }}
      >
        {copied ? <Check size={17} /> : <Copy size={17} />}
      </button>
    </div>
  )
}
export function Accounts({
  status,
  close,
  refresh,
  demo,
  useDemo,
  initialError,
}: {
  close: () => void
  status: Status
  refresh: () => Promise<void>
  demo: boolean
  useDemo: (d: boolean) => void
  initialError: string
}) {
  const [client, setClient] = useState(localStorage.getItem('ts.client') || '')
  const [token, setToken] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [qr, setQR] = useState(''),
    [release, setRelease] = useState(''),
    [theme, setTheme] = useState(() => appearance())
  const both = status.connected.apple && status.connected.spotify
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
      await refresh()
    }
  }
  return (
    <Modal title="Accounts" close={busy ? () => {} : close}>
      <p className="muted">
        Connect both services on the host computer. Changing accounts pauses live schedules and clears live
        snapshots, match history and Shortcut keys. Export important backups first.
      </p>
      <p className="sub">
        {both
          ? 'Step 3 of 3 · Preview the merge'
          : status.connected.spotify
            ? 'Step 2 of 3 · Authorize MusicKit'
            : 'Step 1 of 3 · Register Spotify and connect'}
      </p>
      {(['spotify', 'apple'] as Service[]).map((s) => (
        <section key={s} className="account">
          <div className="row">
            <Badge s={s} />
            <h3>{services[s]}</h3>
            {status.connected[s] && !status.mobile && (
              <button
                disabled={busy}
                className="text-btn push"
                onClick={() =>
                  run(async () => {
                    useDemo(true)
                    if (s === 'apple') {
                      setReady(false)
                      setToken('')
                    } else setClient('')
                    await disconnect(s)
                  })
                }
              >
                Disconnect
              </button>
            )}
          </div>
          {status.connected[s] ? (
            <div className="connected">
              <Check size={16} /> Connected on this computer
            </div>
          ) : status.mobile ? (
            <p>Connect this service on your computer.</p>
          ) : s === 'spotify' ? (
            <>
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
                <CopyLine value={callback()} />
                <p>
                  Allow image upload for optional covers, artist follow read and modify, library read and
                  modify, private playlist read, and private and public playlist modify scopes. Copy the
                  client ID. Keep your client secret private.
                </p>
              </details>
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
                onClick={() => run(() => connectSpotify(client))}
              >
                Connect Spotify
              </button>
            </>
          ) : (
            <>
              <details>
                <summary>Generate a MusicKit token locally</summary>
                <p>
                  Use your{' '}
                  <a
                    href="https://developer.apple.com/help/account/capabilities/create-a-media-identifier-and-private-key"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Apple Developer account <ExternalLink size={13} />
                  </a>{' '}
                  to create a MusicKit media identifier and private key. In the{' '}
                  <a href="https://github.com/raghav2005/twinspin-local" target="_blank" rel="noreferrer">
                    Twinspin repo
                  </a>
                  , replace the sample IDs and file path, then run this command.
                </p>
                <CopyLine
                  value={'npm run apple-token -- TEAM_ID KEY_ID /path/to/AuthKey.p8 ' + location.origin}
                />
                <p>Paste the signed 90-day token below. Never paste your private key.</p>
              </details>
              <label>
                Apple developer token
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="Signed MusicKit token"
                  value={token}
                  onChange={(e) => {
                    setToken(e.target.value.trim())
                    setReady(false)
                  }}
                />
              </label>
              <button
                className="dark"
                disabled={busy || !token}
                onClick={() =>
                  run(async () => {
                    if (!ready) {
                      await prepareApple(token)
                      setReady(true)
                    } else {
                      await authorizeApple()
                      setToken('')
                    }
                  })
                }
              >
                {ready ? 'Sign in with Apple Music' : 'Prepare Apple Music'}
              </button>
            </>
          )}
        </section>
      ))}
      {error && (
        <div role="alert" className="alert">
          {error}
        </div>
      )}
      {busy && <p role="status">Waiting for authorization…</p>}
      <p className="privacy">
        <ShieldCheck size={18} />
        The local service saves account tokens on this computer. Paired browsers can approve syncs and manage
        schedules. MusicKit may remember your authorization.
      </p>
      {status.expires && (
        <p>Apple developer token expires {new Date(status.expires).toLocaleDateString()}.</p>
      )}
      <details className="install">
        <summary>Paired browsers and iPhone access</summary>
        <p>
          Use <code>npm run pair</code> on the host for a fresh code. To use Safari on iPhone, follow the{' '}
          <a
            href="https://github.com/raghav2005/twinspin-local/blob/main/docs/LOCAL.md"
            target="_blank"
            rel="noreferrer"
          >
            private HTTPS guide
          </a>
          . Signing out leaves schedules running.
        </p>
        {!status.mobile && (
          <>
            <button
              className="text-btn"
              onClick={() =>
                run(async () => {
                  setQR((await call<{ url: string }>('qr')).url)
                })
              }
            >
              Show one-time iPhone QR code
            </button>
            {qr && (
              <div>
                <QRCodeSVG value={qr} size={184} marginSize={4} />
                <p>Scan with Camera within ten minutes. Anyone who scans can pair.</p>
              </div>
            )}
          </>
        )}
        <button className="text-btn" onClick={() => run(() => signOut())}>
          Sign out here
        </button>
        {!status.mobile && (
          <button className="text-btn" style={{ marginLeft: 16 }} onClick={() => run(() => signOut(true))}>
            Sign out all browsers
          </button>
        )}
      </details>
      <div className="toolkit">
        <label>
          Appearance{' '}
          <select value={theme} onChange={(e) => setTheme(appearance(e.target.value))}>
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <button
          className="text-btn"
          onClick={() => run(async () => setRelease(await latest(status.version)))}
        >
          Check GitHub for updates · v{status.version}
        </button>
        {release && (
          <p>
            {release}{' '}
            <a
              href="https://github.com/raghav2005/twinspin-local/releases/latest"
              target="_blank"
              rel="noreferrer"
            >
              Releases
            </a>
          </p>
        )}
      </div>
      <div className="modal-footer">
        {!demo && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              useDemo(true)
              close()
            }}
          >
            Use demo
          </button>
        )}
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            if (both) useDemo(false)
            close()
          }}
        >
          <Settings2 size={17} />
          {both ? 'Use my libraries' : 'Back to demo'}
        </button>
      </div>
    </Modal>
  )
}
