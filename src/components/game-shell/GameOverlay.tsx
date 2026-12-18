'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Confetti } from './Confetti'
import { useGameNav } from '@/components/GameNav'
import { nearestGoalHint } from '@/lib/achievements'
import { siteConfig } from '@/lib/siteConfig'
import { hasLeaderboard } from '@/lib/leaderboard'
import { sendHit } from '@/lib/hit'
import { isEndless } from '@/lib/games/gameMeta'
import { OverlayScoreSubmit } from './OverlayScoreSubmit'
import { GardenGlyph, type GardenGlyphName } from '@/components/icons/GardenGlyph'

/** 글자 흐름 안에 놓는 정원 글리프(#291) — 1em 남짓, 글자 기준선에 맞춤 */
const INLINE_GLYPH = 'mr-1.5 inline-block h-[1.15em] w-[1.15em] align-[-0.2em]'

/** 덮개 자리(offsetParent)별: 덮개 전 min-height와 지금 떠 있는 덮개 수(R7f 짧은 판 최소 높이). */
const seats = new WeakMap<HTMLElement, { prev: string; open: number }>()
/** peek 상자 아래끝과 화면 아래끝 사이 최소 여백(px) */
const PEEK_SCREEN_GAP = 8

/**
 * Shared win/lose/draw overlay: blurred backdrop, entrance animation, optional
 * confetti on win. Fills its positioned parent (`absolute inset-0`).
 * `draw` is a neutral card (no green/red, no win confetti) for tied results.
 *
 * `testId` and any accessibility wiring are supplied by the caller so existing
 * e2e selectors (`game-over`, `you-win`, …) are preserved per game.
 */
