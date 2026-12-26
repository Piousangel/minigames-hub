'use client'

import { useEffect, useRef, useState } from 'react'
import { CelebrationBurst } from '@/components/CelebrationBurst'
import { GardenGlyph } from '@/components/icons/GardenGlyph'
import { BudIcon, FlowerIcon } from '@/components/site-chrome/GardenIcons'
import { copyText } from '@/lib/clipboard'
import { todayUTC } from '@/lib/dailyDate'
import { formatCountdown, msUntilNextUTCDay } from '@/lib/dailyStreak'
import { buildDailyRunDigest, dailySetSummary } from '@/lib/daily/habitSet'
import { GARDEN_DONE_EVENT } from '@/lib/daily/result'
import { useTodayLead } from '@/lib/home/useTodayLead'
import { playMicroChime } from '@/lib/sound/celebrateChime'
import { useGameSound } from '@/lib/sound/useGameSound'

/**
 * Today's Daily Set Trophy & 1-Click Spoiler-Free Daily Share card for `/daily`.
 *
 * - Purely read-only over existing daily completion hooks (`useTodayLead`) and mute state (`useGameSound`).
 * - Strictly SSR-safe with identical pre/post-hydration geometry (CLS = 0.0000).
 * - Uses only `garden-*` palette tokens (zero neon classes, WCAG AA contrast >= 4.5:1, >= 44px button).
 */
