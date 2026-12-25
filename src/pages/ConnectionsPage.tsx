import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrandLogo } from '../components/BrandLogo'
import type { InviteSummary } from '../components/FriendForm'
import {
  CONNECTOR_BY_SLUG,
  CONNECTOR_CATEGORIES,
  CONNECTOR_META,
  type ConnectorCategory,
} from '../data/connectors'
import '../components/account.css'
import './connections.css'

type RemoteApp = { slug: string; name: string; connected: boolean; needsSetup?: boolean }
type DockModal = null | 'account' | 'invite' | 'settings' | 'download'
type FilterKey = 'all' | 'connected' | ConnectorCategory
type DetectedOS = 'windows' | 'macos' | 'other'

type Profile = {
  account: string
  name: string | null
  email: string | null
  avatar: string | null
}

type DownloadPlatform = {
  id: 'macos' | 'windows' | 'ios' | 'android'
  group: 'Desktop' | 'Mobile'
  name: string
  meta: string
  url: string
  comingSoon?: boolean
}

function safeDownloadUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  try {
    const parsed = new URL(raw.trim())
    return parsed.protocol === 'https:' ? parsed.href : ''
  } catch {
    return ''
  }
}

function detectOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'other'
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const ua = nav.userAgent || ''
  const platform = nav.userAgentData?.platform || nav.platform || ''
  if (/iphone|ipad|ipod|android/i.test(ua)) return 'other'
  if (/win/i.test(platform) || /windows/i.test(ua)) return 'windows'
  if (/mac/i.test(platform) || /macintosh|mac os x/i.test(ua)) return 'macos'
  return 'other'
}

const DOWNLOAD_PLATFORMS: DownloadPlatform[] = [
  {
    id: 'macos',
    group: 'Desktop',
    name: 'macOS',
    meta: 'Apple Silicon & Intel',
    url: safeDownloadUrl(import.meta.env.VITE_DOWNLOAD_MAC_URL),
  },
  {
    id: 'windows',
    group: 'Desktop',
    name: 'Windows',
    meta: 'Windows 10 / 11 (64-bit)',
    url: safeDownloadUrl(import.meta.env.VITE_DOWNLOAD_WIN_URL),
  },
  {
    id: 'ios',
    group: 'Mobile',
    name: 'iOS',
    meta: 'Coming soon',
    url: safeDownloadUrl(import.meta.env.VITE_DOWNLOAD_IOS_URL),
    comingSoon: true,
  },
  {
    id: 'android',
    group: 'Mobile',
    name: 'Android',
    meta: 'Coming soon',
    url: safeDownloadUrl(import.meta.env.VITE_DOWNLOAD_ANDROID_URL),
    comingSoon: true,
  },
]

const desktopLink = 'myalter://sign-in'
const PENDING_TIMEOUT_MS = 60_000

const logos = import.meta.glob<string>('../assets/connectors/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
})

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
  if (response.status === 401) throw new Expired()
  if (path.startsWith('friends') && !response.ok) {
    if (response.status === 409)
      throw new InviteError(
        'This address may already be invited, or all your spots are taken. Reopen to check.',
      )
    if (response.status === 400) throw new InviteError('Please enter a valid email address.')
    throw new InviteError('Could not send the invitation. Please try again later.')
  }
  if (response.status === 503 && path.startsWith('apps')) throw new AppsUnavailable()
  if (!response.ok) throw new Error('Request unavailable')
  return response.json() as Promise<T>
}

function getInitial(name: string | null, email: string | null): string {
  const source = (name || email || '?').trim()
  return source ? source[0].toUpperCase() : '?'
}

function HomeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-5.5a1.5 1.5 0 0 1 3 0V21H18a1 1 0 0 0 1-1V9.5" />
    </svg>
  )
}

function DownloadIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  )
}

function PlatformIcon({ id, size = 18 }: { id: DownloadPlatform['id']; size?: number }) {
  if (id === 'macos' || id === 'ios') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
        <path d="M16.36 12.83c-.02-2.1 1.72-3.12 1.8-3.17-.98-1.44-2.51-1.63-3.05-1.65-1.3-.13-2.53.77-3.19.77-.66 0-1.68-.75-2.76-.73-1.42.02-2.73.83-3.46 2.1-1.48 2.57-.38 6.37 1.06 8.45.7 1.02 1.54 2.16 2.64 2.12 1.06-.04 1.46-.68 2.74-.68 1.28 0 1.64.68 2.76.66 1.14-.02 1.86-1.03 2.56-2.06.8-1.17 1.14-2.31 1.16-2.37-.03-.01-2.24-.86-2.26-3.44zM14.27 6.62c.58-.7.98-1.68.87-2.66-.84.03-1.87.56-2.47 1.26-.54.62-1.01 1.62-.89 2.57.94.07 1.9-.47 2.49-1.17z" />
      </svg>
    )
  }
  if (id === 'windows') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
        <path d="M3 5.35l7.45-1.03v7.1H3V5.35zm8.45-1.17L21 2.85v8.57h-9.55V4.18zM3 12.42h7.45v7.1L3 18.5v-6.08zm8.45 0H21v8.73l-9.55-1.33v-7.4z" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M7.15 7.72L5.6 5.05a.55.55 0 0 1 .95-.55l1.59 2.75a7.9 7.9 0 0 1 7.72 0l1.59-2.75a.55.55 0 1 1 .95.55l-1.55 2.67A7.2 7.2 0 0 1 20 13.7V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.3a7.2 7.2 0 0 1 3.15-5.98zM8.5 13a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zm7 0a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1z" />
    </svg>
  )
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  )
}

