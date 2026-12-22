import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { BrandLogo } from './BrandLogo'
import { FriendForm, type InviteSummary } from './FriendForm'
import './account.css'

type App = { slug: string; name: string; connected: boolean; needsSetup?: boolean }
type Pairing = { port: number; state: string; challenge: string }

function pairing(): Pairing | null {
  if (location.pathname !== '/desktop') return null
  const params = new URLSearchParams(location.hash.slice(1))
  history.replaceState(null, '', '/desktop')
  const port = Number(params.get('port'))
  const state = params.get('state') ?? ''
  const challenge = params.get('challenge') ?? ''
  if (
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    !/^[a-f0-9]{48}$/.test(state) ||
    !/^[A-Za-z0-9_-]{43}$/.test(challenge)
  )
    return null
  return { port, state, challenge }
}

export const desktopRequest = pairing()
// Read the fragment before rendering. Never send it to attribution or save it in browser storage.
const friendToken = location.pathname === '/invite' ? location.hash.slice(1) : ''
if (location.pathname === '/invite') history.replaceState(null, '', '/invite')

class Expired extends Error {}
class AppsUnavailable extends Error {}
class InviteError extends Error {}

async function api<T>(
  path: string,
  account = '',
  data?: object,
  method = data ? 'POST' : 'GET',
): Promise<T> {
  const response = await fetch('/account-api/' + path, {
    method,
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-MyAlter': 'web',
      'X-MyAlter-Account': account,
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(20000),
  })
  if (response.status === 401 && path !== 'redeem') throw new Expired()
  if (path.startsWith('friends') && !response.ok) {
    if (path === 'friends/accept') {
      throw new InviteError(
        response.status === 409
          ? 'This browser is already signed in. Please open your invitation in a private window.'
          : 'Check the email address. If this link was used or expired, ask for a new invitation.',
      )
    }
    if (response.status === 409)
      throw new InviteError(
        'This address may already be invited, or all your spots are taken. Reopen this window to check.',
      )
    if (response.status === 400) throw new InviteError('Please enter a valid email address.')
    throw new InviteError('Could not send the invitation. Please try again later.')
  }
  if (response.status === 503 && path.startsWith('apps')) throw new AppsUnavailable()
  if (!response.ok) throw new Error('Request unavailable')
  return response.json() as Promise<T>
}

