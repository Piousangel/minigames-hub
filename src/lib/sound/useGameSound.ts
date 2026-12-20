'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { closeAudioContext, createAudioContext, resumeIfActivated, settleWarm, type WarmOptions } from './audioContext'

/**
 * Synthesized sound effects for the game template.
 *
 * - No audio assets: every sound is generated live with the Web Audio API.
 * - The AudioContext is created lazily on the first `play()` call so it starts
 *   only after a user gesture (browser autoplay policy).
 * - Mute state is persisted to localStorage and shared across games.
 */

const STORAGE_KEY = 'minigames:muted'
const MASTER_GAIN = 0.14

export type SoundName = 'move' | 'merge' | 'win' | 'lose' | 'eat' | 'flag' | 'error' | 'flip' | 'match' | 'mismatch' | 'tick' | 'turn' | 'bump'

/** One synthesized tone with an attack/decay envelope. */
function tone(
  ctx: AudioContext,
  destination: AudioNode,
  {
    freq,
    glideTo,
    type = 'sine',
    start = 0,
    duration,
    gain = 1,
  }: {
    freq: number
    glideTo?: number
    type?: OscillatorType
    start?: number
    duration: number
    gain?: number
  },
) {
  const t0 = ctx.currentTime + start
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (glideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), t0 + duration)
  }
  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.008)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(env).connect(destination)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

/** 소리별 선택 값. pitch = 주파수 배율(기본 1) — 'eat'(Snake 연속 먹기, #272)·'match'(Memory 꽃길 연속, #280)·'flag'(Typing 연속 맞힘, #285)·'merge'(2048 이어 합치기, #309). 기본 1이면 예전 음 그대로. */
export type PlayOptions = { pitch?: number }

/** @internal 테스트용 export */
export function render(ctx: AudioContext, master: AudioNode, name: SoundName, pitch = 1) {
  switch (name) {
    case 'move':
      tone(ctx, master, { freq: 180, type: 'triangle', duration: 0.06, gain: 0.5 })
      break
    case 'merge':
      tone(ctx, master, { freq: 330 * pitch, glideTo: 520 * pitch, type: 'triangle', duration: 0.12, gain: 0.8 })
      tone(ctx, master, { freq: 660 * pitch, type: 'sine', start: 0.02, duration: 0.1, gain: 0.4 })
      break
    case 'eat':
      tone(ctx, master, { freq: 520 * pitch, glideTo: 760 * pitch, type: 'square', duration: 0.09, gain: 0.5 })
      break
    case 'flag':
      tone(ctx, master, { freq: 440 * pitch, type: 'square', duration: 0.05, gain: 0.4 })
      break
    case 'error':
      // A short, low buzz for a mistyped word — restrained, not punishing.
      tone(ctx, master, { freq: 196, glideTo: 138, type: 'sawtooth', duration: 0.14, gain: 0.45 })
      break
    case 'flip':
      // A soft, short tick when a card turns over.
      tone(ctx, master, { freq: 420, glideTo: 520, type: 'triangle', duration: 0.05, gain: 0.4 })
      break
    case 'match': {
      // A pleasant two-note chime when a pair locks in.
      tone(ctx, master, { freq: 587.33 * pitch, type: 'triangle', duration: 0.16, gain: 0.6 })
      tone(ctx, master, { freq: 880 * pitch, type: 'sine', start: 0.06, duration: 0.2, gain: 0.5 })
      break
    }
    case 'mismatch':
      // A soft, gentle downward tone — not punishing.
      tone(ctx, master, { freq: 300, glideTo: 200, type: 'sine', duration: 0.18, gain: 0.4 })
      break
    case 'win': {
      const notes = [523.25, 659.25, 783.99, 1046.5]
      notes.forEach((f, i) => tone(ctx, master, { freq: f, type: 'triangle', start: i * 0.1, duration: 0.28, gain: 0.7 }))
      break
    }
    case 'lose':
      tone(ctx, master, { freq: 300, glideTo: 90, type: 'sawtooth', duration: 0.4, gain: 0.6 })
      break
    case 'tick':
      // 아주 짧고 가벼운 '똑' — 칸 하나에 들어갈 때(Flow 카드 779). pitch로 색·줄 길이마다 음을 바꾼다. 새 이름이라 다른 게임 소리는 그대로.
      tone(ctx, master, { freq: 300 * pitch, type: 'triangle', duration: 0.045, gain: 0.45 })
      break
    case 'turn':
      // 방향을 받은 순간 짧게 오르는 '휙'(Snake 카드 780). pitch로 방향마다 음을 조금 바꾼다. 새 이름이라 다른 게임 소리는 그대로.
      tone(ctx, master, { freq: 360 * pitch, glideTo: 470 * pitch, type: 'sine', duration: 0.04, gain: 0.35 })
      break
    case 'bump':
      // 벽·몸에 부딪힌 순간 낮은 '쿵' + 짧은 딱(Snake 카드 780) — 끝 소리(win/lose)와 따로. pitch를 받지 않는다.
      tone(ctx, master, { freq: 150, glideTo: 55, type: 'sine', duration: 0.16, gain: 0.95 })
      tone(ctx, master, { freq: 92, type: 'square', duration: 0.035, gain: 0.3 })
      break
  }
}

