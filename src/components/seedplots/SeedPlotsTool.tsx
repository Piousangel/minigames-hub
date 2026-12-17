'use client'

import { useSearchParams } from 'next/navigation'
import { dayNumber } from '@/lib/games/seedplots/engine'
import { useTodayUTC } from '@/lib/useTodayUTC'
import { SeedPlots } from './SeedPlots'

/**
 * /tools/seed-plots 전용 감싸개: 오늘(UTC)의 판, 내부 QA는 `?day=YYYY-MM-DD`로 다른 날 판을 연다(없는 날짜면 오늘).
 * key는 ?day 값만 — UTC 자정에 오늘이 바뀌어도 다시 마운트하지 않는다(하던 판 유지, SeedPlots가 처음 날짜를 고정).
 * 저장·계측 0 — 놓은 수 열은 이 탭 메모리에만 있다(새로 고치면 사라짐). 진행 저장·저장 키는 공개 PR-B 몫.
 */
export function SeedPlotsTool() {
  const today = useTodayUTC()
  const day = useSearchParams().get('day')
  const qa = day && dayNumber(day) !== null ? day : null
  const date = qa ?? today
  if (!date) return <div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />
  return <SeedPlots key={qa ?? 'today'} date={date} />
}
