import type { Metadata } from 'next'
import { FenceGarden } from '@/components/fencegarden/FenceGarden'

// 꽃담 정원 slice-1(#281) 비공개 프로토. registry·sitemap·홈·llms.txt에 넣지 않는다 — /tools/는 robots 차단 + noindex.
// 공개는 B 관문(48시간 내부 써 보기) 뒤 별도 카드.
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
