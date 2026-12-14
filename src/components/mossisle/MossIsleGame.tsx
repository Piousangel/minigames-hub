'use client'

import { useCallback, useState } from 'react'
import { MOSS_SLUG } from '@/lib/games/mossisle/events'
import { browserRecords } from '@/lib/games/mossisle/store'
import { sendHit } from '@/lib/hit'
import { useTodayUTC } from '@/lib/useTodayUTC'
import { MossIsle } from './MossIsle'

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/**
 * 공개 /moss-isle 감싸개(카드 #680 PR-B): 오늘(UTC)의 판 + 연습. 오늘의 판 기록(그날 첫 끝)은 저장 키 best:moss-isle 1개(store.ts),
 * 계측은 sendHit만(events.ts — start·first_merge·finish·result_sheet·share_copy). 다른 날 판을 여는 ?day=는 /tools 전용이라 여기엔 없다.
 * UTC 자정을 넘기면 key가 바뀌어 새 날 판으로 다시 연다(진행 중이던 판은 버린다 — 기록은 끝난 판만).
 */
export function MossIsleGame() {
  const [records] = useState(() => browserRecords(storage))
  const today = useTodayUTC()
  const onEvent = useCallback((e: string) => sendHit(MOSS_SLUG, e), [])
  if (!today) return <div className="mx-auto aspect-square w-full max-w-[560px]" aria-hidden />
  return <MossIsle key={today} date={today} records={records} onEvent={onEvent} />
}
