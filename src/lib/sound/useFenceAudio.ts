'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { closeAudioContext, createAudioContext, hasBeenActivated, settleWarm, type WarmOptions } from './audioContext'

/**
 * Fence Garden 효과음·진동(카드 768). Web Audio 합성 — 소리 파일 0. Sunflower Drop(useDropAudio)·말랑 미끄럼길(useSlimeAudio)과 같은 규칙:
 * 첫 사용자 입력(unlock) 전에는 소리를 내지 않고, 음소거면 소리·진동 모두 0, 탭이 숨겨지면 멈춘다.
 * 컨텍스트는 unlock이 만들거나, 부르는 쪽이 opt-in warm()으로 쉬는 틈에 미리 만든다(만들기가 무거워 첫 누름 프레임이 멈췄다 — audioContext.ts).
 * 음소거 상태는 이 훅이 들고 있지 않는다 — 부르는 쪽이 공용 `useGameSound()`의 muted(`minigames:muted`)를 넘긴다(새 저장 키 0).
 */
export type FenceSfx = 'aim' | 'hop' | 'land' | 'fence' | 'blocked' | 'bloom' | 'win' | 'fewest' | 'lose' | 'undo'
/** step = 꽃 순서(음 높이), landAt = 'hop'의 착지 소리를 몇 초 뒤에(0이면 착지 소리 없음). */
export type FenceSfxArg = { step?: number; landAt?: number }
export type Buzz = number | number[]

const MASTER = 0.15
/** 꽃이 차례로 필 때 오르는 음(장조 펜타토닉, 도 레 미 솔 라 …) */
const BLOOM_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]

/** n번째 꽃 소리 음 높이(Hz): 660Hz(미)에서 펜타토닉으로 오른다. 범위 밖은 끝값. */
export function bloomFreq(step: number): number {
  const i = Math.max(0, Math.min(BLOOM_STEPS.length - 1, Math.round(step)))
  return 659.25 * 2 ** (BLOOM_STEPS[i] / 12)
}

function tone(ctx: AudioContext, dest: AudioNode, o: { freq: number; glideTo?: number; type?: OscillatorType; start?: number; dur: number; gain?: number }) {
  const t0 = ctx.currentTime + (o.start ?? 0)
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.freq, t0)
  if (o.glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.glideTo), t0 + o.dur)
  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(o.gain ?? 0.4, t0 + 0.006)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  osc.connect(env).connect(dest)
  osc.start(t0)
  osc.stop(t0 + o.dur + 0.04)
}

