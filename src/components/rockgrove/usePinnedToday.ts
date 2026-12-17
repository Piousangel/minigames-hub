'use client'

import { useState } from 'react'
import { useTodayUTC } from '@/lib/useTodayUTC'

/**
 * 오늘(UTC)을 처음 읽은 값으로 고정한다(마운트 전 null). useTodayUTC는 UTC 자정에 값이 바뀌는데, 그 값을 key로 쓰면
 * 하던 오늘의 판이 통째로 다시 마운트돼 사라졌다(#719 리뷰 ② RockGroveTool.tsx:17). 새 날 판은 페이지를 다시 열 때 나온다.
 */
export function usePinnedToday(): string | null {
  const today = useTodayUTC()
  const [pinned, setPinned] = useState<string | null>(null)
  if (today !== null && pinned === null) setPinned(today)
  return pinned ?? today
}
