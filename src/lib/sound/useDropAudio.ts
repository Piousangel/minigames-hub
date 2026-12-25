'use client'

import { useCallback, useEffect, useRef } from 'react'
import { closeAudioContext, createAudioContext, hasBeenActivated, settleWarm, type WarmOptions } from './audioContext'

/**
 * Sunflower Drop 효과음·진동(카드 761 D2). Web Audio 합성 — 소리 파일 0. 말랑 미끄럼길(useSlimeAudio)·뿅 착지(usePlopAudio)와 같은 규칙:
 * 첫 사용자 입력(unlock) 전에는 소리를 내지 않고, 음소거면 소리·진동 모두 0, 탭이 숨겨지면 멈춘다.
 * 컨텍스트는 unlock이 만들거나, 부르는 쪽이 opt-in warm()으로 쉬는 틈에 미리 만든다(만들기가 무거워 첫 누름 프레임이 멈췄다 — audioContext.ts).
 * 음소거 상태는 이 훅이 저장하지 않는다 — 부르는 쪽이 공용 `useGameSound()`의 muted(`minigames:muted`)를 넘긴다(새 저장 키 0).
 */
export type DropSfx = 'pull' | 'tick' | 'launch' | 'hit' | 'slide' | 'break' | 'fall' | 'land' | 'bloom' | 'wilt' | 'lost' | 'miss'
/** 맞은 것의 재질 — 꽃잎·흙·토분 블록, 구름 턱, 해바라기 */
export type HitMat = 'petal' | 'earth' | 'clay' | 'ledge' | 'sun'
export type SfxArg = { mat?: HitMat; power?: number }
export type Buzz = number | number[]

const MASTER = 0.15

/** 세기 틱 음 높이(Hz): 세기 3 → 330Hz에서 한 단계마다 반음씩 오른다(15 → 660Hz). 당길수록 팽팽해지는 느낌. */
export function tickFreq(power: number): number {
  const p = Math.max(3, Math.min(15, Math.round(power)))
  return 330 * 2 ** ((p - 3) / 12)
}

function tone(ctx: AudioContext, dest: AudioNode, o: { freq: number; glideTo?: number; type?: OscillatorType; start?: number; dur: number; gain?: number; attack?: number }) {
  const t0 = ctx.currentTime + (o.start ?? 0)
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.freq, t0)
  if (o.glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.glideTo), t0 + o.dur)
  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(o.gain ?? 0.4, t0 + (o.attack ?? 0.008))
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
  const f = ctx.createBiquadFilter()
  f.type = o.type ?? 'bandpass'
  f.frequency.value = o.freq
  const g = ctx.createGain()
  const t0 = ctx.currentTime + (o.start ?? 0)
  g.gain.setValueAtTime(o.gain, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  src.connect(f).connect(g).connect(dest)
  src.start(t0)
}

