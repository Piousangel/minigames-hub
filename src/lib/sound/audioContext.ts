'use client'

import { useEffect } from 'react'

/**
 * 게임 소리 훅(useGameSound·useSlimeAudio·usePlopAudio·useDropAudio·useFenceAudio)이 함께 쓰는 AudioContext 만들기·깨우기·닫기.
 *
 * 만들기가 무겁다: Chrome은 생성자 안에서 출력 장치 정보를 동기로 묻는다(CPU 4배 감속 70~100ms, 보통 CPU 75~92ms — 카드 767·760 프로파일).
 * 첫 효과음이 입력 프레임 안에서 만들면 그 프레임이 멈추므로, 훅은 warm()으로 쉬는 틈에 미리 만들 수 있게 하고(opt-in)
 * 게임은 판을 여는 동안 useIdleWarm으로 부른다. 쉬는 틈에 만든 컨텍스트는 멈춰 둔다(suspended) — 깨우기는 첫 입력의
 * unlock·play·입력 핸들러의 warm() 몫이다(입력 프레임 안의 resume은 싸다: CPU 4배에서 그 프레임 최대 ~32ms).
 */

/** warm() 선택 값. resume: false(쉬는 틈 경로)면 만들기만 하고 깨우지 않는다. 기본은 사용자 입력이 있었으면 깨운다. */
export type WarmOptions = { resume?: boolean }

type AudioCtor = typeof AudioContext

/** 새 AudioContext(없는 환경이면 null). 훅마다 이 함수 한 곳에서만 만든다. */
export function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor: AudioCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext
  return Ctor ? new Ctor() : null
}

/** 이 문서에 사용자 입력(활성화)이 있었는지. userActivation을 모르는 브라우저는 있었다고 본다(예전 resume 동작 그대로). */
export function hasBeenActivated(): boolean {
  const ua = typeof navigator !== 'undefined' ? (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation : undefined
  return !ua || ua.hasBeenActive
}

/**
 * 깨우기(warm()·unlock·play 공통): 사용자 입력이 있었던 뒤에만 resume한다. 입력 전이면 suspended로 둔다 — 그때의 resume()은
 * 자동재생 정책에 막혀 경고만 남긴다.
 * state가 아직 running이어도 부른다 — 쉬는 틈의 suspend()가 끝나기 전(상태가 아직 running)에 첫 입력이 오면, state만 보고
 * 건너뛴 깨우기 뒤에 suspend가 끝나 첫 소리가 묻히므로. 돌고 있는 컨텍스트의 resume()은 아무 일도 하지 않는다.
 */
export function resumeIfActivated(ctx: AudioContext): void {
  if (ctx.state === 'closed' || !hasBeenActivated() || typeof ctx.resume !== 'function') return
  try {
    void ctx.resume()?.catch?.(() => {})
  } catch {
    // ignore
  }
}

/**
 * warm()의 마무리. created = 이번 warm이 방금 만들었는지.
 * - 쉬는 틈 경로(resume: false): 방금 만든 컨텍스트가 돌고 있으면 멈춘다. 이미 사용자 활성화가 있는 문서(허브에서 링크를 눌러 들어옴)에서는
 *   Chrome이 만들자마자 running으로 시작해서, 그대로 두면 첫 누름 전부터 소리 없는 오디오가 돈다(모바일 오디오 장치·포커스).
 *   이미 있던 컨텍스트(소리를 낸 적이 있을 수 있음)는 건드리지 않는다.
 * - 그 밖(입력 핸들러의 warm()): 사용자 입력이 있었으면 깨운다.
 */
export function settleWarm(ctx: AudioContext, created: boolean, opts?: WarmOptions): void {
  if (opts?.resume !== false) {
    resumeIfActivated(ctx)
    return
  }
  if (!created || ctx.state !== 'running' || typeof ctx.suspend !== 'function') return
  try {
    void ctx.suspend().catch(() => {})
  } catch {
    // 멈추지 못해도 소리는 나지 않는다(소리는 첫 입력 뒤에만)
  }
}

/** 언마운트 정리. 이미 닫혔거나, close가 없거나(테스트의 가짜 컨텍스트), 던지거나 거절해도 조용히 넘어간다. */
export function closeAudioContext(ctx: AudioContext | null): void {
  if (!ctx || ctx.state === 'closed' || typeof ctx.close !== 'function') return
  try {
    void ctx.close().catch(() => {})
  } catch {
    // 정리일 뿐이라 무시한다
  }
}

/** 쉬는 틈 예약 시간: requestIdleCallback의 시간 제한, 그것이 없는 브라우저(Safari 등)에서 쓰는 타이머 ms. */
export type IdleWarmTiming = { timeout?: number; fallbackMs?: number }

/**
 * 판을 여는 동안 쉬는 틈(requestIdleCallback, 없으면 타이머 — 기본 600ms·200ms)에 warm({ resume: false })를 한 번 부른다 — 만들어서 멈춰 둔다(settleWarm).
 * enabled가 false(음소거·판이 아직 없음)면 예약하지 않고, 예약 뒤 false가 되거나 언마운트되면 취소한다.
 * 판 등장 연출과 겹치지 않게 늦게 만드는 게임은 timing으로 시간을 늘린다.
 */
export function useIdleWarm(warm: (opts?: WarmOptions) => void, enabled = true, { timeout = 600, fallbackMs = 200 }: IdleWarmTiming = {}): void {
  useEffect(() => {
    if (!enabled) return
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => warm({ resume: false }), { timeout })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(() => warm({ resume: false }), fallbackMs)
    return () => window.clearTimeout(id)
  }, [warm, enabled, timeout, fallbackMs])
}
