'use client'

import { useCallback, useState } from 'react'
import { GROVE_SLUG } from '@/lib/games/rockgrove/events'
import { browserProgress } from '@/lib/games/rockgrove/progress'
import { sendHit } from '@/lib/hit'
import { usePinnedToday } from './usePinnedToday'
import { RockGrove } from './RockGrove'

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/**
 * 공개 /rock-grove 감싸개(카드 #711 PR-B): 오늘(UTC)의 판 + 연습. 진행(모드별 수 열)은 저장 키 best:rock-grove 1개(progress.ts),
 * 계측은 sendHit만(events.ts — start·first_check·finish·result_sheet·share_copy). 다른 날 판을 여는 ?day=는 /tools 전용이라 여기엔 없다.
 * 날짜는 처음 읽은 날로 고정한다 — 탭을 연 채 UTC 자정을 넘겨도 하던 판이 사라지지 않고(#719 리뷰 ②), 새 날 판은 다시 열 때 나온다.
 */
export function RockGroveGame() {
  const date = usePinnedToday()
  const [store] = useState(() => browserProgress(storage))
  const onEvent = useCallback((e: string) => sendHit(GROVE_SLUG, e), [])
  if (!date) return <div className="mx-auto aspect-square w-full max-w-[460px]" aria-hidden />
  return <RockGrove date={date} store={store} onEvent={onEvent} />
}
