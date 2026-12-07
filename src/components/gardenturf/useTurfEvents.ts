import { useEffect, useRef } from 'react'
import type { Player } from '@/lib/games/gardenturf/engine'
import { TURF_SHARE_COPY, TURF_SLUG, TURF_START, turfResultEvents, type TurfEventMode } from '@/lib/games/gardenturf/events'
import { sendHit } from '@/lib/hit'

/**
 * Garden Turf 분석 이벤트(#343, D-1203-06) — 한 판(= Play 인스턴스, Again·Restart는 key로 새로 마운트)마다
 * 첫 수 turf_start 1회, 끝 결과 2개 1회, Copy 성공 share_copy 1회. ref로 막아 Undo 뒤 첫 수 재입력·결과 화면
 * 재렌더(세어 올라가는 숫자)·StrictMode 이중 effect에도 다시 보내지 않는다. track=false(내부 확인용)는 0.
 * `sendHit` 직접 — `recordResult`는 stats: 저장 키를 새로 쓰므로 쓰지 않는다.
 */
export function useTurfEvents({ track, mode, ply, over, winner }: { track: boolean; mode: TurfEventMode; ply: number; over: boolean; winner: Player | null }): () => void {
  const startSent = useRef(false)
  const resultSent = useRef(false)
  const copySent = useRef(false)
  useEffect(() => {
    if (!track || startSent.current || ply === 0) return
    startSent.current = true
    sendHit(TURF_SLUG, TURF_START)
  }, [track, ply])
  useEffect(() => {
    if (!track || resultSent.current || !over) return
    resultSent.current = true
    for (const ev of turfResultEvents(mode, winner)) sendHit(TURF_SLUG, ev)
  }, [track, over, mode, winner])
  return () => {
    if (!track || copySent.current) return
    copySent.current = true
    sendHit(TURF_SLUG, TURF_SHARE_COPY)
  }
}
