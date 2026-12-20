'use client'

import { memo, useCallback, useEffect, useRef, useState } from 'react'
import {
  LANES,
  beatMs,
  bpmForBeat,
  createGame,
  delayForBeat,
  isCleared,
  isInputLocked,
  predictPath,
  reduce,
  stageForBeat,
  type Cell,
  type Cmd,
  type LagAction,
  type LagEvent,
  type LagState,
} from '@/lib/games/lagline/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound, type SoundName } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { loadPlayerName, savePlayerName } from '@/lib/leaderboard'
import { challengeUrl, clearChallengeParams, compareChallenge, parseChallenge, type Challenge } from '@/lib/challenge'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, useEndReveal } from './endReveal'
import { ChallengeShareRow, LeaderboardStrip, ResultStrip } from './ResultStrip'
import {
  CROUCH_FROM,
  FEEL_MS,
  ON_BEAT_PITCH,
  clearedHurdle,
  crashTrail,
  deathMark,
  hopperPose,
  hurdlePitch,
  isOnBeat,
  jumpLandAt,
  jumpMs,
  laglineResultDelay,
  landingRow,
  metronome,
  nextHurdleStreak,
  obstacleName,
  particles,
  pebbles,
  stoneVariant,
  type ExecutedStep,
  type FxKind,
  type HopperPose,
} from './laglineFeel'
import { DANGER_INK, GRASS_STRIPES, Hopper, LANDING_EDGE, LANDING_FILL, LogHurdle, MEASURE_INK, PATH_INK, PEBBLE_INK, SOIL, StoneWall, rowSoil } from './laglineArt'

/** rAF frame delta cap (ms) — a background-tab catch-up must not fire a burst of beats. */
const MAX_FRAME_MS = 100
/** Row height (px) of the field. */
const ROW_H = 32
/** Visible rows: the player row + 8 rows ahead. */
const VISIBLE_ROWS = 9
/** Min pointer travel (px) that counts as a swipe. */
const SWIPE_PX = 24
/** 카드 797 2차: 결과 상자를 판 위쪽 몇 px부터(공용 GameOverlay peek — Recoil·Solitaire와 같은 값). 아래 흙밭의 부딪힌 칸이 비친다. */
const RESULT_PEEK = '8px'
/** 판 위 알갱이 묶음 최대 수(지난 것은 투명하게 끝나 있다) */
const FX_MAX = 6
/** 메뚜기 그림 크기(px) */
const HOPPER_W = 34
const HOPPER_H = 38

const GLYPH: Record<Cmd, string> = { left: '←', right: '→', jump: '⤒', stay: '·' }
const CMD_NAME: Record<Cmd, string> = { left: 'left', right: 'right', jump: 'jump', stay: 'stay' }

const SOUND: Record<LagEvent, SoundName | null> = {
  none: null,
  start: null,
  queued: 'flip',
  locked: 'error',
  step: null, // metronome handled separately (laglineFeel.metronome)
  move: 'move',
  bump: 'error',
  jump: 'eat',
  'delay-up': 'flag',
  'delay-down': 'flag',
  stage: 'match',
  dead: 'lose',
}

const ink = (pct: number) => `color-mix(in srgb, var(--garden-ink-deep) ${pct}%, transparent)`
const CARD_SHADOW = `0 3px 0 ${ink(30)}`
/** 4박 지연 글자색(라벤더 잉크 — 크림 위 7.42:1, 라벤더 위 4.45:1이라 라벤더 위엔 ink를 쓴다) */
const LAG4_INK = '#5a3f94'

/** 주인공 자세별 CSS 애니메이션(움직임 줄이기면 쓰지 않는다). beatLen·hop = 이번 박·점프 길이(ms). */
function poseAnimation(pose: HopperPose, beatLen: number, hop: number): string | undefined {
  switch (pose) {
    case 'step':
      return `lg-step ${FEEL_MS.step}ms ease-out both`
    case 'move-left':
      return `lg-lean-l ${FEEL_MS.lean}ms ease-out both`
    case 'move-right':
      return `lg-lean-r ${FEEL_MS.lean}ms ease-out both`
    case 'bonk-left':
      return `lg-bonk-l ${FEEL_MS.bonk}ms ease-out both`
    case 'bonk-right':
      return `lg-bonk-r ${FEEL_MS.bonk}ms ease-out both`
    case 'crouch':
      return `lg-crouch ${beatLen}ms linear both`
    case 'jump':
      return `lg-hop ${hop}ms linear both`
    case 'dead-wall':
      return `lg-squash ${FEEL_MS.crash}ms cubic-bezier(.2,.9,.3,1.2) both`
    case 'dead-hurdle':
      return `lg-trip ${FEEL_MS.crash}ms ease-out both`
    default:
      return undefined
  }
}

/** 움직임 줄이기: 애니메이션 없이 그 박 동안 그대로인 자세(공중 = 조금 크게, 부딪힘 = 눌림/넘어짐) */
const STILL_POSE: Partial<Record<HopperPose, string>> = {
  jump: 'scale(1.14)',
  'dead-wall': 'scale(1.12, .84)',
  'dead-hurdle': 'rotate(-18deg) translateY(2px)',
}

interface Fx {
  seq: number
  kind: FxKind
  lane: number
  /** dust만: 착지까지 ms */
  landAt: number
}