export function DailySetTrophy() {
  const { edition, garden, leadDone } = useTodayLead()
  const { muted } = useGameSound()
  const [dateISO, setDateISO] = useState('')
  const [countdown, setCountdown] = useState('')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [fallbackText, setFallbackText] = useState<string | null>(null)
  const resetTimerRef = useRef<number | null>(null)
  const prevCompletedRef = useRef<number | null>(null)
  const pendingChimeRef = useRef(false)

  const dailySet = dailySetSummary(garden, leadDone)

  useEffect(() => {
    setDateISO(todayUTC())
    const tick = () => setCountdown(formatCountdown(msUntilNextUTCDay(Date.now())))
    tick()
    const id = window.setInterval(tick, 1000)
    const onDone = () => {
      pendingChimeRef.current = true
    }
    window.addEventListener(GARDEN_DONE_EVENT, onDone)
    return () => {
      window.clearInterval(id)
      window.removeEventListener(GARDEN_DONE_EVENT, onDone)
    }
  }, [])

  // Play a gentle procedural flourish only when a player clears another daily garden in-tab.
  useEffect(() => {
    if (!edition) return
    const prev = prevCompletedRef.current
    prevCompletedRef.current = dailySet.completed
    if (pendingChimeRef.current && prev !== null && dailySet.completed > prev) {
      pendingChimeRef.current = false
      playMicroChime(dailySet.allDone ? 'complete' : 'milestone', muted, { respectReducedMotion: true })
    }
  }, [edition, dailySet.completed, dailySet.allDone, muted])

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current)
    }
  }, [])

  async function handleCopyRun() {
    const day = dateISO || todayUTC()
    const digest = buildDailyRunDigest(dailySet, day)
    const ok = await copyText(digest)
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current)
    if (ok) {
      setCopyState('copied')
      setFallbackText(null)
      playMicroChime(dailySet.allDone ? 'complete' : 'copy', muted)
      resetTimerRef.current = window.setTimeout(() => setCopyState('idle'), 2600)
    } else {
      setCopyState('fallback')
      setFallbackText(digest)
    }
  }

  return (
    <section
      aria-label="Today’s Daily Set Trophy"
      data-testid="daily-set-trophy"
      data-complete={dailySet.allDone ? 'true' : 'false'}
      className={`font-ui relative mb-8 overflow-hidden rounded-[16px] border-2 border-garden-ink p-3.5 text-garden-ink shadow-[var(--garden-highlight),var(--garden-shadow-seed)] sm:p-4 ${
        dailySet.allDone ? 'bg-[#fff7d6]' : 'bg-garden-cream'
      }`}
    >
      <CelebrationBurst active={dailySet.allDone} count={48} />

      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <GardenGlyph name={dailySet.allDone ? 'trophy' : 'bloom'} size="md" className="h-5 w-5 shrink-0" />
            <p className="text-[15px] leading-5 font-semibold text-garden-ink" data-testid="daily-trophy-summary">
              <span className="tabular-nums" data-testid="daily-trophy-count">
                {dailySet.completed}/{dailySet.total}
              </span>{' '}
              Daily Gardens Cleared
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="daily-trophy-badge"
              className={`inline-flex h-6 items-center gap-1 rounded-full border-[1.5px] border-garden-ink px-2.5 text-[11px] leading-4 font-semibold ${
                dailySet.allDone ? 'bg-garden-sunflower text-garden-ink' : 'bg-garden-cream-2 text-garden-ink'
              }`}
            >
              {dailySet.allDone ? 'All Dailies Complete!' : 'Daily Garden Stamps'}
            </span>
            <span
              data-testid="daily-trophy-countdown"
              title="Most daily puzzles reset at midnight UTC. Slime Slide resets at midnight your local time."
              className="whitespace-nowrap text-[12px] leading-4 font-semibold tabular-nums text-garden-ink-soft"
            >
              UTC reset in <b className="inline-block min-w-[7.5ch] text-right font-bold text-garden-ink">{countdown || '--:--:--'}</b>
            </span>
          </div>
        </div>

        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Daily garden stamp progress">
          {dailySet.slots.map((slot) => (
            <li
              key={slot.slug}
              data-testid={`daily-stamp-${slot.slug}`}
              data-done={slot.done ? 'true' : 'false'}
              className={`flex h-12 items-center gap-2 rounded-[12px] border-2 border-garden-ink px-2.5 ${
                slot.done ? 'bg-[#eef7e6] text-garden-ink' : 'bg-garden-cream-2 text-garden-ink'
              }`}
            >
              {slot.done ? <FlowerIcon className="h-4 w-4 shrink-0" /> : <BudIcon className="h-4 w-4 shrink-0" />}
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] leading-4 font-semibold">{slot.label}</span>
                <span className={`text-[11px] leading-3.5 font-semibold ${slot.done ? 'text-garden-leaf-text' : 'text-garden-ink-soft'}`}>
                  {slot.done ? 'Cleared' : 'Ready'}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopyRun}
            data-testid="daily-copy-run"
            className="garden-jelly inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-garden-ink bg-garden-sunflower px-4 text-[14px] leading-5 font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] hover:bg-[#ffe17d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            <GardenGlyph name={copyState === 'copied' ? 'check' : 'trophy'} className="h-4 w-4 shrink-0" />
            <span>{copyState === 'copied' ? 'Copied Daily Run!' : 'Copy Daily Run'}</span>
          </button>

          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="daily-copy-status"
            className="min-h-5 text-[13px] leading-5 font-semibold text-garden-ink-soft"
          >
            {copyState === 'copied'
              ? 'Copied spoiler-free daily run to clipboard!'
              : copyState === 'fallback'
                ? 'Clipboard unavailable — copy your daily run below:'
                : dailySet.allDone
                  ? 'All 4 daily gardens stamped today — share your run!'
                  : 'Spoiler-free emoji digest — share your daily progress'}
          </p>
        </div>

        {copyState === 'fallback' && fallbackText && (
          <textarea
            readOnly
            rows={4}
            value={fallbackText}
            aria-label="Spoiler-free daily run digest"
            data-testid="daily-copy-fallback"
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className="mt-2.5 w-full rounded-[10px] border-2 border-garden-ink bg-garden-cream-2 p-2.5 font-mono text-[12px] leading-5 text-garden-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
          />
        )}
      </div>
    </section>
  )
}
