'use client'

import { useEffect, useState, type SyntheticEvent } from 'react'

/**
 * 끝나는 순간을 판 위에 먼저 보이고 결과 창은 그 뒤에 — 4차 진단 다섯 게임(카드 796~800) 공용.
 * 2048(카드 778)·Snake(카드 780)와 같은 규칙: 지연 중 재시작·모드 전환·언마운트면 예약을 버리고(늦게 뜬 창이 새 판을 덮지 않게),
 * 창이 뜬 뒤 RESULT_ARM_MS 동안은 창에 닿은 누름을 삼킨다(판을 두드리던 손가락이 Play again·Next를 바로 누르지 않게).
 * 움직임 줄이기면 연출 없이 짧게(REDUCED_RESULT_MS)만 끝난 판을 보인다.
 * 화면만 늦출 뿐 엔진 상태·저장·기록 시점은 그대로다(각 게임이 끝나는 순간에 이미 처리).
 */

/** 움직임 줄이기에서 결과 창까지(연출 없음 — 끝난 판을 잠깐 본다) */
export const REDUCED_RESULT_MS = 250
/** 결과 창이 뜬 뒤 누름을 삼키는 시간 */
export const RESULT_ARM_MS = 250

/** 게임별 결과 지연(feel 파일의 상수)과 움직임 줄이기 → 실제 지연 ms */
export function resultDelay(ms: number, reduced: boolean): number {
  return reduced ? REDUCED_RESULT_MS : ms
}

/**
 * endKey: 끝난 판을 가리키는 키(판 번호·시드 등을 섞어 판마다 다르게), 끝나지 않았으면 null.
 * 키가 생기면 delayMs 뒤 shown, 그 뒤 RESULT_ARM_MS에 armed. 키가 바뀌거나 null이 되면 예약을 버린다.
 */
export function useEndReveal(endKey: string | null, delayMs: number): { shown: boolean; armed: boolean } {
  const [shownKey, setShownKey] = useState<string | null>(null)
  const [armedKey, setArmedKey] = useState<string | null>(null)
  useEffect(() => {
    if (endKey === null) {
      // 새 판: 지난 판의 키를 지워 같은 키가 다시 와도(같은 시드 재시작) 지연부터 다시 시작한다
      setShownKey(null)
      setArmedKey(null)
      return
    }
    const a = setTimeout(() => setShownKey(endKey), delayMs)
    const b = setTimeout(() => setArmedKey(endKey), delayMs + RESULT_ARM_MS)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [endKey, delayMs])
  return { shown: endKey !== null && shownKey === endKey, armed: endKey !== null && armedKey === endKey }
}

function swallow(e: SyntheticEvent) {
  e.preventDefault()
  e.stopPropagation()
}

/** 잠금 중에 삼킨 누름이 아직 클릭으로 끝나지 않은 감싼 요소 — 잠금이 풀린 뒤 떼어도 그 클릭까지 삼킨다. */
const heldPress = new WeakSet<EventTarget>()

const LOCKED = {
  onPointerDownCapture(e: SyntheticEvent) {
    heldPress.add(e.currentTarget)
    swallow(e)
  },
  onClickCapture(e: SyntheticEvent) {
    heldPress.delete(e.currentTarget)
    swallow(e)
  },
}

const ARMED = {
  // 새 누름은 잠금 뒤에 시작됐다 — 그대로 통과
  onPointerDownCapture(e: SyntheticEvent) {
    heldPress.delete(e.currentTarget)
  },
  onClickCapture(e: SyntheticEvent) {
    if (heldPress.delete(e.currentTarget)) swallow(e)
  },
}

/**
 * 결과 창을 감싼 요소에 펼친다: armed 전에는 창에 닿은 누름·클릭을 삼킨다.
 * armed 전에 눌러 armed 뒤에 뗀 탭의 클릭도 삼킨다(누름만 막으면 그 클릭은 그대로 버튼에 간다).
 */
export function armGuard(armed: boolean) {
  return armed ? ARMED : LOCKED
}