function noise(ctx: AudioContext, dest: AudioNode, o: { start?: number; dur: number; gain: number; freq: number; type?: BiquadFilterType }) {
  const n = Math.max(1, Math.floor(ctx.sampleRate * o.dur))
  const buf = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  const t0 = ctx.currentTime + (o.start ?? 0)
  g.gain.setValueAtTime(o.gain, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  if (typeof ctx.createBiquadFilter === 'function') {
    const f = ctx.createBiquadFilter()
    f.type = o.type ?? 'bandpass'
    if (f.frequency) f.frequency.value = o.freq
    src.connect(f).connect(g).connect(dest)
  } else {
    src.connect(g).connect(dest)
  }
  src.start(t0)
}

function land(ctx: AudioContext, dest: AudioNode, start: number) {
  tone(ctx, dest, { freq: 190, glideTo: 120, type: 'sine', start, dur: 0.09, gain: 0.38 })
  noise(ctx, dest, { start, dur: 0.05, gain: 0.12, freq: 500, type: 'lowpass' })
}

/** @internal 테스트용 export — 효과음 하나를 그린다. */
export function renderFenceSfx(ctx: AudioContext, dest: AudioNode, sfx: FenceSfx, arg: FenceSfxArg = {}) {
  switch (sfx) {
    case 'aim': // 끄는 방향(변)이 바뀔 때 작은 물방울/나무 똑
      tone(ctx, dest, { freq: 540, glideTo: 620, type: 'sine', dur: 0.038, gain: 0.15 })
      break
    case 'hop': // 말랑이가 튀어 오르는 뿅(+ landAt초 뒤 착지 퐁 — 화면의 뛰기 시간과 같게 부르는 쪽이 넘긴다)
      tone(ctx, dest, { freq: 250, glideTo: 540, type: 'sine', dur: 0.13, gain: 0.42 })
      tone(ctx, dest, { freq: 500, glideTo: 900, type: 'triangle', start: 0.02, dur: 0.08, gain: 0.14 })
      if (arg.landAt && arg.landAt > 0) land(ctx, dest, arg.landAt)
      break
    case 'land': // 말랑 착지: 말랑한 퐁
      land(ctx, dest, 0)
      break
    case 'fence': // 목재 말뚝 마림바/우드블록 2배음 + 부드러운 잎사귀·흙 사각
      tone(ctx, dest, { freq: 880, glideTo: 590, type: 'triangle', dur: 0.055, gain: 0.38 })
      tone(ctx, dest, { freq: 440, glideTo: 320, type: 'sine', dur: 0.075, gain: 0.28 })
      tone(ctx, dest, { freq: 1320, glideTo: 980, type: 'sine', start: 0.008, dur: 0.04, gain: 0.1 })
      noise(ctx, dest, { start: 0.025, dur: 0.095, gain: 0.14, freq: 1850, type: 'bandpass' })
      break
    case 'blocked': // 막힌 변: 둔한 쿵
      tone(ctx, dest, { freq: 150, glideTo: 92, type: 'sine', dur: 0.13, gain: 0.5 })
      noise(ctx, dest, { dur: 0.07, gain: 0.18, freq: 420, type: 'lowpass' })
      break
    case 'bloom': // 꽃 한 송이: 차례로 오르는 퐁 + 반짝
      tone(ctx, dest, { freq: bloomFreq(arg.step ?? 0), glideTo: bloomFreq(arg.step ?? 0) * 1.25, type: 'sine', dur: 0.14, gain: 0.34 })
      tone(ctx, dest, { freq: bloomFreq(arg.step ?? 0) * 2, type: 'triangle', start: 0.03, dur: 0.1, gain: 0.1 })
      break
    case 'win': // 완성 차임: 도-미-솔-도
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, dest, { freq: f, type: 'triangle', start: i * 0.085, dur: 0.3, gain: 0.42 }))
      tone(ctx, dest, { freq: 2093, type: 'sine', start: 0.34, dur: 0.35, gain: 0.1 })
      break
    case 'fewest': // 최소 턴: 한 옥타브 위 반짝임
      ;[1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(ctx, dest, { freq: f, type: 'sine', start: i * 0.06, dur: 0.22, gain: 0.22 }))
      noise(ctx, dest, { start: 0.05, dur: 0.25, gain: 0.08, freq: 6000, type: 'highpass' })
      break
    case 'lose': // 실패: 풀 죽은 내려가는 세 음
      ;[392, 330, 262].forEach((f, i) => tone(ctx, dest, { freq: f, type: 'sine', start: i * 0.15, dur: 0.24, gain: 0.3 }))
      break
    case 'undo': // 되돌리기: 짧게 내려가는 소리
      tone(ctx, dest, { freq: 520, glideTo: 320, type: 'triangle', dur: 0.08, gain: 0.2 })
      break
  }
}

function safeResume(ctx: AudioContext): void {
  if (ctx.state === 'closed' || !hasBeenActivated() || typeof ctx.resume !== 'function') return
  try {
    void Promise.resolve(ctx.resume()).catch(() => {})
  } catch {
    // AudioContext resume 예외 안전
  }
}

