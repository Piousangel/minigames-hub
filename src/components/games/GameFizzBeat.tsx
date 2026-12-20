'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  COUNT_IN,
  MAX_PHASES,
  PHASE_BEATS,
  STARTING_LIVES,
  TICK_MS,
  beatTick,
  beatValue,
  createGame,
  expectKey,
  hasCountIn,
  multiplierFor,
  phaseOf,
  reduce,
  type Expect,
  type FizzAction,
  type FizzState,
  type Side,
} from '@/lib/games/fizzbeat/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { loadPlayerName, savePlayerName } from '@/lib/leaderboard'
import {
  type Challenge,
  challengeUrl,
  clearChallengeParams,
  compareChallenge,
  parseChallenge,
} from '@/lib/challenge'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, useEndReveal } from './endReveal'
import { ChallengeShareRow, LeaderboardStrip, ResultStrip } from './ResultStrip'
import {
  BUZZ,
  FEEL_MS,
  PRESS_DEPTH,
  approach,
  beatFeel,
  buzz,
  endBanner,
  fizzResultDelay,
  isNewRuleCard,
  petals,
  type DrumFeel,
  type PadFeel,
  type TapTint,
} from './fizzbeatFeel'
import {
  BOARD_STYLE,
  CountSeed,
  DRUM_FACE,
  DRUM_SIZE,
  DrumRim,
  FB_STYLE,
  HillTufts,
  JudgeMark,
  LifeHeart,
  PAD_FACE,
  PadFlower,
  PetalShape,
  StageHill,
  StepArrow,
} from './fizzbeatArt'

/** rAF frame delta cap (ms) — a background-tab catch-up must not fire a burst of beats. */
const MAX_FRAME_MS = 100
/** Max engine ticks per catch-up call. */
const MAX_TICKS_PER_STEP = 12
const ERROR_FLASH_MS = 300
const LAST_BEAT = MAX_PHASES * PHASE_BEATS - 1
/** 패드 꽃잎·북 꽃잎 장수 */
const PAD_PETALS = 6
const DRUM_PETALS = 8
/** 결과 상자를 판 안 HUD(h-8) 바로 아래(50px)부터 놓아 빈 하트·단계 칩이 가려지지 않게 한다 */
const RESULT_PEEK = '50px'

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function loadBest(storageKey: string): number {
  try {
    const raw = Number(localStorage.getItem(storageKey))
    return Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0
  } catch {
    return 0
  }
}

function saveBest(storageKey: string, score: number): void {
  try {
    localStorage.setItem(storageKey, String(score))
  } catch {
    // ignore storage failures (private mode / quota)
  }
}

function isControlTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && t.closest('button, a, [role="button"]') !== null
}

/**
 * Controls that own Space for themselves: the game-over overlay (Rematch), the result strip under the
 * board (Challenge a friend) and the challenge banner (Play solo). Any other focused control — the header New Game / Mute
 * button left focused after a mouse click — must not eat "Space to start" or reset a live run.
 */
function isOverlayControlTarget(t: EventTarget | null): boolean {
  return (
    isControlTarget(t) &&
    t instanceof HTMLElement &&
    t.closest('[data-testid="game-over"], [data-testid="result-strip"], [data-testid="challenge-banner"]') !== null
  )
}

function wantText(e: Expect): string {
  const k = expectKey(e)
  return k === 'LR' ? 'L+R' : k === '' ? 'silence' : k
}

/** Render-relevant view of the state. The engine ticks at 100 Hz; React only re-renders when this changes. */
interface View {
  beat: number // clamped cursor
  k: number
  T: number
  W: number
  P: number
  inCountIn: boolean
  newRuleCard: boolean
  litDots: number
  showNext: boolean
}

function viewOf(s: FizzState): View {
  const beat = Math.min(s.cursor, LAST_BEAT)
  const k = phaseOf(beat)
  const p = s.phases[k]
  const T = beatTick(s.phases, s.phaseStart, beat)
  // Count-in clicks lead up to T: at a phase start, or before the cursor beat after a resume.
  const d = s.tick - (T - COUNT_IN * p.period)
  const running = s.status === 'running'
  const litDots = running && d >= 0 ? Math.min(COUNT_IN, Math.floor(d / p.period) + 1) : 0
  return {
    beat,
    k,
    T,
    W: p.window,
    P: p.period,
    inCountIn: s.status !== 'over' && hasCountIn(s, beat) && s.tick < T - p.window,
    newRuleCard: isNewRuleCard(s),
    litDots,
    showNext: running && s.tick >= T && (beat + 1) % PHASE_BEATS !== 0 && beat + 1 <= LAST_BEAT,
  }
}

function viewSig(s: FizzState, clickSeq: number): string {
  const v = viewOf(s)
  const j = s.lastJudgment
  return [
    s.status,
    s.cursor,
    s.lives,
    s.score,
    s.streak,
    j ? `${j.beat}${j.kind}` : '-',
    clickSeq,
    v.inCountIn ? 1 : 0,
    v.newRuleCard ? 1 : 0,
    v.litDots,
    v.showNext ? 1 : 0,
  ].join('|')
}

/** 북면 숫자 크기 — 자릿수가 늘어도 북면(124px) 안에 든다 */
function numberSize(value: number): string {
  const d = String(Math.abs(value)).length
  return d <= 2 ? 'text-[60px]' : d === 3 ? 'text-[50px]' : d === 4 ? 'text-[40px]' : 'text-[32px]'
}

/** Web Animations가 있는 엔진에서만(jsdom·옛 엔진은 조용히 건너뛴다). 화면 전용 — 상태를 바꾸지 않는다. */
function animate(el: Element | null | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions): void {
  const h = el as HTMLElement | null | undefined
  if (h && typeof h.animate === 'function') h.animate(frames, opts)
}

/**
 * 카드 799: 연속 배지는 숫자 무대 왼쪽 위에 겹쳐 놓는다(absolute). 예전엔 헤더 줄에 생겼다 사라지며
 * 판과 LEFT/RIGHT 패드를 리듬 도중 42px(1366 32px) 밀었다 — 이제 생기고 사라져도 아무것도 움직이지 않는다.
 * 2차: 배수가 오르면 배지가 통 튀고(키가 바뀌어 다시 붙는다), 끊기면 지난 배지가 떨어진다(lost).
 */
