'use client'

import { useSearchParams } from 'next/navigation'
import { dayNumber } from '@/lib/games/rockgrove/engine'
import { RockGrove } from './RockGrove'
import { usePinnedToday } from './usePinnedToday'

/**
 * /tools/rock-grove 전용 감싸개: 오늘(UTC)의 판, 내부 QA는 `?day=YYYY-MM-DD`로 다른 날 판을 연다(없는 날짜면 오늘).
 * 저장·계측 0 — 놓은 칸·확인 횟수는 이 탭 메모리에만 있다(새로 고치면 사라짐). 공개 /rock-grove(RockGroveGame)는 저장 키 best:rock-grove.
 * 오늘은 처음 읽은 날로 고정(UTC 자정에 하던 판이 사라지지 않게 — #719 리뷰 ②, 빈 판·끝난 판은 새 날로 — #711 PR-B 리뷰 ②).
 * ?day를 바꾸면 그 날 판으로 다시 열고, ?day 판은 날짜가 바뀌어도 그대로다.
 */
export function RockGroveTool() {
  const { date: today, live, advance } = usePinnedToday()
  const day = useSearchParams().get('day')
  if (day && dayNumber(day) !== null) return <RockGrove key={day} date={day} />
  if (!today) return <div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />
  return <RockGrove key={today} date={today} today={live} onNewDay={advance} />
}