/** @internal 테스트용 export — 효과음 하나를 그린다. */
export function renderDropSfx(ctx: AudioContext, dest: AudioNode, sfx: DropSfx, arg: SfxArg = {}) {
  switch (sfx) {
    case 'pull': // 고무줄이 늘어나는 짧은 '뿌잉' + 탄성 배음
      tone(ctx, dest, { freq: 200, glideTo: 340, type: 'sine', dur: 0.12, gain: 0.22 })
      tone(ctx, dest, { freq: 400, glideTo: 560, type: 'triangle', start: 0.015, dur: 0.09, gain: 0.07 })
      break
    case 'tick': // 세기 한 단계 — 당길수록 높아진다
      tone(ctx, dest, { freq: tickFreq(arg.power ?? 3), type: 'triangle', dur: 0.035, gain: 0.16 })
      break
    case 'launch': // 말랑이가 스스로 튀어 오르는 스프링
      tone(ctx, dest, { freq: 240, glideTo: 660, type: 'sine', dur: 0.17, gain: 0.55 })
      tone(ctx, dest, { freq: 480, glideTo: 940, type: 'triangle', start: 0.03, dur: 0.12, gain: 0.25 })
      break
    case 'hit':
      switch (arg.mat ?? 'petal') {
        case 'petal': // 꽃잎 묶음: 폭신한 퍽
          tone(ctx, dest, { freq: 520, glideTo: 300, type: 'triangle', dur: 0.09, gain: 0.45 })
          noise(ctx, dest, { dur: 0.07, gain: 0.25, freq: 2400 })
          break
        case 'earth': // 흙덩이: 둔한 쿵
          tone(ctx, dest, { freq: 170, glideTo: 80, type: 'sine', dur: 0.15, gain: 0.6 })
          noise(ctx, dest, { dur: 0.1, gain: 0.3, freq: 700, type: 'lowpass' })
          break
        case 'clay': // 토분: 단단한 딱
          tone(ctx, dest, { freq: 260, glideTo: 150, type: 'square', dur: 0.07, gain: 0.3 })
          tone(ctx, dest, { freq: 980, type: 'triangle', dur: 0.05, gain: 0.25 })
          noise(ctx, dest, { dur: 0.06, gain: 0.3, freq: 1700 })
          break
        case 'ledge': // 구름 턱: 통 튕기는 봉
          tone(ctx, dest, { freq: 300, glideTo: 430, type: 'sine', dur: 0.12, gain: 0.4 })
          break
        case 'sun': // 해바라기를 직접: 작은 삑
          tone(ctx, dest, { freq: 760, glideTo: 620, type: 'triangle', dur: 0.08, gain: 0.35 })
          break
      }
      break
    case 'slide': // 밀려 미끄러지는 사각 소리
      noise(ctx, dest, { dur: 0.26, gain: 0.22, freq: 900 })
      break
    case 'break': // 부서짐
      noise(ctx, dest, { dur: 0.2, gain: 0.4, freq: 2000 })
      tone(ctx, dest, { freq: 210, glideTo: 80, type: 'square', dur: 0.12, gain: 0.2 })
      break
    case 'fall': // 떨어지는 휘파람
      tone(ctx, dest, { freq: 880, glideTo: 320, type: 'sine', dur: 0.28, gain: 0.18 })
      break
    case 'land': // 착지 쿵
      tone(ctx, dest, { freq: 140, glideTo: 60, type: 'sine', dur: 0.13, gain: 0.55 })
      noise(ctx, dest, { dur: 0.08, gain: 0.25, freq: 420, type: 'lowpass' })
      break
    case 'bloom': // 핌: 퐁 + 올라가는 아르페지오 + 반짝 화음 차임
      tone(ctx, dest, { freq: 330, glideTo: 700, type: 'sine', dur: 0.12, gain: 0.4 })
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, dest, { freq: f, type: 'triangle', start: 0.08 + i * 0.08, dur: 0.28, gain: 0.45 }))
      tone(ctx, dest, { freq: 1567.98, type: 'sine', start: 0.34, dur: 0.38, gain: 0.16 })
      tone(ctx, dest, { freq: 2093, type: 'sine', start: 0.4, dur: 0.45, gain: 0.14 })
      break
    case 'wilt': // 시듦: 풀 죽은 내려가는 세 음 + 여운 탄식
      ;[392, 330, 262].forEach((f, i) => tone(ctx, dest, { freq: f, type: 'sine', start: i * 0.16, dur: 0.26, gain: 0.3 }))
      tone(ctx, dest, { freq: 220, glideTo: 175, type: 'sine', start: 0.42, dur: 0.32, gain: 0.15 })
      break
    case 'lost': // 판 밖으로: 아래로 사라지는 소리
      tone(ctx, dest, { freq: 520, glideTo: 90, type: 'sine', dur: 0.5, gain: 0.4 })
      break
    case 'miss': // 빗나감: 낮은 톡
      tone(ctx, dest, { freq: 230, glideTo: 180, type: 'sine', dur: 0.14, gain: 0.3 })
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

export function useDropAudio(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const mutedRef = useRef(muted)
  // unlock(첫 사용자 입력) 뒤에만 소리를 낸다 — warm()이 미리 만든 컨텍스트로는 소리를 내지 않는다
  const unlockedRef = useRef(false)

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  /** 컨텍스트·마스터 게인을 한 번만 만든다(이 훅에서 만드는 곳은 여기뿐). 미지원·제한 환경에서는 조용히 null. */
  const ensure = useCallback((): AudioContext | null => {
    if (!ctxRef.current) {
      let ctx: AudioContext | null = null
      try {
        ctx = createAudioContext()
        if (!ctx) return null
        const master = ctx.createGain()
        master.gain.value = MASTER
        master.connect(ctx.destination)
        ctxRef.current = ctx
        masterRef.current = master
      } catch {
        closeAudioContext(ctx)
        return null
      }
    }
    return ctxRef.current
  }, [])

  /** 첫 사용자 입력(누르기·키)에서 부른다 — 컨텍스트를 깨우고(없으면 만들고) 이때부터 소리를 낸다(자동재생 정책). 음소거면 아무것도 하지 않는다. */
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

  const play = useCallback((sfx: DropSfx, arg?: SfxArg) => {
    // 탭이 숨은 동안 도는 점프 효과음 타이머는 버린다 — 멈춘 컨텍스트에 쌓였다가 돌아올 때 한꺼번에 나지 않게
    if (mutedRef.current || (typeof document !== 'undefined' && document.hidden)) return
    if (!unlockedRef.current) return // unlock 전에는 소리 없음
    const ctx = ctxRef.current
    const master = masterRef.current
    if (!ctx || !master || ctx.state === 'closed') return
    // 사용자 활성화 전(터치는 pointerdown이 활성화가 아님)이면 깨울 수 없다 — 멈춘 컨텍스트에 쌓지 않고 버린다
    if (ctx.state === 'suspended' && !hasBeenActivated()) return
    safeResume(ctx) // 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running) 깨운다
    try {
      renderDropSfx(ctx, master, sfx, arg)
    } catch {
      // WebAudio 노드 생성·재생 중 예외 안전
    }
  }, [])

  /** 진동(지원 기기만). 음소거면 진동도 0 — 지뢰찾기·2048과 같은 규칙. 권한/브라우저 예외 안전. */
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

  return { unlock, play, buzz, warm }
}
