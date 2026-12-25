'use client'

import { useCallback, useEffect, useRef } from 'react'
import { closeAudioContext, createAudioContext, hasBeenActivated, resumeIfActivated, settleWarm, type WarmOptions } from './audioContext'
import { BARS, BAR_BEATS, BEAT_S, barNotes, midiToHz } from './plopMusic'

/**
 * 뿅 착지 오디오: 효과음 + 절차적 배경음악(Web Audio). 담당: PM·디자이너(docs/team/DESIGN-PROCESS 7번).
 * 규칙: 첫 사용자 입력 뒤에만 시작(unlock), 음소거면 아무 소리도 내지 않고 BGM은 페이드아웃, 탭이 숨겨지면 정지,
 * BGM은 효과음보다 훨씬 작게(마스터 0.14 × BGM 0.5), 시작 때 2초 페이드인.
 * 컨텍스트는 unlock이 만들거나, 부르는 쪽이 opt-in warm()으로 쉬는 틈에 미리 만든다(소리·BGM은 여전히 unlock 뒤에만 — audioContext.ts).
 */
export type PlopSfx = 'charge' | 'cancel' | 'launch' | 'good' | 'perfect' | 'warn' | 'slip' | 'splash' | 'sunk' | 'star' | 'milestone'

const MASTER = 0.14
const BGM_LEVEL = 0.5
const LOOKAHEAD_S = 0.5
/** 스트릭 1→8 메이저 음계 반음 오프셋(상한 +12반음 = 1옥타브) */
const STREAK_SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12] as const
/** 10섬 마일스톤 마림바/벨 화음 주파수(C5·E5·G5·C6) */
const MILESTONE_HZ = [523.25, 659.25, 783.99, 1046.5] as const

function safeResume(ctx: AudioContext) {
  if (ctx.state === 'closed' || typeof ctx.resume !== 'function') return
  try {
    void ctx.resume()?.catch?.(() => {})
  } catch {
    // ignore
  }
}

function safeSuspend(ctx: AudioContext) {
  if (ctx.state === 'closed' || typeof ctx.suspend !== 'function') return
  try {
    void ctx.suspend()?.catch?.(() => {})
  } catch {
    // ignore
  }
}

function tone(ctx: AudioContext, dest: AudioNode, o: { freq: number; glideTo?: number; type?: OscillatorType; start?: number; dur: number; gain?: number; attack?: number }) {
  try {
    const t0 = ctx.currentTime + (o.start ?? 0)
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(Math.max(1, o.freq), t0)
    if (o.glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.glideTo), t0 + o.dur)
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, o.gain ?? 1), t0 + (o.attack ?? 0.008))
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
    osc.connect(env).connect(dest)
    osc.start(t0)
    osc.stop(t0 + o.dur + 0.03)
  } catch {
    // ignore WebAudio scheduling errors
  }
}

