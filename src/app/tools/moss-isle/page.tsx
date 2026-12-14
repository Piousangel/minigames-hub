import type { Metadata } from 'next'
import { Suspense } from 'react'
import { MossIsleTool } from '@/components/mossisle/MossIsleTool'

// Moss Isle(가칭) 비공개 PR-A 화면(카드 #680) — registry·sitemap·홈·llms.txt·저장 키·계측 0. /tools/는 robots 차단 + noindex.
// 공개(정식 slug·결과 시트 공유·best 저장·이벤트)는 PR-B에서. 엔진: src/lib/games/mossisle/engine.ts.
export const metadata: Metadata = {
  title: 'Moss Isle prototype (internal)',
  robots: { index: false, follow: false },
}

export default function MossIsleToolPage() {
  return (
    <main data-game-page className="min-h-[100svh] bg-[var(--garden-paper)] px-3 pb-8 pt-2">
      <h1 className="sr-only">Moss Isle (private prototype)</h1>
      <p className="mb-1 text-center text-[11px] text-[var(--garden-ink-soft)]">비공개 시험판(#680 PR-A2) · 기록은 이 탭 메모리에만(저장·전송 0) · ?day=YYYY-MM-DD</p>
      <Suspense fallback={<div className="mx-auto aspect-square w-full max-w-[560px]" aria-hidden />}>
        <MossIsleTool />
      </Suspense>
    </main>
  )
}