export function GameOverlay({
  show,
  variant,
  title,
  children,
  testId,
  tone = 'neon',
  compact = false,
  minimal = false,
  quietNext = false,
  noBoard = false,
  peek,
  keepSeat = false,
}: {
  show: boolean
  variant: 'win' | 'lose' | 'draw'
  title: string
  children?: ReactNode
  testId?: string
  /** 'cozy': 동화풍 게임용(네온 글로우 없이 크림 패널·갈색 외곽선). 기본 'neon'은 기존과 동일. */
  tone?: 'neon' | 'cozy'
  /** opt-in: 패널 안 간격·제목·여백을 줄여 390 폭의 작은 판(≈358px)보다 패널이 커지지 않게 한다.
   * 결과 줄이 한 줄 더 붙는 게임(2048 Animals)용. 기본 false = 기존 동작 그대로. */
  compact?: boolean
  /** opt-in: 넛지(목표·RUN)·리더보드 제출/링크를 숨긴다 — 자기 결과 칸이 주인공인 판(Snake Daily #311)용. Next 링크는 남긴다.
   * 기본 false = 기존 동작 그대로. */
  minimal?: boolean
  /** opt-in: 'Next: <게임>'을 버튼 대신 글 링크 크기로 — 게임 자기 주 CTA(Next level 등)보다 무겁지 않게(Unblock 손 레벨 #364).
   * 링크·href·집계(next_ovl)·testid는 그대로. 기본 false = 기존 동작 그대로. */
  quietNext?: boolean
  /** opt-in: 주간 리더보드 제출·링크만 숨긴다(넛지·Next는 남김) — 이번 판 점수가 리더보드 점수(best:<slug>)와 다른 판
   * (Falling Blocks Daily #422 B1: 제출 칸은 Classic 최고점을 올린다)용. 기본 false = 기존 동작 그대로. */
  noBoard?: boolean
  /** opt-in: 방금 푼 판의 윗부분이 보이게 — 값(CSS 길이, %는 판 폭 기준)까지는 상자를 두지 않고 그 아래부터 상자를 놓는다
   * (판 아래로 넘칠 수 있다). 덮개는 밝은 크림 35%·흐림 없음. Unblock 카드 769: 밤색 덮개가 크림·초록 판을 통째로 가려
   * 톤이 끊겼고, 푼 길(출구 줄)이 안 보였다. 기본(없음) = 기존 동작 그대로. */
  peek?: string
  /** opt-in: 상자가 덮개보다 커도 덮개 자리(판)의 최소 높이를 늘리지 않는다 — 판 크기·위치가 결과 전후로 같고, 상자는 판 아래로 넘친다.
   * 2048 카드 778: 390에서 결과 상자(≈390px)가 정사각 판(358px)보다 커서 판이 358×413으로 늘어 나무 판이 깨지고 아래 칩·Play next가 밀렸다.
   * 기본 false = 기존 동작 그대로(짧은 판 게임은 판이 늘어난다, R7f). */
  keepSeat?: boolean
}) {
  const cozy = tone === 'cozy'
  // 게임오버 = 최고 이탈 지점. 여기에 '다음 게임'을 꽂아 세션을 이어붙인다(DOMAIN §2, 체류↑).
  // 훅은 early-return 전에 호출.
  const nav = useGameNav()
  // 게임오버 순간, 지금 바로 늘릴 수 있는 목표가 가깝다면 구체적 넛지("1 more win for Champion").
  const [goalHint, setGoalHint] = useState<{ text: string; icon: GardenGlyphName } | null>(null)
  useEffect(() => {
    // endless 게임은 승리가 없으므로 'N more wins' 넛지는 이 판에서 이룰 수 없다 — 제외.
    setGoalHint(show ? nearestGoalHint(3, { excludeUnits: isEndless(nav.slug) ? ['win'] : [] }) : null)
  }, [show, nav.slug])
  // 종료 노출(next_* 이동률의 분모): show가 false→true가 될 때만 1회. 재렌더로 중복 집계되지 않는다.
  useEffect(() => {
    // Next 링크가 실제로 뜰 때만 센다(추천 없음·하이드레이션 전은 분모에서 제외).
    if (show && nav.slug && nav.nextSlug) sendHit(nav.slug, 'next_show')
  }, [show, nav.slug, nav.nextSlug])
  // 판이 짧은 게임(R7e slotter: 덮개 168px에 상자 440px)은 상자가 판 밖 크림 위로 넘쳤다. 상자가 덮개보다 클 때만
  // 덮개의 자리(absolute inset-0의 기준 = offsetParent) 최소 높이를 상자 + 위아래 12px로 늘려 판 안에 들게 한다 — 판이 그만큼
  // 길어지고 덮개가 닫히면 원래대로. 상자가 들어가는 게임은 아무것도 바꾸지 않는다(픽셀 그대로). 상자 높이가 바뀌면(넛지·점수 제출 칸) 다시 잰다.
  const rootRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = rootRef.current
    const seat = root?.offsetParent
    const panel = root?.querySelector<HTMLElement>('[data-overlay-panel]')
    if (!show || keepSeat || !root || !(seat instanceof HTMLElement) || !panel) return
    // 같은 자리에 덮개가 둘 이상 동시에 떠도 원래 값을 한 번만 기억하고, 마지막 덮개가 닫힐 때 되돌린다
    const entry = seats.get(seat) ?? { prev: seat.style.minHeight, open: 0 }
    entry.open++
    seats.set(seat, entry)
    const fit = () => {
      seat.style.minHeight = entry.prev
      const need = panel.offsetHeight // transform(등장 scale)과 무관한 레이아웃 높이
      if (need > root.clientHeight) seat.style.minHeight = `${need + 24}px`
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(panel)
    return () => {
      ro?.disconnect()
      if (--entry.open === 0) {
        seat.style.minHeight = entry.prev
        seats.delete(seat)
      }
    }
  }, [show, keepSeat])
  // peek: 상자가 화면 아래로 넘치면 넘친 만큼 윗여백을 줄인다(0까지 — 짧은 화면은 예전처럼 판 위쪽부터 덮는다).
  // 375×667 같은 폰에서 Game Trio 넛지·다음 게임 링크가 접힌 아래로 가지 않게(카드 769). peek 없는 게임은 이 효과가 아무것도 안 한다.
  useLayoutEffect(() => {
    const root = rootRef.current
    const panel = root?.querySelector<HTMLElement>('[data-overlay-panel]')
    if (!show || !peek || !root || !panel) return
    const fit = () => {
      root.style.paddingTop = peek
      const pad = parseFloat(getComputedStyle(root).paddingTop) || 0
      const over = root.getBoundingClientRect().top + pad + panel.offsetHeight + PEEK_SCREEN_GAP - window.innerHeight
      if (over > 0) root.style.paddingTop = `${Math.max(0, Math.round(pad - over))}px`
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(panel)
    return () => ro?.disconnect()
  }, [show, peek])
  if (!show) return null
  // 승/패/무에 따른 색 — 컨테이너 currentColor 로 .neon-box 발광. 무승부는 중립(본문색).
  const neon = variant === 'win' ? 'var(--neon-green)' : variant === 'lose' ? 'var(--neon-red)' : 'var(--fg-muted)'
  // 세션 연속 플레이(RUN) 게임화: 손실회피로 "한 판 더"를 유도(방문당 플레이 수↑).
  const run = nav.runCount
  const runMilestone = run >= 3 && (run === 3 || run === 5 || run === 10 || run === 20 || run % 25 === 0)
  return (
    <div
      ref={rootRef}
      data-testid={testId}
      role="alertdialog"
      aria-label={title}
      // justify-center-safe: 위 최소 높이로도 못 들어가는 경우(자리 높이가 고정 등) 위로는 넘치지 않게(제목·첫 버튼 보존).
      // 넘치지 않으면 예전 가운데와 같다. overflow는 건드리지 않는다(auto면 상자 발광이 덮개 경계에서 잘려 픽셀이 바뀐다 — R7f 리뷰).
      className={
        peek
          ? 'absolute inset-0 z-10 flex flex-col items-center justify-start gap-3 rounded-xl bg-[#fff3dc]/35'
          : `anim-backdrop-in absolute inset-0 z-10 flex flex-col items-center justify-center-safe gap-3 rounded-xl ${cozy ? 'bg-[#14123a]/70' : 'bg-bg/75'}`
      }
      style={peek ? { paddingTop: peek } : undefined}
      data-peek={peek ? '' : undefined}
    >
      {/* 승리 + 세션 RUN 마일스톤에 축하 — 세션 길이 자체를 보상해 '한 판 더'를 강화(체류↑). */}
      {(variant === 'win' || runMilestone) && <Confetti active={show} />}
      <div
        data-overlay-panel
        style={cozy ? { color: '#5b3a1e', background: 'linear-gradient(#fff3dc, #f3d9aa)', border: '4px solid #5b3a1e', boxShadow: '0 5px 0 #3a2410, inset 0 0 0 3px #fbeccc' } : { color: neon }}
        className={`anim-overlay-in flex flex-col items-center rounded-2xl text-center ${compact ? 'gap-2' : 'gap-4'} ${cozy ? (compact ? 'mx-2 px-4 py-2.5' : 'mx-3 px-6 py-5') : compact ? 'neon-box border border-current/40 bg-bg-2/85 px-5 py-4' : 'neon-box border border-current/40 bg-bg-2/85 px-8 py-6'}`}
      >
        <p className={cozy ? `${compact ? 'text-[1.4rem]' : 'text-[1.7rem]'} font-bold leading-tight tracking-tight` : `neon-text-strong ${compact ? 'text-2xl' : 'text-3xl'} font-extrabold tracking-tight`}>
          {title}
        </p>
        <div className={`flex flex-col items-center ${compact ? 'gap-2' : 'gap-3'} ${cozy ? '' : 'text-fg'}`}>{children}</div>
        {/* 넛지: 목표가 가까우면 구체적으로(강한 동기), 아니면 세션 RUN. 한 줄만 — 클러터 방지. */}
        {minimal ? null : goalHint ? (
          <p data-testid="overlay-goal-hint" className={`text-sm font-semibold ${cozy ? 'text-[#a0561b]' : 'text-neon-amber'}`}>
            {/* 글자 흐름 안의 아이콘 — 두 줄로 접혀도 예전 이모지처럼 첫 줄 앞에 붙는다 */}
            <GardenGlyph name={goalHint.icon} className={INLINE_GLYPH} />
            <span>{goalHint.text} — one more?</span>
          </p>
        ) : (
          run > 1 && (
            <p
              data-testid="overlay-run"
              className={`text-sm font-semibold ${cozy ? 'text-[#7a5230]' : runMilestone ? 'text-neon-amber' : 'text-fg-muted'}`}
            >
              <GardenGlyph name="flame" className={INLINE_GLYPH} />
              <span>{runMilestone ? `${run}-game run! Keep it going —` : `Run ×${run} · one more?`}</span>
            </p>
          )
        )}
        {nav.nextSlug && nav.nextTitle && (
          <Link
            href={nav.nextHref ?? `/${nav.nextSlug}?ref=next`}
            onClick={() => sendHit(nav.slug, 'next_ovl')}
            data-testid="overlay-next-game"
            data-quiet={quietNext ? '' : undefined}
            className={quietNext ? `inline-flex min-h-11 items-center gap-1 px-2 text-xs underline decoration-dotted underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current ${cozy ? 'text-garden-ink-soft hover:text-garden-coral-text' : 'text-fg-muted hover:text-neon-lime'}` : `inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm ${compact ? 'py-1.5' : 'mt-1 py-2'} font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${cozy ? 'border-2 border-[#5b3a1e] bg-[#fff8e8] text-[#5b3a1e] hover:bg-white focus-visible:ring-[#a0561b]' : 'border border-neon-lime/50 bg-surface text-neon-lime hover:bg-neon-lime/10 focus-visible:ring-neon-lime focus-visible:ring-offset-bg'}`}
          >
            {/* 정원 팻말(#291) — 예전 '▶' 글리프. 이름은 글자 'Next: …'가 그대로 맡는다 */}
            <GardenGlyph name="next" size="md" className={quietNext ? "h-4 w-4 shrink-0" : "h-5 w-5 shrink-0"} />
            <span>Next: {nav.nextTitle}</span>
          </Link>
        )}
        {!minimal && !noBoard && hasLeaderboard(nav.slug) && <OverlayScoreSubmit slug={nav.slug} show={show} tone={cozy ? 'garden' : 'neon'} />}
        {/* 리더보드 발견 유도: 페이지 하단(NextRail/GameStats/DailyDock 다음)에 묻혀 있어
            스크롤로는 잘 안 보임 — 게임오버 순간 바로 점프시켜 존재를 알린다(참여율↑). */}
        {!minimal && !noBoard && hasLeaderboard(nav.slug) && (
          <a
            href="#leaderboard"
            data-testid="overlay-leaderboard"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('leaderboard')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            className={`inline-flex items-center gap-1 text-xs underline decoration-dotted underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-2 ${cozy ? 'text-garden-ink-soft hover:text-garden-coral-text' : 'text-fg-muted hover:text-neon-amber'}`}
          >
            <GardenGlyph name="trophy" />
            <span>See this week&apos;s leaderboard</span>
          </a>
        )}
        {/* 후원 넛지: RUN 마일스톤(몰입한 유저)에만, 세션당 한 번뿐인 순간이라 부담 없음. */}
        {runMilestone && siteConfig.kofiUrl && (
          <a
            href={siteConfig.kofiUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="overlay-support"
            // 크림 상자(cozy) 안에서 text-fg-muted는 밤 판의 연보라라 대비가 모자랐다(#291) — 정원 잉크로
            className={`inline-flex items-center gap-1 text-xs underline decoration-dotted underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-2 ${cozy ? 'text-garden-ink-soft hover:text-garden-coral-text' : 'text-fg-muted hover:text-neon-magenta'}`}
          >
            <GardenGlyph name="cup" />
            <span>On a roll — support the site?</span>
          </a>
        )}
      </div>
    </div>
  )
}
