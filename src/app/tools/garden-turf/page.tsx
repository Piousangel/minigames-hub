import type { Metadata } from 'next'
import { GardenTurf } from '@/components/gardenturf/GardenTurf'

// Garden Turf 비공개 슬라이스(#292). registry·sitemap·홈·llms.txt에 넣지 않는다 — /tools/는 robots 차단 + noindex.
// 공개(정식 slug·홈 등록)는 별도 카드.
export const metadata: Metadata = {
  title: 'Garden Turf prototype (internal)',
  robots: { index: false, follow: false },
}

export default function GardenTurfPage() {
  return (
    <main data-game-page className="min-h-full bg-[linear-gradient(180deg,#ff9d7a_0,#ffc6a0_120px,#fffaf0_260px)] px-4 pb-8 pt-1">
      <h1 className="sr-only">Garden Turf (private prototype)</h1>
      <GardenTurf />
    </main>
  )
}
