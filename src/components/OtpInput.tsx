import { OTPInput, REGEXP_ONLY_DIGITS, type SlotProps } from 'input-otp'

interface OtpInputProps {
  value: string
  onChange: (value: string) => void
  onComplete?: (value: string) => void
  disabled?: boolean
}

function OtpSlot({ char, placeholderChar, isActive, hasFakeCaret }: SlotProps) {
  return (
    <div
      className={`otp-slot${isActive ? ' otp-slot--active' : ''}${char ? ' otp-slot--filled' : ''}`}
    >
      <span>{char ?? placeholderChar ?? ''}</span>
      {hasFakeCaret && <div className="otp-caret" />}
    </div>
  )
}

export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled,
}: OtpInputProps) {
  return (
    <OTPInput
      maxLength={6}
      pattern={REGEXP_ONLY_DIGITS}
      value={value}
      onChange={onChange}
      onComplete={onComplete}
      disabled={disabled}
      autoComplete="one-time-code"
      inputMode="numeric"
      aria-label="6-digit verification code"
      containerClassName="otp-root"
      render={({ slots }) => (
        <div className="otp-groups">
          <div className="otp-group">
            {slots.slice(0, 3).map((slot, index) => (
              <OtpSlot key={index} {...slot} />
            ))}
          </div>
          <div className="otp-separator" aria-hidden="true">
            –
          </div>
          <div className="otp-group">
            {slots.slice(3, 6).map((slot, index) => (
              <OtpSlot key={index + 3} {...slot} />
            ))}
          </div>
        </div>
      )}
    />
  )
}
