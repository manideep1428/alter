import { useEffect, useRef, useState } from 'react'

type AccountMenuProps = {
  name: string | null
  email: string | null
  avatar?: string | null
  badge: 'member' | 'uninvited'
  navLabel?: string
  onNavigate?: () => void
  loggingOut?: boolean
  onLogout: () => void
}

function getInitial(name: string | null, email: string | null): string {
  const source = (name || email || '?').trim()
  return source ? source[0].toUpperCase() : '?'
}

export function AccountMenu({
  name,
  email,
  avatar = null,
  badge,
  navLabel,
  onNavigate,
  loggingOut = false,
  onLogout,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const [brokenAvatar, setBrokenAvatar] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const displayName = name || email || (badge === 'member' ? 'Member' : 'Account')
  const subLabel = name && email ? email : null
  const initial = getInitial(name, email)
  const showImage = !!avatar && brokenAvatar !== avatar

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="account-menu" ref={wrapRef}>
      <button
        type="button"
        className="account-avatar-btn"
        aria-label={`Account menu for ${displayName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={email || displayName}
        onClick={() => setOpen((current) => !current)}
      >
        {showImage ? (
          <img
            src={avatar}
            alt=""
            referrerPolicy="no-referrer"
            className="account-avatar-img"
            onError={() => setBrokenAvatar(avatar)}
          />
        ) : (
          initial
        )}
      </button>
      {open && (
        <div className="account-popover" role="menu">
          <div className="account-popover-head">
            <span className="account-popover-name">{displayName}</span>
            {subLabel && <span className="account-popover-email">{subLabel}</span>}
            <span className="account-popover-badge" data-state={badge}>
              <span className="account-popover-dot" aria-hidden="true" />
              {badge === 'member' ? 'Member' : 'No invite'}
            </span>
          </div>
          {navLabel && onNavigate && (
            <button
              type="button"
              role="menuitem"
              className="account-popover-item"
              onClick={() => {
                setOpen(false)
                onNavigate()
              }}
            >
              {navLabel}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="account-popover-item account-popover-logout"
            disabled={loggingOut}
            onClick={() => {
              setOpen(false)
              onLogout()
            }}
          >
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      )}
    </div>
  )
}