export function AccountDialog({
  desktop,
  accepting,
  codeEntry,
  onShareWaitlist,
  onAccount,
  onClose,
  onJoinWaitlist,
}: {
  desktop?: Pairing | null
  accepting: boolean
  codeEntry: boolean
  onShareWaitlist: () => void
  onAccount: (signedIn: boolean) => void
  onClose: () => void
  onJoinWaitlist: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [account, setAccount] = useState('')
  const [inviting, setInviting] = useState(false)
  const [enteredCode, setEnteredCode] = useState('')
  const friend = accepting ? 'accept' : inviting ? 'send' : undefined
  const isEmailInvite = enteredCode.trim().startsWith('mf_')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [apps, setApps] = useState<App[]>([])
  const [search, setSearch] = useState('')
  const [confirm, setConfirm] = useState('')
  const [link, setLink] = useState('')
  const [pending, setPending] = useState('')
  const sequence = useRef(0)
  const [joined, setJoined] = useState(false)
  const directory = !!account && desktop === undefined && !friend && !joined
  const [summary, setSummary] = useState<InviteSummary>()
  const [receipt, setReceipt] = useState('')

  const identify = useCallback(
    (name: string) => {
      setAccount(name)
      setEnteredCode('')
      setInviting(false)
      setReceipt('')
      setSummary(undefined)
      onAccount(!!name)
      setApps([])
      setLink('')
      setPending('')
      setConfirm('')
      setError('')
    },
    [onAccount],
  )

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    let active = true
    api<{ account: string }>('session')
      .then((result) => {
        if (active) identify(result.account)
      })
      .catch((e) => {
        if (!active) return
        identify('')
        if (!(e instanceof Expired))
          setError('Could not check your session. Check your connection and reopen this window.')
      })
      .finally(() => {
        if (active) setLoaded(true)
      })
    return () => {
      active = false
      sequence.current++
      el.close()
    }
  }, [identify])

  const run = useCallback(
    async (action: string, work: () => Promise<void>) => {
      const id = ++sequence.current
      setBusy(action)
      setError('')
      try {
        await work()
      } catch (e) {
        if (sequence.current !== id) return
        if (e instanceof Expired) {
          identify('')
          setError('Your session changed. Reopen this window to sign in.')
        } else if (e instanceof InviteError) {
          setError(e.message)
        } else if (e instanceof AppsUnavailable) {
          setError(
            'Connected apps are unavailable on this server. You can still sign in to the desktop.',
          )
        } else if (action === 'redeem') {
          setError('Could not sign in. Check your connection and use a valid, unused invitation.')
        } else {
          setError('Could not complete this request. Check your connection and try again.')
        }
      } finally {
        if (id === sequence.current) setBusy('')
      }
    },
    [identify],
  )

  const checkInvites = useCallback(() => {
    if (friend !== 'send' || !account) return
    void run('summary', async () => {
      const id = sequence.current
      const current = await api<InviteSummary>('friends', account)
      if (id === sequence.current) setSummary(current)
    })
  }, [friend, account, run])

  useEffect(checkInvites, [checkInvites])

  // Recheck once at the next expiry or when returning to the open form.
  useEffect(() => {
    if (friend !== 'send' || !account || !summary?.pending || busy) return
    window.addEventListener('focus', checkInvites)
    const delay = (summary.nextExpiry ?? 0) - Date.now()
    const timer = delay > 0 ? window.setTimeout(checkInvites, delay + 500) : undefined
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', checkInvites)
    }
  }, [friend, account, summary, busy, checkInvites])

  function submitFriend(email: string, code?: string) {
    setReceipt('')
    void run('friend', async () => {
      if (friend === 'accept' || code) {
        const result = await api<{ account: string }>('friends/accept', '', {
          email,
          token: code || friendToken,
        })
        setJoined(desktop === undefined)
        identify(result.account)
      } else {
        const result = await api<{ preview: boolean; summary: InviteSummary }>('friends', account, {
          email,
        })
        setSummary(result.summary)
        setReceipt(
          result.preview
            ? 'Invitation saved to the local test inbox.'
            : 'Invitation sent to ' + email + '.',
        )
      }
    })
  }

  const refresh = useCallback(
    (force: boolean, connecting = '') =>
      run('refresh', async () => {
        const id = sequence.current
        const result = await api<{ apps: App[] }>('apps' + (force ? '?refresh=1' : ''), account)
        if (id !== sequence.current) return
        setApps(result.apps)
        if (connecting && result.apps.some((app) => app.slug === connecting && app.connected)) {
          setPending('')
          setLink('')
        }
      }),
    [account, run],
  )

  useEffect(() => {
    if (directory) void refresh(false)
  }, [directory, refresh])

  const checkOnReturn = useEffectEvent(() => {
    if (!busy) void refresh(true, pending)
  })

  useEffect(() => {
    if (!pending) return
    const returned = () => checkOnReturn()
    window.addEventListener('focus', returned, { once: true })
    return () => window.removeEventListener('focus', returned)
  }, [pending])

  function change(app: App) {
    if (app.connected && confirm !== app.slug) {
      setConfirm(app.slug)
      return
    }
    setConfirm('')
    const tab = app.connected ? null : window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    void run(app.slug, async () => {
      const path = 'apps/' + encodeURIComponent(app.slug)
      if (app.connected) {
        await api(path, account, undefined, 'DELETE')
        setApps((items) =>
          items.map((item) => (item.slug === app.slug ? { ...app, connected: false } : item)),
        )
        return
      }
      try {
        const { url } = await api<{ url: string }>(path + '/connect', account, {})
        const target = new URL(url)
        if (target.origin !== 'https://connect.composio.dev' || target.username || target.password)
          throw new Error()
        setPending(app.slug)
        if (tab && !tab.closed) {
          setLink('')
          tab.location.replace(target.href)
        } else setLink(target.href)
      } catch (e) {
        tab?.close()
        throw e
      }
    })
  }

  const visible = apps
    .filter((app) => app.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(b.connected) - Number(a.connected) || a.name.localeCompare(b.name))

  return (
    <dialog
      ref={dialog}
      aria-labelledby="account-heading"
      className={'waitlist-card account-dialog' + (directory ? ' directory' : '')}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <button
        type="button"
        className="waitlist-close"
        aria-label="Close"
        onClick={onClose}
        disabled={!!busy && busy !== 'refresh'}
      >
        ×
      </button>
      <div className="letter-kicker kicker-brand">
        <BrandLogo size={15} /> my alter · early access
      </div>
      <h2 id="account-heading" className="mini-modal-title">
        {joined
          ? 'Welcome to MyAlter'
          : friend === 'send'
            ? 'Invite a friend'
            : friend === 'accept'
              ? 'You’re invited'
              : directory
                ? 'Connections'
                : desktop !== undefined
                  ? 'Connect MyAlter desktop'
                  : codeEntry
                    ? 'Enter your invitation code'
                    : 'Log in to MyAlter'}
      </h2>
      {!loaded ? (
        <p role="status">Checking your session…</p>
      ) : desktop === null ? (
        <p>Start again from MyAlter on this computer. Open Settings → General → Sign in.</p>
      ) : joined ? (
        <>
          <p className="mini-modal-copy">
            You’re signed in. You can now connect apps or invite friends. To use MyAlter on your
            computer, choose Settings → General → Sign in on the desktop app.
          </p>
          <button className="waitlist-submit" onClick={onClose}>
            Done
          </button>
        </>
      ) : friend === 'accept' && account ? (
        <p>
          This browser is already signed in. To accept an invitation for another account, open the
          email link in a private window.
        </p>
      ) : friend === 'accept' && !/^mf_(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(friendToken) ? (
        <p>Open the full invitation link from your email to continue.</p>
      ) : friend && (account || friend === 'accept') ? (
        <>
          <FriendForm
            mode={friend}
            busy={busy}
            summary={summary}
            receipt={receipt}
            onSubmit={submitFriend}
          />
          {inviting && (
            <div className="account-line">
              <button
                className="account-text"
                disabled={!!busy}
                onClick={() => {
                  setInviting(false)
                  setReceipt('')
                  setError('')
                }}
              >
                Back to connections
              </button>
              <button className="account-text" disabled={!!busy} onClick={onShareWaitlist}>
                Share the public waitlist
              </button>
            </div>
          )}
        </>
      ) : !account ? (
        <form
          className="waitlist-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (busy) return
            const values = new FormData(e.currentTarget)
            const code = String(values.get('invite') ?? '').trim()
            if (code.startsWith('mf_')) {
              submitFriend(String(values.get('email') ?? '').trim(), code)
              return
            }
            void run('redeem', async () => {
              const result = await api<{ account: string }>('redeem', '', { code })
              identify(result.account)
            })
          }}
        >
          <p className="mini-modal-copy">
            {codeEntry || isEmailInvite
              ? 'Use the code from your invitation to join MyAlter and sign in automatically.'
              : 'Enter a private sign-in code. If you’ve already used yours, ask MyAlter for a fresh code.'}
          </p>
          <div className="field-group">
            <label htmlFor="invite-code">Private invitation code</label>
            <input
              id="invite-code"
              name="invite"
              type="password"
              autoComplete="one-time-code"
              spellCheck={false}
              required
              maxLength={67}
              value={enteredCode}
              onChange={(event) => setEnteredCode(event.target.value)}
              placeholder="Paste your code"
            />
          </div>
          {isEmailInvite && (
            <div className="field-group">
              <label htmlFor="friend-email">Email address that received the invitation</label>
              <input
                id="friend-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                placeholder="you@example.com"
              />
            </div>
          )}
          <button className="waitlist-submit" disabled={!!busy}>
            {busy ? 'Signing in…' : isEmailInvite || codeEntry ? 'Join MyAlter →' : 'Sign in →'}
          </button>
          <button type="button" className="account-text" disabled={!!busy} onClick={onJoinWaitlist}>
            No invitation? Join the waitlist
          </button>
        </form>
      ) : (
        <>
          <div className="account-line">
            <span>
              Signed in as <strong>{account}</strong>
            </span>
            <button
              className="account-text"
              disabled={!!busy}
              onClick={() =>
                void run('logout', async () => {
                  await api('logout', account, {})
                  identify('')
                })
              }
            >
              Sign out
            </button>
          </div>
          {desktop ? (
            <>
              <p className="mini-modal-copy">
                Allow MyAlter on this computer to use your account and connected apps? Only continue
                if you started this request from the desktop app.
              </p>
              <button
                className="waitlist-submit"
                disabled={!!busy}
                onClick={() =>
                  void run('approve', async () => {
                    const { code } = await api<{ code: string }>('approve', account, {
                      challenge: desktop.challenge,
                    })
                    const target = new URL('http://127.0.0.1:' + desktop.port + '/callback')
                    target.searchParams.set('state', desktop.state)
                    target.searchParams.set('code', code)
                    location.replace(target.href)
                  })
                }
              >
                Allow desktop sign-in →
              </button>
            </>
          ) : (
            <>
              <p className="mini-modal-copy">
                Connect apps here, then sign in from Settings → General on your desktop. Changes
                apply to all your signed-in devices.
              </p>
              <button
                className="account-action invite-member"
                disabled={!!busy || !!pending}
                onClick={() => {
                  setInviting(true)
                  setError('')
                }}
              >
                Invite a friend
              </button>
              <div className="account-line field-group">
                <input
                  type="search"
                  aria-label="Search apps"
                  placeholder="Search apps"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setConfirm('')
                  }}
                />
                <button
                  className="account-text"
                  disabled={!!busy}
                  onClick={() => void refresh(true, pending)}
                >
                  Refresh
                </button>
              </div>
              {pending && (
                <p role="status">
                  {link ? (
                    <a href={link} rel="noreferrer" target="_blank">
                      Open the connection page
                    </a>
                  ) : (
                    'Finish in the new tab, then refresh if needed.'
                  )}
                </p>
              )}
              {busy === 'refresh' && <p role="status">Checking connections…</p>}
              <div className="account-apps">
                {visible.map((app) => (
                  <div className="account-line provider-line" key={app.slug}>
                    <span>
                      {app.name}
                      {app.connected && <small>Connected</small>}
                    </span>
                    {confirm === app.slug && (
                      <button className="account-text" onClick={() => setConfirm('')}>
                        Cancel
                      </button>
                    )}
                    <button
                      disabled={!!busy}
                      className="account-action"
                      onClick={() => change(app)}
                    >
                      {busy === app.slug
                        ? 'Working…'
                        : app.connected
                          ? confirm === app.slug
                            ? 'Confirm removal'
                            : 'Disconnect'
                          : app.needsSetup
                            ? 'Finish setup'
                            : 'Connect'}
                    </button>
                  </div>
                ))}
                {apps.length > 0 && !visible.length && <p>No apps match your search.</p>}
              </div>
            </>
          )}
        </>
      )}
      {error && (
        <p className="waitlist-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  )
}
