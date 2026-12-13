'use client'

import { useSearchParams } from 'next/navigation'
import { useTodayUTC } from '@/lib/useTodayUTC'
import { MossIsle } from './MossIsle'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** /tools/moss-isle 전용 감싸개: 오늘(UTC)의 판, 내부 QA는 `?day=YYYY-MM-DD`로 다른 날 판을 연다. 저장·계측 0. */
export function MossIsleTool() {
  const today = useTodayUTC()
  const day = useSearchParams().get('day')
  const date = day && DAY_RE.test(day) ? day : today
  if (!date) return <div className="mx-auto aspect-square w-full max-w-[560px]" aria-hidden />
  return <MossIsle key={date} date={date} />
}
