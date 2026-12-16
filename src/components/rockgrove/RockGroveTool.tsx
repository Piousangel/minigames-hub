'use client'

import { useSearchParams } from 'next/navigation'
import { useTodayUTC } from '@/lib/useTodayUTC'
import { RockGrove } from './RockGrove'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * /tools/rock-grove 전용 감싸개: 오늘(UTC)의 판, 내부 QA는 `?day=YYYY-MM-DD`로 다른 날 판을 연다.
 * 저장·계측 0 — 놓은 칸·확인 횟수는 이 탭 메모리에만 있다(새로 고치면 사라짐). 진행 저장·저장 키는 공개 PR-B 몫.
 */
export function RockGroveTool() {
  const today = useTodayUTC()
  const day = useSearchParams().get('day')
  const date = day && DAY_RE.test(day) ? day : today
  if (!date) return <div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />
  return <RockGrove key={date} date={date} />
}
