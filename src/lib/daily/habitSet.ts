import { GARDEN_SLUGS, type Garden } from '@/lib/home/garden'
import { LEAD_SLUG } from '@/lib/home/lead'
import { siteConfig } from '@/lib/siteConfig'

/**
 * Pure daily-habit summary derived solely from existing read-only garden/lead state
 * (`useTodayLead` → `garden:done:*` & `best:fence-garden:daily`).
 * Zero new storage keys, zero side effects.
 */

export const DAILY_SET_SLUGS = [LEAD_SLUG, ...GARDEN_SLUGS] as const
export type DailySetSlug = (typeof DAILY_SET_SLUGS)[number]

const LABELS: Record<DailySetSlug, string> = {
  'fence-garden': 'Fence Garden',
  'slime-slide': 'Slime Slide',
  'plop-landing': 'Plop Landing',
  'acorn-hop': 'Acorn Hop',
}

export interface DailySetSlot {
  slug: DailySetSlug
  label: string
  done: boolean
}

export interface DailySetSummary {
  completed: number
  total: number
  allDone: boolean
  slots: DailySetSlot[]
}

export function dailySetSummary(garden: Garden, leadDone: boolean): DailySetSummary {
  const bloomed = new Set(garden.slots.filter((s) => s.status === 'bloomed').map((s) => s.slug))
  const slots: DailySetSlot[] = DAILY_SET_SLUGS.map((slug) => ({
    slug,
    label: LABELS[slug],
    done: slug === LEAD_SLUG ? leadDone : bloomed.has(slug),
  }))
  const completed = slots.filter((s) => s.done).length
  return {
    completed,
    total: slots.length,
    allDone: completed === slots.length,
    slots,
  }
}

/** NYT-style spoiler-free emoji progress bar for Today's Daily Set. */
export function dailySetGrid(summary: DailySetSummary): string {
  return summary.slots.map((s) => (s.done ? '🌻' : '🌱')).join('')
}

/**
 * Builds a spoiler-free English multi-game emoji digest for 1-click sharing
 * on `/daily` and `DailyDock`. Never reveals puzzle answers or moves.
 */
export function buildDailyRunDigest(summary: DailySetSummary, dateISO: string, streak?: number): string {
  const header = `Quick MiniGames Daily Run · ${dateISO}${summary.allDone ? ' 🏆' : ''}`
  const progress = `${dailySetGrid(summary)} ${summary.completed}/${summary.total} Daily Gardens Cleared${summary.allDone ? ' — All Dailies Complete!' : ''}`
  const stamps = summary.slots.map((s) => `${s.done ? '🌻' : '🌱'} ${s.label}`).join(' · ')
  const lines = [header, progress, stamps]
  if (typeof streak === 'number' && streak > 0) {
    lines.push(`🔥 ${streak}-day visit streak`)
  }
  lines.push(`${siteConfig.url}/daily`)
  return lines.join('\n')
}

/**
 * Strips a leading "Today's " / "Today’s " prefix so combining with
 * "Next Daily:" never produces redundant copy like "Next Daily: Today’s Fence Garden".
 */
export function stripTodayPrefix(title: string): string {
  return title.replace(/^Today['’]s\s+/i, '')
}

/**
 * Spoiler-free 5-garden emoji strip for Sunflower Drop:
 * - `🌻`: bloomed in 1 jump (perfect)
 * - `🌼`: bloomed in 2–3 jumps
 * - `🌱`: not yet bloomed in this session
 */
export function sunflowerGrid(record: readonly (number | null)[], activeIndex?: number, activeJumps?: number): string {
  return record
    .map((v, i) => {
      const existing = v != null && v > 0 ? v : null
      const jumps = i === activeIndex && activeJumps != null && activeJumps > 0 ? (existing == null ? activeJumps : Math.min(existing, activeJumps)) : existing
      if (jumps == null) return '🌱'
      return jumps === 1 ? '🌻' : '🌼'
    })
    .join('')
}