function StreakBadge({ streak, reduced }: { streak: number; reduced: boolean }) {
  if (streak <= 0) return null
  const mult = multiplierFor(streak)
  return (
    <span
      key={`m${mult}`}
      data-testid="streak"
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border-2 border-garden-ink bg-garden-paper py-0.5 pl-2 pr-1 text-[13px] font-bold text-garden-leaf-text"
      style={reduced ? undefined : { animation: `${mult === 1 ? 'fb-badge-in' : 'fb-badge-bump'} 320ms ease-out both` }}
    >
      Streak {streak}{' '}
      <span className="rounded-full border-[1.5px] border-garden-ink bg-garden-sunflower px-1.5 text-garden-ink tabular-nums">
        ×{mult}
      </span>
    </span>
  )
}

type LostStreak = { n: number; id: number } | null

export function GameFizzBeat({ storageKey }: { storageKey: string }) {
  // SSR safety: the run is built only on the client.
  const [state, setState] = useState<FizzState | null>(null)
  const [best, setBest] = useState(0)
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const challengeRef = useRef<Challenge | null>(null)
  const [name, setName] = useState('')
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  const [paused, setPaused] = useState(false)
  const [errorFlash, setErrorFlash] = useState(0) // id of the active error flash, 0 = none
  // 카드 799 2차: 끊긴 연속 배지가 떨어지는 동안만(움직임 줄이기면 없음)
  const [lostStreak, setLostStreak] = useState<LostStreak>(null)
  // 판 번호 — 같은 시드로 다시 해도(도전 Rematch) 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  // 카드 799: Start 탭이 AudioContext 생성으로 67~94ms 멈춰 카운트인 직전 박을 흔들었다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고,
  // Start·패드·키에서 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)
  const mutedRef = useRef(muted)
  mutedRef.current = muted

  const stateRef = useRef<FizzState | null>(null)
  const bestRef = useRef(0)
  const accRef = useRef(0)
  const lastTsRef = useRef(0)
  const rafRef = useRef(0)
  const overPersistedRef = useRef(false)
  const pausedRef = useRef(false)
  const ringRef = useRef<HTMLDivElement | null>(null)
  const burstRef = useRef<HTMLDivElement | null>(null)
  const drumRef = useRef<HTMLDivElement | null>(null)
  const faceFxRef = useRef<HTMLSpanElement | null>(null)
  const padRefs = useRef<Record<Side, HTMLButtonElement | null>>({ L: null, R: null })
  const setPadRef = useMemo(
    () => ({
      L: (el: HTMLButtonElement | null) => {
        padRefs.current.L = el
      },
      R: (el: HTMLButtonElement | null) => {
        padRefs.current.R = el
      },
    }),
    [],
  )
  const clickSeqRef = useRef(0)
  const sigRef = useRef('')
  const flashIdRef = useRef(0)
  const feelSeqRef = useRef(0)
  const errTimerRef = useRef<number | null>(null)

  const slug = storageKey.replace(/^best:/, '')

  const commit = useCallback((next: FizzState) => {
    stateRef.current = next
    sigRef.current = viewSig(next, clickSeqRef.current)
    setState(next)
  }, [])

  const persist = useCallback(
    (finalState: FizzState) => {
      // 도전 판은 같은 시드를 무한 Rematch할 수 있어 최고기록·주간 리더보드에 넣지 않는다.
      if (!challengeRef.current) {
        if (finalState.score > bestRef.current) {
          bestRef.current = finalState.score
          setBest(finalState.score)
        }
        saveBest(storageKey, Math.max(bestRef.current, finalState.score))
      }
      recordFinish(slug)
      if (challengeRef.current) sendHit(slug, 'challenge-done')
    },
    [storageKey, slug],
  )

  const flashError = useCallback(() => {
    const id = ++flashIdRef.current
    setErrorFlash(id)
    if (errTimerRef.current !== null) window.clearTimeout(errTimerRef.current)
    errTimerRef.current = window.setTimeout(() => {
      errTimerRef.current = null
      setErrorFlash((cur) => (cur === id ? 0 : cur))
    }, ERROR_FLASH_MS)
  }, [])

  /**
   * 카드 799 2차 — 패드 반응. React 렌더 없이 Web Animations로 바로 건다(누른 순간 다음 프레임에 보인다).
   * press: 패드 면이 4px 내려앉았다 돌아오고 꽃이 통 튀며 꽃잎 여섯 장이 위로 터진다. wilt: 꽃이 고개를 숙였다 들고 면이 마른 빛으로 잠깐 물든다.
   * 움직임 줄이기: 내려앉음·꽃잎·숙임 없이 면 빛만 잠깐(소리·진동은 그대로).
   */
  const feelPad = useCallback(
    (side: Side, kind: PadFeel) => {
      const pad = padRefs.current[side]
      if (!pad) return
      const cap = pad.querySelector('[data-fb-cap]')
      const tint = pad.querySelector<HTMLElement>(kind === 'press' ? '[data-fb-glow]' : '[data-fb-dry]')
      const flower = pad.querySelector('[data-fb-flower]')
      const calm = reducedRef.current
      animate(tint, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], {
        duration: kind === 'press' ? FEEL_MS.press + 80 : FEEL_MS.wilt,
        easing: 'ease-out',
      })
      if (calm) return
      if (kind === 'press') {
        animate(cap, [{ transform: 'none' }, { transform: `translateY(${PRESS_DEPTH}px)`, offset: 0.3 }, { transform: 'none' }], {
          duration: FEEL_MS.press,
          easing: 'ease-out',
        })
        animate(flower, [{ transform: 'none' }, { transform: 'scale(1.18) rotate(-6deg)', offset: 0.35 }, { transform: 'none' }], {
          duration: FEEL_MS.press + 120,
          easing: 'ease-out',
        })
        const seq = ++feelSeqRef.current
        const ps = petals(seq * 2 + (side === 'L' ? 0 : 1), PAD_PETALS, 34, true)
        pad.querySelectorAll('[data-fb-petal]').forEach((el, i) => {
          const p = ps[i]
          if (!p) return
          animate(
            el,
            [
              { transform: 'translate(0, 0) rotate(0deg) scale(0.6)', opacity: 1 },
              { transform: `translate(${p.dx}px, ${p.dy}px) rotate(${p.rot}deg) scale(${p.scale})`, opacity: 1, offset: 0.55 },
              { transform: `translate(${p.dx * 1.15}px, ${p.dy * 1.15 + 10}px) rotate(${p.rot + 40}deg) scale(${p.scale * 0.8})`, opacity: 0 },
            ],
            { duration: FEEL_MS.petals, delay: p.delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
          )
        })
      } else {
        animate(
          flower,
          [
            { transform: 'none' },
            { transform: 'rotate(26deg) translateY(4px) scale(0.94)', offset: 0.3 },
            { transform: 'rotate(18deg) translateY(3px) scale(0.96)', offset: 0.65 },
            { transform: 'none' },
          ],
          { duration: FEEL_MS.wilt, easing: 'ease-in-out' },
        )
      }
    },
    [reducedRef],
  )

  /**
   * 카드 799: 맞는 쪽 패드를 누르는 즉시 숫자 원(북면)이 누른 쪽 색(초롱꽃 하늘빛·양귀비 살구빛)으로 물든다.
   * 판정(박 창이 닫힐 때) 전이라도 누른 순간 숫자 원이 곧바로 대답한다. 움직임 줄이기면 색 빛만 바뀐다.
   */
  const feelDrumTap = useCallback(
    (tint: TapTint) => {
      const drum = drumRef.current
      const fx = faceFxRef.current
      if (!drum || !fx) return
      fx.dataset.kind = `tap-${tint}`
      animate(fx, [{ opacity: 0.95 }, { opacity: 0.75, offset: 0.5 }, { opacity: 0 }], {
        duration: FEEL_MS.press + 140,
        easing: 'ease-out',
      })
      if (reducedRef.current) return
      animate(
        drum.querySelector('[data-fb-face]'),
        [{ transform: 'scale(1.045)' }, { transform: 'none' }],
        { duration: FEEL_MS.press, easing: 'ease-out' },
      )
    },
    [reducedRef],
  )

  /**
   * 북 반응(판정이 난 박). hit: 북 둘레에 고리가 터지듯 번지고 맞은 쪽 꽃잎이 피며 북면이 잎빛으로 물든다.
   * wrong·miss: 북면이 마른 빛으로 물들고 살짝 기운다. rest: 북면만 옅게. 움직임 줄이기: 북면 빛만.
   */
  const feelDrum = useCallback(
    (kind: DrumFeel, sides: Side[]) => {
      const drum = drumRef.current
      const fx = faceFxRef.current
      if (!drum || !fx) return
      const calm = reducedRef.current
      fx.dataset.kind = kind
      animate(fx, [{ opacity: 0 }, { opacity: kind === 'rest' ? 0.55 : 1, offset: 0.18 }, { opacity: 0 }], {
        duration: kind === 'hit' ? FEEL_MS.bloom : FEEL_MS.wilt,
        easing: 'ease-out',
      })
      if (calm) return
      if (kind === 'wrong' || kind === 'miss') {
        animate(
          drum.querySelector('[data-fb-face]'),
          [{ transform: 'none' }, { transform: 'rotate(-5deg) translateY(3px)', offset: 0.3 }, { transform: 'rotate(2deg)', offset: 0.65 }, { transform: 'none' }],
          { duration: FEEL_MS.wilt, easing: 'ease-in-out' },
        )
        return
      }
      if (kind !== 'hit' || sides.length === 0) return
      const burst = burstRef.current
      if (burst) {
        burst.dataset.side = sides.length === 2 ? 'LR' : sides[0]
        animate(
          burst,
          [
            { transform: 'scale(0.98)', opacity: 0.92 },
            { transform: 'scale(1.24)', opacity: 0.6, offset: 0.45 },
            { transform: 'scale(1.38)', opacity: 0 },
          ],
          { duration: FEEL_MS.bloom, easing: 'cubic-bezier(.16,.84,.3,1)' },
        )
      }
      const seq = ++feelSeqRef.current
      const ps = petals(seq * 2 + 1, DRUM_PETALS, 24, false)
      const r0 = DRUM_SIZE / 2 - 6
      drum.querySelectorAll<HTMLElement>('[data-fb-bloom]').forEach((el) => {
        const i = Number(el.dataset.i)
        const side = el.dataset.side as Side
        // 두 쪽 다 맞은 박이면 번갈아, 한쪽이면 그쪽 꽃잎만
        const mine = sides.length === 2 ? (i % 2 === 0 ? 'L' : 'R') === side : sides[0] === side
        const p = ps[i]
        if (!mine || !p) return
        const m = Math.hypot(p.dx, p.dy) || 1
        const ux = p.dx / m
        const uy = p.dy / m
        animate(
          el,
          [
            { transform: `translate(${ux * r0}px, ${uy * r0}px) rotate(${p.rot}deg) scale(0.4)`, opacity: 0 },
            { transform: `translate(${ux * (r0 + m * 0.6)}px, ${uy * (r0 + m * 0.6)}px) rotate(${p.rot}deg) scale(${p.scale})`, opacity: 1, offset: 0.35 },
            { transform: `translate(${ux * (r0 + m)}px, ${uy * (r0 + m)}px) rotate(${p.rot + 30}deg) scale(${p.scale * 0.85})`, opacity: 0 },
          ],
          { duration: FEEL_MS.bloom, delay: p.delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
        )
      })
    },
    [reducedRef],
  )

  const dispatch = useCallback(
    (action: FizzAction) => {
      const prev = stateRef.current
      if (!prev) return
      const next = reduce(prev, action)
      stateRef.current = next
      const ev = next.events

      // 카드 799 2차: 사건 → 소리 하나·패드·북·진동(fizzbeatFeel.beatFeel, 화면 전용). 우선순위는 예전과 같다:
      // over > judged > phaseChanged > tap > click. 'rest'는 조용.
      const feel = beatFeel(prev, next, action)
      if (feel.sound) play(feel.sound.name, feel.sound.pitch === undefined ? undefined : { pitch: feel.sound.pitch })
      if (feel.buzz && !mutedRef.current) buzz(BUZZ[feel.buzz])
      for (const side of ['L', 'R'] as const) {
        const k = feel.pads[side]
        if (k) feelPad(side, k)
      }
      if (feel.tapTint) feelDrumTap(feel.tapTint)
      if (feel.drum) feelDrum(feel.drum, feel.bloomSides)
      if (feel.streakLost > 0 && !reducedRef.current) setLostStreak({ n: feel.streakLost, id: ++flashIdRef.current })

      if (ev.click) clickSeqRef.current += 1
      if (ev.judged === 'wrong' || ev.judged === 'miss') flashError()

      if (next.status === 'over' && !overPersistedRef.current) {
        overPersistedRef.current = true
        persist(next)
      }

      const sig = viewSig(next, clickSeqRef.current)
      if (sig !== sigRef.current) {
        sigRef.current = sig
        setState(next)
      }
    },
    [play, feelPad, feelDrumTap, feelDrum, flashError, persist, reducedRef],
  )

  /** Advance the fixed-timestep clock up to `ts` (rAF time or an input event's timeStamp). */
  const catchUp = useCallback(
    (ts: number) => {
      const last = lastTsRef.current
      if (last === 0 || ts < last) {
        lastTsRef.current = Math.max(last, ts)
        return
      }
      const dt = Math.min(ts - last, MAX_FRAME_MS)
      lastTsRef.current = ts
      const s = stateRef.current
      if (!s || s.status !== 'running' || pausedRef.current) {
        accRef.current = 0
        return
      }
      accRef.current += dt
      let n = 0
      while (accRef.current >= TICK_MS && n < MAX_TICKS_PER_STEP) {
        dispatch({ type: 'tick' })
        accRef.current -= TICK_MS
        n++
        if (stateRef.current?.status !== 'running') {
          accRef.current = 0
          break
        }
      }
      if (accRef.current > TICK_MS * MAX_TICKS_PER_STEP) accRef.current = 0
    },
    [dispatch],
  )

  // rAF driver + per-frame ring transform·북 테 판정 창 표시 (direct DOM, no setState).
  useEffect(() => {
    function frame(ts: number) {
      catchUp(ts)
      const s = stateRef.current
      if (s) {
        const v = viewOf(s)
        const running = s.status === 'running' && !pausedRef.current
        const a = approach(s.tick, v.T, v.P, v.W)
        const ring = ringRef.current
        if (ring) {
          ring.style.transform = `scale(${a.scale})`
          ring.style.opacity = running && !reducedRef.current && !v.inCountIn ? String(0.3 + 0.65 * a.progress) : '0'
        }
        // 카드 799 2차: 판정 창 안이면 북 테가 해바라기색(색만 바뀐다 — 움직임 줄이기에서도 '지금 박' 표시로 남는다)
        const drum = drumRef.current
        if (drum) {
          const open = running && !v.inCountIn && a.open ? '1' : '0'
          if (drum.dataset.open !== open) drum.dataset.open = open
        }
      }
      rafRef.current = requestAnimationFrame(frame)
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [catchUp, reducedRef])

  const resetGame = useCallback(() => {
    overPersistedRef.current = false
    accRef.current = 0
    pausedRef.current = false
    setPaused(false)
    setShareStatus('idle')
    setErrorFlash(0)
    setLostStreak(null)
    setRun((r) => r + 1)
    commit(createGame(challengeRef.current?.seed ?? freshSeed()))
  }, [commit])

  // Init (client only, SSR-safe).
  useEffect(() => {
    const stored = loadBest(storageKey)
    bestRef.current = stored
    setBest(stored)
    const incoming = parseChallenge(window.location.search)
    challengeRef.current = incoming
    setChallenge(incoming)
    setName(loadPlayerName())
    resetGame()
    return () => {
      if (errTimerRef.current !== null) window.clearTimeout(errTimerRef.current)
    }
    // Mount once. resetGame is a stable useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const startRun = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'ready') return
    warm()
    accRef.current = 0
    dispatch({ type: 'start' })
  }, [dispatch, warm])

  /**
   * The clock restarts where pause() froze it. The engine's resume forfeits the number whose judging
   * window was already open (judged as left), never one whose window had not opened, then counts in
   * again — a pause (P or a hidden tab) buys no thinking time inside a window and costs no free life.
   */
  const resume = useCallback(() => {
    if (!pausedRef.current) return
    warm()
    accRef.current = 0
    lastTsRef.current = 0
    pausedRef.current = false
    setPaused(false)
    dispatch({ type: 'resume' })
  }, [dispatch, warm])

  const press = useCallback(
    (side: Side, ts: number) => {
      const s = stateRef.current
      if (!s || s.status !== 'running' || pausedRef.current) return
      warm()
      // Bring the engine clock up to the input's real time before judging it. Only when the
      // event clock looks like the rAF clock: an epoch-based timeStamp (old engines, synthetic
      // events) would otherwise jump lastTs into the far future and freeze the metronome.
      if (Number.isFinite(ts) && Math.abs(ts - lastTsRef.current) <= 1000) catchUp(ts)
      dispatch({ type: 'press', side })
    },
    [catchUp, dispatch, warm],
  )

  const pause = useCallback(() => {
    if (stateRef.current?.status !== 'running') return
    pausedRef.current = true
    accRef.current = 0
    setPaused(true)
  }, [])

  // Auto-pause when the tab is hidden; the engine itself knows nothing about pausing.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') pause()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [pause])

  // Keyboard: layout-independent e.code.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      const s = stateRef.current
      if (!s) return
      let side: Side | null = null
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyF':
        case 'KeyD':
          side = 'L'
          break
        case 'ArrowRight':
        case 'KeyJ':
        case 'KeyK':
          side = 'R'
          break
        case 'Space':
          // Starts a fresh run or resumes a paused one. Never restarts from game over — the
          // overlay buttons (Rematch / Challenge a friend) must keep Space/Enter for themselves.
          if (isOverlayControlTarget(e.target)) return
          if (s.status !== 'ready' && s.status !== 'running') return
          // Ready or running: Space belongs to the game. Swallow it (no page scroll mid-run) and
          // drop focus from any stray control so its keyup cannot click it (New Game would reset).
          e.preventDefault()
          if (isControlTarget(e.target)) (e.target as HTMLElement).blur()
          if (e.repeat) return
          if (s.status === 'ready') startRun()
          else if (pausedRef.current) resume()
          return
        case 'KeyP':
        case 'Escape':
          if (s.status !== 'running' || e.repeat) return
          e.preventDefault()
          if (pausedRef.current) resume()
          else pause()
          return
        default:
          return
      }
      e.preventDefault()
      if (e.repeat) return
      press(side, e.timeStamp)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, startRun, pause, resume])

  const leaveChallenge = useCallback(() => {
    challengeRef.current = null
    setChallenge(null)
    clearChallengeParams()
    resetGame()
  }, [resetGame])

  const shareChallenge = useCallback(
    async (seed: number, score: number, survived: number) => {
      const trimmed = name.trim()
      if (trimmed) savePlayerName(trimmed)
      const url = challengeUrl(window.location.origin, slug, { seed, score, name: trimmed })
      const text = `I scored ${score} in FizzBeat (${survived} beats). Same rules, same run — can you beat me? 🥁`
      try {
        if (navigator.share) {
          await navigator.share({ title: 'FizzBeat challenge', text, url })
        } else {
          await navigator.clipboard.writeText(`${text} ${url}`)
          setShareStatus('copied')
        }
        sendHit(slug, 'challenge-sent')
      } catch {
        // 취소/불가 무시
      }
    },
    [name, slug],
  )

  const onPadDown = useCallback(
    (side: Side) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      press(side, e.timeStamp)
    },
    [press],
  )

  // 카드 799: 끝난 순간(마지막 판정·이름표)을 먼저 보이고 결과 창은 그 뒤. 움직임 줄이기에서는 결과 창 지연도 0.
  const reveal = useEndReveal(state?.status === 'over' ? `over:${run}` : null, fizzResultDelay(reduced))

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-125 select-none">
        <div className="rounded-2xl p-6" style={BOARD_STYLE} data-testid="fizzbeat-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const v = viewOf(state)
  const rule = state.phases[v.k]
  const over = state.status === 'over'
  const ready = state.status === 'ready'
  const running = state.status === 'running'
  const bpm = Math.round(6000 / rule.period)
  const stepSign = rule.dir === 1 ? '+' : '−'
  const specialStep = rule.step !== 1 || rule.dir === -1
  const value = beatValue(state.phases, v.beat)
  const nextValue = v.showNext ? beatValue(state.phases, v.beat + 1) : null
  const clickSeq = clickSeqRef.current
  const lj = state.lastJudgment
  const banner = endBanner(state.status, state.lives)
  const shown = reveal.shown
  // 새 규칙 카운트인(단계 첫 박 앞) — 쉬었다 이어 가는 카운트인은 아님
  const newRule = running && v.inCountIn && v.k > 0 && v.beat % PHASE_BEATS === 0

  const outcome = challenge && over ? compareChallenge(state.score, challenge.score) : null
  // Surviving all MAX_PHASES phases also ends the run (lives > 0) — that is not a loss.
  const finishedAll = over && state.lives > 0
  const overlayTitle = !outcome
    ? finishedAll
      ? 'Counted to the end!'
      : 'Lost the count'
    : outcome.kind === 'win'
      ? `You beat ${challenge!.name}!`
      : outcome.kind === 'tie'
        ? `Dead even with ${challenge!.name}`
        : `${challenge!.name} kept the count`

  const pads = [
    ['L', 'pad-left', 'rule-left', `LEFT — multiples of ${rule.a}`, 'LEFT', rule.a, 'F'],
    ['R', 'pad-right', 'rule-right', `RIGHT — multiples of ${rule.b}`, 'RIGHT', rule.b, 'J'],
  ] as const

  return (
    <GameShell
      // 카드 799 2차: 머리 칸은 점수·최고만(공용 compactHeader — 한 줄·고정 높이). 1366에서 결과 때 Best가 커지고 'Play again'이
      // 되면 목숨 칸이 둘째 줄로 접혀 판이 32px 내려앉았다 — 목숨·박 수는 판 안 HUD로 옮겼다.
      stats={[
        { label: 'Score', value: state.score, testId: 'score', float: true },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      compactHeader
      onNewGame={resetGame}
      newGameLabel={over ? 'Play again' : 'New Game'}
      muted={muted}
      onToggleMute={toggleMuted}
      maxWidthClassName="max-w-125"
    >
      {challenge && (
        <div
          data-testid="challenge-banner"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-garden-ink bg-garden-paper px-4 py-2 text-sm"
        >
          <span>
            ⚔️ <span className="font-bold">{challenge.name}</span> scored{' '}
            <span className="font-bold text-accent">{challenge.score}</span> on this exact run. Beat it!
            <span className="block text-[13px] text-fg-muted">Challenge runs don&apos;t count toward your best.</span>
          </span>
          {/* 진행 중엔 숨긴다 — 보드 바로 위라 모바일 오탭 한 번에 판이 날아간다. */}
          {(ready || over) && (
            <button
              type="button"
              onClick={leaveChallenge}
              className="text-[13px] text-fg-muted underline hover:text-fg"
              data-testid="challenge-leave"
            >
              Play solo
            </button>
          )}
        </div>
      )}

      <div
        className="relative rounded-2xl p-3 sm:p-4"
        style={BOARD_STYLE}
        data-testid="fizzbeat-board"
        data-status={state.status}
      >
        {/* error border (reduced-motion keeps this, drops the shake) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[2.5px] rounded-2xl border-[3px] border-garden-coral-text"
          style={{ opacity: errorFlash ? 1 : 0, transition: reduced ? undefined : 'opacity 150ms' }}
        />
        <div
          style={
            !reduced && errorFlash
              ? { animation: `${errorFlash % 2 ? 'fb-shake-a' : 'fb-shake-b'} 200ms ease-in-out` }
              : undefined
          }
        >
          {/* 1. HUD — 카드 799 2차: 한 줄·고정 높이(h-8). 목숨 하트·세는 방향·단계·빠르기. 나누는 수는 패드 위 큰 글자 */}
          <div className="mb-2 flex h-8 items-center gap-1.5">
            <span
              data-testid="lives"
              role="img"
              aria-label={`Lives: ${state.lives}`}
              className="flex h-8 shrink-0 items-center gap-0.5 rounded-full border-2 border-garden-ink bg-garden-paper px-1.5"
            >
              {Array.from({ length: STARTING_LIVES }, (_, i) => (
                <LifeHeart key={i} full={i < state.lives} />
              ))}
            </span>
            <span
              key={`step-${v.k}`}
              data-testid="rule-step"
              aria-label={`count ${stepSign}${rule.step}`}
              className={`ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-full border-2 border-garden-ink px-2 text-[13px] font-bold text-garden-ink ${specialStep ? 'bg-garden-sunflower' : 'bg-garden-paper'}`}
              style={!reduced && v.k > 0 ? { animation: 'fb-chip-in 250ms ease-out' } : undefined}
            >
              <StepArrow dir={rule.dir} />
              <span className="hidden sm:inline">count</span>
              <span className="tabular-nums">
                {stepSign}
                {rule.step}
              </span>
            </span>
            <span
              data-testid="phase"
              className="inline-flex h-7 shrink-0 items-center rounded-full border-2 border-garden-ink bg-garden-paper px-2 text-[13px] font-bold text-garden-ink"
            >
              Phase {v.k + 1}
            </span>
            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-garden-ink-soft">{bpm} BPM</span>
          </div>
          <p className="sr-only" aria-live="polite">
            {`New rule: LEFT on multiples of ${rule.a}, RIGHT on multiples of ${rule.b}, counting ${rule.dir === 1 ? 'up' : 'down'} by ${rule.step}.`}
          </p>

          {/* 2. 숫자 무대 — 언덕 위 정원 북. 다가오는 고리가 박(T)에 북 테에 닿고, 판정 창 동안 테가 해바라기색 */}
          <div className="relative mx-auto flex h-48 items-center justify-center">
            <StageHill />
            <HillTufts />
            <div className="pointer-events-none absolute left-0 top-0 z-[3]">
              <StreakBadge streak={state.streak} reduced={reduced} />
              {lostStreak && (
                <span
                  key={lostStreak.id}
                  aria-hidden="true"
                  onAnimationEnd={() => setLostStreak((cur) => (cur && cur.id === lostStreak.id ? null : cur))}
                  className="absolute left-0 top-0 inline-flex whitespace-nowrap rounded-full border-2 border-dashed border-garden-ink-soft bg-garden-paper px-2 py-0.5 text-[13px] font-bold text-garden-ink-soft"
                  style={{ animation: `fb-badge-drop ${FEEL_MS.streakDrop}ms ease-in both` }}
                >
                  Streak {lostStreak.n}
                </span>
              )}
            </div>
            {/* 카드 799: 단계(Phase 2+)가 바뀌는 순간 1초 동안 판 가운데 'New rule' 카드가 뜬다(판정 시점·박자 창 무변) */}
            {v.newRuleCard && (
              <div
                data-testid="fizzbeat-new-rule"
                className="pointer-events-none absolute inset-x-2 top-1/2 z-[5] flex -translate-y-1/2 justify-center"
              >
                <div
                  className="rounded-2xl border-[2.5px] border-garden-ink bg-garden-paper px-4 py-2.5 text-center"
                  style={{
                    boxShadow: '0 4px 0 color-mix(in srgb, var(--garden-ink-deep) 28%, transparent)',
                    animation: reduced ? undefined : 'fb-newrule-in 220ms cubic-bezier(.2, 1.3, .4, 1) both',
                  }}
                >
                  <p className="text-[13px] font-extrabold uppercase tracking-wider text-garden-coral-text">
                    New rule · Phase {v.k + 1}
                  </p>
                  <div className="mt-1 flex items-center justify-center gap-2 text-[15px] font-extrabold tabular-nums text-garden-ink-deep">
                    <span className="rounded-lg border-2 border-garden-ink px-2 py-0.5" style={{ background: PAD_FACE.L[0] }}>
                      LEFT ÷{rule.a}
                    </span>
                    <span className="rounded-lg border-2 border-garden-ink px-2 py-0.5" style={{ background: PAD_FACE.R[0] }}>
                      RIGHT ÷{rule.b}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] font-bold tabular-nums text-garden-ink-soft">
                    Count {stepSign}
                    {rule.step} · {bpm} BPM
                  </p>
                </div>
              </div>
            )}
            {/* 카드 799 끝 장면: 숫자 무대에 끝 이름표 — 마지막 판정 글(아래 줄)과 함께 보인 뒤 결과 창이 뜨면 숨긴다 */}
            {banner && !shown && (
              <div className="pointer-events-none absolute inset-x-0 bottom-1 z-[6] flex justify-center" aria-hidden="true">
                <span
                  data-testid="fizzbeat-end-banner"
                  data-tone={banner.tone}
                  className="rounded-full border-[2.5px] bg-garden-paper px-4 py-1 text-lg font-extrabold tracking-wide"
                  style={{
                    color: banner.tone === 'win' ? 'var(--garden-leaf-text)' : 'var(--garden-coral-text)',
                    borderColor: 'currentColor',
                    boxShadow: '0 3px 0 color-mix(in srgb, var(--garden-ink-deep) 30%, transparent)',
                    animation: reduced ? undefined : 'fb-end .35s cubic-bezier(.2,1.4,.4,1) both',
                  }}
                >
                  {banner.label}
                </span>
              </div>
            )}
            <div
              ref={drumRef}
              className="fb-drum relative -mt-3 flex items-center justify-center"
              style={{ width: DRUM_SIZE, height: DRUM_SIZE }}
              data-open="0"
            >
              <DrumRim />
              {/* 판정 맞힘 순간 북 둘레에서 터지듯 번지는 고리(Web Animations, 움직임 줄이기면 꺼짐) */}
              <div
                ref={burstRef}
                data-fb-burst=""
                data-side="LR"
                aria-hidden="true"
                className="fb-burst pointer-events-none absolute -inset-1 z-[2] rounded-full border-[3.5px] opacity-0"
              />
              {/* 다가오는 고리 — 북과 같은 중심, 박(T)에 바깥 테와 겹친다 */}
              <div
                ref={ringRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[2] rounded-full border-4 border-garden-leaf-text"
                style={{ opacity: 0, transform: 'scale(1.6)' }}
              />
              {/* 북 꽃잎(맞힘) — 미리 그려 두고 Web Animations로만 띄운다 */}
              {Array.from({ length: DRUM_PETALS }, (_, i) =>
                (['L', 'R'] as const).map((side) => (
                  <span
                    key={`${side}${i}`}
                    data-fb-bloom=""
                    data-i={i}
                    data-side={side}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 z-[2] -ml-1.5 -mt-1.5 h-3 w-3 opacity-0"
                  >
                    <PetalShape side={side} />
                  </span>
                )),
              )}
              <div
                data-fb-face=""
                className="relative z-[1] flex items-center justify-center overflow-hidden rounded-full border-[3px] border-garden-ink bg-garden-paper"
                style={{ width: DRUM_FACE, height: DRUM_FACE, boxShadow: 'inset 0 -6px 0 color-mix(in srgb, var(--garden-cream-shade) 70%, transparent)' }}
              >
                <span ref={faceFxRef} aria-hidden="true" data-kind="" className="fb-face-fx pointer-events-none absolute inset-0 rounded-full opacity-0" />
                {ready ? (
                  <GameButton onClick={startRun} data-testid="fizzbeat-start" className="relative px-5 py-2 text-base">
                    Start
                  </GameButton>
                ) : v.inCountIn ? (
                  <div className="relative flex flex-col items-center gap-1.5" data-testid="count-in">
                    <div className="flex gap-1.5" aria-hidden="true">
                      {Array.from({ length: COUNT_IN }, (_, i) => (
                        <span key={i} style={!reduced && i === v.litDots - 1 ? { animation: 'fb-pop 160ms ease-out' } : undefined}>
                          <CountSeed lit={i < v.litDots} />
                        </span>
                      ))}
                    </div>
                    <span
                      className={`text-[13px] font-bold uppercase tracking-widest ${newRule ? 'text-garden-coral-text' : 'text-garden-ink-soft'}`}
                    >
                      {newRule ? 'New rule' : 'Get ready'}
                    </span>
                  </div>
                ) : (
                  <span
                    key={`n-${v.beat}-${clickSeq}`}
                    data-testid="beat-number"
                    className={`relative font-extrabold leading-none tabular-nums text-garden-ink-deep ${numberSize(value)}`}
                    style={!reduced && running ? { animation: 'fb-pop 120ms ease-out' } : undefined}
                  >
                    {value}
                  </span>
                )}
              </div>
            </div>
            {nextValue !== null && (
              <span
                data-testid="next-number"
                className="absolute right-0 top-1/2 z-[1] -mt-5 rounded-xl border-2 border-dashed border-garden-ink-soft bg-garden-cream-2 px-2 py-0.5 text-xl font-bold tabular-nums text-garden-ink-soft"
                style={!reduced ? { animation: 'fb-fade 150ms ease-out' } : undefined}
              >
                {nextValue}
              </span>
            )}
          </div>

          {/* 3. judgment feedback (answer only revealed after the window closes; ready state shows keyboard start hint on sm+ with 0 drum overlap) */}
          <div className="mb-2.5 flex h-7 items-center justify-center" data-testid="judgment">
            {!lj && ready && (
              <span
                data-testid="fizzbeat-ready-hint"
                className="hidden items-center rounded-full border-2 border-garden-ink bg-garden-paper px-3 py-0.5 text-[13px] font-semibold text-garden-ink-soft sm:inline-flex"
              >
                Space to start
              </span>
            )}
            {lj && (
              <span
                key={`${lj.beat}-${lj.kind}`}
                style={{
                  color: lj.kind === 'hit' ? 'var(--garden-leaf-text)' : lj.kind === 'rest' ? 'var(--garden-ink-soft)' : 'var(--garden-coral-text)',
                  animation: reduced ? undefined : 'fb-judge 300ms ease-out both',
                }}
                className="inline-flex items-center gap-1 rounded-full border-2 border-current bg-garden-paper px-2.5 py-px text-[14px] font-bold tabular-nums"
              >
                {lj.kind === 'hit' && (
                  <>
                    <span className="sr-only">✓ </span>
                    <JudgeMark ok />
                    {lj.value}
                  </>
                )}
                {lj.kind === 'rest' && `· rest`}
                {(lj.kind === 'wrong' || lj.kind === 'miss') && (
                  <>
                    <span className="sr-only">✗ </span>
                    <JudgeMark ok={false} />
                    {`${lj.value} wanted ${wantText(lj.expected)}`}
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        {/* 4. pads — 카드 799: 오답 흔들림(fb-shake) 밖으로 분리해 리듬 도중 어떤 순간에도 패드(x, y)가 1px도 흔들리지 않는다 */}
        <div className="grid h-28 grid-cols-2 gap-3">
          {pads.map(([side, testId, ruleId, label, title, divisor, keyHint]) => (
            <button
              key={side}
              ref={setPadRef[side]}
              type="button"
              data-testid={testId}
              aria-label={label}
              onPointerDown={onPadDown(side)}
              disabled={!running}
              className="fb-pad relative h-full w-full select-none rounded-2xl bg-garden-ink-deep focus-visible:outline-none disabled:cursor-not-allowed"
              style={{ touchAction: 'none' }}
            >
              <span
                data-fb-cap=""
                className="absolute inset-x-0 top-0 bottom-[5px] flex items-center justify-center gap-1.5 rounded-2xl border-[2.5px] border-garden-ink px-1.5"
                style={{ background: `linear-gradient(180deg, ${PAD_FACE[side][0]}, ${PAD_FACE[side][1]})` }}
              >
                <span data-fb-glow="" aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[14px] bg-white/55 opacity-0" />
                <span
                  data-fb-dry=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[14px] opacity-0"
                  style={{ background: 'color-mix(in srgb, var(--garden-coral-text) 22%, transparent)' }}
                />
                <span data-fb-flower="" className="relative inline-block shrink-0" style={{ transformOrigin: '50% 90%' }}>
                  <PadFlower side={side} />
                  {Array.from({ length: PAD_PETALS }, (_, i) => (
                    <span
                      key={i}
                      data-fb-petal=""
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 -ml-1.5 -mt-1.5 h-3 w-3 opacity-0"
                    >
                      <PetalShape side={side} />
                    </span>
                  ))}
                </span>
                <span className="relative flex flex-col items-start leading-none text-garden-ink-deep">
                  <span className="text-[13px] font-extrabold tracking-[0.14em]">{title}</span>
                  <span
                    key={`div-${v.k}`}
                    data-testid={ruleId}
                    className={`mt-0.5 rounded-md px-0.5 text-[30px] font-extrabold tabular-nums ${newRule ? 'bg-garden-sunflower' : ''}`}
                    style={!reduced && v.k > 0 ? { animation: 'fb-div-new 420ms ease-out' } : undefined}
                  >
                    ÷{divisor}
                  </span>
                </span>
                <kbd className="relative ml-0.5 hidden h-6 min-w-6 items-center justify-center rounded-md border-2 border-garden-ink bg-garden-paper px-1 font-sans text-[13px] font-bold text-garden-ink sm:inline-flex">
                  {keyHint}
                </kbd>
              </span>
            </button>
          ))}
        </div>

        {/* paused card */}
        {paused && running && (
          <div
            data-testid="paused"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-garden-paper px-4 text-center"
          >
            {/* Opaque on purpose: pausing must not become a free look at the upcoming numbers. */}
            <p className="text-xl font-extrabold">Paused</p>
            <GameButton onClick={resume} data-testid="fizzbeat-resume">
              Resume
            </GameButton>
            <span className="text-[13px] text-fg-muted">Space / P to resume · a number already in its beat window is judged as you left it</span>
          </div>
        )}

        {/* 카드 799: 결과 창은 끝 장면 뒤에만(움직임 줄이기면 즉시), 뜬 직후 누름을 삼킨다.
            keepSeat·noBoard·peek(HUD 아래 50px)로 판 높이를 고정하고, 도전 링크·리더보드는 판 아래 줄로 분리한다. */}
        <div data-fizzbeat-result="" {...armGuard(reveal.armed)}>
          <GameOverlay
            show={over && shown}
            variant={outcome?.kind === 'win' || (!outcome && finishedAll) ? 'win' : 'lose'}
            title={overlayTitle}
            testId="game-over"
            tone="cozy"
            compact
            noBoard
            keepSeat
            peek={RESULT_PEEK}
          >
            {outcome && (
              <p data-testid="challenge-result" className="text-base font-bold">
                {outcome.kind === 'win' && <>🏆 +{outcome.diff} over {challenge!.name}&apos;s {challenge!.score}</>}
                {outcome.kind === 'tie' && <>Both scored {challenge!.score} — break the tie</>}
                {outcome.kind === 'lose' && (
                  <>
                    {outcome.diff} short of {challenge!.score} ({outcome.pct}%) — one more?
                  </>
                )}
              </p>
            )}
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm tabular-nums">
              <p>
                Score <span className="font-bold text-accent">{state.score}</span>
              </p>
              <p>
                Beats survived <span className="font-bold text-accent">{state.survived}</span>
              </p>
              <p>
                Phase reached <span className="font-bold text-accent">{v.k + 1}</span>
              </p>
              <p>
                Best streak <span className="font-bold text-accent">{state.bestStreak}</span>
              </p>
            </div>
            <GameButton onClick={resetGame}>{challenge ? 'Rematch' : 'Try again'}</GameButton>
          </GameOverlay>
        </div>

        <style>{FB_STYLE}</style>
      </div>
      {over && shown && (state.score > 0 || !challenge) && (
        <ResultStrip armed={reveal.armed}>
          {state.score > 0 && (
            <ChallengeShareRow
              name={name}
              onName={setName}
              onShare={() => void shareChallenge(state.seed, state.score, state.survived)}
              label={
                shareStatus === 'copied'
                  ? 'Link copied!'
                  : outcome?.kind === 'win'
                    ? `Send it back to ${challenge!.name}`
                    : 'Challenge a friend'
              }
            />
          )}
          {!challenge && <LeaderboardStrip show={shown} tone="garden" />}
        </ResultStrip>
      )}
      {/* 카드 799: 9줄 문단 설명을 '처음 한 판' 안내 3단계로 나눈다(판 아래라 판정 위치·패드 크기 그대로) */}
      <ol
        data-testid="fizzbeat-guide"
        aria-label="First run in 3 steps"
        className="mt-3 grid gap-1.5 rounded-2xl border-2 border-garden-ink bg-garden-paper p-3 text-left text-[13px] leading-snug text-garden-ink"
      >
        <li className="flex items-start gap-2">
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-garden-ink bg-garden-sunflower text-[13px] font-extrabold leading-none text-garden-ink">
            1
          </span>
          <span>
            After 4 count-in clicks, judge on the beat: multiple of {rule.a} → LEFT (← / F / D), multiple of {rule.b} → RIGHT (→ / J / K), both → both at once, else stay silent.
          </span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-garden-ink bg-garden-sunflower text-[13px] font-extrabold leading-none text-garden-ink">
            2
          </span>
          <span>
            3 lives — a wrong press or a miss costs one. P / Esc pauses (an open beat window is judged as left, then a fresh count-in plays).
          </span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-garden-ink bg-garden-sunflower text-[13px] font-extrabold leading-none text-garden-ink">
            3
          </span>
          <span>
            Every 30 beats a new rule shifts divisors, steps by 2, 3 or 7, or makes you count down — watch the chips.
          </span>
        </li>
      </ol>
    </GameShell>
  )
}
