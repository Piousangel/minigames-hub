import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SeedPlotsTool } from '@/components/seedplots/SeedPlotsTool'

// 모종 화단(가칭) 비공개 PR-A 화면(카드 #712) — registry·sitemap·홈·llms.txt·저장 키·계측 0. /tools/는 robots 차단 + noindex.
// 공개 화면은 /seed-plots(PR-B, SeedPlotsGame — 진행 저장·계측). 이 탭은 같은 SeedPlots를 메모리 저장·계측 0으로 쓴다. 엔진: src/lib/games/seedplots/engine.ts.
export const metadata: Metadata = {
  title: 'Seed Plots prototype (internal)',
  robots: { index: false, follow: false },
}

export default function SeedPlotsToolPage() {
  return (
    <main data-game-page className="min-h-[100svh] bg-[var(--garden-paper)] px-3 pb-8 pt-2">
      <h1 className="sr-only">Seed Plots (private prototype)</h1>
      <p className="mb-1 text-center text-[11px] text-[var(--garden-ink-soft)]">비공개 시험판(#712 PR-A) · 기록은 이 탭 메모리에만(저장·전송 0) · ?day=YYYY-MM-DD</p>
      <Suspense fallback={<div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />}>
        <SeedPlotsTool />
      </Suspense>
    </main>
  )
}
