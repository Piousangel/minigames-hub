import type { Metadata } from 'next'
import { Suspense } from 'react'
import { RockGroveTool } from '@/components/rockgrove/RockGroveTool'

// 바위 셈 숲(가칭) 비공개 PR-A 화면(카드 #711) — registry·sitemap·홈·llms.txt·저장 키·계측 0. /tools/는 robots 차단 + noindex.
// 공개 화면은 /rock-grove(PR-B, RockGroveGame — 진행 저장·계측). 이 탭은 같은 RockGrove를 메모리 저장·계측 0으로 쓴다. 엔진: src/lib/games/rockgrove/engine.ts.
export const metadata: Metadata = {
  title: 'Rock Grove prototype (internal)',
  robots: { index: false, follow: false },
}

export default function RockGroveToolPage() {
  return (
    <main data-game-page className="min-h-[100svh] bg-[var(--garden-paper)] px-3 pb-8 pt-2">
      <h1 className="sr-only">Rock Grove (private prototype)</h1>
      <p className="mb-1 text-center text-[11px] text-[var(--garden-ink-soft)]">비공개 시험판(#711 PR-A) · 기록은 이 탭 메모리에만(저장·전송 0) · ?day=YYYY-MM-DD</p>
      <Suspense fallback={<div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />}>
        <RockGroveTool />
      </Suspense>
    </main>
  )
}
