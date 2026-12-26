'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { LazyAccountTextLink } from '@/components/account/lazy'
import { CelebrationBurst } from '@/components/CelebrationBurst'
import { SpotlightTeaser } from '@/components/SpotlightTeaser'
import { useGameNav } from '@/components/GameNav'
import { GardenGlyph } from '@/components/icons/GardenGlyph'
import { copyText } from '@/lib/clipboard'
import {
  currentStreak,
  formatCountdown,
  loadStreak,
  milestoneReached,
  msUntilNextUTCDay,
} from '@/lib/dailyStreak'
import { msUntilNextLocalDay, todayUTC } from '@/lib/dailyDate'
import { buildDailyRunDigest, dailySetSummary } from '@/lib/daily/habitSet'
import { GARDEN_DONE_EVENT } from '@/lib/daily/result'
import { dailyHref } from '@/lib/games/dailyFirst'
import { gameIndex } from '@/lib/games/gameIndex'
import { sendHit } from '@/lib/hit'
import { useTodayLead } from '@/lib/home/useTodayLead'
import { playMicroChime } from '@/lib/sound/celebrateChime'
import { useGameSound } from '@/lib/sound/useGameSound'
import { loadPlayedToday, QUEST_TARGET } from '@/lib/today'

/**
 * 게임 페이지 리턴 훅 — SEO·커뮤니티 유입은 홈이 아니라 개별 게임 페이지에 착지하는데
 * 그 페이지엔 재방문 장치가 없었다(팀 결정). 완주 직후(보드 아래, NextRail 인접)에 사이트
 * day-streak·오늘 퀘스트 진행·다음 데일리 카운트다운을 노출해 방문자를 재방문자로 전환한다.
 *
 * 기존 헬퍼만 조립(신규 로직 없음). 클라이언트 전용·하이드레이션 안전(준비 전 렌더 안 함).
 * above-the-fold를 밀지 않게 보드 아래에만 둔다.
 *
 * 카드 821 — 글이 실제 규칙을 말한다(규칙은 그대로):
 * - 연속 = 'Visit streak'. RecordPlay가 게임 쪽을 여는 것만으로 하루 한 번 올린다(UTC 날짜·프리즈 있음).
 *   게임별 결과 시트의 'days in a row'(게임마다 따로, 정원 데일리는 프리즈 없음)와 이름을 나눈다.
 * - 오늘 진행 = 'Daily Three'(오늘 연 서로 다른 게임 수 — 결과 덮개 넛지와 같은 업적·같은 이름, D-1209-06 ③).
 *   머리 pill 'Today x/3'(정원 3종 핀 수)과 이름을 나눈다.
 * - 'Next daily' = 이 쪽 게임의 다음 판. 말랑 미끄럼길은 현지 자정(D3, garden.ts gardenDay와 같은 규칙), 나머지는 UTC 자정.
 */
