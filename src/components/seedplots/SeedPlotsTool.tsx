'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { dayNumber } from '@/lib/games/seedplots/engine'
import { memoryProgress } from '@/lib/games/seedplots/progress'
import { SeedPlots } from './SeedPlots'
import { usePinnedToday } from './usePinnedToday'

/**
 * /tools/seed-plots 전용 감싸개: 오늘(UTC)의 판, 내부 QA는 `?day=YYYY-MM-DD`로 다른 날 판을 연다(없는 날짜면 오늘).
 * 저장·계측 0 — 놓은 수 열은 이 탭 메모리에만 있다(새로 고치면 사라짐). 공개 /seed-plots(SeedPlotsGame)는 저장 키 best:seed-plots.
 * 오늘은 처음 읽은 날로 고정(UTC 자정에 하던 판이 사라지지 않게, 빈 판·끝난 판은 새 날로 — #733 리뷰 ② 교훈).
 * ?day를 바꾸면 그 날 판으로 다시 열고, ?day 판은 날짜가 바뀌어도 그대로다. 메모리 저장소는 감싸개가 들어 새 날로 넘어가도 연습 판이 남는다.
 */
export function SeedPlotsTool() {
  const { date: today, live, advance } = usePinnedToday()
  const [store] = useState(() => memoryProgress())
  const day = useSearchParams().get('day')
  if (day && dayNumber(day) !== null) return <SeedPlots key={day} date={day} />
  if (!today) return <div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />
  return <SeedPlots key={today} date={today} store={store} today={live} onNewDay={advance} />
}
