'use client'

import { useEffect, useState } from 'react'
import { readLeadDone } from './lead'
import { useTodayGarden, type TodayGarden } from './useTodayGarden'

export type TodayLead = TodayGarden & { leadDone: boolean }

/**
 * 오늘의 정원 + '오늘 꽃담을 끝냈나'(홈 카드·티켓 전용, #643). 첫 렌더(정적 HTML·하이드레이션)는 leadDone false.
 * useTodayGarden이 다시 읽을 때마다(마운트·탭 복귀·storage·결과 시트 이벤트·경로 변경) garden 객체가 새로 생기므로 그때 같이 읽는다.
 */
export function useTodayLead(): TodayLead {
  const t = useTodayGarden()
  const [leadDone, setLeadDone] = useState(false)
  useEffect(() => {
    if (!t.edition) return
    let done = false
    try {
      done = readLeadDone(window.localStorage, t.edition)
    } catch {
      /* localStorage 접근 자체가 막힌 환경 */
    }
    setLeadDone(done)
  }, [t.edition, t.garden])
  return { ...t, leadDone }
}
