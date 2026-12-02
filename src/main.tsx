import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/opendyslexic/400.css'
import '@fontsource/opendyslexic/700.css'
import './styles.css'
import { PrivacyPolicyPage, TermsOfServicePage } from './pages/LegalPages'

type Route = 'home' | 'privacy' | 'terms'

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
            <p className="highlight lead">My Alter is a personal AI co-worker that keeps track of what you’re working on and handles side tasks in the background while you stay focused on your main work.</p>
            <p className="highlight">There’s no clunky dashboard or extra tabs to manage—just talk, text, or call from anywhere, and it quietly works across your computer, phone, and connected apps without getting in your way.</p>
            <p className="highlight">It can capture meeting notes, transcribe your voice, run background workflows in Chrome or Blender, finish cloud tasks via APIs, turn your screen into 3D visual explanations, or handle daily errands like booking travel.</p>
            <a className="primary-link" href="mailto:hello@myalter.dev?subject=Join%20the%20waitlist">Join the waitlist <span aria-hidden="true">›</span></a>
          </section>
        )}
      </main>

      <footer className="site-footer">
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
      </footer>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