function noiseBurst(ctx: AudioContext, dest: AudioNode, o: { start?: number; dur: number; gain: number; freq: number }) {
  try {
    const n = Math.max(1, Math.floor(ctx.sampleRate * o.dur))
    const buf = ctx.createBuffer(1, n, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = o.freq
    const g = ctx.createGain()
    g.gain.value = o.gain
    src.connect(f).connect(g).connect(dest)
    src.start(ctx.currentTime + (o.start ?? 0))
  } catch {
    // ignore WebAudio scheduling errors
  }
}

function sfx(ctx: AudioContext, dest: AudioNode, name: PlopSfx, arg = 0) {
  try {
    switch (name) {
      case 'charge': {
        // 탄성 있는 촘촘한 피치 감각(지수 상승 + 짧은 상향 글라이드)
        const p = Math.min(1, Math.max(0, arg))
        const base = 270 * Math.pow(2.35, p)
        tone(ctx, dest, { freq: base, glideTo: base * 1.12, type: 'triangle', dur: 0.052, gain: 0.24, attack: 0.004 })
        tone(ctx, dest, { freq: base * 1.5, glideTo: base * 1.65, type: 'sine', dur: 0.038, gain: 0.12, attack: 0.004 })
        break
      }
      case 'cancel':
        tone(ctx, dest, { freq: 280, glideTo: 170, type: 'sine', dur: 0.12, gain: 0.35 })
        break
      case 'launch': // 뿅: 스프링처럼 올라가는 두 겹
        tone(ctx, dest, { freq: 240, glideTo: 640, type: 'sine', dur: 0.17, gain: 0.6 })
        tone(ctx, dest, { freq: 500, glideTo: 940, type: 'triangle', start: 0.03, dur: 0.12, gain: 0.3 })
        break
      case 'good':
        tone(ctx, dest, { freq: 160, glideTo: 90, type: 'sine', dur: 0.12, gain: 0.55 })
        tone(ctx, dest, { freq: 523.25, glideTo: 470, type: 'triangle', start: 0.01, dur: 0.14, gain: 0.45 })
        break
      case 'perfect': {
        const idx = Math.max(0, Math.min(STREAK_SEMITONES.length - 1, Math.round(arg || 1) - 1))
        const ratio = Math.pow(2, STREAK_SEMITONES[idx] / 12)
        // 1) 부드러운 착지 저음
        tone(ctx, dest, { freq: 165, glideTo: 92, type: 'sine', dur: 0.11, gain: 0.46 })
        // 2) 촉촉한 물방울 포먼트 레이어(짧게 튀어 오르는 퐁)
        tone(ctx, dest, { freq: 410 * ratio, glideTo: 890 * ratio, type: 'sine', start: 0.006, dur: 0.075, gain: 0.34, attack: 0.004 })
        // 3) 스트릭에 맞춰 상승하는 맑은 화음
        ;[659.25, 880, 1318.5].forEach((f, i) =>
          tone(ctx, dest, { freq: Math.min(3200, f * ratio), type: 'triangle', start: 0.02 + i * 0.065, dur: 0.2, gain: 0.44 }),
        )
        tone(ctx, dest, { freq: Math.min(3520, 1760 * ratio), type: 'sine', start: 0.18, dur: 0.26, gain: 0.14 })
        break
      }
      case 'star': {
        // 별 섬 전용: 반짝이는 고역 아르페지오(착지음 위에 겹쳐도 맑게)
        ;[1046.5, 1318.5, 1567.98, 2093].forEach((f, i) =>
          tone(ctx, dest, { freq: f, type: 'sine', start: 0.05 + i * 0.055, dur: 0.22, gain: 0.34, attack: 0.005 }),
        )
        tone(ctx, dest, { freq: 2637, type: 'triangle', start: 0.22, dur: 0.28, gain: 0.16, attack: 0.006 })
        break
      }
      case 'milestone': {
        // 10섬 전용: 따뜻한 마림바/벨 화음(기존 원시 'charge' 비프 대체)
        const step = Math.max(0, Math.min(MILESTONE_HZ.length - 1, Math.round(arg)))
        const hz = MILESTONE_HZ[step]
        tone(ctx, dest, { freq: hz, type: 'triangle', dur: 0.28, gain: 0.42, attack: 0.005 })
        tone(ctx, dest, { freq: hz * 2, type: 'sine', dur: 0.16, gain: 0.16, attack: 0.004 })
        if (step === MILESTONE_HZ.length - 1) {
          tone(ctx, dest, { freq: 659.25, type: 'sine', start: 0.02, dur: 0.38, gain: 0.22 })
          tone(ctx, dest, { freq: 783.99, type: 'sine', start: 0.04, dur: 0.42, gain: 0.22 })
        }
        break
      }
      case 'warn':
        tone(ctx, dest, { freq: 196, type: 'sine', dur: 0.1, gain: 0.35 })
        tone(ctx, dest, { freq: 196, type: 'sine', start: 0.16, dur: 0.1, gain: 0.35 })
        break
      case 'slip':
        // 미스 선언 시점(t=0ms): 짧은 하강 미끄럼/휘슬(첨벙은 실제 수면 충돌 ~260ms에 재생)
        tone(ctx, dest, { freq: 520, glideTo: 230, type: 'sine', dur: 0.21, gain: 0.4 })
        tone(ctx, dest, { freq: 690, glideTo: 340, type: 'triangle', start: 0.02, dur: 0.13, gain: 0.15 })
        break
      case 'splash':
        // 수면 충돌 즉시(0ms 오차): 물보라 노이즈 + 물방울 퐁 + 거품 잔향
        noiseBurst(ctx, dest, { start: 0, dur: 0.24, gain: 0.55, freq: 1150 })
        tone(ctx, dest, { freq: 340, glideTo: 120, type: 'sine', start: 0, dur: 0.18, gain: 0.48 })
        tone(ctx, dest, { freq: 210, glideTo: 420, type: 'sine', start: 0.07, dur: 0.11, gain: 0.22 })
        break
      case 'sunk':
        tone(ctx, dest, { freq: 150, glideTo: 60, type: 'sine', dur: 0.5, gain: 0.55 })
        noiseBurst(ctx, dest, { start: 0.05, dur: 0.35, gain: 0.35, freq: 500 })
        break
    }
  } catch {
    // ignore WebAudio errors
  }
}

export function usePlopAudio(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const bgmGainRef = useRef<GainNode | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const mutedRef = useRef(muted)
  const tintRef = useRef<0 | 1 | 2>(0)
  const wantBgm = useRef(false)
  const next = useRef({ bar: 0, time: 0 })
  // unlock(첫 사용자 입력) 뒤에만 효과음·BGM을 낸다 — warm()이 미리 만든 컨텍스트로는 소리를 내지 않는다
  const unlockedRef = useRef(false)

  /** 컨텍스트·마스터·BGM 게인을 한 번만 만든다(이 훅에서 만드는 곳은 여기뿐). */
  const ensure = useCallback((): AudioContext | null => {
    if (ctxRef.current) return ctxRef.current
    const ctx = createAudioContext()
    if (!ctx) return null
    const master = ctx.createGain()
    master.gain.value = MASTER
    master.connect(ctx.destination)
    const bgm = ctx.createGain()
    bgm.gain.value = 0.0001
    bgm.connect(master)
    ctxRef.current = ctx
    masterRef.current = master
    bgmGainRef.current = bgm
    return ctx
  }, [])

  const scheduleBar = useCallback((ctx: AudioContext, bgm: GainNode, tint: 0 | 1 | 2, bar: number, at: number) => {
    try {
      for (const n of barNotes(tint, bar)) {
        const t0 = at + n.beat * BEAT_S
        const dur = n.beats * BEAT_S
        const osc = ctx.createOscillator()
        const env = ctx.createGain()
        osc.type = n.kind === 'lead' ? 'sine' : n.kind === 'bass' ? 'triangle' : 'sine'
        osc.frequency.value = midiToHz(n.midi)
        const attack = n.kind === 'pad' ? 0.6 : n.kind === 'bass' ? 0.04 : 0.008
        env.gain.setValueAtTime(0.0001, t0)
        env.gain.exponentialRampToValueAtTime(n.gain, t0 + attack)
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
        osc.connect(env).connect(bgm)
        osc.start(t0)
        osc.stop(t0 + dur + 0.05)
        if (n.kind === 'lead') {
          // 뮤직박스의 밝은 배음(2배음)을 아주 작게
          const o2 = ctx.createOscillator()
          const e2 = ctx.createGain()
          o2.type = 'sine'
          o2.frequency.value = midiToHz(n.midi) * 2
          e2.gain.setValueAtTime(0.0001, t0)
          e2.gain.exponentialRampToValueAtTime(n.gain * 0.25, t0 + 0.006)
          e2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.5)
          o2.connect(e2).connect(bgm)
          o2.start(t0)
          o2.stop(t0 + dur * 0.5 + 0.05)
        }
      }
    } catch {
      // ignore WebAudio scheduling errors
    }
  }, [])

  const stopTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
  }, [])

  const stopBgm = useCallback(() => {
    wantBgm.current = false
    stopTimer()
    const ctx = ctxRef.current
    const g = bgmGainRef.current
    if (ctx && g) {
      try {
        g.gain.cancelScheduledValues(ctx.currentTime)
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12)
      } catch {
        // ignore WebAudio gain scheduling errors
      }
    }
  }, [stopTimer])

  const startBgm = useCallback(
    (tint: 0 | 1 | 2) => {
      const prevTint = tintRef.current
      tintRef.current = tint
      if (mutedRef.current) return
      if (!unlockedRef.current) return // 첫 사용자 입력(unlock) 전에는 시작하지 않는다(자동재생 정책)
      const ctx = ctxRef.current
      const bgm = bgmGainRef.current
      if (!ctx || !bgm) return
      if (ctx.state === 'suspended' && hasBeenActivated()) safeResume(ctx) // 활성화 전(터치 pointerdown의 unlock)이면 막힐 resume을 부르지 않는다
      if (wantBgm.current && prevTint === tint && timerRef.current) return
      stopTimer()
      wantBgm.current = true
      try {
        bgm.gain.cancelScheduledValues(ctx.currentTime)
        bgm.gain.setValueAtTime(0.0001, ctx.currentTime)
        bgm.gain.exponentialRampToValueAtTime(BGM_LEVEL, ctx.currentTime + 2) // 2초 페이드인
      } catch {
        // ignore WebAudio gain scheduling errors
      }
      next.current = { bar: 0, time: ctx.currentTime + 0.1 }
      const pump = () => {
        const c = ctxRef.current
        const g = bgmGainRef.current
        if (!c || !g || !wantBgm.current) return
        while (next.current.time < c.currentTime + LOOKAHEAD_S) {
          scheduleBar(c, g, tintRef.current, next.current.bar % BARS, next.current.time)
          next.current.time += BAR_BEATS * BEAT_S
          next.current.bar += 1
        }
      }
      pump()
      timerRef.current = setInterval(pump, 150)
    },
    [scheduleBar, stopTimer],
  )

  /** 첫 사용자 입력에서 호출: AudioContext를 만들고(자동재생 정책) BGM 시작 */
  const unlock = useCallback(
    (tint: 0 | 1 | 2) => {
      tintRef.current = tint
      const ctx = ensure()
      if (ctx) unlockedRef.current = true
      if (ctx) resumeIfActivated(ctx) // 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running) 깨운다. 활성화 전이면 막힐 resume을 부르지 않는다
      if (!mutedRef.current && !wantBgm.current) startBgm(tint)
    },
    [ensure, startBgm],
  )

  /** opt-in: 소리 없이 컨텍스트만 미리 만든다(BGM도 시작하지 않음). 음소거면 아무것도 하지 않고, 사용자 입력 전이면 suspended로 둔다. resume: false(쉬는 틈)면 만들어서 멈춰 둔다(settleWarm). */
  const warm = useCallback(
    (opts?: WarmOptions) => {
      if (mutedRef.current) return
      const created = !ctxRef.current
      const ctx = ensure()
      if (ctx) settleWarm(ctx, created, opts)
    },
    [ensure],
  )

  const play = useCallback(
    (name: PlopSfx, arg?: number) => {
      if (mutedRef.current || !unlockedRef.current) return // unlock 전에는 소리 없음
      const ctx = ctxRef.current
      const master = masterRef.current
      if (!ctx || !master) return
      resumeIfActivated(ctx) // 쉬는 틈 suspend가 아직 끝나지 않았어도(상태 running) 깨운다
      sfx(ctx, master, name, arg)
    },
    [],
  )

  // 음소거 토글: 끄면 BGM 페이드아웃, 켜면(이미 unlock 했다면) 다시 시작
  useEffect(() => {
    mutedRef.current = muted
    if (muted) stopBgm()
    else if (ctxRef.current) startBgm(tintRef.current)
  }, [muted, stopBgm, startBgm])

  // 탭이 숨겨지면 정지, 돌아오면(음소거 아님) 재개
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        const ctx = ctxRef.current
        if (ctx && ctx.state === 'running') safeSuspend(ctx)
      } else if (!mutedRef.current && unlockedRef.current) {
        // warm만 한 컨텍스트는 첫 입력 전이라 깨우지 않는다
        const ctx = ctxRef.current
        if (ctx && ctx.state === 'suspended') safeResume(ctx)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(
    () => () => {
      stopTimer()
      const ctx = ctxRef.current
      ctxRef.current = null
      masterRef.current = null
      bgmGainRef.current = null
      unlockedRef.current = false
      wantBgm.current = false
      closeAudioContext(ctx)
    },
    [stopTimer],
  )

  return { play, unlock, startBgm, stopBgm, warm }
}
