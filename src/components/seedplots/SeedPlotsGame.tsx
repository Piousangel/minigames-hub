'use client'

import { useCallback, useState } from 'react'
import { PLOTS_SLUG } from '@/lib/games/seedplots/events'
import { browserProgress } from '@/lib/games/seedplots/progress'
import { sendHit } from '@/lib/hit'
import { SeedPlots } from './SeedPlots'
import { usePinnedToday } from './usePinnedToday'

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/**
 * 공개 /seed-plots 감싸개(카드 #712 PR-B): 오늘(UTC)의 판 + 연습. 진행(모드별 수 열)은 저장 키 best:seed-plots 1개(progress.ts),
 * 계측은 sendHit만(events.ts — start·first_clear·finish·result_sheet·share_copy). 다른 날 판을 여는 ?day=는 /tools 전용이라 여기엔 없다.
 * 날짜는 처음 읽은 날로 고정한다 — 탭을 연 채 UTC 자정을 넘겨도 하던 판이 사라지지 않는다. 빈 판은 새 날 판으로 바로,
 * 끝난 판은 결과 시트의 새 판 버튼으로 넘어간다(#733 리뷰 ② 교훈).
 */
export function SeedPlotsGame() {
  const { date, live, advance } = usePinnedToday()
  const [store] = useState(() => browserProgress(storage))
  const onEvent = useCallback((e: string) => sendHit(PLOTS_SLUG, e), [])
  if (!date) return <div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />
  return <SeedPlots key={date} date={date} store={store} onEvent={onEvent} today={live} onNewDay={advance} />
}