export function DailyDock() {
  const nav = useGameNav()
  const localRollover = nav.slug === 'slime-slide'
  const { edition, garden, leadDone } = useTodayLead()
  const { muted } = useGameSound()
  const [ready, setReady] = useState(false)
  const [today, setToday] = useState('')
  const [streak, setStreak] = useState(0)
  const [freezes, setFreezes] = useState(0)
  const [doneToday, setDoneToday] = useState(false)
  const [played, setPlayed] = useState(0)
  const [countdown, setCountdown] = useState('')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [fallbackText, setFallbackText] = useState<string | null>(null)
  const resetTimerRef = useRef<number | null>(null)
  const prevCompletedRef = useRef<number | null>(null)
  const pendingChimeRef = useRef(false)

  const dailySet = dailySetSummary(garden, leadDone)

  useEffect(() => {
    const day = todayUTC()
    const s = loadStreak('site:streak')
    setToday(day)
    setStreak(currentStreak(s, day))
    setFreezes(s?.freezes ?? 0)
    setDoneToday(s?.lastDate === day)
    setPlayed(loadPlayedToday(day).length)
    setReady(true)
    const onDone = () => {
      pendingChimeRef.current = true
    }
    window.addEventListener(GARDEN_DONE_EVENT, onDone)
    return () => window.removeEventListener(GARDEN_DONE_EVENT, onDone)
  }, [])

  useEffect(() => {
    const untilNext = localRollover ? msUntilNextLocalDay : msUntilNextUTCDay
    const tick = () => setCountdown(formatCountdown(untilNext(Date.now())))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [localRollover])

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

  if (!ready) return null

  const done = Math.min(played, QUEST_TARGET)
  const questComplete = done >= QUEST_TARGET
  const milestone = milestoneReached(streak)
  const nextDailyPick = nav.picks.today
  const nextDailyTitle = nextDailyPick ? (gameIndex.find((g) => g.slug === nextDailyPick.slug)?.h1 ?? nextDailyPick.slug) : null
  const nextDailyUrl = nextDailyPick ? dailyHref(nextDailyPick.slug) : '/daily'

  async function handleCopyDailyRun() {
    const digest = buildDailyRunDigest(dailySet, today || todayUTC(), streak)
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
      aria-label="Your daily progress"
      className={`relative mt-8 overflow-hidden rounded-xl border bg-surface/60 p-4 ${
        dailySet.allDone ? 'border-neon-amber/60' : 'border-border'
      }`}
      data-testid="daily-dock"
      data-daily-complete={dailySet.allDone ? 'true' : 'false'}
    >
      <CelebrationBurst active={dailySet.allDone} count={40} />

      <div className="relative z-10">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {/* 사이트 방문 연속(게임 쪽을 연 날) — 게임별 'days in a row'와 다른 이름 */}
        <div className="flex items-baseline gap-2">
          <span className="text-xs text-fg-muted">Visit streak</span>
          <span className="inline-flex items-center gap-1.5 self-center text-xl font-bold text-neon-amber" data-testid="dock-streak">
            <GardenGlyph name="flame" size="md" className="h-5 w-5 shrink-0" />
            {streak}
          </span>
          <span className="text-xs text-fg-muted">day{streak === 1 ? '' : 's'}</span>
          {freezes > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-neon-cyan/40 px-1.5 py-0.5 text-[10px] font-semibold text-neon-cyan"
              title="A freeze covers one missed day of your visit streak"
            >
              <GardenGlyph name="frost" className="h-3 w-3 shrink-0" />
              <span className="sr-only">Streak freezes: </span>
              {freezes}
            </span>
          )}
          {/* 구글 로그인(#418) 텍스트 링크 — 연속 3일 이상, 꺼진 빌드에는 없다 */}
          {process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true' && streak >= 3 && <LazyAccountTextLink text="Keep your streak" className="self-center text-xs text-neon-cyan" />}
        </div>

        {/* 오늘 연 서로 다른 게임 수 = 결과 덮개 넛지의 Daily Three(같은 업적·같은 이름) — 머리 pill 'Today x/3'(정원)과 다른 이름 */}
        <div className="flex items-center gap-2" title="Different games you opened today">
          <span className="text-xs text-fg-muted">Daily Three</span>
          <span className="font-bold tabular-nums text-neon-cyan" data-testid="dock-quest">
            {done}/{QUEST_TARGET}
          </span>
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: QUEST_TARGET }, (_, i) => (
              <span
                key={i}
                className={`h-2 w-4 rounded-full ${i < done ? 'bg-neon-cyan' : 'bg-white/10'}`}
              />
            ))}
          </span>
        </div>

        {/* 오늘의 데일리 세트 완료 진행률(기존 garden:done + fence-garden 기록 읽기 전용) */}
        <div className="flex flex-wrap items-center gap-2" title="Flagship daily gardens cleared today">
          <span className="text-xs text-fg-muted">Daily Gardens</span>
          <span className="font-bold tabular-nums text-accent" data-testid="dock-daily-set">
            {dailySet.completed}/{dailySet.total}
          </span>
          <span className="flex items-center gap-1" role="img" aria-label={`${dailySet.completed} of ${dailySet.total} Daily Gardens Cleared`}>
            {dailySet.slots.map((slot) => (
              <span
                key={slot.slug}
                title={`${slot.label}: ${slot.done ? 'Cleared' : 'Ready'}`}
                className={`inline-flex h-4 w-4 items-center justify-center rounded-full border ${
                  slot.done ? 'border-accent/60 bg-accent/15' : 'border-white/20 bg-white/5'
                }`}
              >
                {slot.done && <GardenGlyph name="bloom" className="h-3 w-3 shrink-0" />}
              </span>
            ))}
          </span>
          {dailySet.allDone && (
            <span
              data-testid="dock-daily-complete"
              className="inline-flex items-center gap-1 rounded-full border border-neon-amber/50 bg-neon-amber/15 px-2 py-0.5 text-[11px] font-bold text-neon-amber"
            >
              <GardenGlyph name="trophy" className="h-3.5 w-3.5 shrink-0" />
              All Dailies Complete!
            </span>
          )}
        </div>

        {/* 다음 데일리 카운트다운 */}
        {countdown && (
          <div className="ml-auto flex items-baseline gap-2">
            <span
              className="text-[10px] uppercase tracking-wide text-fg-muted"
              title={localRollover ? 'This game’s next daily arrives at midnight your time' : 'Most daily games roll over at midnight UTC'}
            >
              Next daily
            </span>
            <span className="tabular-nums font-bold text-neon-amber" data-testid="dock-countdown">
              {countdown}
            </span>
          </div>
        )}
      </div>

      <p className="mt-2 text-xs text-fg-muted">
        {milestone && <GardenGlyph name="bloom" className="mr-1 inline-block h-[1.15em] w-[1.15em] align-[-0.2em]" />}
        {milestone
          ? `${milestone}-day visit streak! Open any game tomorrow to keep it going.`
          : questComplete
            ? 'Daily Three done — 3 different games today. Open any game tomorrow to keep your visit streak.'
            : doneToday
              ? 'Opening a game counts as today’s visit — your visit streak is safe. '
              : 'Open any game today to keep your visit streak. '}
        {!questComplete && !milestone && (
          <Link href="/daily" className="hit-44 inline-flex items-center text-neon-cyan hover:underline">
            See today&apos;s daily games
            <GardenGlyph name="chevron" className="h-3.5 w-3.5 shrink-0" />
          </Link>
        )}
      </p>

      {/* 1-tap Next-Daily Continuum CTA + 1-click Spoiler-Free Daily Share (both min-h-11 >= 44px) */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          href={nextDailyUrl}
          onClick={() => {
            if (nav.slug && nextDailyPick) sendHit(nav.slug, 'next_daily')
          }}
          data-testid="dock-next-daily"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-accent/45 bg-accent/10 px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:border-accent hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span>{nextDailyTitle ? `Next Daily Challenge: ${nextDailyTitle}` : 'Explore all daily challenges'}</span>
          <GardenGlyph name="chevron" className="h-3.5 w-3.5 shrink-0" />
        </Link>

        <button
          type="button"
          onClick={handleCopyDailyRun}
          data-testid="dock-copy-daily"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface-2/80 px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:border-neon-amber/60 hover:text-neon-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <GardenGlyph name={copyState === 'copied' ? 'check' : 'trophy'} className="h-3.5 w-3.5 shrink-0" />
          <span>{copyState === 'copied' ? 'Copied Daily Run!' : 'Copy Daily Run'}</span>
        </button>

        <span
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="dock-copy-status"
          className="text-xs text-fg-muted"
        >
          {copyState === 'copied'
            ? 'Copied spoiler-free daily run!'
            : copyState === 'fallback'
              ? 'Clipboard unavailable — copy below:'
              : ''}
        </span>
      </div>

      {copyState === 'fallback' && fallbackText && (
        <textarea
          readOnly
          rows={4}
          value={fallbackText}
          aria-label="Spoiler-free daily run digest"
          data-testid="dock-copy-fallback"
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
          className="mt-2 w-full rounded-lg border border-border bg-surface-2/90 p-2 font-mono text-xs text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      )}

      {/* 내일의 스포트라이트 예고 + 캘린더 알림(.ics). 게임오버 오버레이는 게임마다 내용 높이가 달라
          카드를 더하면 보드 밖으로 넘칠 수 있어 보드 아래 이곳에 둔다. */}
      <div className="mt-3">
        <SpotlightTeaser />
      </div>
      </div>
    </section>
  )
}