export function useFenceAudio(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const mutedRef = useRef(muted)
  // unlock(첫 사용자 입력) 뒤에만 소리를 낸다 — warm()이 미리 만든 컨텍스트로는 소리를 내지 않는다
  const unlockedRef = useRef(false)

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  /** 컨텍스트·마스터 게인(+ 따뜻한 4.2kHz 저역통과 필터)을 한 번만 만든다(이 훅에서 만드는 곳은 여기뿐). */
  const ensure = useCallback((): AudioContext | null => {
    if (!ctxRef.current) {
      let ctx: AudioContext | null = null
      try {
        ctx = createAudioContext()
        if (!ctx) return null
        const master = ctx.createGain()
        master.gain.value = MASTER
        if (typeof ctx.createBiquadFilter === 'function') {
          const filter = ctx.createBiquadFilter()
          filter.type = 'lowpass'
          if (filter.frequency) filter.frequency.value = 4200
          if (filter.Q) filter.Q.value = 0.6
          master.connect(filter)
          filter.connect(ctx.destination)
        } else {
          master.connect(ctx.destination)
        }
        ctxRef.current = ctx
        masterRef.current = master
      } catch {
        closeAudioContext(ctx)
        return null
      }
    }
    return ctxRef.current
  }, [])

  /** 첫 사용자 입력(누르기)에서 부른다 — 컨텍스트를 깨우고(없으면 만들고) 이때부터 소리를 낸다(자동재생 정책). 음소거면 아무것도 하지 않는다. */
  const unlock = useCallback((): void => {
    if (mutedRef.current) return
    const ctx = ensure()
    if (!ctx) return
    unlockedRef.current = true
    safeResume(ctx) // 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running) 깨운다. 활성화 전(터치 pointerdown)이면 막힐 resume을 부르지 않는다
  }, [ensure])

  /** opt-in: 소리 없이 컨텍스트만 미리 만든다. 음소거면 아무것도 하지 않고, 사용자 입력 전이면 suspended로 둔다. resume: false(쉬는 틈)면 만들어서 멈춰 둔다(settleWarm). */
  const warm = useCallback(
    (opts?: WarmOptions) => {
      if (mutedRef.current) return
      const created = !ctxRef.current
      const ctx = ensure()
      if (ctx) {
        try {
          if (opts?.resume !== false) safeResume(ctx)
          else settleWarm(ctx, created, opts)
        } catch {
          // warm 중 suspended/제한 환경 예외 안전
        }
      }
    },
    [ensure],
  )

  const play = useCallback((sfx: FenceSfx, arg?: FenceSfxArg) => {
    // 탭이 숨은 동안 도는 연출 타이머의 소리는 버린다 — 멈춘 컨텍스트에 쌓였다가 돌아올 때 한꺼번에 나지 않게
    if (mutedRef.current || (typeof document !== 'undefined' && document.hidden)) return
    if (!unlockedRef.current) return // unlock 전에는 소리 없음
    const ctx = ctxRef.current
    const master = masterRef.current
    if (!ctx || !master || ctx.state === 'closed') return
    // 사용자 활성화 전(터치는 pointerdown이 활성화가 아님)이면 깨울 수 없다 — 멈춘 컨텍스트에 쌓지 않고 버린다
    if (ctx.state === 'suspended' && !hasBeenActivated()) return
    safeResume(ctx) // 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running) 깨운다
    try {
      renderFenceSfx(ctx, master, sfx, arg)
    } catch {
      // WebAudio 노드 생성·재생 중 예외 안전
    }
  }, [])

  /** 음소거 해제(muted: true → false, 사용자 클릭 시) 직후 짧은 확인 'aim' 톤 1회 피드백. */
  const confirmUnmute = useCallback(() => {
    if (typeof document !== 'undefined' && document.hidden) return
    const ctx = ensure()
    const master = masterRef.current
    if (!ctx || !master || ctx.state === 'closed') return
    unlockedRef.current = true
    safeResume(ctx)
    if (ctx.state === 'suspended' && !hasBeenActivated()) return
    try {
      renderFenceSfx(ctx, master, 'aim')
    } catch {
      // WebAudio 예외 안전
    }
  }, [ensure])

  /** 진동(지원 기기만). 음소거면 진동도 0 — 다른 게임과 같은 규칙. */
  const buzz = useCallback((pattern: Buzz) => {
    if (mutedRef.current || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function' || (typeof document !== 'undefined' && document.hidden)) return
    try {
      navigator.vibrate(pattern)
    } catch {
      // 진동 미지원·권한 제한 환경 예외 안전
    }
  }, [])

  useEffect(() => {
    const onVis = () => {
      const ctx = ctxRef.current
      if (!ctx) return
      try {
        if (document.hidden) void Promise.resolve(ctx.suspend()).catch(() => {})
        else if (!mutedRef.current && unlockedRef.current) void Promise.resolve(ctx.resume()).catch(() => {}) // warm만 한 컨텍스트는 첫 입력 전이라 깨우지 않는다
      } catch {
        // visibilitychange 전환 예외 안전
      }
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

  // 같은 객체를 돌려준다 — 부르는 쪽 effect(판 끝 시간표)가 렌더마다 다시 걸리지 않게
  return useMemo(() => ({ unlock, play, buzz, warm, confirmUnmute }), [unlock, play, buzz, warm, confirmUnmute])
}

export type FenceAudio = ReturnType<typeof useFenceAudio>
