import type { Metadata } from 'next'
import { GameTetris } from '@/components/games/GameTetris'

// Falling Blocks 오늘의 블록(#422) 출시 전 내부 미리보기. 공개 /tetris는 12-17(UTC) 전엔 Daily 흔적 0이고 `?daily=preview`도
// 운영 빌드에선 무시한다 — 출시 전 써 보기·e2e는 이 경로만 쓴다. /tools/는 robots 차단 + noindex, canonical은 공개 페이지.
// 이 경로는 어떤 기록도 남기지 않는다(garden:·best:tetris·stats·sendHit 0, 결과 시트·공유 0 — Sprout Sums /tools와 같은 원칙).
export const metadata: Metadata = {
  title: 'Falling Blocks Daily (internal preview)',
  robots: { index: false, follow: false },
  alternates: { canonical: '/tetris' },
}

export default function TetrisDailyToolPage() {
  return (
    <main data-game-page className="min-h-[100svh] px-4 pb-8 pt-3">
      <h1 className="sr-only">Falling Blocks Daily (internal preview)</h1>
      <GameTetris storageKey="best:tetris" internal />
    </main>
  )
}
