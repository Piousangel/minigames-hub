import type { Metadata } from 'next'
import { SproutSums } from '@/components/sproutsums/SproutSums'

// Sprout Sums 비공개 slice(#388) — 48시간 내부 써 보기용. registry·sitemap·홈·llms.txt에 넣지 않는다(/tools/는 robots 차단 + noindex).
// 공개(정식 slug /sprout-sums·홈 NEW·가이드)는 공개 전환 PR-B에서. PR-B부터 `?day`는 지난 날짜만(pastDaysOnly — 미래 판 미리 보기 차단, 리뷰 ① 지적 5). 저장 키는 공개 뒤에도 같다(play.ts).
export const metadata: Metadata = {
  title: 'Sprout Sums prototype (internal)',
  robots: { index: false, follow: false },
}

// min-h 100svh: 390에서 사이트 푸터가 게임 첫 화면에 비치지 않게(4조 혹평)
export default function SproutSumsToolPage() {
  return (
    <main data-game-page className="min-h-[100svh] bg-[linear-gradient(180deg,#cfe8b8_0,#eef5dc_140px,#fffaf0_300px)] px-4 pb-8 pt-3">
      <h1 className="sr-only">Sprout Sums (private prototype)</h1>
      <SproutSums allowDayOverride pastDaysOnly />
    </main>
  )
}
