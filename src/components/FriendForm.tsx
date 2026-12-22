export type InviteSummary = {
  capacity: number
  accepted: number
  pending: number
  nextExpiry: number | null
}

type Props = {
  mode: 'send' | 'accept'
  busy: string
  receipt: string
  launchOption?: React.ReactNode
  summary?: InviteSummary
  onSubmit: (email: string) => void
}

export function FriendForm({ mode, busy, receipt, summary, onSubmit, launchOption }: Props) {
  const sending = mode === 'send'
  const available = summary ? Math.max(0, summary.capacity - summary.accepted - summary.pending) : 0
  const blocked = sending && !available

  return (
    <form
      className="waitlist-form friend-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy || blocked) return
        const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
        onSubmit(email)
      }}
    >
      {sending && summary && (
        <div className="friend-counts">
          <strong>{available} available</strong>
          <span>{summary.pending} pending</span>
          <span>{summary.accepted} accepted</span>
        </div>
      )}
      <p className="mini-modal-copy">
        {!sending
          ? 'Enter the invited email address, then verify it with Google or an email code on WorkOS. This invitation expires after 3 days.'
          : !summary
            ? busy
              ? 'Checking your invitations…'
              : 'Reopen this window to check your invitations.'
            : available
              ? 'We’ll email a private link that works once. Each link holds a spot for 3 days. If it expires unused, you get the spot back.'
              : summary.pending
                ? 'All remaining spots are reserved. Any unused spots will become available when the links expire.'
                : 'All your invitations have been accepted. You’ve reached your invitation limit.'}
      </p>
      {sending && summary?.nextExpiry != null && (
        <small>
          Next link expires{' '}
          {new Date(summary.nextExpiry).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
          .
        </small>
      )}
      {!blocked && (
        <>
          <div className="field-group">
            <label htmlFor="friend-email">
              {sending ? 'Friend’s email address' : 'Your email address'}
            </label>
            <input
              id="friend-email"
              name="email"
              type="email"
              autoComplete={sending ? 'off' : 'email'}
              placeholder={sending ? 'friend@example.com' : 'you@example.com'}
              required
              maxLength={254}
              disabled={!!busy}
              autoCapitalize="none"
              spellCheck={false}
              key={summary?.pending ?? 'accept'}
            />
          </div>
          {launchOption}
          <button className="waitlist-submit" disabled={!!busy}>
            {busy
              ? sending
                ? 'Sending…'
                : 'Joining…'
              : sending
                ? 'Send invitation'
                : 'Continue to WorkOS'}
            <span aria-hidden="true">→</span>
          </button>
        </>
      )}
      {receipt && (
        <p role="status" className="friend-receipt">
          {receipt}
        </p>
      )}
    </form>
  )
}
