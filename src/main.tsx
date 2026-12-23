import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/opendyslexic/400.css'
import '@fontsource/opendyslexic/700.css'
import './styles.css'
import { PrivacyPolicyPage, TermsOfServicePage } from './pages/LegalPages'
import { WaitlistModal } from './components/WaitlistModal'
import { InviteShareModal } from './components/HeaderModals'
import { AccountDialog, desktopRequest } from './components/AccountDialog'
import { BrandLogo } from './components/BrandLogo'
import { TypedText } from './components/TypedText'
import { postWebsiteApi } from './lib/websiteApi'

type Route = 'home' | 'privacy' | 'terms'
type Theme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'myalter-theme'
const SIGNED_IN_HINT = 'myalter-check-session'
const REF_STORAGE_KEY = 'myalter-ref'
const TRACKED_QUERY_KEY = 'myalter-tracked-query'
const accountRoutes = ['/desktop', '/invite', '/signup']
const TYPING_LOOP_MS = 6500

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

  if (target === 'privacy' || target === 'privacy-policy') return 'privacy'
  if (target === 'terms' || target === 'terms-of-service') return 'terms'
  return 'home'
}

const ROUTE_TITLES: Record<Route, string> = {
  home: 'My Alter — a little more room for you',
  privacy: 'Privacy Policy — My Alter',
  terms: 'Terms of Service — My Alter',
}

function App() {
  const [route, setRoute] = useState<Route>(resolveRoute)
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [referralToken] = useState<string | null>(getInitialReferralToken)

  const [isWaitlistOpen, setIsWaitlistOpen] = useState(location.pathname === '/' && location.hash === '#waitlist')
  const [isLoginOpen, setIsLoginOpen] = useState(accountRoutes.includes(location.pathname))
  const [codeEntry, setCodeEntry] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const accountChanged = React.useCallback((active: boolean) => {
    setSignedIn(active)
    try {
      if (active) localStorage.setItem(SIGNED_IN_HINT, '1')
      else localStorage.removeItem(SIGNED_IN_HINT)
    } catch {
      // Account access still works if browser storage is disabled.
    }
  }, [])

  // Only returning members need a session check on the public homepage.
  useEffect(() => {
    if (route !== 'home' || isLoginOpen || signedIn) return
    try {
      if (!localStorage.getItem(SIGNED_IN_HINT)) return
    } catch {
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
    }).catch(() => {})
    return () => controller.abort()
  }, [route, isLoginOpen, signedIn, accountChanged])

  const [isShareOpen, setIsShareOpen] = useState(false)
  const [isShareLoading, setIsShareLoading] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareError, setShareError] = useState<string | null>(null)

  useEffect(() => {
    const syncRoute = () => setRoute(resolveRoute())
    window.addEventListener('hashchange', syncRoute)
    window.addEventListener('popstate', syncRoute)
    return () => {
      window.removeEventListener('hashchange', syncRoute)
      window.removeEventListener('popstate', syncRoute)
    }
  }, [])

  useEffect(() => {
    document.title = ROUTE_TITLES[route]
  }, [route])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#000000' : '#eee9e3')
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

  return (
    <div className={route === 'home' ? 'page-shell' : 'page-shell page-shell--legal'}>
      {route === 'home' && (
        <header className="site-header">
          <a
            className="brand"
            href="/"
            aria-label="MyAlter home"
          >
            <BrandLogo className="brand-logo" size={24} />
            <span className="brand-name">MyAlter</span>
          </a>
          <nav className="header-links" aria-label="Main navigation">
            <button
              type="button"
              className="header-link-btn"
              onClick={() => setIsLoginOpen(true)}
            >
              {signedIn ? 'Connections' : 'Log in'}
            </button>
          </nav>
        </header>
      )}

      <main id="home" className="main-content">
        {route === 'privacy' ? (
          <PrivacyPolicyPage />
        ) : route === 'terms' ? (
          <TermsOfServicePage />
        ) : (
          <section className="intro" aria-label="About My Alter">
            <p className="highlight lead">
              Your personal AI coworker.<br />
              You focus. <TypedText className="tone-accent" text="MyAlter" delay={350} loopDuration={TYPING_LOOP_MS} /> handles&nbsp;the&nbsp;rest.
            </p>
            <p className="highlight">
              <TypedText className="tone-sky" text="Talk or type" delay={850} loopDuration={TYPING_LOOP_MS} /> from anywhere on your desktop. MyAlter works quietly <TypedText className="tone-mint" text="in the background" delay={1550} loopDuration={TYPING_LOOP_MS} /> across your computer, connected apps, and the cloud.
            </p>
            <p className="highlight">
              From checking emails and managing your schedule to organizing files, creating reminders, and <TypedText className="tone-amber" text="running multiple tasks at once," delay={2460} loopDuration={TYPING_LOOP_MS} /> MyAlter helps you get things done without breaking your flow.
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
              {!signedIn && (
                <button
                  type="button"
                  className="code-link"
                  onClick={() => {
                    setCodeEntry(true)
                    setIsLoginOpen(true)
                  }}
                >
                  Have a code?
                </button>
              )}
            </div>
          </section>
        )}
      </main>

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
