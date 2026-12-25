import { useEffect, useMemo, useState } from 'react'

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export type TypedSequenceState = {
  counts: number[]
  activeIndex: number
}

type SequenceOptions = {
  enabled?: boolean
  startDelay?: number
  speed?: number
  eraseSpeed?: number
  typeGap?: number
  eraseGap?: number
  holdMs?: number
  restartGap?: number
}

/**
 * Drives multiple TypedText phrases from a single clock so they always stay
 * in sync: type forward in order (1 -> N), hold, then backspace out in reverse
 * order (N -> 1), pause briefly, and repeat with zero timer drift.
 */
export function useTypedSequence(
  phrases: readonly string[],
  {
    enabled = true,
    startDelay = 300,
    speed = 38,
    eraseSpeed = 22,
    typeGap = 180,
    eraseGap = 110,
    holdMs = 1800,
    restartGap = 380,
  }: SequenceOptions = {},
): TypedSequenceState {
  const lengths = useMemo(() => phrases.map((p) => Array.from(p).length), [phrases])
  const fullState = useMemo(
    () => ({ counts: lengths, activeIndex: -1 }),
    [lengths],
  )
  const emptyState = useMemo(
    () => ({ counts: lengths.map(() => 0), activeIndex: -1 }),
    [lengths],
  )

  const timeline = useMemo(() => {
    const typeStarts: number[] = []
    const typeEnds: number[] = []
    let t = startDelay
    for (let i = 0; i < lengths.length; i++) {
      typeStarts.push(t)
      t += lengths[i] * speed
      typeEnds.push(t)
      if (i < lengths.length - 1) t += typeGap
    }
    const holdEnd = t + holdMs
    const eraseStarts = new Array<number>(lengths.length).fill(0)
    const eraseEnds = new Array<number>(lengths.length).fill(0)
    t = holdEnd
    for (let i = lengths.length - 1; i >= 0; i--) {
      eraseStarts[i] = t
      t += lengths[i] * eraseSpeed
      eraseEnds[i] = t
      if (i > 0) t += eraseGap
    }
    return {
      typeStarts,
      typeEnds,
      holdEnd,
      eraseStarts,
      eraseEnds,
      cycleMs: t + restartGap,
    }
  }, [lengths, startDelay, speed, eraseSpeed, typeGap, eraseGap, holdMs, restartGap])

  const [state, setState] = useState<TypedSequenceState>(() =>
    !enabled || prefersReducedMotion() ? fullState : emptyState,
  )

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) {
      setState(fullState)
      return
    }

    let rafId = 0
    let origin = performance.now()
    let prevKey = ''

    const tick = (now: number) => {
      const elapsed = (now - origin) % timeline.cycleMs
      const counts = new Array<number>(lengths.length)
      let activeIndex = -1

      for (let i = 0; i < lengths.length; i++) {
        const len = lengths[i]
        if (elapsed < timeline.typeStarts[i]) {
          counts[i] = 0
        } else if (elapsed < timeline.typeEnds[i]) {
          const step = Math.floor((elapsed - timeline.typeStarts[i]) / speed) + 1
          counts[i] = Math.min(len, step)
          activeIndex = i
        } else if (elapsed < timeline.eraseStarts[i]) {
          counts[i] = len
        } else if (elapsed < timeline.eraseEnds[i]) {
          const gone = Math.floor((elapsed - timeline.eraseStarts[i]) / eraseSpeed) + 1
          counts[i] = Math.max(0, len - gone)
          activeIndex = i
        } else {
          counts[i] = 0
        }
      }

      const key = `${activeIndex}:${counts.join(',')}`
      if (key !== prevKey) {
        prevKey = key
        setState({ counts, activeIndex })
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const onVisibility = () => {
      if (!document.hidden) origin = performance.now()
    }
    document.addEventListener('visibilitychange', onVisibility)
    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, lengths, timeline, speed, eraseSpeed, fullState])

  return state
}

type TypedTextProps = {
  text: string
  className?: string
  /** Controlled character count (used with `useTypedSequence` for synced animation). */
  count?: number
  /** Whether this phrase currently owns the active typing/backspacing cursor. */
  active?: boolean
}

/**
 * Renders a phrase where every character keeps its fixed layout box at all
 * frames (opacity-only reveal + zero-width overlay cursor) so surrounding text
 * never shifts or re-wraps while typing or backspacing.
 */
export function TypedText({ text, className, count, active = false }: TypedTextProps) {
  const chars = useMemo(() => Array.from(text), [text])
  const visibleCount = count ?? chars.length
  const showCursor = active && visibleCount > 0
  const classes = ['typed', className, active ? 'typed--started' : ''].filter(Boolean).join(' ')

  return (
    <span className={classes}>
      <span className="typed-live" aria-hidden="true">
        {chars.map((char, index) => (
          <span
            key={index}
            className={
              'typed-char' + (showCursor && index === visibleCount - 1 ? ' typed-char--cursor' : '')
            }
            data-shown={index < visibleCount}
          >
            {char}
          </span>
        ))}
      </span>
      <span className="visually-hidden">{text}</span>
    </span>
  )
}