/** 알갱이 한 묶음(맨 아래 줄 그 칸에서). 한 번 그리면 다시 그리지 않는다(입력마다 다시 계산하지 않게). */
const FxBurst = memo(function FxBurst({ seq, kind, lane, landAt }: { seq: number; kind: FxKind; lane: number; landAt: number }) {
  const ms = kind === 'chips' ? FEEL_MS.chips : kind === 'dust' ? FEEL_MS.dust : FEEL_MS.crash
  return (
    <div
      data-fx={kind}
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{ left: `${lane * 20 + 10}%`, bottom: kind === 'dust' ? 6 : ROW_H / 2, width: 0, height: 0 }}
    >
      {particles(kind, seq, landAt).map((p, i) => (
        <span
          key={i}
          className="absolute block"
          style={
            {
              width: p.size,
              height: p.size,
              left: -p.size / 2,
              top: -p.size / 2,
              background: p.color,
              borderRadius: p.round ? '50%' : 1.5,
              border: kind === 'dust' ? undefined : `1px solid ${ink(55)}`,
              '--dx': `${p.dx.toFixed(1)}px`,
              '--dy': `${p.dy.toFixed(1)}px`,
              animation: `${kind === 'dust' ? 'lg-puff' : 'lg-pt'} ${ms}ms ease-out ${p.delay}ms both`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
})

/** 흙밭 한 줄(박 하나). 줄 내용(엔진 배열)·예고 고리·떨어질 줄이 같으면 다시 그리지 않는다. */
const FieldRow = memo(function FieldRow({
  row,
  absBeat,
  artBeat,
  top,
  lag4,
  landing,
  ghostLane,
  ghostFatal,
  ghostJump,
  deathLane,
  reduced,
}: {
  row: readonly Cell[]
  absBeat: number
  /** 흙 빛·자갈·마디 선·돌 모양을 정하는 박(보통 absBeat). 부딪힌 박엔 맨 아래 줄이 위 줄 내용을 다시 그리므로 그 줄의 박을 받는다. */
  artBeat: number
  top: number
  lag4: boolean
  landing: boolean
  ghostLane: number | null
  ghostFatal: boolean
  ghostJump: boolean
  deathLane: number | null
  reduced: boolean
}) {
  return (
    <div
      data-lagline-row={absBeat}
      data-art-beat={artBeat}
      className="absolute inset-x-0 grid grid-cols-5"
      style={{
        top,
        height: ROW_H,
        background: rowSoil({ alt: artBeat % 2 === 1, lag4 }),
      }}
    >
      {/* 자갈 두 알(줄이 내려오는 게 보이게)·4박 마디 선 */}
      {pebbles(artBeat).map((p, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full"
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: 3.5, height: 3, background: PEBBLE_INK }}
        />
      ))}
      {artBeat % 4 === 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0" style={{ height: 1.5, background: MEASURE_INK }} />}
      {lag4 && (
        // 4박 지연 구간: 라벤더 흙 + 빗금(색 없이도 보이게)
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: 'repeating-linear-gradient(135deg, rgba(90,63,148,.16) 0 3px, transparent 3px 9px)' }} />
      )}
      {landing && (
        <div
          data-testid="lagline-landing"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 inset-y-0.5 rounded-md border-2 border-dashed"
          style={{ background: LANDING_FILL, borderColor: LANDING_EDGE }}
        />
      )}
      {row.map((cell, lane) => {
        const hit = deathLane === lane
        return (
          <div
            key={lane}
            className="relative flex items-center justify-center px-1 py-1"
            style={hit && !reduced ? { animation: 'lg-jolt .32s ease-out both' } : undefined}
          >
            {cell === 'wall' && <StoneWall variant={stoneVariant(artBeat, lane)} />}
            {cell === 'hurdle' && (
              <div className="w-full" style={{ height: '46%' }}>
                <LogHurdle />
              </div>
            )}
          </div>
        )
      })}
      {ghostLane !== null && (
        <div
          data-testid="lagline-ghost"
          className="pointer-events-none absolute top-0 flex items-center justify-center"
          style={{ left: `${ghostLane * 20}%`, width: '20%', height: ROW_H }}
        >
          <div
            className={`flex items-center justify-center rounded-full border-2 text-[13px] font-bold leading-none ${ghostFatal ? '' : 'border-dashed'}`}
            style={{
              width: ROW_H - 8,
              height: ROW_H - 8,
              borderColor: ghostFatal ? DANGER_INK : PATH_INK,
              color: ghostFatal ? DANGER_INK : PATH_INK,
              background: ghostFatal ? 'color-mix(in srgb, var(--garden-coral) 22%, transparent)' : 'color-mix(in srgb, var(--garden-cream) 45%, transparent)',
            }}
          >
            {ghostFatal ? '✕' : ghostJump ? '⤒' : null}
          </div>
        </div>
      )}
    </div>
  )
})

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function loadBest(storageKey: string): number {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return 0
    const n = Number(raw)
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
  } catch {
    return 0
  }
}

function saveBest(storageKey: string, best: number): void {
  try {
    localStorage.setItem(storageKey, String(best))
  } catch {
    // ignore storage failures
  }
}

/** Focus is on a control that handles Enter/Space itself (overlay buttons, links, inputs). */
function isControlTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && t.closest('button, a[href], input, textarea, select, [role="button"]') !== null
}

interface Banner {
  seq: number
  text: string
  color: string
}

