'use client'

import { useCallback, useState } from 'react'
import { useTodayUTC } from '@/lib/useTodayUTC'

/**
 * 오늘의 판 날짜: 처음 읽은 UTC 날짜로 고정하고(마운트 전 null), 지금 날짜(live)와 '새 날로 넘기기'(advance)를 같이 준다.
 * useTodayUTC 값을 그대로 key로 쓰면 UTC 자정에 하던 오늘의 판이 통째로 다시 마운트돼 사라진다(#719 리뷰 ② 교훈).
 * 고정을 풀지는 SeedPlots가 정한다 — 빈 판은 바로, 끝난 판은 결과 시트 버튼으로 advance, 하던 판만 고정(#733 리뷰 ② 교훈).
 * #733(Rock Grove PR-B)의 같은 이름 훅과 동작이 같다 — 둘 다 머지되면 src/lib로 하나로 합친다(후속).
 */
export function usePinnedToday(): { date: string | null; live: string | null; advance: () => void } {
  const live = useTodayUTC()
  const [pinned, setPinned] = useState<string | null>(null)
  if (live !== null && pinned === null) setPinned(live)
  const advance = useCallback(() => {
    if (live !== null) setPinned(live)
  }, [live])
  return { date: pinned ?? live, live, advance }
}
