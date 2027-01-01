import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/opendyslexic/400.css'
import '@fontsource/opendyslexic/700.css'
import './styles.css'
import { PrivacyPolicyPage, TermsOfServicePage } from './pages/LegalPages'
import { ConnectionsPage } from './pages/ConnectionsPage'
import { WaitlistModal } from './components/WaitlistModal'
import { InviteShareModal } from './components/HeaderModals'
import { AccountDialog, desktopRequest } from './components/AccountDialog'
import { AccountMenu } from './components/AccountMenu'
import { BrandLogo } from './components/BrandLogo'
import { TypedText, useTypedSequence } from './components/TypedText'
import { postWebsiteApi } from './lib/websiteApi'

type Route = 'home' | 'connections' | 'privacy' | 'terms'
type Theme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'myalter-theme'
const SIGNED_IN_HINT = 'myalter-check-session'
const REF_STORAGE_KEY = 'myalter-ref'
const TRACKED_QUERY_KEY = 'myalter-tracked-query'
const accountRoutes = ['/desktop', '/invite', '/signup', '/login']
const dashboardPaths = ['/dashboard', '/connections', '/connectors']
const TYPED_PHRASES = [
  'MyAlter',
  'Talk or type',
  'in the background',
  'running multiple tasks at once,',
] as const

function getInitialTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light'
      ? 'light'
      : 'dark'
  } catch {
    return 'dark'
  }
}

function getInitialReferralToken(): string | null {
  if (accountRoutes.includes(location.pathname)) return null
  try {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get('ref') || params.get('invite')
    if (fromUrl && fromUrl.trim()) {
      const cleaned = fromUrl.trim().slice(0, 64)
      window.sessionStorage.setItem(REF_STORAGE_KEY, cleaned)
      return cleaned
    }
    return window.sessionStorage.getItem(REF_STORAGE_KEY)
  } catch {
    return null
  }
}

function resolveRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase()
  const target = path || hash

  if (target === 'dashboard' || target === 'connections' || target === 'connectors')
    return 'connections'
  if (target === 'privacy' || target === 'privacy-policy') return 'privacy'
  if (target === 'terms' || target === 'terms-of-service') return 'terms'
  return 'home'
}

const ROUTE_TITLES: Record<Route, string> = {
  home: 'My Alter — a little more room for you',
  connections: 'Dashboard — My Alter',
  privacy: 'Privacy Policy — My Alter',
  terms: 'Terms of Service — My Alter',
}

