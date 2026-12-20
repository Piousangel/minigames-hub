'use client'

import { useCallback, useEffect, useRef } from 'react'
import { closeAudioContext, createAudioContext, resumeIfActivated, settleWarm, type WarmOptions } from './audioContext'

/**
 * 말랑 미끄럼길 효과음(Web Audio, 절차 생성 — 파일 없음). 뿅 착지 오디오(usePlopAudio)와 같은 규칙:
 * 첫 사용자 입력(unlock) 전에는 소리를 내지 않고, 음소거면 아무 소리도 내지 않으며, 탭이 숨겨지면 멈춘다.
 * 컨텍스트는 unlock이 만들거나, 부르는 쪽이 opt-in warm()으로 쉬는 틈에 미리 만든다(만들기가 무거워 첫 누름 프레임이 멈췄다 — audioContext.ts).
 * BGM은 시험판 반응을 본 뒤 추가한다.
 */
export type SlimeSfx = 'draw' | 'release' | 'acorn' | 'nest' | 'spiked' | 'fell' | 'stalled' | 'invalid' | 'ink' | 'starFill' | 'perfect' | 'bump'

const MASTER = 0.16

/** n번째 도토리(1~3)의 음 높이(Hz): 도-미-솔로 올라가 '연속으로 먹는 쾌감'을 만든다. */
export function acornFreq(n: number): number {
  return [523.25, 659.25, 783.99][Math.max(0, Math.min(2, n - 1))]
}

/** 그리는 동안 틱 음 높이(Hz): 쓴 잉크 비율 q(0~1)만큼 올라간다(카드 760 — 길게 그을수록 높아진다). */
export function inkFreq(q: number): number {
  return 300 + 600 * Math.max(0, Math.min(1, q))
}

/** 먹은 별이 카운터 칸에 들어갈 때(n번째 칸 1~3): 먹을 때 음(acornFreq)의 한 옥타브 위 — 칸이 찰수록 올라간다. */
export function starFillFreq(n: number): number {
  return acornFreq(n) * 2
}

/** 3/3 착지 때 칸이 차례로 터지는 음(도-미-솔 한 옥타브 위). */
export function perfectFreq(n: number): number {
  return [1046.5, 1318.51, 1567.98][Math.max(0, Math.min(2, n - 1))]
}

function tone(ctx: AudioContext, dest: AudioNode, o: { freq: number; glideTo?: number; type?: OscillatorType; start?: number; dur: number; gain?: number; attack?: number }) {
  const t0 = ctx.currentTime + (o.start ?? 0)
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.freq, t0)
  if (o.glideTo) osc.frequency.exponentialRampToValueAtTime(o.glideTo, t0 + o.dur)
  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(o.gain ?? 0.4, t0 + (o.attack ?? 0.008))
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  osc.connect(env).connect(dest)
  osc.start(t0)
  osc.stop(t0 + o.dur + 0.05)
}

function noiseBurst(ctx: AudioContext, dest: AudioNode, o: { start?: number; dur: number; gain: number; freq: number; q?: number }) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * o.dur))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ctx.createBufferSource()
  src.buffer = buf
  const filt = ctx.createBiquadFilter()
  filt.type = 'bandpass'
  filt.frequency.value = o.freq
  if (o.q) filt.Q.value = o.q
  const env = ctx.createGain()
  const t0 = ctx.currentTime + (o.start ?? 0)
  env.gain.setValueAtTime(o.gain, t0)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  src.connect(filt).connect(env).connect(dest)
  src.start(t0)
}

