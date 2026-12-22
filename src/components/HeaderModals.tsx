import React, { useEffect, useState } from 'react'
import { BrandLogo } from './BrandLogo'

interface InviteShareModalProps {
  isOpen: boolean
  isLoading: boolean
  shareUrl: string | null
  error: string | null
  onRetry: () => void
  onClose: () => void
}

export function InviteShareModal({
  isOpen,
  isLoading,
  shareUrl,
  error,
  onRetry,
  onClose,
}: InviteShareModalProps) {
  const [copied, setCopied] = useState(false)
  const urlInputRef = React.useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen) {
      setCopied(false)
      return
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      if (urlInputRef.current) {
        urlInputRef.current.select()
        document.execCommand('copy')
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2200)
      }
    }
  }

  const handleNativeShare = async () => {
    if (!shareUrl || !navigator.share) return
    try {
      await navigator.share({
        title: 'My Alter — Personal AI Co-worker',
        text: 'Check out My Alter — a personal AI co-worker that works in the background.',
        url: shareUrl,
      })
    } catch {
      // user cancelled native share
    }
  }

  return (
    <div
      className="waitlist-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-share-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="waitlist-card mini-modal-card">
        <button
          type="button"
          className="waitlist-close"
          onClick={onClose}
          aria-label="Close share dialog"
        >
          ×
        </button>
        <span className="letter-kicker kicker-brand">
          <BrandLogo size={14} />
          <span>public waitlist</span>
        </span>
        <h2 id="invite-share-title" className="mini-modal-title">
          Share the waitlist
        </h2>
        <p className="mini-modal-copy">
          This link lets anyone join the public waitlist. It grants no account access. Visits and sign-ups are tracked with your referral token.
        </p>

        {isLoading ? (
          <p className="mini-modal-loading">Generating your share link…</p>
        ) : error ? (
          <>
            <p className="waitlist-error" role="alert">
              {error}
            </p>
            <div className="mini-modal-actions">
              <button
                type="button"
                className="waitlist-submit"
                onClick={onRetry}
              >
                Try again <span aria-hidden="true">›</span>
              </button>
            </div>
          </>
        ) : shareUrl ? (
          <>
            <div className="share-url-row">
              <input
                ref={urlInputRef}
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Your invite share link"
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
            <div className="mini-modal-actions">
              <button
                type="button"
                className="waitlist-submit"
                onClick={handleCopy}
              >
                {copied ? 'Copied!' : 'Copy link'} <span aria-hidden="true">›</span>
              </button>
              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handleNativeShare}
                >
                  Share
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
