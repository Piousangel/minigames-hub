'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { GameButton } from '@/components/game-shell'
import { OverlayScoreSubmit } from '@/components/game-shell/OverlayScoreSubmit'
import { GardenGlyph, type GardenGlyphName } from '@/components/icons/GardenGlyph'
import { useGameNav } from '@/components/GameNav'
import { MAX_NAME_LEN, hasLeaderboard } from '@/lib/leaderboard'
import { nearestGoalHint } from '@/lib/achievements'
import { isEndless } from '@/lib/games/gameMeta'
import { armGuard } from './endReveal'

/**
 * 결과 창 아래 줄(카드 796~800): 결과 상자가 판 크기 안에 들도록 상자 밖으로 옮긴 두 번째 행동들 —
 * 도전 링크(이름 + 보내기)와 주간 리더보드 제출·링크. 판 바로 아래, 결과 창이 뜰 때만 그린다.
 * 상자 안은 제목·점수·다시 하기·다음 게임만 남아 판이 늘지 않는다(예전: 상자가 판보다 커서 공용 덮개가 판을 늘렸다).
 * armed: 결과 상자와 같은 누름 잠금 — 줄이 조작 버튼 자리에 뜨는 게임(Lagline·Falling Blocks)에서 버튼을 두드리던 손가락이 이름 칸·보내기에 닿지 않게.
 */
export function ResultStrip({ children, testId = 'result-strip', armed }: { children: ReactNode; testId?: string; armed: boolean }) {
  return (
    <div data-testid={testId} className="mt-3 flex flex-col items-center gap-2 text-center text-sm" {...armGuard(armed)}>
      {children}
    </div>
  )
}

/** 도전 링크 한 줄: 이름 입력 + 보내기(예전 결과 상자 안 두 줄을 한 줄로). 동작·문구·testid는 그대로. */
export function ChallengeShareRow({
  name,
  onName,
  onShare,
  label,
}: {
  name: string
  onName: (v: string) => void
  onShare: () => void
  label: string
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2" data-testid="challenge-share">
      <input
        type="text"
        value={name}
        onChange={(e) => onName(e.target.value)}
        maxLength={MAX_NAME_LEN}
        placeholder="Your name"
        aria-label="Your name for the challenge link"
        className="min-h-11 w-36 rounded-lg border border-border bg-bg-2 px-3 py-1.5 text-center text-sm text-fg"
      />
      <GameButton variant="ghost" className="min-h-11" onClick={onShare}>
        {label}
      </GameButton>
    </div>
  )
}

/**
 * 주간 리더보드 제출·링크(공용 결과 창의 두 줄과 같은 부품·문구·조건). 결과 상자엔 noBoard로 끈다.
 * 결과 창과 똑같이 지금 페이지(GameNav)의 slug가 리더보드 게임일 때만 그린다 — 없던 게임에 새로 생기지 않는다.
 */
/**
 * 공용 결과 창의 넛지 한 줄(가까운 목표, 없으면 RUN ×N)을 결과 줄에 — 상자를 minimal로 줄여 판 안에 넣는 판
 * (카드 800 Falling Blocks Classic: 넛지 줄이 붙으면 360·1366에서 상자가 자리보다 커져 판이 늘었다)에서 넛지가 사라지지 않게.
 * 문구·조건·testid는 GameOverlay와 같다(minimal 상자는 넛지를 그리지 않으므로 화면에는 한 곳에만 뜬다). 읽기만 한다.
 */
export function ResultNudge({ show }: { show: boolean }) {
  const nav = useGameNav()
  const [goalHint, setGoalHint] = useState<{ text: string; icon: GardenGlyphName } | null>(null)
  useEffect(() => {
    setGoalHint(show ? nearestGoalHint(3, { excludeUnits: isEndless(nav.slug) ? ['win'] : [] }) : null)
  }, [show, nav.slug])
  const run = nav.runCount
  const runMilestone = run >= 3 && (run === 3 || run === 5 || run === 10 || run === 20 || run % 25 === 0)
  if (!show) return null
  if (goalHint) {
    return (
      <p data-testid="overlay-goal-hint" className="font-semibold text-neon-amber">
        <GardenGlyph name={goalHint.icon} className={INLINE_GLYPH} />
        <span>{goalHint.text} — one more?</span>
      </p>
    )
  }
  if (run <= 1) return null
  return (
    <p data-testid="overlay-run" className={`font-semibold ${runMilestone ? 'text-neon-amber' : 'text-fg-muted'}`}>
      <GardenGlyph name="flame" className={INLINE_GLYPH} />
      <span>{runMilestone ? `${run}-game run! Keep it going —` : `Run ×${run} · one more?`}</span>
    </p>
  )
}

const INLINE_GLYPH = 'mr-1.5 inline-block h-[1.15em] w-[1.15em] align-[-0.2em]'

/** tone 'garden' = 크림 종이 판(GARDEN_PAPER_BOARD) 위 — 점수 제출 칸을 정원 글자색으로(네온 cyan은 크림에서 1.6:1, 카드 797 2차). 기본 'neon'은 예전 그대로. */
export function LeaderboardStrip({ show, tone = 'neon' }: { show: boolean; tone?: 'neon' | 'garden' }) {
  const { slug } = useGameNav()
  if (!hasLeaderboard(slug)) return null
  return (
    <>
      <OverlayScoreSubmit slug={slug} show={show} tone={tone} />
      <a
        href="#leaderboard"
        data-testid="overlay-leaderboard"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('leaderboard')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }}
        className={`inline-flex min-h-11 items-center gap-1 text-sm text-fg-muted underline decoration-dotted underline-offset-2 transition-colors ${tone === 'garden' ? 'hover:text-garden-coral-text' : 'hover:text-neon-amber'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current`}
      >
        <GardenGlyph name="trophy" />
        <span>See this week&apos;s leaderboard</span>
      </a>
    </>
  )
}
