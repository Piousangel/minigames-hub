'use client'

import { useCallback, useState } from 'react'
import { useTodayUTC } from '@/lib/useTodayUTC'

/**
 * 오늘의 판 날짜: 처음 읽은 UTC 날짜로 고정하고(마운트 전 null), 지금 날짜(live)와 '새 날로 넘기기'(advance)를 같이 준다.
 * useTodayUTC 값을 그대로 key로 쓰면 UTC 자정에 하던 오늘의 판이 통째로 다시 마운트돼 사라졌다(#719 리뷰 ② RockGroveTool.tsx:17).
 * 고정을 풀지는 RockGrove가 정한다 — 빈 판은 바로, 끝난 판은 결과 시트 버튼으로 advance, 하던 판만 고정(#711 PR-B 리뷰 ②).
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
