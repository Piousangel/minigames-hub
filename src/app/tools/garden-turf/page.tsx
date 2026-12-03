import type { Metadata } from 'next'
import { GardenTurf } from '@/components/gardenturf/GardenTurf'

// Garden Turf 내부 확인용(#292). 공개 페이지는 /garden-turf(#294) — 이 경로는 robots 차단 + noindex라 색인 중복이 없고,
// 혹시 링크가 새어도 canonical이 공개 페이지를 가리킨다. 리다이렉트는 두지 않는다(정적 export라 서버 리다이렉트가 없고,
// 판 크기·조작 회귀를 사이트 틀 없이 보는 내부 e2e가 이 경로를 쓴다). 저장 없음.
export const metadata: Metadata = {
  title: 'Garden Turf (internal preview)',
  robots: { index: false, follow: false },
  alternates: { canonical: '/garden-turf' },
}

export default function GardenTurfPage() {
  return (
    <main data-game-page className="min-h-full bg-[linear-gradient(180deg,#ff9d7a_0,#ffc6a0_120px,#fffaf0_260px)] px-4 pb-8 pt-1">
      <h1 className="sr-only">Garden Turf (internal preview)</h1>
      <GardenTurf internal />
    </main>
  )
}
