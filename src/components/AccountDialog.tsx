import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { BrandLogo } from './BrandLogo'
import { AccountMenu } from './AccountMenu'
import { FriendForm, type InviteSummary } from './FriendForm'
import sadCharacter from '../assets/sad-character.gif'
import './account.css'

type App = { slug: string; name: string; connected: boolean; needsSetup?: boolean }
type Pairing = { port: number; state: string; challenge: string }
type Screen = 'welcome' | 'signup' | 'email' | 'login'
const desktopLink = 'myalter://sign-in'

function returnToDesktop(desktop: Pairing, result: 'declined' | 'waitlist' | { code: string }) {
  const target = new URL('http://127.0.0.1:' + desktop.port + '/callback')
  target.searchParams.set('state', desktop.state)
  if (typeof result === 'string') target.searchParams.set('result', result)
  else target.searchParams.set('code', result.code)
  location.replace(target.href)
}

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

const rawResult = location.pathname === '/desktop'
  ? new URLSearchParams(location.hash.slice(1)).get('result')
  : location.pathname === '/signup' ? location.hash.slice(1) : ''
const [result, resultReason] = (rawResult ?? '').split(':', 2)
if (location.pathname === '/signup') history.replaceState(null, '', '/signup')
export const desktopRequest = pairing()
if (desktopRequest && result === 'denied') returnToDesktop(desktopRequest, 'declined')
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
  if (path === 'redeem-invite' && !response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new InviteError(body?.error || 'Invalid, used, or expired invitation code.')
  }
  if (path.startsWith('workos/') && !response.ok) {
    if (response.status >= 500)
      throw new InviteError('Sign-in is temporarily unavailable. Please try again later.')
    if (response.status === 429)
      throw new InviteError('Too many attempts. Please wait before trying again.')
    if (response.status === 409)
      throw new InviteError('This account already exists. Log in to continue.')
    if (response.status === 403)
      throw new InviteError('Open the main website to sign in.')
    const isInviteAttempt =
      path === 'workos/check' || (data as { intent?: string } | undefined)?.intent === 'signup'
    throw new InviteError(
      isInviteAttempt
        ? 'Check your invitation and email. Used or expired invitations won’t work.'
        : 'Could not start sign-in. Please try again.',
    )
  }
  if (response.status === 401) throw new Expired()
  if (path.startsWith('friends') && !response.ok) {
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
  welcome,
  accepting,
  codeEntry,
  onShareWaitlist,
  onAccount,
  onOpenConnections,
  onClose,
  onJoinWaitlist,
}: {
  desktop?: Pairing | null
  welcome: boolean
  accepting: boolean
  codeEntry: boolean
  onShareWaitlist: () => void
  onAccount: (signedIn: boolean) => void
  onOpenConnections?: () => void
  onClose: () => void
  onJoinWaitlist: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [screen, setScreen] = useState<Screen>(welcome ? 'welcome' : codeEntry ? 'signup' : 'login')
  const [account, setAccount] = useState('')
  const [inviting, setInviting] = useState(false)
  const [enteredCode, setEnteredCode] = useState('')
  const friend = accepting ? 'accept' : inviting ? 'send' : undefined
  const isEmailInvite =
    enteredCode.trim().startsWith('mf_') ||
    /^[A-HJ-NP-Z2-9]{8}$/i.test(enteredCode.trim().replace(/[\s-]+/g, ''))
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [apps, setApps] = useState<App[]>([])
  const [search, setSearch] = useState('')
  const [confirm, setConfirm] = useState('')
  const [link, setLink] = useState('')
  const [pending, setPending] = useState('')
  const sequence = useRef(0)
  const joined = !!account && welcome && result === 'launch'
  const launched = useRef(false)
  const started = useRef(false)
  const [openDesktop, setOpenDesktop] = useState(
    () => result === 'launch' || (result !== 'joined' && desktop === undefined && window.matchMedia('(pointer: fine)').matches),
  )
  const directory = !!account && desktop === undefined && !friend && !joined
  const showWelcome = loaded && !account && !friend && desktop !== null && screen === 'welcome'
  const isOutcome = showWelcome && (result === 'expired' || result === 'denied')
  const [summary, setSummary] = useState<InviteSummary>()
  const [receipt, setReceipt] = useState('')
  const [uninvited, setUninvited] = useState<{
    name: string | null
    email: string | null
    avatar: string | null
  } | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [redeemCode, setRedeemCode] = useState('')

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

  useEffect(() => {
    if (!loaded || account || !isOutcome || result !== 'denied') return
    let active = true
    api<{ name: string | null; email: string | null; avatar?: string | null }>('uninvited')
      .then((info) => {
        if (active && (info.name || info.email)) {
          setUninvited({ name: info.name, email: info.email, avatar: info.avatar ?? null })
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [loaded, account, isOutcome])

  const authenticate = useCallback((email?: string, invite?: string, forceSwitch = false) => {
    let switchAccount = forceSwitch
    if (!invite && !switchAccount) {
      try {
        if (sessionStorage.getItem('myalter-switch-account') === '1') {
          switchAccount = true
          sessionStorage.removeItem('myalter-switch-account')
        }
      } catch {
        // ignore storage errors
      }
    }
    void run('workos', async () => {
      const { url } = await api<{ url: string }>('workos/start', '', {
        intent: invite ? 'signup' : 'login',
        code: invite,
        email,
        desktop,
        launch: openDesktop,
        switchAccount: switchAccount || undefined,
      })
      const target = new URL(url)
      if (target.origin !== 'https://api.workos.com' ||
          target.pathname !== '/user_management/authorize' || target.username || target.password)
        throw new Error('Unexpected authentication provider')
      window.location.assign(target.href)
    })
  }, [desktop, openDesktop, run])

  const logoutUninvited = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await api('workos/logout', '', {})
      try {
        sessionStorage.setItem('myalter-switch-account', '1')
      } catch {
        // ignore storage errors
      }
    } catch {
      // still clear local state and close back to home
    } finally {
      setUninvited(null)
      setRedeemCode('')
      setLoggingOut(false)
      onClose()
    }
  }

  const redeemInvite = () => {
    const code = redeemCode.trim()
    if (!code) {
      setError('Enter your invitation code.')
      return
    }
    void run('redeem', async () => {
      const res = await api<{ account: string }>('redeem-invite', '', { code })
      setUninvited(null)
      setRedeemCode('')
      identify(res.account)
      if (onOpenConnections) onOpenConnections()
    })
  }

  useEffect(() => {
    if (!loaded || account || friend || screen !== 'login' || started.current || error) return
    started.current = true
    authenticate()
  }, [account, authenticate, error, friend, loaded, screen])

  useEffect(() => {
    if (!joined || !openDesktop || launched.current) return
    launched.current = true
    // Browsers may require a click. The same link remains available below.
    try {
      window.location.assign(desktopLink)
    } catch {
      setOpenDesktop(false)
    }
  }, [joined, openDesktop])

  function submitFriend(email: string) {
    if (friend === 'accept') return authenticate(email, friendToken)
    setReceipt('')
    void run('friend', async () => {
      const result = await api<{ preview: boolean; summary: InviteSummary }>('friends', account, { email })
      setSummary(result.summary)
      setReceipt(result.preview ? 'Invitation saved to the local test inbox.' : 'Invitation sent to ' + email + '.')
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
    if (directory && onOpenConnections) onOpenConnections()
  }, [directory, onOpenConnections])

  useEffect(() => {
    if (directory && !onOpenConnections) void refresh(false)
  }, [directory, onOpenConnections, refresh])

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

  function changeScreen(next: Screen) {
    started.current = false
    setEnteredCode('')
    setError('')
    setScreen(next)
  }

  function close() {
    if (desktop) returnToDesktop(desktop, 'declined')
    else onClose()
  }

  function waitlist() {
    if (desktop) returnToDesktop(desktop, 'waitlist')
    else onJoinWaitlist()
  }

  function heading() {
    if (!loaded) return 'MyAlter'
    if (desktop === null) return 'Start from MyAlter desktop'
    if (showWelcome && result === 'denied') return 'MyAlter is invite-only'
    if (showWelcome && result === 'expired') return 'Sign-in couldn’t finish'
    if (joined || showWelcome) return 'Welcome to MyAlter'
    if (friend === 'send') return 'Invite a friend'
    if (friend === 'accept') return 'You’re invited'
    if (directory) return 'Connections'
    if (account) return 'Connect MyAlter desktop'
    if (screen === 'signup') return 'Enter your invitation code'
    return screen === 'email' ? 'Create your account' : 'Log in to MyAlter'
  }

  const launchOption = desktop === undefined && (
    <label className="desktop-launch-option">
      <input
        type="checkbox"
        checked={openDesktop}
        disabled={!!busy}
        onChange={(e) => setOpenDesktop(e.target.checked)}
      />
      Open MyAlter desktop after signup
    </label>
  )

  return (
    <dialog
      ref={dialog}
      aria-labelledby="account-heading"
      className={
        'waitlist-card account-dialog' +
        (directory ? ' directory' : ' account-entry') +
        (isOutcome ? ' account-outcome' : '')
      }
      data-page={(welcome || accepting) && !directory && !inviting}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <button
        type="button"
        className="waitlist-close"
        aria-label="Close"
        onClick={close}
        disabled={!!busy && busy !== 'refresh'}
      >
        ×
      </button>
      {isOutcome && result === 'denied' && uninvited && (
        <div className="outcome-account-corner">
          <AccountMenu
            name={uninvited.name}
            email={uninvited.email}
            avatar={uninvited.avatar}
            badge="uninvited"
            loggingOut={loggingOut}
            onLogout={() => void logoutUninvited()}
          />
        </div>
      )}
      {directory || friend === 'send' ? (
        <div className="letter-kicker kicker-brand"><BrandLogo size={15} /> my alter · early access</div>
      ) : isOutcome ? (
        <div className="account-mascot-wrap" aria-hidden="true">
          <img
            src={sadCharacter}
            alt=""
            className="account-mascot"
          />
        </div>
      ) : (
        <BrandLogo size={showWelcome || joined ? 64 : 44} className="account-mark" />
      )}
      <h2 id="account-heading" className="mini-modal-title" aria-live="polite">{heading()}</h2>
      {!loaded ? (
        <p role="status">Checking your session…</p>
      ) : desktop === null ? (
        <p>Start again from MyAlter on this computer. Open Settings → General → Sign in.</p>
      ) : showWelcome ? (
        <div className="account-options">
          <p className="mini-modal-copy">
            {result === 'denied'
              ? uninvited
                ? 'Enter your invite code to unlock access, or switch to an invited email.'
                : 'This account doesn’t have access yet. Log in first to enter your invite code, or join the waitlist.'
              : result === 'expired'
              ? 'Your sign-in session expired or couldn’t be completed. Please try again.'
              : desktop
              ? 'Sign in or use your invitation to get started. You’ll confirm access before returning to the desktop app.'
              : 'Your personal AI coworker. Use your invitation to create an account and get started.'}
          </p>
          {import.meta.env.DEV && result === 'expired' && resultReason && (
            <small className="account-debug-reason">Reason: {resultReason}</small>
          )}
          {result === 'denied' ? (
            <>
              {uninvited ? (
                <form
                  className="outcome-invite-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    redeemInvite()
                  }}
                >
                  <label className="sr-only" htmlFor="post-auth-invite-code">
                    Invitation code
                  </label>
                  <input
                    id="post-auth-invite-code"
                    type="text"
                    autoFocus
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={67}
                    placeholder="Enter 8-character invite code"
                    value={redeemCode}
                    disabled={!!busy}
                    onChange={(e) => {
                      setRedeemCode(e.target.value)
                      if (error) setError('')
                    }}
                  />
                  <button className="waitlist-submit" type="submit" disabled={!!busy}>
                    {busy === 'redeem' ? 'Checking…' : 'Unlock access'}{' '}
                    {busy !== 'redeem' && <span aria-hidden="true">→</span>}
                  </button>
                </form>
              ) : (
                <button className="waitlist-submit" onClick={() => changeScreen('login')}>
                  Log in <span aria-hidden="true">→</span>
                </button>
              )}
              <button
                className="secondary-btn account-outcome-secondary"
                onClick={() => {
                  try {
                    sessionStorage.setItem('myalter-switch-account', '1')
                  } catch {
                    // ignore storage errors
                  }
                  changeScreen('login')
                }}
              >
                Log in with a different account
              </button>
              <button className="account-text account-outcome-subtle" onClick={waitlist}>
                Join the waitlist
              </button>
            </>
          ) : result === 'expired' ? (
            <>
              <button className="waitlist-submit" onClick={() => changeScreen('login')}>
                Try again{' '}
                <svg
                  className="outcome-retry-icon"
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <path d="M21 3v6h-6" />
                </svg>
              </button>
              <button
                className="secondary-btn account-outcome-secondary"
                onClick={() => changeScreen('signup')}
              >
                Sign up with an invitation <span aria-hidden="true">→</span>
              </button>
              <button
                className="account-text account-outcome-link"
                onClick={() => changeScreen('login')}
              >
                Log in to an existing account
              </button>
              <button className="account-text account-outcome-subtle" onClick={waitlist}>
                Join the waitlist
              </button>
            </>
          ) : (
            <>
              <button className="waitlist-submit" onClick={() => changeScreen('signup')}>
                Sign up with an invitation <span aria-hidden="true">→</span>
              </button>
              <button
                className={'secondary-btn' + (isOutcome ? ' account-outcome-secondary' : '')}
                onClick={() => {
                  try {
                    if (isOutcome) sessionStorage.setItem('myalter-switch-account', '1')
                  } catch {
                    // ignore storage errors
                  }
                  changeScreen('login')
                }}
              >
                {isOutcome ? 'Log in with a different account' : 'Log in to an existing account'}
              </button>
              <button
                className={'account-text' + (isOutcome ? ' account-outcome-subtle' : '')}
                onClick={waitlist}
              >
                Join the waitlist
              </button>
            </>
          )}
        </div>
      ) : joined ? (
        <div className="account-options">
          <p className="mini-modal-copy">
            {openDesktop
              ? 'Your account is ready. Confirm access in your browser to finish connecting this computer.'
              : 'Your account is ready. Open MyAlter to connect this computer, or stay here to manage your apps.'}
          </p>
          <a className="waitlist-submit open-desktop" href={desktopLink}>Open MyAlter desktop <span aria-hidden="true">↗</span></a>
          <button
            className="account-text"
            onClick={() => (onOpenConnections ? onOpenConnections() : onClose())}
          >
            Continue on the website
          </button>
          <small>If the app doesn’t open, choose Settings → General → Sign in in MyAlter.</small>
        </div>
      ) : friend === 'accept' && account ? (
        <p>
          This browser is already signed in. To accept an invitation for another account, open the
          email link in a private window.
        </p>
      ) : friend === 'accept' && !/^(?:[A-HJ-NP-Z2-9]{8}|mf_(?:[a-f0-9]{32}|[a-f0-9]{64}))$/i.test(friendToken) ? (
        <p>Open the full invitation link from your email to continue.</p>
      ) : friend && (account || friend === 'accept') ? (
        <>
          <FriendForm
            mode={friend}
            busy={busy}
            summary={summary}
            receipt={receipt}
            onSubmit={submitFriend}
            launchOption={friend === 'accept' ? launchOption : null}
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
      ) : !account && screen === 'login' ? (
        <div className="account-options">
          <p className="mini-modal-copy">
            {busy ? 'Opening WorkOS…' : 'Sign in with Google or a code sent to your email.'}
          </p>
          <button className="waitlist-submit" disabled={!!busy} onClick={() => authenticate()}>
            Continue to sign in <span aria-hidden="true">→</span>
          </button>
          <button className="account-text" disabled={!!busy} onClick={() => changeScreen('signup')}>
            Have an invitation? Sign up
          </button>
          <button className="account-text" disabled={!!busy} onClick={waitlist}>Join the waitlist</button>
        </div>
      ) : !account ? (
        <form
          className="waitlist-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (busy) return
            const code = enteredCode.trim()
            if (screen === 'email') {
              const email = String(new FormData(e.currentTarget).get('email') ?? '').trim()
              authenticate(email, code)
              return
            }
            void run('check', async () => {
              await api('workos/check', '', { code })
              setScreen('email')
            })
          }}
        >
          {screen === 'signup' ? (
            <>
              <p className="mini-modal-copy">
                MyAlter is invite-only. Checking your code won’t use it up.
              </p>
              <div className="field-group">
                <label htmlFor="invite-code">Invitation code</label>
                <input key="code" id="invite-code" name="invite" type="text" autoComplete="one-time-code"
                  autoCapitalize="characters" spellCheck={false} required maxLength={67} value={enteredCode}
                  onChange={(event) => setEnteredCode(event.target.value)}
                  placeholder="e.g. A7K9M2X4" />
              </div>
              <button className="waitlist-submit" disabled={!!busy}>
                {busy ? 'Checking invitation…' : 'Continue →'}
              </button>
            </>
          ) : (
            <>
              <p className="mini-modal-copy">
                Invitation confirmed. Use the same email with Google or an email code on WorkOS.
              </p>
              <div className="field-group">
                <label htmlFor="friend-email">
                  {enteredCode.trim().startsWith('mf_')
                    ? 'Email that received the invitation'
                    : isEmailInvite
                      ? 'Email address (must match if invited by email)'
                      : 'Email address'}
                </label>
                <input key="email" id="friend-email" name="email" type="email" autoComplete="email"
                  maxLength={254} required placeholder="you@example.com" />
              </div>
              {launchOption}
              <button className="waitlist-submit" disabled={!!busy}>
                {busy ? 'Opening WorkOS…' : 'Continue to WorkOS →'}
              </button>
              <button type="button" className="account-text" disabled={!!busy}
                onClick={() => changeScreen('signup')}>Use a different code</button>
            </>
          )}
          <button type="button" className="account-text" disabled={!!busy}
            onClick={() => changeScreen('login')}>Already have an account? Log in</button>
          <button type="button" className="account-text" disabled={!!busy} onClick={waitlist}>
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
                  changeScreen('welcome')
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
                    returnToDesktop(desktop, { code })
                  })
                }
              >
                Allow desktop sign-in →
              </button>
              <button className="account-text decline-access" disabled={!!busy} onClick={close}>
                Don’t allow
              </button>
            </>
          ) : (
            <>
              <p className="mini-modal-copy">
                Changes apply to all your signed-in devices.{' '}
                <a href={desktopLink}>Open MyAlter desktop</a>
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
