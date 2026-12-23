import { useEffect, useState } from 'react'

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

type TypedTextProps = {
  text: string
  className?: string
  /** Milliseconds to wait before typing starts. */
  delay?: number
  /** Milliseconds between each typed character. */
  speed?: number
  /** When set, the phrase retypes every `loopDuration` milliseconds. */
  loopDuration?: number
}

/**
 * Reveals a phrase character by character like it's being written, with a caret.
 * Unwritten characters stay in place invisibly so the surrounding text wraps
 * naturally at every screen size, and a visually hidden copy keeps it readable
 * by screen readers.
 */
export function TypedText({ text, className, delay = 0, speed = 38, loopDuration }: TypedTextProps) {
  const [count, setCount] = useState(() => (prefersReducedMotion() ? text.length : 0))
  const [started, setStarted] = useState(() => prefersReducedMotion())

  useEffect(() => {
    if (prefersReducedMotion()) {
      setStarted(true)
      setCount(text.length)
      return
    }

    let delayTimer: number | undefined
    let stepTimer: number | undefined
    let cycleTimer: number | undefined

    const clearTimers = () => {
      if (delayTimer !== undefined) window.clearTimeout(delayTimer)
      if (stepTimer !== undefined) window.clearInterval(stepTimer)
      delayTimer = undefined
      stepTimer = undefined
    }

    const begin = () => {
      clearTimers()
      setStarted(false)
      setCount(0)

      delayTimer = window.setTimeout(() => {
        setStarted(true)
        let next = 0
        stepTimer = window.setInterval(() => {
          next += 1
          setCount(next)
          if (next >= text.length) {
            window.clearInterval(stepTimer)
            stepTimer = undefined
          }
        }, speed)
      }, delay)
    }

    begin()
    if (loopDuration && loopDuration > 0) {
      cycleTimer = window.setInterval(begin, loopDuration)
    }

    return () => {
      clearTimers()
      if (cycleTimer !== undefined) window.clearInterval(cycleTimer)
    }
  }, [text, delay, speed, loopDuration])

  const done = count >= text.length
  const classes = [
    'typed',
    className,
    started ? 'typed--started' : '',
    done ? 'typed--done' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={classes}>
      <span className="typed-live" aria-hidden="true">
        {text.slice(0, count)}
        <span className="typed-caret" />
      </span>
      <span className="typed-rest" aria-hidden="true">
        {text.slice(count)}
      </span>
      <span className="visually-hidden">{text}</span>
    </span>
  )
}
