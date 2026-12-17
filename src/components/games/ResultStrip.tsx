'use client'

import type { ReactNode } from 'react'
import { GameButton } from '@/components/game-shell'
import { OverlayScoreSubmit } from '@/components/game-shell/OverlayScoreSubmit'
import { GardenGlyph } from '@/components/icons/GardenGlyph'
import { useGameNav } from '@/components/GameNav'
import { MAX_NAME_LEN, hasLeaderboard } from '@/lib/leaderboard'

/**
 * 결과 창 아래 줄(카드 796~800): 결과 상자가 판 크기 안에 들도록 상자 밖으로 옮긴 두 번째 행동들 —
 * 도전 링크(이름 + 보내기)와 주간 리더보드 제출·링크. 판 바로 아래, 결과 창이 뜰 때만 그린다.
 * 상자 안은 제목·점수·다시 하기·다음 게임만 남아 판이 늘지 않는다(예전: 상자가 판보다 커서 공용 덮개가 판을 늘렸다).
 */
export function ResultStrip({ children, testId = 'result-strip' }: { children: ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="mt-3 flex flex-col items-center gap-2 text-center text-sm">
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
export function LeaderboardStrip({ show }: { show: boolean }) {
  const { slug } = useGameNav()
  if (!hasLeaderboard(slug)) return null
  return (
    <>
      <OverlayScoreSubmit slug={slug} show={show} />
      <a
        href="#leaderboard"
        data-testid="overlay-leaderboard"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('leaderboard')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }}
        className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-muted underline decoration-dotted underline-offset-2 transition-colors hover:text-neon-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
      >
        <GardenGlyph name="trophy" />
        <span>See this week&apos;s leaderboard</span>
      </a>
    </>
  )
}
