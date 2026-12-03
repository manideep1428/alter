import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ConvexProvider, ConvexReactClient } from 'convex/react'
import '@fontsource/opendyslexic/400.css'
import '@fontsource/opendyslexic/700.css'
import './styles.css'
import { PrivacyPolicyPage, TermsOfServicePage } from './pages/LegalPages'
import { WaitlistModal } from './components/WaitlistModal'

type Route = 'home' | 'privacy' | 'terms'
type Theme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'myalter-theme'

function getInitialTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light'
      ? 'light'
      : 'dark'
  } catch {
    return 'dark'
  }
}

const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined
const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null

function resolveRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase()
  const target = hash || path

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
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#171615' : '#eee9e3')
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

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

  const navigateTo = (next: Route, hashTarget: string) => (
    event: React.MouseEvent<HTMLAnchorElement>,
  ) => {
    event.preventDefault()
    if (window.location.hash !== hashTarget) {
      window.location.hash = hashTarget
    }
    setRoute(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className={route === 'home' ? 'page-shell' : 'page-shell page-shell--legal'}>
      {route === 'home' && (
        <header className="site-header">
          <a
            className="brand"
            href="#/"
            aria-label="My Alter home"
            onClick={navigateTo('home', '#/')}
          >
            {/* Twemoji artwork is licensed CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ */}
            <span className="brand-name">my alter</span>
          </a>
          <nav className="header-links" aria-label="Main navigation">
            <a href="mailto:hello@myalter.dev?subject=Log%20in">Log in</a>
            <a href="mailto:hello@myalter.dev?subject=Invite%20a%20friend">Invite a friend</a>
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
              <span className="tone-accent">My Alter</span> is a personal AI co-worker that keeps track of what you’re working on and handles side tasks <span className="tone-mint">in the background</span> while you stay focused on your main work.
            </p>
            <p className="highlight">
              There’s no clunky dashboard or extra tabs to manage—just <span className="tone-sky">talk, text, or call</span> from anywhere, and it quietly works across your computer, phone, and connected apps without getting in your way.
            </p>
            <p className="highlight">
              It can capture meeting notes, transcribe your voice, run background workflows in <span className="tone-amber">Chrome or Blender</span>, finish cloud tasks via APIs, turn your screen into <span className="tone-sky">3D visual explanations</span>, or handle daily errands like booking travel.
            </p>
            <button
              type="button"
              className="primary-link"
              onClick={() => setIsWaitlistOpen(true)}
            >
              Join the waitlist <span aria-hidden="true">›</span>
            </button>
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
              href="#/privacy"
              aria-current={route === 'privacy' ? 'page' : undefined}
              onClick={navigateTo('privacy', '#/privacy')}
            >
              Privacy policy
            </a>
            <a
              className="highlight"
              href="#/terms"
              aria-current={route === 'terms' ? 'page' : undefined}
              onClick={navigateTo('terms', '#/terms')}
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

      {convexClient ? (
        <WaitlistModal
          isOpen={isWaitlistOpen}
          onClose={() => setIsWaitlistOpen(false)}
        />
      ) : (
        isWaitlistOpen && (
          <div
            className="waitlist-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setIsWaitlistOpen(false)}
          >
            <div className="waitlist-card">
              <p className="waitlist-error">
                Waitlist service is not configured yet. Please email{' '}
                <a href="mailto:hello@myalter.dev?subject=Join%20the%20waitlist">
                  hello@myalter.dev
                </a>
                .
              </p>
            </div>
          </div>
        )
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {convexClient ? (
      <ConvexProvider client={convexClient}>
        <App />
      </ConvexProvider>
    ) : (
      <App />
    )}
  </React.StrictMode>,
)
