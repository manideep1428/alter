import React, { useEffect, useRef, useState } from 'react'
import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { COUNTRIES } from '../data/countries'

type AnimationPhase = 'form' | 'folding' | 'closing' | 'flying' | 'delivered'

interface WaitlistModalProps {
  isOpen: boolean
  onClose: () => void
}

export function WaitlistModal({ isOpen, onClose }: WaitlistModalProps) {
  const joinWaitlist = useMutation(api.waitlist.join)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [country, setCountry] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [phase, setPhase] = useState<AnimationPhase>('form')
  const [resultStatus, setResultStatus] = useState<'joined' | 'already_joined'>('joined')

  const nameInputRef = useRef<HTMLInputElement>(null)
  const timersRef = useRef<number[]>([])

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }

  useEffect(() => {
    if (!isOpen) {
      clearTimers()
      return
    }

    setError(null)
    const focusTimer = window.setTimeout(() => nameInputRef.current?.focus(), 40)
    return () => {
      window.clearTimeout(focusTimer)
      clearTimers()
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isSubmitting, onClose])

  if (!isOpen) return null

  const resetAndClose = () => {
    if (isSubmitting) return
    clearTimers()
    setPhase('form')
    setError(null)
    if (phase === 'delivered') {
      setName('')
      setEmail('')
      setCountry('')
    }
    onClose()
  }

  const startLetterAnimation = () => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    if (prefersReducedMotion) {
      setPhase('delivered')
      return
    }

    clearTimers()
    setPhase('folding')
    timersRef.current.push(
      window.setTimeout(() => setPhase('closing'), 650),
      window.setTimeout(() => setPhase('flying'), 1350),
      window.setTimeout(() => setPhase('delivered'), 2550),
    )
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedCountry = country.trim()

    if (!trimmedName) {
      setError('Please enter your name.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!trimmedCountry) {
      setError('Please select your country.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await joinWaitlist({
        name: trimmedName,
        email: trimmedEmail,
        country: trimmedCountry,
      })
      setResultStatus(result.status)
      setIsSubmitting(false)
      startLetterAnimation()
    } catch (err) {
      setIsSubmitting(false)
      const message =
        err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setError(message.replace(/^Uncaught ConvexError:\s*/i, ''))
    }
  }

  return (
    <div
      className="waitlist-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          resetAndClose()
        }
      }}
    >
      <div className="waitlist-card">
        <button
          type="button"
          className="waitlist-close"
          onClick={resetAndClose}
          disabled={isSubmitting}
          aria-label="Close waitlist form"
        >
          ×
        </button>

        {phase === 'form' ? (
          <form className="waitlist-form" onSubmit={handleSubmit} noValidate>
            <div className="letter-header">
              <span className="letter-kicker">To: My Alter</span>
              <h2 id="waitlist-title">Join the waitlist</h2>
              <p className="letter-sub">
                We’re still building. Leave your details and we’ll send an invite when your spot opens.
              </p>
            </div>

            <div className="field-group">
              <label htmlFor="waitlist-name">Name</label>
              <input
                ref={nameInputRef}
                id="waitlist-name"
                type="text"
                placeholder="Your name"
                autoComplete="name"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="waitlist-email">Email</label>
              <input
                id="waitlist-email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="waitlist-country">Country</label>
              <select
                id="waitlist-country"
                autoComplete="country-name"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
              >
                <option value="">Select your country</option>
                {COUNTRIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p className="waitlist-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="waitlist-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Sealing letter…' : 'Send letter'}
              <span aria-hidden="true">›</span>
            </button>
          </form>
        ) : phase === 'delivered' ? (
          <div className="waitlist-delivered">
            <div className="delivered-badge" aria-hidden="true">
              <svg viewBox="0 0 64 64" width="52" height="52" fill="none">
                <rect x="12" y="20" width="38" height="24" rx="10" fill="var(--mailbox-body)" stroke="var(--ink)" strokeWidth="2.2" />
                <path d="M22 20v24" stroke="var(--ink)" strokeWidth="2" />
                <path d="M31 44v11" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M40 24V12l10 3.5-10 3.5" fill="var(--accent)" stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M16 32h4" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
            <h2 id="waitlist-title">
              {resultStatus === 'already_joined'
                ? 'Already in the mailbox!'
                : 'Letter delivered!'}
            </h2>
            <p className="delivered-copy">
              {resultStatus === 'already_joined'
                ? `We already have ${email.trim()} on our waitlist. Hang tight—your invite is queued.`
                : `Thanks, ${name.trim()} (${country}). We tucked your note safely into the mailbox and will write to ${email.trim()} when your invite is ready.`}
            </p>
            <button
              type="button"
              className="waitlist-submit"
              onClick={resetAndClose}
            >
              Done <span aria-hidden="true">›</span>
            </button>
          </div>
        ) : (
          <div className={`mail-stage phase-${phase}`} aria-live="polite">
            <p className="stage-caption">
              {phase === 'folding' && 'Folding your letter…'}
              {phase === 'closing' && 'Sealing the envelope…'}
              {phase === 'flying' && 'Flying to the mailbox…'}
            </p>

            <div className="stage-scene" aria-hidden="true">
              <svg
                className="flight-trail"
                viewBox="0 0 260 120"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M 55 82 Q 130 14 212 56"
                  stroke="var(--ink)"
                  strokeWidth="1.6"
                  strokeDasharray="4 5"
                  strokeLinecap="round"
                />
              </svg>

              <div className="envelope-rig">
                <div className="envelope-back" />

                <div className="letter-sheet">
                  <div className="letter-line letter-line--title" />
                  <div className="letter-line" />
                  <div className="letter-line letter-line--short" />
                  <div className="letter-sign">{name.trim() || 'friend'}</div>
                </div>

                <div className="envelope-front">
                  <svg viewBox="0 0 120 76" width="100%" height="100%" preserveAspectRatio="none">
                    <path
                      d="M0 0 L60 44 L120 0 L120 76 L0 76 Z"
                      fill="var(--envelope-front)"
                      stroke="var(--ink)"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M0 76 L46 42 M120 76 L74 42"
                      stroke="var(--ink)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                <div className="envelope-flap">
                  <svg viewBox="0 0 120 48" width="100%" height="100%" preserveAspectRatio="none">
                    <path
                      d="M0 0 L120 0 L60 44 Z"
                      fill="var(--envelope-flap)"
                      stroke="var(--ink)"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <div className="wax-seal">m</div>
              </div>

              <div className="mailbox-rig">
                <div className="mailbox-sparkles">
                  <span />
                  <span />
                  <span />
                </div>
                <svg className="mailbox-svg" viewBox="0 0 110 120" width="110" height="120" fill="none">
                  {/* Post */}
                  <rect x="60" y="76" width="8" height="38" rx="2" fill="var(--mailbox-post)" stroke="var(--ink)" strokeWidth="2.2" />
                  {/* Mailbox body */}
                  <path
                    d="M28 42 C28 24 44 18 60 18 L78 18 C90 18 98 28 98 42 L98 76 L28 76 Z"
                    fill="var(--mailbox-body)"
                    stroke="var(--ink)"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  {/* Side crease */}
                  <path
                    d="M48 18 C36 22 32 32 32 44 L32 76"
                    stroke="var(--ink)"
                    strokeWidth="2"
                  />
                  {/* Open slot mouth on left */}
                  <path
                    d="M14 44 C14 33 22 28 32 28 L32 76 L14 76 Z"
                    fill="var(--mailbox-mouth)"
                    stroke="var(--ink)"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  {/* Open door lip */}
                  <path
                    d="M14 76 L6 88 L26 88 L32 76"
                    fill="var(--surface-alt)"
                    stroke="var(--ink)"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  {/* Signal flag */}
                  <g className="mailbox-flag">
                    <path
                      d="M74 44 L74 16 L90 21 L74 26"
                      fill="var(--accent)"
                      stroke="var(--ink)"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <circle cx="74" cy="46" r="3" fill="var(--ink)" />
                  </g>
                </svg>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