export function GameLagline({ storageKey }: { storageKey: string }) {
  // SSR safety: the run (and its random seed) is created on the client only.
  const [state, setState] = useState<LagState | null>(null)
  const [paused, setPaused] = useState(false)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [shakeKey, setShakeKey] = useState(0)
  const [banner, setBanner] = useState<Banner | null>(null)
  // 1:1 도전(?vs=...) — 있으면 모든 판(재시작 포함)을 도전자와 같은 시드로 시작한다.
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const challengeRef = useRef<Challenge | null>(null)
  const [name, setName] = useState('')
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  // 판 번호 — 같은 시드로 다시 해도(도전 Rematch) 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)
  // 카드 797 2차: 판 위 알갱이(허들 넘기 나무 조각·착지 흙먼지·부딪힘 돌 부스러기)와 마지막 큐 입력(박에 맞았는지)
  const [fx, setFx] = useState<Fx[]>([])
  const [cue, setCue] = useState<{ seq: number; beat: number; onBeat: boolean } | null>(null)
  // 카드 797: 부딪힌 순간 나를 그 칸으로 데려간 최근 큐 실행 경로(화면 전용 — 엔진 diff 0)
  const [crashSteps, setCrashSteps] = useState<ExecutedStep[]>([])

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  // 카드 797: 첫 입력 프레임이 AudioContext 생성으로 67~75ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 입력 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<LagState | null>(null)
  const pausedRef = useRef(false)
  const bestRef = useRef(0)
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)
  const accRef = useRef(0)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const pointerRef = useRef<{ x: number; y: number; inField: boolean } | null>(null)
  const bannerSeq = useRef(0)
  const fxSeq = useRef(0)
  const trailRef = useRef<ExecutedStep[]>([])
  // 연달아 넘은 허들(음 높이) — 판이 바뀌면 처음부터
  const hurdleRef = useRef<{ streak: number; beat: number | null }>({ streak: 0, beat: null })
  // 신기록 'win'은 'lose' 뒤에(겹치지 않게). 재시작·언마운트면 취소
  const chimeRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (chimeRef.current) clearTimeout(chimeRef.current)
    },
    [],
  )

  const addFx = useCallback((kind: FxKind, lane: number, landAt = 0) => {
    const seq = ++fxSeq.current
    setFx((cur) => [...cur, { seq, kind, lane, landAt }].slice(-FX_MAX))
  }, [])

  const commit = useCallback((next: LagState) => {
    stateRef.current = next
    setState(next)
  }, [])

  // accRef (the elapsed part of the current beat) is deliberately kept across
  // pause/resume: resetting it would hand out a fresh full beat on every P,P.
  const setPausedBoth = useCallback((p: boolean) => {
    pausedRef.current = p
    setPaused(p)
  }, [])

  const showBanner = useCallback((text: string, color: string) => {
    const seq = ++bannerSeq.current
    setBanner({ seq, text, color })
  }, [])

  // Auto-dismiss the banner (animation is cosmetic; the timer owns its lifetime).
  useEffect(() => {
    if (!banner) return
    const id = window.setTimeout(() => setBanner((b) => (b && b.seq === banner.seq ? null : b)), 1100)
    return () => window.clearTimeout(id)
  }, [banner])

  // Init run + best + incoming challenge (client only).
  useEffect(() => {
    const b = loadBest(storageKey)
    bestRef.current = b
    setBest(b)
    const incoming = parseChallenge(window.location.search)
    challengeRef.current = incoming
    setChallenge(incoming)
    setName(loadPlayerName())
    commit(createGame(incoming?.seed ?? freshSeed()))
  }, [storageKey, commit])

  const startNew = useCallback(() => {
    accRef.current = 0
    lastTsRef.current = 0
    pausedRef.current = false
    setPaused(false)
    setNewBest(false)
    setBanner(null)
    setAnnounce('')
    setShareStatus('idle')
    setRun((r) => r + 1)
    setFx([])
    setCue(null)
    setCrashSteps([])
    trailRef.current = []
    hurdleRef.current = { streak: 0, beat: null }
    if (chimeRef.current) clearTimeout(chimeRef.current)
    chimeRef.current = null
    commit(createGame(challengeRef.current?.seed ?? freshSeed()))
  }, [commit])

  const leaveChallenge = useCallback(() => {
    challengeRef.current = null
    setChallenge(null)
    clearChallengeParams()
    startNew()
  }, [startNew])

  // 결과 화면의 "친구에게 도전장": 방금 판의 시드+점수를 링크로. 받은 사람은 같은 판을 한다.
  const shareChallenge = useCallback(
    async (seed: number, score: number) => {
      const slug = storageKey.replace(/^best:/, '')
      const trimmed = name.trim()
      if (trimmed) savePlayerName(trimmed)
      const url = challengeUrl(window.location.origin, slug, { seed, score, name: trimmed })
      const text = `I survived ${score} beats in Lagline. Same lanes, same lag — can you beat me? ⏱️`
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Lagline challenge', text, url })
        } else {
          await navigator.clipboard.writeText(`${text} ${url}`)
          setShareStatus('copied')
        }
        // 공유 시트 취소·클립보드 실패는 위에서 throw → 'sent'로 세지 않는다.
        sendHit(slug, 'challenge-sent')
      } catch {
        // 취소/불가 무시
      }
    },
    [name, storageKey],
  )

  /** onBeat = 박 경계 가까이 들어온 입력(화면·소리만 — 엔진에는 같은 입력으로 간다) */
  const dispatch = useCallback(
    (action: LagAction, onBeat = false) => {
      const prev = stateRef.current
      if (!prev) return
      const next = reduce(prev, action)
      commit(next)

      const ev = next.lastEvent
      const rm = reducedRef.current
      const tick = action.type === 'tick' ? next.lastTick : null
      if (tick) {
        trailRef.current = [
          ...trailRef.current.slice(-3),
          { beat: tick.beat, from: tick.from, to: tick.to, cmd: tick.cmd },
        ]
      }
      // 카드 797 2차: 허들을 넘은 박 — 연달아 넘을수록 음이 오르고 나무 조각·잎이 튄다
      const cleared = tick !== null && clearedHurdle(next.status, tick)
      let streak = 0
      if (cleared) {
        streak = nextHurdleStreak(hurdleRef.current.streak, hurdleRef.current.beat, tick.beat)
        hurdleRef.current = { streak, beat: tick.beat }
        if (!rm) addFx('chips', tick.to)
      }
      if (tick && tick.jumped && next.status === 'running' && !rm) addFx('dust', tick.to, jumpLandAt(beatMs(next.beat + 1)))
      if (action.type === 'input' && ev === 'queued') setCue({ seq: ++fxSeq.current, beat: next.beat, onBeat })

      // 소리는 사건 하나에 하나(예전 우선순위 그대로): 박 기준음은 매 박(4박마다 강세), 허들 넘기는 음이 오르고, 박에 맞춘 입력은 밝은 '팅'
      if (ev === 'step') {
        const m = metronome(next.beat)
        play(m.name, m.pitch === undefined ? undefined : { pitch: m.pitch })
      } else if (ev === 'jump' && cleared) {
        play('eat', { pitch: hurdlePitch(streak) })
      } else if (ev === 'queued' && onBeat) {
        play('tick', { pitch: ON_BEAT_PITCH })
      } else {
        const sound = SOUND[ev]
        if (sound) play(sound)
      }

      if (action.type === 'tick' && next.lastTick && ev !== 'dead') {
        const n = next.lastTick.beat
        const parts: string[] = []
        const stageUp = stageForBeat(n) > stageForBeat(n - 1)
        if (stageUp) {
          parts.push(`Stage ${stageForBeat(n) + 1} · ${bpmForBeat(n)} BPM`)
          if (ev !== 'stage') play('match')
        }
        if (ev === 'delay-up') {
          parts.push('Lag 4!')
          showBanner('LAG 4', LAG4_INK)
        } else if (ev === 'delay-down') {
          parts.push('Lag 3')
          showBanner('LAG 3', 'var(--garden-ink-soft)')
        } else if (stageUp) {
          showBanner(`STAGE ${stageForBeat(n) + 1}`, 'var(--garden-leaf-text)')
        }
        if (parts.length) setAnnounce(parts.join(' — '))
      }

      if (ev === 'dead' && prev.status !== 'dead') {
        if (!rm) setShakeKey((k) => k + 1)
        setCrashSteps(trailRef.current)
        if (!rm) addFx('crash', next.lastTick?.to ?? next.lane)
        const score = next.beat
        const slug = storageKey.replace(/^best:/, '')
        // 도전 판은 같은 시드를 무한 Rematch할 수 있어(맵 암기) 최고기록에 넣지 않는다 —
        // 넣으면 아무 시드로 링크를 만들어 리더보드를 파밍할 수 있다.
        if (!challengeRef.current && score > bestRef.current) {
          bestRef.current = score
          setBest(score)
          saveBest(storageKey, score)
          setNewBest(true)
          // 카드 797 2차: 'lose'(0.4초)와 겹치지 않게 그 뒤에
          if (chimeRef.current) clearTimeout(chimeRef.current)
          chimeRef.current = setTimeout(() => {
            chimeRef.current = null
            play('win')
          }, FEEL_MS.bestChime)
        }
        recordResult(slug, { won: isCleared(next) })
        if (challengeRef.current) sendHit(slug, 'challenge-done')
        const lane = (next.lastTick?.to ?? next.lane) + 1
        setAnnounce(`Out of sync after ${score} beats. ${obstacleName(next.deathCause)} in lane ${lane}.`)
      }
    },
    [addFx, commit, play, reducedRef, showBanner, storageKey],
  )

  /** A command from any input source. Resumes (without queuing) when paused. */
  const sendCmd = useCallback(
    (cmd: Cmd) => {
      const s = stateRef.current
      if (!s || s.status === 'dead') return
      warm()
      if (pausedRef.current) {
        setPausedBoth(false)
        return
      }
      // 카드 797 2차: 박 경계 가까이 누른 입력엔 작은 보상(소리·반짝임). 큐·판정은 그대로 — 같은 입력으로 엔진에 간다.
      // 이번 박에서 지난 시간 = 지난 프레임까지 쌓인 값 + 그 프레임 뒤 지난 시간
      const since = lastTsRef.current ? Math.max(0, performance.now() - lastTsRef.current) : 0
      const onBeat = s.status === 'running' && isOnBeat(accRef.current + since, beatMs(s.beat + 1))
      dispatch({ type: 'input', cmd }, onBeat)
    },
    [dispatch, setPausedBoth, warm],
  )

  // rAF beat driver: accumulate real ms, fire one tick per beat length.
  useEffect(() => {
    function frame(ts: number) {
      const last = lastTsRef.current || ts
      lastTsRef.current = ts
      let dt = ts - last
      if (dt > MAX_FRAME_MS) dt = MAX_FRAME_MS

      const s = stateRef.current
      let phase = 0
      if (s && s.status === 'running' && !pausedRef.current) {
        accRef.current += dt
        let cur = s
        while (accRef.current >= beatMs(cur.beat + 1)) {
          accRef.current -= beatMs(cur.beat + 1)
          dispatch({ type: 'tick' })
          const nxt = stateRef.current
          if (!nxt || nxt.status !== 'running') {
            accRef.current = 0
            break
          }
          cur = nxt
        }
        const after = stateRef.current
        if (after && after.status === 'running') phase = Math.min(1, accRef.current / beatMs(after.beat + 1))
      } else if (s && s.status === 'running') {
        // paused: freeze the beat phase where it was (no accumulation, no reset)
        phase = Math.min(1, accRef.current / beatMs(s.beat + 1))
      } else {
        accRef.current = 0
      }
      const el = scrollRef.current
      if (el) el.style.transform = `translate3d(0, ${reducedRef.current ? 0 : phase * ROW_H}px, 0)`
      rafRef.current = requestAnimationFrame(frame)
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [dispatch, reducedRef])

  // Auto-pause when the tab is hidden.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && stateRef.current?.status === 'running') setPausedBoth(true)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [setPausedBoth])

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Browser/OS shortcuts (Cmd/Ctrl+R reload, Cmd+D bookmark, Ctrl+S save…) are never moves.
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      if (e.repeat) return
      const s = stateRef.current
      if (!s) return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      // Outside a live run (ready card, pause, game-over overlay) Enter/Space on a focused
      // button/link must activate it (e.g. "Challenge a friend"), not restart or jump.
      // The touch-control buttons are excluded: their keyboard input is the game's.
      if (
        (key === 'Enter' || key === ' ') &&
        (s.status !== 'running' || pausedRef.current) &&
        isControlTarget(e.target) &&
        !(e.target instanceof HTMLElement && e.target.closest('[data-lagline-control]'))
      ) {
        return
      }
      let cmd: Cmd | null = null
      switch (key) {
        case 'ArrowLeft':
        case 'a':
          cmd = 'left'
          break
        case 'ArrowRight':
        case 'd':
          cmd = 'right'
          break
        case 'ArrowUp':
        case 'w':
        case ' ':
          cmd = 'jump'
          break
        case 'ArrowDown':
        case 's':
          cmd = 'stay'
          break
        case 'p':
        case 'Escape':
          if (s.status === 'running') {
            e.preventDefault()
            setPausedBoth(!pausedRef.current)
          }
          return
        case 'r':
          e.preventDefault()
          startNew()
          return
        case 'Enter':
          if (s.status === 'dead') {
            e.preventDefault()
            startNew()
          }
          return
        default:
          return
      }
      e.preventDefault()
      sendCmd(cmd)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sendCmd, setPausedBoth, startNew])

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // 카드 797: 스와이프·탭 시작 시점에도 AudioContext를 미리 깨워 첫 입력 지연을 없앤다.
      warm()
      // 필드에서 시작한 제스처만 스와이프로 본다. 큐·패딩에서 시작하면 탭(시작/재개)만 인정한다.
      const t = e.target
      const inField = t instanceof Element && t.closest('[data-lagline-field]') !== null
      pointerRef.current = { x: e.clientX, y: e.clientY, inField }
    },
    [warm],
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const start = pointerRef.current
      pointerRef.current = null
      const s = stateRef.current
      if (!start || !s) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_PX) {
        if (!start.inField) return // 큐·패딩에서 시작한 드래그는 입력이 아니다
        if (Math.abs(dx) >= Math.abs(dy)) sendCmd(dx < 0 ? 'left' : 'right')
        else sendCmd(dy < 0 ? 'jump' : 'stay')
        return
      }
      // tap
      warm()
      if (pausedRef.current) setPausedBoth(false)
      else if (s.status === 'ready') dispatch({ type: 'start' })
    },
    [dispatch, sendCmd, setPausedBoth, warm],
  )

  // 카드 797: 부딪힌 칸과 3박 큐 경로를 판 위에 먼저 보이고 결과 창은 700ms 뒤(움직임 줄이기면 지연 0ms). 재시작이면 예약을 버린다.
  const reveal = useEndReveal(state?.status === 'dead' ? `dead:${run}` : null, laglineResultDelay(reduced))

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-100 select-none">
        <div className="rounded-xl bg-surface p-6" data-testid="lagline-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const dead = state.status === 'dead'
  const ready = state.status === 'ready'
  const locked = isInputLocked(state)
  const lag = state.queue.length
  const cleared = isCleared(state)
  const path = state.status === 'running' && !paused ? predictPath(state) : []
  const deathTick = dead ? state.lastTick : null
  const mark = deathMark(state.status, state.deathCause, deathTick, lag)
  const trail = crashTrail(state.status, deathTick, crashSteps, lag)
  const shown = reduced ? dead : reveal.shown

  // 카드 797 2차: 지금 누르면 실행되는 줄(떨어질 줄), 주인공 자세, 이번 박·점프 길이
  const landK = !dead && !paused ? landingRow(state.beat, lag) : null
  const pose = hopperPose(state.status, paused, state.deathCause, state.lastTick, path[0]?.cmd ?? null)
  const beatLen = beatMs(state.beat + 1)
  const hop = jumpMs(beatLen)
  const poseAnim = reduced ? undefined : poseAnimation(pose, beatLen, hop)
  const onBeatCue = cue && cue.beat === state.beat && state.pending !== null && !locked ? cue : null

  const hint = ready
    ? 'Your moves land 3 beats late, on the yellow row. ←/→ change lane, ↑ hops over logs, stone walls must be dodged.'
    : locked
      ? 'SYNC — lag shrinking, input locked this beat'
      : paused
        ? 'Paused — tap to resume'
        : `Your next press lands on the yellow row (lag ${lag}). ↑ hops logs; dodge stone walls.`

  const outcome = challenge && dead ? compareChallenge(state.beat, challenge.score) : null
  const overlayTitle = !outcome
    ? cleared
      ? 'In Sync!'
      : 'Out of Sync'
    : outcome.kind === 'win'
      ? `You beat ${challenge!.name}!`
      : outcome.kind === 'tie'
        ? `Dead even with ${challenge!.name}`
        : `${challenge!.name} stays in sync`

  const headerExtra = (
    <span
      data-testid="lagline-delay"
      // 크기는 예전 칩 그대로(border 1px·py-1.5) — 머리 줄 높이가 바뀌면 결과 때 판이 움직인다. 두께는 그림자로.
      className="rounded-lg border px-3 py-1.5 text-sm font-semibold tabular-nums"
      style={{
        borderColor: 'var(--garden-ink)',
        color: 'var(--garden-ink)',
        background: lag === 4 ? 'var(--garden-lavender)' : 'var(--garden-cream)',
        boxShadow: `inset 0 0 0 1px var(--garden-ink), ${CARD_SHADOW}`,
      }}
    >
      Lag {lag}
    </span>
  )

  // Field rows top → bottom: ahead[VIEW-1] … ahead[0], current.
  const rows = [...state.ahead.map((row, k) => ({ row, k })).reverse(), { row: state.current, k: -1 }]
  const fieldH = VISIBLE_ROWS * ROW_H
  const stackH = rows.length * ROW_H

  return (
    <GameShell
      stats={[
        { label: 'Beats', value: state.beat, testId: 'score' },
        { label: 'Best', value: best, testId: 'best' },
        { label: 'BPM', value: bpmForBeat(state.beat + 1) },
      ]}
      headerExtra={headerExtra}
      onNewGame={startNew}
      newGameLabel={dead ? 'Play again' : 'New Run'}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-100"
    >
      {challenge && (
        <div
          data-testid="challenge-banner"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2 text-sm"
        >
          <span>
            ⚔️ <span className="font-bold">{challenge.name}</span> scored{' '}
            <span className="font-bold text-accent">{challenge.score}</span> on this exact run. Beat it!
            <span className="block text-[13px] text-fg-muted">Challenge runs don&apos;t count toward your best.</span>
          </span>
          {/* 진행 중인 판에선 숨긴다 — 보드 바로 위라 모바일 오탭 한 번에 판이 날아간다. */}
          {(ready || dead) && (
            <button
              type="button"
              onClick={leaveChallenge}
              className="text-sm text-fg-muted underline hover:text-fg"
              data-testid="challenge-leave"
            >
              Play solo
            </button>
          )}
        </div>
      )}
      <div
        key={shakeKey}
        data-testid="lagline-board"
        role="group"
        aria-label="Lagline board"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointerRef.current = null
        }}
        className="relative rounded-xl bg-surface p-3 outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
        style={{
          animation: !reduced && shakeKey > 0 ? 'lg-hit .38s ease-out both' : undefined,
        }}
      >
        {/* Queue strip — 씨앗 봉투 칸: +1(다음 박)이 해바라기, 'now' = 이번 박에 넣은 명령 */}
        <div data-testid="lagline-queue" className="mb-3 flex items-stretch gap-1.5" aria-label="Command queue">
          <div className="flex flex-1 overflow-hidden">
            <div
              key={state.beat}
              className="flex flex-1 gap-1.5"
              style={!reduced && state.status === 'running' ? { animation: 'lg-slot-in .16s ease-out both' } : undefined}
            >
              {state.queue.map((c, i) => {
                const next = i === 0
                return (
                  <div
                    key={i}
                    data-testid="queue-slot"
                    aria-label={`In ${i + 1} beat${i ? 's' : ''}: ${CMD_NAME[c]}`}
                    className="flex min-w-0 flex-1 flex-col items-center rounded-lg py-0.5"
                    style={{
                      border: `${next ? 2 : 1.5}px solid ${next ? 'var(--garden-ink)' : 'color-mix(in srgb, var(--garden-ink) 30%, transparent)'}`,
                      background: next ? '#ffe9a6' : 'var(--garden-cream)',
                      boxShadow: next ? CARD_SHADOW : undefined,
                    }}
                  >
                    <span className="text-[13px] font-semibold leading-4 tabular-nums" style={{ color: 'var(--garden-ink-soft)' }}>
                      +{i + 1}
                    </span>
                    <span className="text-lg leading-none font-bold" style={{ color: 'var(--garden-ink)' }}>
                      {GLYPH[c]}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
          <div aria-hidden="true" className="w-px self-stretch bg-border" />
          <div
            data-testid="queue-pending"
            data-onbeat={onBeatCue ? (onBeatCue.onBeat ? '1' : '0') : undefined}
            aria-label={locked ? 'Input locked this beat' : `Queued now: ${state.pending ? CMD_NAME[state.pending] : 'nothing'}`}
            className="relative flex w-14 flex-col items-center justify-center rounded-lg border-2 border-dashed py-0.5"
            style={{
              borderColor: locked ? DANGER_INK : state.pending ? 'var(--garden-ink)' : 'color-mix(in srgb, var(--garden-ink) 40%, transparent)',
              background: state.pending && !locked ? 'color-mix(in srgb, var(--garden-sunflower) 45%, var(--garden-cream))' : 'var(--garden-cream)',
            }}
          >
            {locked ? (
              <span className="text-[13px] font-extrabold tracking-wider" style={{ color: DANGER_INK }}>
                SYNC
              </span>
            ) : (
              <>
                <span className="text-[13px] font-semibold leading-4" style={{ color: 'var(--garden-ink-soft)' }}>
                  now
                </span>
                <span className="text-lg leading-none font-bold" style={{ color: 'var(--garden-ink)' }}>
                  {state.pending ? GLYPH[state.pending] : ' '}
                </span>
              </>
            )}
            {/* 박에 맞춘 입력: 'now' 칸에서 해바라기 반짝임(움직임 줄이기면 없음 — 소리만) */}
            {onBeatCue?.onBeat && !reduced && (
              <span
                key={onBeatCue.seq}
                data-fx="sparkle"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-lg"
                style={{ boxShadow: '0 0 0 3px var(--garden-sunflower), 0 0 0 5px var(--garden-ink)', animation: `lg-spark ${FEEL_MS.sparkle}ms ease-out both` }}
              />
            )}
          </div>
        </div>

        {/* Field — 흙밭 다섯 고랑 */}
        <div
          data-lagline-field=""
          className="relative overflow-hidden rounded-lg"
          style={{ height: fieldH, background: SOIL, touchAction: 'none' }}
        >
          {/* scrolling rows (bottom-aligned; translateY by the beat phase) */}
          <div
            ref={scrollRef}
            aria-hidden="true"
            className="absolute inset-x-0"
            style={{ height: stackH, bottom: 0, willChange: 'transform' }}
          >
            {rows.map(({ row, k }, idx) => {
              const absBeat = state.beat + 1 + k
              // 부딪힌 박: 엔진은 박을 넘기지 않고 맨 아래 줄(current)에 위 줄(ahead[0])을 다시 넣는다 — 그 줄 모양 그대로 그린다
              const artBeat = dead && k === -1 && deathTick ? deathTick.beat : absBeat
              const ghost = k >= 0 ? path[k] : undefined
              return (
                <FieldRow
                  key={absBeat}
                  row={row}
                  absBeat={absBeat}
                  artBeat={artBeat}
                  top={idx * ROW_H}
                  lag4={k >= 0 && delayForBeat(absBeat) === 4}
                  landing={k === landK}
                  ghostLane={ghost ? ghost.lane : null}
                  ghostFatal={!!ghost?.fatal}
                  ghostJump={ghost?.cmd === 'jump'}
                  deathLane={dead && k === -1 && deathTick ? deathTick.to : null}
                  reduced={reduced}
                />
              )
            })}
          </div>

          {/* 고랑 사이 풀 띠(고정 한 겹) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: GRASS_STRIPES }} />

          {/* player — 정원 메뚜기(맨 아래 줄에 고정, 칸만 옆으로) */}
          <div
            data-testid="lagline-player"
            data-pose={pose}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 flex items-end justify-center"
            style={{
              width: '20%',
              height: ROW_H,
              transform: `translateX(${state.lane * 100}%)`,
              transition: reduced ? undefined : 'transform 140ms cubic-bezier(.3,1.35,.5,1)',
            }}
          >
            {/* 몸은 줄보다 조금 크게(34×38) — 발은 이 줄 아래끝, 더듬이는 윗줄로 조금 나간다 */}
            <div className="relative" style={{ width: HOPPER_W, height: HOPPER_H }}>
              {/* 그림자: 뛰면 작아지고 몸과 떨어진다 */}
              <div
                key={pose === 'jump' ? `s${state.beat}` : 's'}
                className="absolute left-1/2 rounded-full"
                style={{
                  top: 26,
                  width: 26,
                  height: 9,
                  marginLeft: -13,
                  background: ink(24),
                  animation: pose === 'jump' && !reduced ? `lg-hop-shadow ${hop}ms linear both` : undefined,
                  transform: pose === 'jump' && reduced ? 'translateY(3px) scale(.62)' : undefined,
                }}
              />
              <div
                key={dead ? 'dead' : `${pose}:${state.beat}`}
                style={{ animation: poseAnim, transform: reduced ? STILL_POSE[pose] : undefined, transformOrigin: '50% 62%' }}
              >
                <Hopper w={HOPPER_W} h={HOPPER_H} legs={state.beat % 2 === 1 && !reduced ? 1 : 0} open={pose === 'jump'} wingMs={pose === 'jump' && !reduced ? hop : null} dizzy={dead} />
              </div>
            </div>
          </div>

          {/* 판 위 알갱이(움직임 줄이기면 만들지 않는다) — 맨 아래 줄 그 칸에서 */}
          {fx.map((f) => (
            <FxBurst key={f.seq} seq={f.seq} kind={f.kind} lane={f.lane} landAt={f.landAt} />
          ))}

          {/* 흙밭 테두리(줄 위에 그려 가장자리가 늘 보이게) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-lg" style={{ boxShadow: 'inset 0 0 0 2px var(--garden-ink)' }} />

          {/* death flash — 산호빛 한 번 */}
          {dead && !reduced && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: 'color-mix(in srgb, var(--garden-coral) 28%, transparent)', animation: 'lg-flash .5s ease-out both' }}
            />
          )}

          {/* 카드 797 끝 장면: 나를 부딪힌 칸으로 데려간 큐 3칸(또는 4칸) 고리 경로 + 부딪힌 칸 강조 */}
          {mark && trail.length > 0 && (
            <div data-testid="lagline-crash-trail" aria-hidden="true" className="pointer-events-none absolute inset-0">
              <svg viewBox={`0 0 100 ${fieldH}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                {(() => {
                  const pts = [
                    ...trail.map((step) => `${step.lane * 20 + 10},${fieldH - (step.rowOffset + 1.5) * ROW_H}`),
                    `${mark.lane * 20 + 10},${fieldH - 0.5 * ROW_H}`,
                  ].join(' ')
                  return (
                    <>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="var(--garden-cream)"
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        opacity={0.85}
                      />
                      <polyline
                        points={pts}
                        fill="none"
                        stroke={DANGER_INK}
                        strokeWidth={2.5}
                        strokeDasharray="4 4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </>
                  )
                })()}
              </svg>
              {trail.map((step, i) => (
                <div
                  key={step.rowOffset}
                  data-testid="lagline-crash-ring"
                  data-trail-cmd={step.cmd}
                  data-trail-lane={step.lane}
                  className="absolute flex items-center justify-center"
                  style={{
                    left: `${step.lane * 20}%`,
                    bottom: (step.rowOffset + 1) * ROW_H,
                    width: '20%',
                    height: ROW_H,
                    animation: reduced ? undefined : `lg-trail-in .24s ease-out ${i * 70}ms both`,
                  }}
                >
                  <div
                    className="flex items-center justify-center rounded-full border-2 text-[13px] font-extrabold leading-none"
                    style={{
                      width: ROW_H - 6,
                      height: ROW_H - 6,
                      borderColor: DANGER_INK,
                      color: DANGER_INK,
                      background: 'color-mix(in srgb, var(--garden-cream) 90%, transparent)',
                      boxShadow: '0 0 0 1.5px var(--garden-cream)',
                    }}
                  >
                    {GLYPH[step.cmd]}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 카드 797 끝 장면: 부딪힌 칸에 고리가 조여들고, 큐 경로 위에 무엇에·어떤 명령으로 부딪혔는지 이름표 */}
          {mark && (
            <div
              data-testid="lagline-death-mark"
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0"
              style={{ left: `${mark.lane * 20}%`, width: '20%', height: ROW_H }}
            >
              <div
                className="absolute -inset-0.5 rounded-md"
                style={{
                  border: `3px solid ${DANGER_INK}`,
                  background: 'color-mix(in srgb, var(--garden-coral) 18%, transparent)',
                  boxShadow: '0 0 0 2px var(--garden-cream)',
                  animation: reduced ? undefined : 'lg-mark .45s ease-out both',
                }}
              />
              <div
                className="absolute left-1/2 flex flex-col items-center whitespace-nowrap rounded-lg border-2 px-2.5 py-0.5 text-center leading-tight"
                style={{
                  bottom: (trail.length > 0 ? trail.length + 1 : 1) * ROW_H + 6,
                  transform: `translateX(${mark.lane === 0 ? '-18%' : mark.lane === LANES - 1 ? '-82%' : '-50%'})`,
                  color: DANGER_INK,
                  borderColor: 'var(--garden-ink)',
                  background: 'var(--garden-cream)',
                  boxShadow: CARD_SHADOW,
                  animation: reduced ? undefined : 'lg-mark-label .3s ease-out .12s both',
                }}
              >
                <span className="text-sm font-extrabold">{mark.label}</span>
                <span className="text-[13px] font-semibold" style={{ color: 'var(--garden-ink-soft)' }}>
                  {mark.cause}
                </span>
              </div>
            </div>
          )}

          {/* lag / stage banner */}
          {banner && (
            <div
              key={banner.seq}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-center"
            >
              <span
                className="rounded-xl border-2 px-4 py-1 text-lg font-extrabold tracking-widest"
                style={{
                  color: banner.color,
                  borderColor: 'var(--garden-ink)',
                  background: 'var(--garden-cream)',
                  boxShadow: CARD_SHADOW,
                  animation: reduced ? undefined : 'lg-banner 1.1s ease-out both',
                }}
              >
                {banner.text}
              </span>
            </div>
          )}

          {/* ready card */}
          {ready && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--garden-paper) 35%, transparent)' }}>
              <div
                className="mx-4 rounded-xl border-2 px-5 py-3 text-center"
                style={{ borderColor: 'var(--garden-ink)', background: 'var(--garden-cream)', boxShadow: CARD_SHADOW, color: 'var(--garden-ink)' }}
              >
                <p className="text-base font-bold">Press an arrow / swipe to start</p>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--garden-ink-soft)' }}>
                  Every move runs <span className="font-bold" style={{ color: 'var(--garden-ink)' }}>3 beats later</span> — on the yellow row.
                  Rings show where your queue is taking you.
                </p>
              </div>
            </div>
          )}

          {/* paused card */}
          {paused && !dead && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--garden-paper) 55%, transparent)' }}>
              <div
                className="rounded-xl border-2 px-5 py-3 text-center"
                style={{ borderColor: 'var(--garden-ink)', background: 'var(--garden-cream)', boxShadow: CARD_SHADOW, color: 'var(--garden-ink)' }}
              >
                <p className="text-base font-bold">Paused</p>
                <p className="text-[13px]" style={{ color: 'var(--garden-ink-soft)' }}>
                  Tap or press any arrow to resume
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 카드 797: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. 상자는 판(367px) 안에 든다 —
            도전 링크·리더보드는 판 아래 줄(조작 버튼 자리)로 옮겨 판이 늘지 않는다(예전 367 → 558).
            2차: 종이 판 위라 정원 크림 상자(cozy) + 크림 35% 덮개(peek) — 흙밭 아래쪽 부딪힌 칸·메뚜기가 비친다. */}
        <div data-lagline-result="" {...armGuard(reveal.armed)}>
          <GameOverlay
            show={dead && shown}
            variant={outcome ? (outcome.kind === 'win' ? 'win' : 'lose') : cleared ? 'win' : 'lose'}
            title={overlayTitle}
            testId="game-over"
            tone="cozy"
            peek={RESULT_PEEK}
            keepSeat
            compact
            noBoard
          >
            {outcome && (
              <p data-testid="challenge-result" className="text-base font-bold">
                {outcome.kind === 'win' && <>🏆 +{outcome.diff} over {challenge!.name}&apos;s {challenge!.score}</>}
                {outcome.kind === 'tie' && <>Both survived {challenge!.score} beats — break the tie</>}
                {outcome.kind === 'lose' && (
                  <>
                    {outcome.diff} short of {challenge!.score} ({outcome.pct}%) — one more?
                  </>
                )}
              </p>
            )}
            <div className="flex flex-col items-center gap-1 text-sm">
              <p>
                Beats <span className="font-bold text-accent">{state.beat}</span> · Best{' '}
                <span className="font-bold text-accent">{best}</span>
              </p>
              {newBest && <p className="font-bold text-garden-leaf-text">New best!</p>}
              {deathTick && (
                <p className="text-fg-muted">
                  {obstacleName(state.deathCause)} in lane {deathTick.to + 1} — queued {lag} beats ago
                </p>
              )}
            </div>
            <GameButton onClick={startNew}>{challenge ? 'Rematch' : 'Play again'}</GameButton>
          </GameOverlay>
        </div>

        <span className="sr-only" aria-live="polite">
          {announce}
        </span>

        <style>{`
          /* 버튼 그림자는 포커스가 없을 때만 — 포커스 링(focus-visible:ring-2)도 box-shadow라 덮지 않게 */
          [data-lagline-control]:not(:focus-visible) { box-shadow: ${CARD_SHADOW} }
          @keyframes lg-slot-in { from { transform: translateX(18%) } to { transform: none } }
          @keyframes lg-hit {
            0%, 100% { transform: none }
            20% { transform: translateX(-7px) }
            40% { transform: translateX(6px) }
            60% { transform: translateX(-4px) }
            80% { transform: translateX(2px) }
          }
          @keyframes lg-flash { from { opacity: 1 } to { opacity: 0 } }
          @keyframes lg-mark { 0% { transform: scale(1.9); opacity: 0 } 60% { opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
          @keyframes lg-mark-label { from { opacity: 0; translate: 0 6px } to { opacity: 1; translate: 0 0 } }
          @keyframes lg-trail-in { 0% { transform: scale(.55); opacity: 0 } 100% { transform: none; opacity: 1 } }
          @keyframes lg-banner {
            0% { transform: translateY(10px) scale(.9); opacity: 0 }
            18% { transform: none; opacity: 1 }
            75% { opacity: 1 }
            100% { transform: translateY(-8px); opacity: 0 }
          }
          @keyframes lg-step { 0% { transform: translateY(1px) scale(1.07, .93) } 100% { transform: none } }
          @keyframes lg-lean-l { 0% { transform: rotate(-16deg) scale(1.04, .96) } 100% { transform: none } }
          @keyframes lg-lean-r { 0% { transform: rotate(16deg) scale(1.04, .96) } 100% { transform: none } }
          @keyframes lg-bonk-l { 0% { transform: translateX(-5px) scale(.88, 1.06) } 45% { transform: translateX(2px) } 100% { transform: none } }
          @keyframes lg-bonk-r { 0% { transform: translateX(5px) scale(.88, 1.06) } 45% { transform: translateX(-2px) } 100% { transform: none } }
          @keyframes lg-crouch { 0%, ${Math.round(CROUCH_FROM * 100)}% { transform: none } 100% { transform: translateY(2px) scale(1.14, .82) } }
          @keyframes lg-hop {
            0% { transform: translateY(2px) scale(1.14, .82) }
            10% { transform: translateY(-5px) scale(.88, 1.18) }
            42% { transform: translateY(-14px) scale(1.32) }
            66% { transform: translateY(-4px) scale(1.08) }
            74% { transform: translateY(2px) scale(1.2, .78) }
            100% { transform: none }
          }
          @keyframes lg-hop-shadow {
            0% { transform: scale(1.1) }
            42% { transform: translateY(5px) scale(.48); opacity: .45 }
            74% { transform: scale(1.15); opacity: 1 }
            100% { transform: none }
          }
          @keyframes lg-wings { 0%, 8% { opacity: 0 } 16%, 64% { opacity: 1 } 74%, 100% { opacity: 0 } }
          @keyframes lg-squash { 0% { transform: translateY(-3px) scale(1.22, .7) } 40% { transform: scale(1.1, .86) } 100% { transform: scale(1.12, .84) } }
          @keyframes lg-trip { 0% { transform: none } 55% { transform: rotate(-26deg) translateY(3px) } 100% { transform: rotate(-18deg) translateY(2px) } }
          @keyframes lg-jolt { 0%, 100% { transform: none } 25% { transform: translateY(-3px) } 60% { transform: translateY(1px) } }
          @keyframes lg-pt { 0% { transform: none; opacity: 1 } 65% { opacity: 1 } 100% { transform: translate(var(--dx), var(--dy)) scale(.5) rotate(140deg); opacity: 0 } }
          @keyframes lg-puff { 0% { transform: scale(.4); opacity: .9 } 100% { transform: translate(var(--dx), var(--dy)) scale(1.35); opacity: 0 } }
          @keyframes lg-spark { 0% { transform: scale(.85); opacity: 1 } 100% { transform: scale(1.18); opacity: 0 } }
        `}</style>
      </div>

      {/* 카드 797: 결과 창이 뜨면 쓸 일 없는 조작 버튼 자리에 도전 링크·리더보드 줄 */}
      {dead && shown ? (
        <ResultStrip armed={reveal.armed}>
          {state.beat > 0 && (
            <ChallengeShareRow
              name={name}
              onName={setName}
              onShare={() => void shareChallenge(state.seed, state.beat)}
              label={
                shareStatus === 'copied'
                  ? 'Link copied!'
                  : outcome?.kind === 'win'
                    ? `Send it back to ${challenge!.name}`
                    : 'Challenge a friend'
              }
            />
          )}
          <LeaderboardStrip show={shown} tone="garden" />
        </ResultStrip>
      ) : (
        <div className="mt-3 flex justify-center gap-2">
          {(
            [
              ['left', '◀', 'Queue left'],
              ['jump', '▲', 'Queue jump'],
              ['stay', '▼', 'Queue stay'],
              ['right', '▶', 'Queue right'],
            ] as const
          ).map(([cmd, glyph, label]) => (
            <GameButton
              key={cmd}
              data-lagline-control=""
              variant="ghost"
              aria-label={label}
              className="min-h-11 min-w-11 text-lg"
              style={{
                touchAction: 'none',
                borderWidth: 2,
                borderColor: 'var(--garden-ink)',
                background: cmd === 'jump' ? '#ffe9a6' : 'var(--garden-cream)',
                color: 'var(--garden-ink)',
              }}
              onPointerDown={(e) => {
                e.preventDefault()
                sendCmd(cmd)
              }}
              onKeyDown={(e) => {
                // keyboard activation of the buttons themselves is handled by the window listener
                if (e.key === 'Enter') e.preventDefault()
              }}
            >
              {glyph}
            </GameButton>
          ))}
        </div>
      )}
    </GameShell>
  )
}
