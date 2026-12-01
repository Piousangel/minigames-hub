import type { Metadata } from 'next'
import { FenceGarden } from '@/components/fencegarden/FenceGarden'

// 꽃담 정원 내부 확인용(#281). 공개 페이지는 /fence-garden(#289) — 이 경로는 robots 차단 + noindex라
// 색인 중복이 없다. storageKey 없이 그려 저장도 하지 않는다(공개 페이지 진행과 섞이지 않음).
export const metadata: Metadata = {
  title: 'Fence Garden prototype (internal)',
  robots: { index: false, follow: false },
}

export default function FenceGardenPage() {
  return (
    <main data-game-page className="min-h-full bg-[linear-gradient(180deg,#ff9d7a_0,#ffc6a0_120px,#fffaf0_260px)] px-4 pb-8 pt-1">
      <h1 className="sr-only">Fence Garden (private prototype)</h1>
      <FenceGarden />
    </main>
  )
}