function App() {
  const [route, setRoute] = useState<Route>(resolveRoute)
  const typed = useTypedSequence(TYPED_PHRASES, { enabled: route === 'home' })
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [referralToken] = useState<string | null>(getInitialReferralToken)

  const [isWaitlistOpen, setIsWaitlistOpen] = useState(location.pathname === '/' && location.hash === '#waitlist')
  const [isLoginOpen, setIsLoginOpen] = useState(accountRoutes.includes(location.pathname))
  const [codeEntry, setCodeEntry] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [sessionChecked, setSessionChecked] = useState(false)
  const [profile, setProfile] = useState<{
    account: string
    name: string | null
    email: string | null
    avatar: string | null
  } | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [sessionTick, setSessionTick] = useState(0)
  const accountChanged = React.useCallback((active: boolean) => {
    setSignedIn(active)
    if (!active) setProfile(null)
    try {
      if (active) localStorage.setItem(SIGNED_IN_HINT, '1')
      else localStorage.removeItem(SIGNED_IN_HINT)
    } catch {
      // Account access still works if browser storage is disabled.
    }
  }, [])

  // Only returning members need a session check on the public homepage.
  useEffect(() => {
    if (route !== 'home' || isLoginOpen || signedIn) {
      setSessionChecked(true)
      return
    }
    let hasHint = false
    try {
      hasHint = !!localStorage.getItem(SIGNED_IN_HINT)
    } catch {
      setSessionChecked(true)
      return
    }
    if (!hasHint) {
      setSessionChecked(true)
      return
    }
    const controller = new AbortController()
    void fetch('/account-api/session', {
      headers: { 'X-MyAlter': 'web' },
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const active = response.ok && !!(await response.json()).account
      if (!controller.signal.aborted && (active || response.status === 401)) accountChanged(active)
    }).catch(() => { }).finally(() => {
      if (!controller.signal.aborted) setSessionChecked(true)
    })
    return () => controller.abort()
  }, [route, isLoginOpen, signedIn, accountChanged])

  // Load the signed-in member's display name and email for the top header.
  useEffect(() => {
    if (!signedIn) {
      setProfile(null)
      return
    }
    const controller = new AbortController()
    void fetch('/account-api/me', {
      headers: { 'X-MyAlter': 'web' },
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (controller.signal.aborted) return
        if (response.status === 401) {
          accountChanged(false)
          return
        }
        if (!response.ok) return
        const data = (await response.json()) as {
          account: string
          name: string | null
          email: string | null
          avatar?: string | null
        }
        if (!controller.signal.aborted && data.account) {
          setProfile({ ...data, avatar: data.avatar ?? null })
        }
      })
      .catch(() => { })
    return () => controller.abort()
  }, [signedIn, accountChanged])

  const [isShareOpen, setIsShareOpen] = useState(false)
  const [isShareLoading, setIsShareLoading] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareError, setShareError] = useState<string | null>(null)

  useEffect(() => {
    const syncRoute = () => {
      // A browser may reuse the cancelled sign-in tab. AccountDialog reads and
      // removes the one-use pairing fragment when the document starts.
      if (location.pathname === '/desktop' && new URLSearchParams(location.hash.slice(1)).has('challenge')) {
        location.reload()
        return
      }
      setRoute(resolveRoute())
    }
    window.addEventListener('hashchange', syncRoute)
    window.addEventListener('popstate', syncRoute)
    return () => {
      window.removeEventListener('hashchange', syncRoute)
      window.removeEventListener('popstate', syncRoute)
    }
  }, [])

  const explicitHome =
    route === 'home' && new URLSearchParams(window.location.search).get('home') === '1'
  const showWatermark =
    route !== 'connections' &&
    !isLoginOpen &&
    !accountRoutes.includes(location.pathname) &&
    !(route === 'home' && (signedIn || !sessionChecked) && !explicitHome)

  useEffect(() => {
    document.title = ROUTE_TITLES[route]
    document.body.dataset.page = route
    document.documentElement.setAttribute('data-watermark', showWatermark ? 'on' : 'off')
  }, [route, showWatermark])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#17171a' : '#eee9e3')
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  useEffect(() => {
    const queryString = window.location.search
    if (accountRoutes.includes(location.pathname) || !queryString) return

    try {
      if (window.sessionStorage.getItem(TRACKED_QUERY_KEY) === queryString) {
        return
      }
    } catch {
      // ignore storage errors
    }

    const params = new URLSearchParams(queryString)
    const token =
      params.get('ref') ||
      params.get('invite') ||
      params.get('utm_source') ||
      ''

    void postWebsiteApi('/api/share/track', {
      token,
      queryString,
      referrer: document.referrer || undefined,
    })
      .then(() => {
        try {
          window.sessionStorage.setItem(TRACKED_QUERY_KEY, queryString)
        } catch {
          // ignore storage errors
        }
      })
      .catch(() => {
        // non-blocking attribution tracking
      })
  }, [])

  const navigate = React.useCallback(
    (next: Route, opts?: { explicitHome?: boolean }) => {
      const path =
        next === 'home'
          ? opts?.explicitHome
            ? '/?home=1'
            : '/'
          : next === 'connections'
            ? dashboardPaths.includes(location.pathname)
              ? location.pathname
              : '/dashboard'
            : '/' + next
      if (location.pathname + location.search !== path) history.pushState(null, '', path)
      setRoute(next)
    },
    [],
  )

  const openConnections = React.useCallback(() => {
    setIsLoginOpen(false)
    setCodeEntry(false)
    navigate('connections')
  }, [navigate])

  useEffect(() => {
    if (!signedIn || route !== 'home' || isLoginOpen || accountRoutes.includes(location.pathname))
      return
    if (new URLSearchParams(window.location.search).get('home') === '1') return
    if (location.pathname === '/') openConnections()
  }, [signedIn, route, isLoginOpen, openConnections])

  const closeAccount = () => {
    if (accountRoutes.includes(location.pathname)) history.replaceState(null, '', '/')
    setIsLoginOpen(false)
    setCodeEntry(false)
  }

  const handleOpenShare = async () => {
    closeAccount()
    setIsShareOpen(true)
    if (shareUrl) return

    setShareError(null)
    setIsShareLoading(true)
    try {
      const data = await postWebsiteApi<{ token: string; shareUrl: string }>(
        '/api/share/create',
        {},
      )
      setShareUrl(data.shareUrl)
    } catch (err) {
      setShareError(
        err instanceof Error
          ? err.message
          : 'Could not generate a share link right now.',
      )
    } finally {
      setIsShareLoading(false)
    }
  }

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await fetch('/account-api/workos/logout', {
        method: 'POST',
        headers: { 'X-MyAlter': 'web' },
        credentials: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
      })
      try {
        sessionStorage.setItem('myalter-switch-account', '1')
      } catch {
        // ignore storage errors
      }
    } catch {
      // Clear local UI state even if the network drops during sign-out.
    } finally {
      accountChanged(false)
      setSessionTick((t) => t + 1)
      setLoggingOut(false)
      if (route === 'connections') navigate('home')
    }
  }

  return (
    <div className={route === 'home' ? 'page-shell' : 'page-shell page-shell--legal'}>
      {(route === 'home' || route === 'connections') && (
        <header className="site-header">
          <a
            className="brand"
            href={signedIn ? '/dashboard' : '/'}
            aria-label={signedIn ? 'MyAlter dashboard' : 'MyAlter home'}
            onClick={(e) => {
              e.preventDefault()
              navigate(signedIn ? 'connections' : 'home')
            }}
          >
            <BrandLogo className="brand-logo" size={24} />
            <span className="brand-name">MyAlter</span>
          </a>
          <nav className="header-links" aria-label="Main navigation">
            {signedIn ? (
              <div className="header-account">
                {route !== 'connections' && (
                  <button
                    type="button"
                    className="header-link-btn header-link-btn--muted"
                    onClick={() => navigate('connections')}
                  >
                    Dashboard
                  </button>
                )}
                <AccountMenu
                  name={profile?.name ?? null}
                  email={profile?.email ?? profile?.account ?? null}
                  avatar={profile?.avatar ?? null}
                  badge="member"
                  navLabel={route === 'connections' ? 'Home' : 'Dashboard'}
                  onNavigate={() =>
                    route === 'connections'
                      ? navigate('home', { explicitHome: true })
                      : navigate('connections')
                  }
                  loggingOut={loggingOut}
                  onLogout={() => void handleLogout()}
                />
              </div>
            ) : route === 'connections' ? (
              <button
                type="button"
                className="header-link-btn"
                onClick={() => navigate('home')}
              >
                Home
              </button>
            ) : (
              <button
                type="button"
                className="header-link-btn"
                onClick={() => setIsLoginOpen(true)}
              >
                Log in
              </button>
            )}
          </nav>
        </header>
      )}

      <main id="home" className="main-content">
        {route === 'connections' ? (
          <ConnectionsPage
            key={sessionTick}
            profile={profile}
            theme={theme}
            onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
            loggingOut={loggingOut}
            onLogout={() => void handleLogout()}
            onAccount={accountChanged}
            onOpenLogin={(withCode) => {
              setCodeEntry(!!withCode)
              setIsLoginOpen(true)
            }}
            onJoinWaitlist={() => setIsWaitlistOpen(true)}
            onShareWaitlist={() => {
              void handleOpenShare()
            }}
          />
        ) : route === 'privacy' ? (
          <PrivacyPolicyPage />
        ) : route === 'terms' ? (
          <TermsOfServicePage />
        ) : (
          <section className="intro" aria-label="About My Alter">
            <p className="highlight lead">
              Your personal AI coworker.<br />
              You focus. <TypedText className="tone-accent" text={TYPED_PHRASES[0]} count={typed.counts[0]} active={typed.activeIndex === 0} /> handles&nbsp;the&nbsp;rest.
            </p>
            <p className="highlight">
              <TypedText className="tone-sky" text={TYPED_PHRASES[1]} count={typed.counts[1]} active={typed.activeIndex === 1} /> from anywhere on your desktop. MyAlter works quietly <TypedText className="tone-mint" text={TYPED_PHRASES[2]} count={typed.counts[2]} active={typed.activeIndex === 2} /> across your computer, connected apps, and the cloud.
            </p>
            <p className="highlight">
              From checking emails and managing your schedule to organizing files, creating reminders, and <TypedText className="tone-amber" text={TYPED_PHRASES[3]} count={typed.counts[3]} active={typed.activeIndex === 3} /> MyAlter helps you get things done without breaking your flow.
            </p>
            <p className="highlight">
              No extra tabs. No complicated dashboard. Just ask.
            </p>
            <div className="intro-actions">
              <button
                type="button"
                className="primary-link"
                onClick={() => setIsWaitlistOpen(true)}
              >
                Join the waitlist <span aria-hidden="true">→</span>
              </button>
            </div>
          </section>
        )}
      </main>

      {(route !== 'connections' || !signedIn) && (
        <footer className="site-footer">
          <div className="footer-main">
            <span className="highlight copyright">Copyright © 2026 My Alter</span>
            <nav className="footer-links" aria-label="Footer navigation">
              <a className="highlight" href="mailto:hello@myalter.dev?subject=Blog">Blog</a>
              <a
                className="highlight"
                href="/privacy"
                aria-current={route === 'privacy' ? 'page' : undefined}
              >
                Privacy policy
              </a>
              <a
                className="highlight"
                href="/terms"
                aria-current={route === 'terms' ? 'page' : undefined}
              >
                Terms of service
              </a>
              <a className="highlight" href="mailto:support@myalter.dev?subject=Support">Support</a>
            </nav>
          </div>

          <button
            type="button"
            className="theme-toggle"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </footer>
      )}

      <WaitlistModal
        isOpen={isWaitlistOpen}
        referralToken={referralToken}
        onClose={() => {
          if (location.hash === '#waitlist') history.replaceState(null, '', '/')
          setIsWaitlistOpen(false)
        }}
      />

      {isLoginOpen && <AccountDialog
        desktop={location.pathname === '/desktop' ? desktopRequest : undefined}
        welcome={location.pathname === '/signup' || location.pathname === '/desktop'}
        accepting={location.pathname === '/invite'}
        codeEntry={codeEntry}
        onShareWaitlist={handleOpenShare}
        onAccount={accountChanged}
        onOpenConnections={openConnections}
        onClose={closeAccount}
        onJoinWaitlist={() => {
          closeAccount()
          setIsWaitlistOpen(true)
        }}
      />}

      <InviteShareModal
        isOpen={isShareOpen}
        isLoading={isShareLoading}
        shareUrl={shareUrl}
        error={shareError}
        onRetry={() => {
          void handleOpenShare()
        }}
        onClose={() => setIsShareOpen(false)}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