export function useGameSound() {
  const [muted, setMuted] = useState(false)
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const mutedRef = useRef(false)

  // Hydrate mute state from storage after mount (avoids SSR mismatch).
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    const value = stored === '1'
    mutedRef.current = value
    setMuted(value)
  }, [])

  // 언마운트 때 만든 컨텍스트를 닫는다(카드 771). warm()은 입력 전에도 만들어서, 닫지 않으면 마운트마다 하나씩 쌓인다
  // (모바일 Safari는 동시에 열 수 있는 개수가 적다). ref를 비우므로 다시 마운트하면 첫 warm()·play()가 새로 만든다.
  // 컨텍스트를 만든 적 없으면 아무것도 하지 않고, close가 없거나 실패해도 언마운트를 막지 않는다.
  useEffect(
    () => () => {
      const ctx = ctxRef.current
      ctxRef.current = null
      masterRef.current = null
      closeAudioContext(ctx)
    },
    [],
  )

  /** 컨텍스트·마스터 게인을 한 번만 만든다. 만들기가 무겁다(Chrome CPU 4배 감속에서 ~75ms — 출력 장치 정보를 동기로 묻는다, 카드 767 프로파일). */
  const ensure = useCallback((): AudioContext | null => {
    let ctx = ctxRef.current
    if (!ctx) {
      ctx = createAudioContext()
      if (!ctx) return null
      ctxRef.current = ctx
      const master = ctx.createGain()
      master.gain.value = MASTER_GAIN
      master.connect(ctx.destination)
      masterRef.current = master
    }
    return ctx
  }, [])

  const play = useCallback(
    (name: SoundName, opts?: PlayOptions) => {
      if (mutedRef.current) return
      const ctx = ensure()
      if (!ctx) return
      // 자동재생 정책으로 멈춘 컨텍스트를 깨운다 — 사용자 입력이 있었던 뒤에만, 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running).
      resumeIfActivated(ctx)
      if (masterRef.current) render(ctx, masterRef.current, name, opts?.pitch)
    },
    [ensure],
  )

  /**
   * opt-in: 소리 없이 컨텍스트만 미리 만든다. 첫 play()가 게임 프레임 안에서 컨텍스트를 만들면 그 프레임이 멈춘다(카드 767).
   * 사용자 입력 전이면 suspended로 두고(자동재생 정책), 입력 핸들러에서 다시 부르면 resume한다. 음소거면 아무것도 하지 않는다.
   * resume: false(쉬는 틈 useIdleWarm)면 만들어서 멈춰 둔다(settleWarm).
   */
  const warm = useCallback(
    (opts?: WarmOptions) => {
      if (mutedRef.current) return
      const created = !ctxRef.current
      const ctx = ensure()
      if (ctx) settleWarm(ctx, created, opts)
    },
    [ensure],
  )

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      mutedRef.current = next
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      return next
    })
  }, [])

  return { muted, toggleMuted, play, warm }
}