/** 효과음 하나를 dest에 낸다(테스트가 가짜 컨텍스트로 부른다). n = 도토리·칸 번호, 'ink'는 쓴 잉크 비율(0~1). */
export function playSfx(ctx: AudioContext, dest: AudioNode, sfx: SlimeSfx, n = 1) {
  switch (sfx) {
    case 'draw': // 분필이 닿는 짧은 틱
      noiseBurst(ctx, dest, { dur: 0.05, gain: 0.18, freq: 3200 })
      break
    case 'release': // 놓는 순간: 휙 하고 미끄러지기 시작
      noiseBurst(ctx, dest, { dur: 0.22, gain: 0.3, freq: 1400 })
      tone(ctx, dest, { freq: 420, glideTo: 220, type: 'sine', dur: 0.2, gain: 0.3 })
      break
    case 'acorn':
      tone(ctx, dest, { freq: acornFreq(n), type: 'triangle', dur: 0.2, gain: 0.5 })
      tone(ctx, dest, { freq: acornFreq(n) * 2, type: 'sine', start: 0.01, dur: 0.14, gain: 0.18 })
      break
    case 'nest': // 도착: 올라가는 아르페지오
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, dest, { freq: f, type: 'triangle', start: i * 0.08, dur: 0.26, gain: 0.45 }))
      tone(ctx, dest, { freq: 2093, type: 'sine', start: 0.3, dur: 0.35, gain: 0.15 })
      break
    case 'spiked': // 뾱: 짧은 팝
      tone(ctx, dest, { freq: 700, glideTo: 180, type: 'square', dur: 0.1, gain: 0.25 })
      noiseBurst(ctx, dest, { dur: 0.1, gain: 0.35, freq: 2200 })
      break
    case 'fell': // 아래로 사라지는 소리
      tone(ctx, dest, { freq: 520, glideTo: 90, type: 'sine', dur: 0.5, gain: 0.4 })
      break
    case 'stalled': // 멈춤: 풀 죽은 두 음
      tone(ctx, dest, { freq: 330, type: 'sine', dur: 0.18, gain: 0.3 })
      tone(ctx, dest, { freq: 247, type: 'sine', start: 0.16, dur: 0.28, gain: 0.3 })
      break
    case 'invalid': // 너무 짧음/스폰 반경: 낮은 톡
      tone(ctx, dest, { freq: 160, type: 'sine', dur: 0.08, gain: 0.3 })
      break
    case 'ink': // 그리는 동안: 길이에 따라 오르는 짧은 틱. 좁은 대역 소음(음 높이 = 가운데 주파수) — 그리는 중에 발진기를 처음 만들면
      // 파형 표를 짓느라 한 프레임이 길어져(390 CPU 4배 감속 실측 최대 +70ms) 누르는 순간에 이미 쓴 'draw'와 같은 소음 길을 쓴다
      noiseBurst(ctx, dest, { dur: 0.04, gain: 0.5, freq: inkFreq(n) * 3, q: 9 })
      break
    case 'starFill': // 별이 카운터 칸에 쏙
      tone(ctx, dest, { freq: starFillFreq(n), type: 'sine', dur: 0.16, gain: 0.3 })
      tone(ctx, dest, { freq: starFillFreq(n) * 1.5, type: 'sine', start: 0.04, dur: 0.12, gain: 0.12 })
      break
    case 'perfect': // 3/3: 칸이 차례로 터진다
      tone(ctx, dest, { freq: perfectFreq(n), type: 'triangle', dur: 0.24, gain: 0.4 })
      noiseBurst(ctx, dest, { dur: 0.08, gain: 0.16, freq: 6000 })
      break
    case 'bump': // 벽에 부딪힘: 낮은 쿵 + 짧은 먼지 소리
      tone(ctx, dest, { freq: 130, glideTo: 70, type: 'sine', dur: 0.18, gain: 0.5 })
      noiseBurst(ctx, dest, { dur: 0.1, gain: 0.3, freq: 420 })
      break
  }
}

export function useSlimeAudio(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const mutedRef = useRef(muted)
  // unlock(첫 사용자 입력) 뒤에만 소리를 낸다 — warm()이 미리 만든 컨텍스트로는 소리를 내지 않는다
  const unlockedRef = useRef(false)

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  /** 컨텍스트·마스터 게인을 한 번만 만든다(이 훅에서 만드는 곳은 여기뿐). */
  const ensure = useCallback((): AudioContext | null => {
    if (!ctxRef.current) {
      const ctx = createAudioContext()
      if (!ctx) return null
      const master = ctx.createGain()
      master.gain.value = MASTER
      master.connect(ctx.destination)
      ctxRef.current = ctx
      masterRef.current = master
    }
    return ctxRef.current
  }, [])

  // 첫 사용자 입력에서 부른다: 컨텍스트를 깨우고(없으면 만들고) 이때부터 소리를 낸다(자동재생 정책·불필요한 오디오 방지)
  const unlock = useCallback((): AudioContext | null => {
    const ctx = ensure()
    if (!ctx) return null
    unlockedRef.current = true
    resumeIfActivated(ctx) // 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running) 깨운다. 활성화 전(터치 pointerdown)이면 막힐 resume을 부르지 않는다
    return ctx
  }, [ensure])

  /** opt-in: 소리 없이 컨텍스트만 미리 만든다. 음소거면 아무것도 하지 않고, 사용자 입력 전이면 suspended로 둔다. resume: false(쉬는 틈)면 만들어서 멈춰 둔다(settleWarm). */
  const warm = useCallback(
    (opts?: WarmOptions) => {
      if (mutedRef.current) return
      const created = !ctxRef.current
      const ctx = ensure()
      if (ctx) settleWarm(ctx, created, opts)
    },
    [ensure],
  )

  const play = useCallback((sfx: SlimeSfx, n = 1) => {
    if (mutedRef.current || !unlockedRef.current) return // unlock 전에는 소리 없음
    const ctx = ctxRef.current
    const master = masterRef.current
    if (!ctx || !master || ctx.state === 'closed') return
    playSfx(ctx, master, sfx, n)
  }, [])

  // 탭이 숨겨지면 멈춘다
  useEffect(() => {
    const onVis = () => {
      const ctx = ctxRef.current
      if (!ctx) return
      if (document.hidden) void ctx.suspend()
      else if (!mutedRef.current && unlockedRef.current) void ctx.resume() // warm만 한 컨텍스트는 첫 입력 전이라 깨우지 않는다
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      const ctx = ctxRef.current
      ctxRef.current = null
      masterRef.current = null
      unlockedRef.current = false
      closeAudioContext(ctx)
    }
  }, [])

  return { unlock, play, warm }
}