function GiftIcon({ size = 19, strokeWidth = 1.9 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13" />
      <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 4.8 0 0 1 12 8a4.8 4.8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
    </svg>
  )
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  )
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={spinning ? 'dash-spin' : undefined}
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  )
}

type ConnectorRowData = {
  slug: string
  name: string
  category: ConnectorCategory
  description: string
  fullBleed: boolean
  connected: boolean
  needsSetup: boolean
}

export function ConnectionsPage({
  profile,
  theme,
  onToggleTheme,
  loggingOut,
  onLogout,
  onAccount,
  onOpenLogin,
  onJoinWaitlist,
  onShareWaitlist,
}: {
  profile: Profile | null
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  loggingOut: boolean
  onLogout: () => void
  onAccount: (signedIn: boolean) => void
  onOpenLogin: (codeEntry?: boolean) => void
  onJoinWaitlist: () => void
  onShareWaitlist: () => void
}) {
  const detectedOS = useMemo(() => detectOS(), [])
  const preferredPlatform =
    detectedOS === 'windows'
      ? DOWNLOAD_PLATFORMS.find((p) => p.id === 'windows')!
      : detectedOS === 'macos'
        ? DOWNLOAD_PLATFORMS.find((p) => p.id === 'macos')!
        : null

  const [account, setAccount] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [apps, setApps] = useState<RemoteApp[]>([])
  const [appsUnavailable, setAppsUnavailable] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [refreshing, setRefreshing] = useState(false)
  const [working, setWorking] = useState<Set<string>>(() => new Set())
  const [inviteBusy, setInviteBusy] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pending, setPending] = useState<Record<string, { startedAt: number; link: string }>>({})
  const [dockModal, setDockModal] = useState<DockModal>(null)
  const [summary, setSummary] = useState<InviteSummary>()
  const [receipt, setReceipt] = useState('')
  const [brokenAvatar, setBrokenAvatar] = useState<string | null>(null)
  const readSerial = useRef(0)
  const inviteSerial = useRef(0)
  const checkingRef = useRef(false)
  const offlineRef = useRef(false)
  const pendingTimers = useRef<Map<string, number>>(new Map())
  const hasPending = Object.keys(pending).length > 0

  const clearPendingTimer = useCallback((slug: string) => {
    const timer = pendingTimers.current.get(slug)
    if (timer) {
      window.clearTimeout(timer)
      pendingTimers.current.delete(slug)
    }
  }, [])

  const clearAllPendingTimers = useCallback(() => {
    pendingTimers.current.forEach((timer) => window.clearTimeout(timer))
    pendingTimers.current.clear()
  }, [])

  const stopWaiting = useCallback(
    (slug?: string) => {
      if (slug) {
        clearPendingTimer(slug)
        setPending((prev) => {
          if (!(slug in prev)) return prev
          const next = { ...prev }
          delete next[slug]
          return next
        })
      } else {
        clearAllPendingTimers()
        setPending({})
      }
    },
    [clearPendingTimer, clearAllPendingTimers],
  )

  const startWaiting = useCallback(
    (slug: string, name: string, link: string) => {
      clearPendingTimer(slug)
      setPending((prev) => ({ ...prev, [slug]: { startedAt: Date.now(), link } }))
      const timer = window.setTimeout(() => {
        pendingTimers.current.delete(slug)
        setPending((prev) => {
          if (!(slug in prev)) return prev
          const next = { ...prev }
          delete next[slug]
          return next
        })
        setNotice(`${name} setup timed out after 60s. Choose the app to try again.`)
      }, PENDING_TIMEOUT_MS)
      pendingTimers.current.set(slug, timer)
    },
    [clearPendingTimer],
  )

  const resetForSignOut = useCallback(() => {
    clearAllPendingTimers()
    setAccount('')
    setApps([])
    setAppsUnavailable(false)
    setPending({})
    setWorking(new Set())
    setConfirm('')
    setDockModal(null)
    setReceipt('')
    setInviteError('')
    setNotice('')
    setSummary(undefined)
    onAccount(false)
  }, [onAccount, clearAllPendingTimers])

  useEffect(() => {
    let active = true
    api<{ account: string }>('session')
      .then((result) => {
        if (!active) return
        setAccount(result.account)
        onAccount(!!result.account)
      })
      .catch((e) => {
        if (!active) return
        resetForSignOut()
        if (!(e instanceof Expired))
          setError('Could not check your session. Check your connection and reload the page.')
      })
      .finally(() => {
        if (active) setLoaded(true)
      })
    return () => {
      active = false
      readSerial.current++
      inviteSerial.current++
      clearAllPendingTimers()
    }
  }, [onAccount, resetForSignOut, clearAllPendingTimers])

  const loadApps = useCallback(
    async (force: boolean, silent = false) => {
      if (!account) return
      const id = ++readSerial.current
      checkingRef.current = true
      if (!silent) {
        setRefreshing(true)
        setError('')
        setNotice('')
      }
      try {
        const result = await api<{ apps: RemoteApp[] }>(
          'apps' + (force ? '?refresh=1' : ''),
          account,
        )
        if (id !== readSerial.current) return
        offlineRef.current = false
        setAppsUnavailable(false)
        setApps(result.apps)
        setPending((prev) => {
          let changed = false
          const next = { ...prev }
          for (const slug of Object.keys(prev)) {
            if (result.apps.some((app) => app.slug === slug && app.connected)) {
              clearPendingTimer(slug)
              delete next[slug]
              changed = true
            }
          }
          return changed ? next : prev
        })
      } catch (e) {
        if (id !== readSerial.current) return
        if (e instanceof Expired) {
          resetForSignOut()
          setError('Your session expired. Log in again to manage connectors.')
        } else if (e instanceof AppsUnavailable) {
          offlineRef.current = true
          setAppsUnavailable(true)
          setError(
            import.meta.env.DEV
              ? 'Live connections aren’t configured locally yet. Add COMPOSIO_API_KEY to backend/.dev.vars and restart the backend.'
              : 'Connected apps are unavailable on this server right now.',
          )
        } else {
          offlineRef.current = true
          if (!silent)
            setError('Could not reach your connectors. Check your connection and try again.')
        }
      } finally {
        if (id === readSerial.current) {
          checkingRef.current = false
          if (!silent) setRefreshing(false)
        }
      }
    },
    [account, resetForSignOut, clearPendingTimer],
  )

  useEffect(() => {
    if (account) void loadApps(false)
  }, [account, loadApps])

  useEffect(() => {
    if (!hasPending || !account) return
    const checkOnFocus = () => {
      if (!checkingRef.current) void loadApps(true, true)
    }
    window.addEventListener('focus', checkOnFocus)
    const started = Date.now()
    let tick = 0
    let timer: number | undefined
    let cancelled = false
    const schedule = () => {
      if (cancelled) return
      const delay = Date.now() - started < 30_000 ? 3_000 : 5_000
      timer = window.setTimeout(() => {
        if (cancelled) return
        tick++
        const retryOffline = tick % 4 === 0
        if (!checkingRef.current && (!offlineRef.current || retryOffline)) {
          void loadApps(tick % 2 === 0, true)
        }
        schedule()
      }, delay)
    }
    schedule()
    return () => {
      cancelled = true
      window.removeEventListener('focus', checkOnFocus)
      if (timer) window.clearTimeout(timer)
    }
  }, [hasPending, account, loadApps])

  const checkInvites = useCallback(async () => {
    if (!account) return
    const id = ++inviteSerial.current
    setInviteBusy('summary')
    setInviteError('')
    try {
      const current = await api<InviteSummary>('friends', account)
      if (id === inviteSerial.current) setSummary(current)
    } catch (e) {
      if (id !== inviteSerial.current) return
      if (e instanceof Expired) {
        resetForSignOut()
        setError('Your session expired. Log in again to continue.')
      } else {
        setInviteError('Could not load invitations right now.')
      }
    } finally {
      if (id === inviteSerial.current) setInviteBusy('')
    }
  }, [account, resetForSignOut])

  useEffect(() => {
    if (dockModal === 'invite' && account) {
      setReceipt('')
      setInviteError('')
      void checkInvites()
    }
  }, [dockModal, account, checkInvites])

  useEffect(() => {
    if (!dockModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDockModal(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [dockModal])

  async function submitFriend(e: React.FormEvent) {
    e.preventDefault()
    if (!account || inviteBusy) return
    const email = inviteEmail.trim()
    if (!email) {
      setInviteError('Please enter a valid email address.')
      return
    }
    const id = ++inviteSerial.current
    setInviteBusy('friend')
    setInviteError('')
    setReceipt('')
    try {
      const result = await api<{ preview: boolean; summary: InviteSummary }>('friends', account, {
        email,
      })
      if (id !== inviteSerial.current) return
      setSummary(result.summary)
      setInviteEmail('')
      setReceipt(
        result.preview
          ? 'Invitation saved to the local test inbox.'
          : 'Invitation sent to ' + email + '.',
      )
    } catch (err) {
      if (id !== inviteSerial.current) return
      if (err instanceof InviteError) setInviteError(err.message)
      else if (err instanceof Expired) {
        resetForSignOut()
        setError('Your session expired. Log in again to continue.')
      } else setInviteError('Could not send the invitation. Please try again later.')
    } finally {
      if (id === inviteSerial.current) setInviteBusy('')
    }
  }

  async function handleAction(app: ConnectorRowData) {
    if (!account || working.has(app.slug) || appsUnavailable) return
    if (app.connected && confirm !== app.slug) {
      setConfirm(app.slug)
      return
    }
    setConfirm('')
    setNotice('')
    setError('')
    setWorking((prev) => new Set(prev).add(app.slug))
    try {
      const path = 'apps/' + encodeURIComponent(app.slug)
      if (app.connected) {
        stopWaiting(app.slug)
        await api(path, account, undefined, 'DELETE')
        setApps((items) =>
          items.map((item) =>
            item.slug === app.slug ? { ...item, connected: false, needsSetup: false } : item,
          ),
        )
        return
      }
      const { url } = await api<{ url: string }>(path + '/connect', account, {})
      const target = new URL(url)
      if (target.origin !== 'https://connect.composio.dev' || target.username || target.password)
        throw new Error('Unexpected connection URL')
      const tab = window.open(target.href, '_blank', 'noopener,noreferrer')
      startWaiting(app.slug, app.name, tab ? '' : target.href)
    } catch (e) {
      if (e instanceof Expired) {
        resetForSignOut()
        setError('Your session expired. Log in again to continue.')
      } else if (e instanceof AppsUnavailable) {
        setAppsUnavailable(true)
        setError(
          import.meta.env.DEV
            ? 'Live connections aren’t configured locally yet. Add COMPOSIO_API_KEY to backend/.dev.vars and restart the backend.'
            : 'Connected apps are unavailable on this server right now.',
        )
      } else {
        setError(
          'Could not ' +
            (app.connected ? 'disconnect ' : 'start setup for ') +
            app.name +
            '. Try again.',
        )
      }
    } finally {
      setWorking((prev) => {
        if (!prev.has(app.slug)) return prev
        const next = new Set(prev)
        next.delete(app.slug)
        return next
      })
    }
  }

  // Always show all 30 connectors immediately, overlaid with live backend status.
  const remoteBySlug = new Map(apps.map((app) => [app.slug, app]))
  const knownSlugs = new Set(CONNECTOR_META.map((item) => item.slug))
  const combinedRows: ConnectorRowData[] = [
    ...CONNECTOR_META.map((meta) => {
      const remote = remoteBySlug.get(meta.slug)
      return {
        slug: meta.slug,
        name: remote?.name ?? meta.name,
        category: meta.category,
        description: meta.description,
        fullBleed: meta.fullBleed ?? false,
        connected: remote?.connected ?? false,
        needsSetup: remote?.needsSetup ?? false,
      }
    }),
    ...apps
      .filter((app) => !knownSlugs.has(app.slug))
      .map((app) => {
        const meta = CONNECTOR_BY_SLUG.get(app.slug)
        return {
          slug: app.slug,
          name: app.name,
          category: meta?.category ?? 'Productivity',
          description: meta?.description ?? 'Manage access for this app in MyAlter',
          fullBleed: meta?.fullBleed ?? false,
          connected: app.connected,
          needsSetup: app.needsSetup ?? false,
        }
      }),
  ]

  const connectedCount = combinedRows.filter((app) => app.connected).length
  const categoryCounts = new Map<ConnectorCategory, number>()
  for (const cat of CONNECTOR_CATEGORIES) {
    categoryCounts.set(
      cat,
      combinedRows.filter((item) => item.category === cat).length,
    )
  }

  const q = search.trim().toLowerCase()
  const filteredRows = combinedRows.filter((app) => {
    if (filter === 'connected' && !app.connected) return false
    if (filter !== 'all' && filter !== 'connected' && app.category !== filter) return false
    if (!q) return true
    return (
      app.name.toLowerCase().includes(q) ||
      app.description.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q) ||
      app.slug.toLowerCase().includes(q)
    )
  })

  const showGrouped = filter === 'all' && !q
  const groups = showGrouped
    ? CONNECTOR_CATEGORIES.map((category) => ({
        title: category,
        items: filteredRows.filter((item) => item.category === category),
      })).filter((group) => group.items.length > 0)
    : [{ title: '', items: filteredRows }]

  const renderConnectorRow = (app: ConnectorRowData) => {
    const logoSrc = logos['../assets/connectors/' + app.slug + '.svg']
    const isWaiting = app.slug in pending
    const isWorking = working.has(app.slug)
    const isConfirming = confirm === app.slug
    const actionDisabled = isWorking || (appsUnavailable && !app.connected)
    return (
      <div className="connector-row" key={app.slug}>
        <span
          className="connector-icon"
          data-full={app.fullBleed || undefined}
          aria-hidden="true"
        >
          {logoSrc && <img src={logoSrc} alt="" />}
        </span>
        <div className="connector-copy">
          <div className="connector-name-line">
            <span className="connector-name">{app.name}</span>
            {app.connected ? (
              <span className="connector-status">Connected</span>
            ) : isWaiting ? (
              <span className="connector-status" data-state="pending">
                Waiting in browser
              </span>
            ) : app.needsSetup ? (
              <span className="connector-status" data-state="setup">
                Finish setup
              </span>
            ) : null}
          </div>
          <p className="connector-desc">{app.description}</p>
        </div>
        <div className="connector-actions">
          {isConfirming && (
            <button
              type="button"
              className="connector-btn connector-btn--secondary"
              disabled={isWorking}
              onClick={() => setConfirm('')}
            >
              Cancel
            </button>
          )}
          {isWaiting && !isWorking ? (
            <button
              type="button"
              className="connector-btn connector-btn--waiting"
              aria-label={'Cancel waiting for ' + app.name}
              title={'Click to stop waiting for ' + app.name}
              onClick={() => stopWaiting(app.slug)}
            >
              <span className="waiting-default">Waiting…</span>
              <span className="waiting-cancel">× Cancel</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={actionDisabled}
              title={
                appsUnavailable && !app.connected
                  ? 'Live connections are unavailable right now'
                  : undefined
              }
              className={
                'connector-btn' +
                (app.connected
                  ? isConfirming
                    ? ' connector-btn--danger'
                    : ' connector-btn--secondary'
                  : '')
              }
              onClick={() => void handleAction(app)}
            >
              {isWorking
                ? 'Working…'
                : app.connected
                  ? isConfirming
                    ? 'Confirm'
                    : 'Disconnect'
                  : app.needsSetup
                    ? 'Reconnect'
                    : 'Connect'}
            </button>
          )}
        </div>
      </div>
    )
  }

  if (!loaded) {
    return (
      <section className="connections-page" aria-label="Dashboard">
        <div className="connections-gate-open">
          <BrandLogo size={40} className="account-mark" />
          <h1 className="connections-title">Dashboard</h1>
          <p className="connections-subtitle" role="status">
            Checking your session…
          </p>
        </div>
      </section>
    )
  }

  if (!account) {
    return (
      <section className="connections-page" aria-label="Dashboard">
        <div className="waitlist-card connections-gate account-entry">
          <BrandLogo size={44} className="account-mark" />
          <h1 className="connections-title">Invite-only access</h1>
          <p className="mini-modal-copy">
            MyAlter is invite-only. Log in with an invited account or enter your invitation code to
            access your dashboard and connectors.
          </p>
          <div className="account-options">
            <button className="waitlist-submit" onClick={() => onOpenLogin(false)}>
              Log in <span aria-hidden="true">→</span>
            </button>
            <button className="account-text" onClick={onJoinWaitlist}>
              Join the waitlist
            </button>
          </div>
          {error && (
            <p className="waitlist-error connections-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>
    )
  }

  const pendingEntries = Object.keys(pending).map((slug) => ({
    slug,
    name: remoteBySlug.get(slug)?.name ?? CONNECTOR_BY_SLUG.get(slug)?.name ?? slug,
    link: pending[slug].link,
  }))
  const blockedLinks = pendingEntries.filter((entry) => entry.link)

  const usedInvites = summary ? summary.accepted + summary.pending : 0
  const capacityInvites = summary?.capacity ?? 0
  const leftInvites = summary ? Math.max(0, capacityInvites - usedInvites) : 0
  const progressPct =
    capacityInvites > 0 ? Math.min(100, Math.round((usedInvites / capacityInvites) * 100)) : 0
  const inviteDisabled = !summary || leftInvites === 0 || !!inviteBusy

  const displayName = profile?.name || profile?.email || profile?.account || account
  const displayEmail = profile?.email || profile?.account || account
  const showAvatarImg = !!profile?.avatar && brokenAvatar !== profile.avatar

  const primaryLabel =
    detectedOS === 'windows'
      ? 'Download for Windows'
      : detectedOS === 'macos'
        ? 'Download for macOS'
        : 'Download MyAlter'

  return (
    <section className="connections-page connections-page--open" aria-label="Dashboard">
      <div className="connections-open-shell">
        {/* ~70% above-the-fold hero: logo, desktop-only notice, mobile coming soon banner, video stage, OS-detected Download */}
        <section className="dash-hero" aria-label="Download MyAlter">
          <div className="dash-hero-top">
            <div className="dash-hero-brand">
              <BrandLogo size={34} className="dash-hero-logo" />
              <span className="dash-hero-brand-name">MyAlter</span>
            </div>
            <h1 className="dash-hero-title">MyAlter only works on desktop &amp; mobile.</h1>
            <div className="dash-mobile-pill" role="status">
              <span className="dash-mobile-dot" aria-hidden="true" />
              Mobile is coming soon
            </div>
          </div>

          <div className="dash-hero-actions">
            {preferredPlatform?.url ? (
              <a
                className="connector-btn dash-hero-download"
                href={preferredPlatform.url}
                target="_blank"
                rel="noreferrer"
              >
                <PlatformIcon id={preferredPlatform.id} size={15} />
                <span>{primaryLabel}</span>
              </a>
            ) : (
              <button
                type="button"
                className="connector-btn dash-hero-download"
                onClick={() => setDockModal('download')}
              >
                {preferredPlatform ? (
                  <PlatformIcon id={preferredPlatform.id} size={15} />
                ) : (
                  <DownloadIcon size={15} />
                )}
                <span>{primaryLabel}</span>
              </button>
            )}
            <button
              type="button"
              className="dash-hero-link"
              onClick={() => setDockModal('download')}
            >
              All platforms
            </button>
          </div>
        </section>

        {/* Connectors section starts right in the bottom ~30% of the viewport */}
        <section id="connectors" className="dash-connectors-section" aria-label="Connectors">
          <header className="connections-head">
            <h2 className="connections-heading">Connectors</h2>
            <div className="connections-head-controls">
              <label className="connections-search-wrap">
                <SearchIcon />
                <input
                  type="search"
                  className="connections-search"
                  aria-label="Search connectors"
                  placeholder="Search connectors…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setConfirm('')
                  }}
                />
              </label>
              <button
                type="button"
                className="connections-icon-btn"
                aria-label="Refresh connectors"
                title="Refresh connectors"
                disabled={refreshing}
                onClick={() => void loadApps(true, false)}
              >
                <RefreshIcon spinning={refreshing} />
              </button>
            </div>
          </header>

          {/* Desktop-style category navigation */}
          <div className="connections-cats" role="tablist" aria-label="Connector categories">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              className="connections-cat-pill"
              data-active={filter === 'all'}
              onClick={() => {
                setFilter('all')
                setConfirm('')
              }}
            >
              All <span>{combinedRows.length}</span>
            </button>
            {connectedCount > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'connected'}
                className="connections-cat-pill"
                data-active={filter === 'connected'}
                onClick={() => {
                  setFilter('connected')
                  setConfirm('')
                }}
              >
                Connected <span>{connectedCount}</span>
              </button>
            )}
            {CONNECTOR_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={filter === category}
                className="connections-cat-pill"
                data-active={filter === category}
                onClick={() => {
                  setFilter(category)
                  setConfirm('')
                }}
              >
                {category} <span>{categoryCounts.get(category) ?? 0}</span>
              </button>
            ))}
          </div>

          {(pendingEntries.length > 0 || notice) && (
            <div
              className={'connections-banner' + (pendingEntries.length > 0 ? ' waiting' : '')}
              role="status"
            >
              <span>
                {pendingEntries.length === 1
                  ? `Finish connecting ${pendingEntries[0].name} in the new tab.`
                  : pendingEntries.length > 1
                    ? `Finish connecting ${pendingEntries.length} apps in the new tabs.`
                    : notice}
                {blockedLinks.map((entry) => (
                  <span key={entry.slug}>
                    {' '}
                    <a href={entry.link} rel="noreferrer" target="_blank">
                      Open {entry.name}
                    </a>
                  </span>
                ))}
              </span>
              {pendingEntries.length > 0 && (
                <div className="connections-banner-actions">
                  <button
                    type="button"
                    className="connector-chip-btn"
                    disabled={refreshing}
                    onClick={() => void loadApps(true, false)}
                  >
                    Check now
                  </button>
                  <button
                    type="button"
                    className="connector-chip-btn danger"
                    onClick={() => stopWaiting()}
                  >
                    {pendingEntries.length > 1 ? 'Cancel all' : 'Cancel'}
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="waitlist-error connections-error" role="alert">
              {error}
            </p>
          )}

          <div className="connections-list">
            {groups.map((group) => (
              <div className="connections-group" key={group.title || 'results'}>
                {group.title && (
                  <div className="connections-group-head">
                    <h3>{group.title}</h3>
                    <span>{group.items.length}</span>
                  </div>
                )}
                {group.items.map(renderConnectorRow)}
              </div>
            ))}
            {!filteredRows.length && (
              <p className="connections-empty">No connectors match your search.</p>
            )}
          </div>
        </section>
      </div>

      {/* Bottom floating pill dock */}
      <nav className="dash-dock" aria-label="Dashboard navigation">
        <button
          type="button"
          className="dash-dock-btn"
          data-active={dockModal === null || dockModal === 'download'}
          aria-label="Home"
          title="Home"
          onClick={() => {
            setDockModal(null)
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          <HomeIcon />
        </button>
        <button
          type="button"
          className="dash-dock-btn"
          data-active={dockModal === 'account'}
          aria-label="Account"
          title="Account"
          onClick={() => setDockModal((cur) => (cur === 'account' ? null : 'account'))}
        >
          <UserIcon />
        </button>
        <button
          type="button"
          className="dash-dock-btn"
          data-active={dockModal === 'invite'}
          aria-label="Invite friends"
          title="Invite friends"
          onClick={() => setDockModal((cur) => (cur === 'invite' ? null : 'invite'))}
        >
          <GiftIcon />
        </button>
        <button
          type="button"
          className="dash-dock-btn"
          data-active={dockModal === 'settings'}
          aria-label="Settings"
          title="Settings"
          onClick={() => setDockModal((cur) => (cur === 'settings' ? null : 'settings'))}
        >
          <SettingsIcon />
        </button>
      </nav>

      {/* Download options modal */}
      {dockModal === 'download' && (() => {
        const secondaryItems = preferredPlatform
          ? DOWNLOAD_PLATFORMS.filter((item) => item.id !== preferredPlatform.id)
          : DOWNLOAD_PLATFORMS
        return (
          <div
            className="dash-modal-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDockModal(null)
            }}
          >
            <div
              className="dash-download-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="dash-download-modal-title"
            >
              <button
                type="button"
                className="dash-modal-close"
                aria-label="Close download options"
                onClick={() => setDockModal(null)}
              >
                ×
              </button>

              <div className="dash-dl-head">
                <BrandLogo size={32} className="dash-download-brand" />
                <h2 id="dash-download-modal-title" className="dash-modal-title">
                  Download MyAlter
                </h2>
              </div>

              {preferredPlatform && (
                preferredPlatform.url ? (
                  <a
                    className="connector-btn dash-dl-primary"
                    href={preferredPlatform.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <PlatformIcon id={preferredPlatform.id} size={16} />
                    <span>Download for {preferredPlatform.name}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    className="dash-dl-primary dash-dl-primary--soon"
                    disabled
                  >
                    <PlatformIcon id={preferredPlatform.id} size={16} />
                    <span>{preferredPlatform.name} · Coming soon</span>
                  </button>
                )
              )}

              <div className="dash-dl-divider">
                <span>{preferredPlatform ? 'Other platforms' : 'Choose your platform'}</span>
              </div>

              <div className="dash-dl-list">
                {secondaryItems.map((item) => (
                  <div className="dash-dl-row" key={item.id}>
                    <span className="dash-dl-icon" aria-hidden="true">
                      <PlatformIcon id={item.id} size={18} />
                    </span>
                    <span className="dash-dl-name">{item.name}</span>
                    {item.url ? (
                      <a
                        className="dash-dl-action"
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Download <span aria-hidden="true">↗</span>
                      </a>
                    ) : (
                      <span className="dash-dl-soon">Soon</span>
                    )}
                  </div>
                ))}
              </div>

              <a className="dash-modal-link dash-dl-open" href={desktopLink}>
                Already installed? Open desktop ↗
              </a>
            </div>
          </div>
        )
      })()}

      {/* Two-zone Skip the waitlist / Invite modal */}
      {dockModal === 'invite' && (
        <div
          className="dash-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDockModal(null)
          }}
        >
          <div
            className="dash-invite-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dash-invite-title"
          >
            <div className="dash-invite-top">
              <button
                type="button"
                className="dash-modal-close"
                aria-label="Close invite modal"
                onClick={() => setDockModal(null)}
              >
                ×
              </button>
              <span className="dash-invite-gift" aria-hidden="true">
                <GiftIcon size={50} strokeWidth={1.65} />
              </span>
            </div>
            <div className="dash-invite-body">
              <h2 id="dash-invite-title" className="dash-modal-title">
                Skip the waitlist
              </h2>
              <p className="dash-modal-copy">
                Send friends an invite and they can get MyAlter right away.
              </p>

              <div className="dash-invite-stats">
                {summary ? (
                  <>
                    <strong>
                      {usedInvites}/{capacityInvites}
                    </strong>{' '}
                    <span>invites used ({leftInvites} left)</span>
                  </>
                ) : (
                  <span>
                    {inviteBusy === 'summary' ? 'Checking invites…' : 'Invites unavailable'}
                  </span>
                )}
              </div>

              <div
                className="dash-invite-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={capacityInvites || 1}
                aria-valuenow={usedInvites}
              >
                <span style={{ width: `${summary ? progressPct : 0}%` }} />
              </div>

              <form className="dash-invite-form" onSubmit={(e) => void submitFriend(e)}>
                <label className="sr-only" htmlFor="dash-friend-email">
                  Friend’s email address
                </label>
                <input
                  id="dash-friend-email"
                  type="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  required
                  placeholder="friend@example.com"
                  value={inviteEmail}
                  disabled={inviteDisabled}
                  onChange={(e) => {
                    setInviteEmail(e.target.value)
                    if (inviteError) setInviteError('')
                  }}
                />
                <button type="submit" className="dash-invite-submit" disabled={inviteDisabled}>
                  {inviteBusy === 'friend'
                    ? 'Sending…'
                    : summary && leftInvites === 0
                      ? 'All invites used'
                      : 'Send invite'}
                </button>
              </form>

              {summary?.pending ? (
                <small className="dash-invite-note">
                  {summary.nextExpiry != null
                    ? `Unused spots return after ${new Date(summary.nextExpiry).toLocaleDateString(
                        undefined,
                        { dateStyle: 'medium' },
                      )}.`
                    : 'Pending links hold a spot for 3 days.'}
                </small>
              ) : null}

              {inviteError && (
                <p className="waitlist-error dash-modal-msg" role="alert">
                  {inviteError}
                </p>
              )}
              {receipt && (
                <p className="friend-receipt dash-modal-msg" role="status">
                  {receipt}
                </p>
              )}

              <button
                type="button"
                className="dash-modal-link"
                onClick={() => {
                  setDockModal(null)
                  onShareWaitlist()
                }}
              >
                Share waitlist link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account modal */}
      {dockModal === 'account' && (
        <div
          className="dash-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDockModal(null)
          }}
        >
          <div
            className="dash-panel-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dash-account-title"
          >
            <button
              type="button"
              className="dash-modal-close"
              aria-label="Close account modal"
              onClick={() => setDockModal(null)}
            >
              ×
            </button>
            <div className="dash-account-head">
              <div className="dash-account-avatar" aria-hidden="true">
                {showAvatarImg ? (
                  <img
                    src={profile.avatar!}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenAvatar(profile.avatar)}
                  />
                ) : (
                  getInitial(profile?.name ?? null, displayEmail)
                )}
              </div>
              <div className="dash-account-meta">
                <h2 id="dash-account-title" className="dash-modal-title">
                  {displayName}
                </h2>
                {displayEmail !== displayName && (
                  <p className="dash-account-email">{displayEmail}</p>
                )}
                <span className="account-popover-badge" data-state="member">
                  <span className="account-popover-dot" aria-hidden="true" />
                  Member
                </span>
              </div>
            </div>
            <div className="dash-panel-actions">
              <a className="dash-panel-btn dash-panel-btn--secondary" href={desktopLink}>
                Open MyAlter desktop
              </a>
              <button
                type="button"
                className="dash-panel-btn dash-panel-btn--danger"
                disabled={loggingOut}
                onClick={() => {
                  setDockModal(null)
                  onLogout()
                }}
              >
                {loggingOut ? 'Logging out…' : 'Log out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings modal */}
      {dockModal === 'settings' && (
        <div
          className="dash-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDockModal(null)
          }}
        >
          <div
            className="dash-panel-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dash-settings-title"
          >
            <button
              type="button"
              className="dash-modal-close"
              aria-label="Close settings modal"
              onClick={() => setDockModal(null)}
            >
              ×
            </button>
            <h2 id="dash-settings-title" className="dash-modal-title">
              Settings
            </h2>
            <div className="dash-settings-list">
              <div className="dash-setting-row">
                <div>
                  <span className="dash-setting-label">Appearance</span>
                  <span className="dash-setting-desc">
                    Currently using {theme === 'dark' ? 'dark' : 'light'} mode
                  </span>
                </div>
                <button
                  type="button"
                  className="connector-btn connector-btn--secondary dash-setting-btn"
                  onClick={onToggleTheme}
                >
                  {theme === 'dark' ? 'Light' : 'Dark'}
                </button>
              </div>
              <div className="dash-setting-row">
                <div>
                  <span className="dash-setting-label">Desktop app</span>
                  <span className="dash-setting-desc">Launch MyAlter on this computer</span>
                </div>
                <a className="connector-btn connector-btn--secondary dash-setting-btn" href={desktopLink}>
                  Open
                </a>
              </div>
              <div className="dash-setting-row">
                <div>
                  <span className="dash-setting-label">Connectors</span>
                  <span className="dash-setting-desc">Sync connection status now</span>
                </div>
                <button
                  type="button"
                  className="connector-btn connector-btn--secondary dash-setting-btn"
                  disabled={refreshing}
                  onClick={() => {
                    setDockModal(null)
                    void loadApps(true, false)
                  }}
                >
                  {refreshing ? 'Syncing…' : 'Refresh'}
                </button>
              </div>
            </div>
            <div className="dash-settings-links">
              <a href="/privacy">Privacy policy</a>
              <a href="/terms">Terms of service</a>
              <a href="mailto:support@myalter.dev?subject=Support">Support</a>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
