import React, { useEffect, useRef, useState } from 'react'
import { COUNTRIES } from '../data/countries'
import { postConvexApi } from '../lib/convexHttp'
import { OtpInput } from './OtpInput'
import { BrandLogo } from './BrandLogo'

type AnimationPhase =
  | 'form'
  | 'otp'
  | 'folding'
  | 'closing'
  | 'flying'
  | 'delivered'

type EmailAvailability = 'idle' | 'checking' | 'exists' | 'available'

interface WaitlistModalProps {
  isOpen: boolean
  referralToken?: string | null
  onClose: () => void
}

type CheckEmailResponse = {
  exists: boolean
}

type RequestOtpResponse =
  | { status: 'otp_sent' }
  | { status: 'already_joined'; id: string }

type VerifyOtpResponse = {
  status: 'joined' | 'already_joined'
  id: string
  name: string
  country: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function WaitlistModal({
  isOpen,
  referralToken,
  onClose,
}: WaitlistModalProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [country, setCountry] = useState('')
  const [otp, setOtp] = useState('')
  const [emailStatus, setEmailStatus] = useState<EmailAvailability>('idle')
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resendNotice, setResendNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [phase, setPhase] = useState<AnimationPhase>('form')
  const [resultStatus, setResultStatus] = useState<'joined' | 'already_joined'>(
    'joined',
  )

  const nameInputRef = useRef<HTMLInputElement>(null)
  const verifyingRef = useRef(false)
  const lastCheckedEmailRef = useRef('')
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Resend cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(
      () => setResendCooldown((prev) => Math.max(0, prev - 1)),
      1000,
    )
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  // Check whether entered email already exists on the waitlist
  useEffect(() => {
    if (!isOpen || phase !== 'form') return
    const trimmed = email.trim().toLowerCase()

    if (!EMAIL_REGEX.test(trimmed)) {
      lastCheckedEmailRef.current = ''
      setEmailStatus('idle')
      return
    }

    if (trimmed === lastCheckedEmailRef.current) return

    let cancelled = false
    setEmailStatus('checking')

    const timer = window.setTimeout(() => {
      void postConvexApi<CheckEmailResponse>('/api/waitlist/check-email', {
        email: trimmed,
      })
        .then((res) => {
          if (cancelled) return
          lastCheckedEmailRef.current = trimmed
          setEmailStatus(res.exists ? 'exists' : 'available')
        })
        .catch(() => {
          if (!cancelled) setEmailStatus('idle')
        })
    }, 400)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [email, isOpen, phase])

  // Drive the 3-stage letter -> envelope -> mailbox animation cleanly
  useEffect(() => {
    if (!isOpen) return

    if (phase === 'folding') {
      const id = window.setTimeout(() => setPhase('closing'), 650)
      return () => window.clearTimeout(id)
    }
    if (phase === 'closing') {
      const id = window.setTimeout(() => setPhase('flying'), 700)
      return () => window.clearTimeout(id)
    }
    if (phase === 'flying') {
      const id = window.setTimeout(() => setPhase('delivered'), 1200)
      return () => window.clearTimeout(id)
    }
  }, [isOpen, phase])

  // Focus input when form opens & handle Escape key
  useEffect(() => {
    if (!isOpen) return

    let focusTimer: number | undefined
    if (phase === 'form') {
      focusTimer = window.setTimeout(() => nameInputRef.current?.focus(), 40)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting && !isResending) {
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      if (focusTimer !== undefined) window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, isSubmitting, isResending, phase])

  if (!isOpen) return null

  const resetAndClose = () => {
    if (isSubmitting || isResending) return
    verifyingRef.current = false
    setPhase('form')
    setError(null)
    setResendNotice(null)
    setOtp('')
    setResendCooldown(0)
    if (phase === 'delivered') {
      setName('')
      setEmail('')
      setCountry('')
      setEmailStatus('idle')
      lastCheckedEmailRef.current = ''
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

    setPhase('folding')
  }

  const requestOtpCode = async (isResend = false) => {
    setError(null)
    setResendNotice(null)
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedCountry = country.trim()

    if (!trimmedName) {
      setError('Please enter your name.')
      return
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!trimmedCountry) {
      setError('Please select your country.')
      return
    }

    if (isResend) {
      setIsResending(true)
    } else {
      setIsSubmitting(true)
    }

    try {
      const response = await postConvexApi<RequestOtpResponse>(
        '/api/waitlist/request-otp',
        {
          name: trimmedName,
          email: trimmedEmail,
          country: trimmedCountry,
          referralToken: referralToken || undefined,
        },
      )

      setIsSubmitting(false)
      setIsResending(false)

      if (response.status === 'already_joined') {
        setEmailStatus('exists')
        setResultStatus('already_joined')
        setPhase('delivered')
        return
      }

      setOtp('')
      setResendCooldown(30)
      if (isResend) {
        setResendNotice('A new 6-digit code was sent to your email.')
      }
      setPhase('otp')
    } catch (err) {
      setIsSubmitting(false)
      setIsResending(false)
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send verification code. Please try again.',
      )
    }
  }

  const handleFormSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await requestOtpCode(false)
  }

  const submitOtpVerification = async (codeToVerify: string) => {
    if (verifyingRef.current || isSubmitting || isResending) return
    setError(null)
    setResendNotice(null)

    const cleanCode = codeToVerify.trim()
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Please enter the 6-digit verification code.')
      return
    }

    verifyingRef.current = true
    setIsSubmitting(true)
    try {
      const response = await postConvexApi<VerifyOtpResponse>(
        '/api/waitlist/verify-otp',
        {
          email: email.trim(),
          code: cleanCode,
        },
      )

      verifyingRef.current = false
      setIsSubmitting(false)
      setResultStatus(response.status)
      startLetterAnimation()
    } catch (err) {
      verifyingRef.current = false
      setIsSubmitting(false)
      setError(
        err instanceof Error
          ? err.message
          : 'Verification failed. Please check the code and try again.',
      )
    }
  }

  const handleOtpSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await submitOtpVerification(otp)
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
          disabled={isSubmitting || isResending}
          aria-label="Close waitlist form"
        >
          ×
        </button>

        {phase === 'form' ? (
          <form className="waitlist-form" onSubmit={handleFormSubmit} noValidate>
            <div className="letter-header">
              <span className="letter-kicker kicker-brand">
                <BrandLogo size={14} />
                <span>To: My Alter</span>
              </span>
              <h2 id="waitlist-title">Join the waitlist</h2>
              <p className="letter-sub">
                We’re still building. Leave your details and we’ll verify your email with a 6-digit code.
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
              {emailStatus === 'checking' && (
                <span className="email-status email-status--checking">
                  Checking waitlist…
                </span>
              )}
              {emailStatus === 'exists' && (
                <span className="email-status email-status--exists">
                  Already on the waitlist — this email is already registered.
                </span>
              )}
              {emailStatus === 'available' && (
                <span className="email-status email-status--new">
                  Not registered yet — we’ll send a 6-digit OTP to verify.
                </span>
              )}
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
              {isSubmitting
                ? 'Sending code…'
                : emailStatus === 'exists'
                  ? 'View status'
                  : 'Continue'}
              <span aria-hidden="true">›</span>
            </button>
          </form>
        ) : phase === 'otp' ? (
          <form className="waitlist-form" onSubmit={handleOtpSubmit} noValidate>
            <div className="letter-header">
              <span className="letter-kicker kicker-brand">
                <BrandLogo size={14} />
                <span>Verify your email</span>
              </span>
              <h2 id="waitlist-title">Enter 6-digit code</h2>
              <p className="letter-sub">
                We sent a verification code to <strong>{email.trim()}</strong>.
              </p>
            </div>

            <div className="otp-field-wrap">
              <OtpInput
                value={otp}
                onChange={(val) => {
                  setOtp(val)
                  if (error) setError(null)
                }}
                onComplete={(completed) => {
                  void submitOtpVerification(completed)
                }}
                disabled={isSubmitting || isResending}
              />
            </div>

            {resendNotice && !error && (
              <p className="email-status email-status--new" role="status">
                {resendNotice}
              </p>
            )}

            {error && (
              <p className="waitlist-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="waitlist-submit"
              disabled={isSubmitting || isResending || otp.length < 6}
            >
              {isSubmitting ? 'Verifying…' : 'Send letter'}
              <span aria-hidden="true">›</span>
            </button>

            <div className="otp-actions-row">
              <button
                type="button"
                className="text-action-btn"
                disabled={isSubmitting || isResending}
                onClick={() => {
                  setPhase('form')
                  setError(null)
                  setResendNotice(null)
                  setOtp('')
                }}
              >
                Edit details
              </button>

              <button
                type="button"
                className="text-action-btn"
                disabled={isSubmitting || isResending || resendCooldown > 0}
                onClick={() => {
                  void requestOtpCode(true)
                }}
              >
                {isResending
                  ? 'Sending…'
                  : resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend code'}
              </button>
            </div>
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

                <div className="wax-seal">
                  <BrandLogo size={13} />
                </div>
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
