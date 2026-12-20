'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ARENA_H,
  ARENA_W,
  AMMO_PTS,
  BANK_PTS,
  DIRS,
  DRIFT_LIMIT,
  FP,
  PREVIEW_TICKS,
  STAR_PTS,
  WIN_BONUS,
  createGameForSeed,
  dailySeedFor,
  difficultyOfSeed,
  dirFromVector,
  isOver,
  SHIP_R,
  predictPath,
  rotateDir,
  seedWithDifficulty,
  setAim,
  step,
  timeBonus,
  type Difficulty,
  type Dir,
  type Phase,
  type RecoilEvent,
  type RecoilInput,
  type RecoilState,
} from '@/lib/games/recoil/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { bumpStreak, currentStreak, loadStreak, saveStreak } from '@/lib/dailyStreak'
import { DailyShareButton } from '@/components/DailyShareButton'
import { todayUTC } from '@/lib/dailyDate'
import { gradeFewer, barGlyph, resultSnippet } from '@/lib/dailyShare'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { loadPlayerName, savePlayerName } from '@/lib/leaderboard'
import { challengeUrl, clearChallengeParams, compareChallenge, parseChallenge, type Challenge } from '@/lib/challenge'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { PlayZone, inPlayZone } from '@/components/game-shell/PlayZone'
import { armGuard, useEndReveal } from './endReveal'
import { ChallengeShareRow, ResultStrip } from './ResultStrip'
import {
  AIM_TICK_PITCH,
  BOUNCE_PITCH,
  BUZZ,
  FEEL_MS,
  PULL,
  bounceAxis,
  buzz,
  clientToArena,
  contactPoint,
  contactSquish,
  dirDeg,
  endMark,
  floatDown,
  floatText,
  lookVector,
  newGameButtonLabel,
  recoilResultDelay,
  spray,
  starPitch,
  type FeelEvent,
} from './recoilFeel'
import {
  ArenaBackdrop,
  FxView,
  JELLY_R,
  JellyArt,
  LOSE_INK,
  MOTION_INK,
  Nozzle,
  PATH_INK,
  RC_BOARD_SHADOW,
  RC_KEYFRAMES,
  StarArt,
  WIN_INK,
  WallLayer,
  type Fx,
  type JellyMood,
} from './recoilArt'

type Mode = 'daily' | 'practice'
type SoundName = Parameters<ReturnType<typeof useGameSound>['play']>[0]

/**
 * best:<slug> holds a bare number (personal best; read with Number() by the trophy case). The day
 * streak lives in its own key in the shared `DailyStreak` JSON format — loadStreak/saveStreak keep
 * freezes/maxStreak. Old saves ({lastDate, streak}) are already that format, so they load as-is.
 */
const DAILY_KEY = 'recoil:daily'
/** Daily seed whose first finished run already counted toward best (blocks reload-farming the daily). */
const DAILY_TRIED_KEY = 'recoil:daily-tried'
const TICK_MS = 1000 / 60
const TRAIL_LEN = 20
const QUEUE_MAX = 3

function loadBest(storageKey: string): number {
  try {
    const n = Number(localStorage.getItem(storageKey) ?? 0)
    if (Number.isFinite(n)) return Math.max(0, Math.floor(n))
  } catch {
    // ignore
  }
  return 0
}

function saveBest(storageKey: string, score: number): void {
  try {
    localStorage.setItem(storageKey, String(score))
  } catch {
    // ignore storage failures
  }
}

function loadDailyTried(): number | null {
  try {
    const n = Number(localStorage.getItem(DAILY_TRIED_KEY))
    return localStorage.getItem(DAILY_TRIED_KEY) !== null && Number.isFinite(n) ? n >>> 0 : null
  } catch {
    return null
  }
}

function saveDailyTried(seed: number): void {
  try {
    localStorage.setItem(DAILY_TRIED_KEY, String(seed >>> 0))
  } catch {
    // ignore
  }
}

/** Daily seed for a UTC 'YYYY-MM-DD' (from todayUTC()). */
function seedForDay(iso: string): number {
  return dailySeedFor(Number(iso.replace(/-/g, '')))
}

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

const SOUND_PRIORITY: Array<[RecoilEvent & FeelEvent, SoundName]> = [
  ['win', 'win'],
  ['lose', 'lose'],
  ['bank', 'match'],
  ['star', 'eat'],
  ['bounce', 'flag'],
  ['fire', 'move'],
  ['dry', 'error'],
]

const u = (v: number) => v / FP

/** 먹은 자리 '+100'(은행이면 'BANK +150') */
interface FloatTag {
  seq: number
  x: number
  y: number
  text: string
  bank: boolean
  /** 아래로 띄운다(승리 이름표가 위에 붙을 때) */
  down: boolean
}
/** 몸 스쿼시 한 번(seq가 바뀌면 처음부터) — axis = 누르는 축(도) */
interface Pulse {
  seq: number
  kind: 'fire' | 'bounce'
  axis: number
}
const FX_MAX = 10
/** 결과 상자를 판 위쪽 몇 px부터(공용 GameOverlay peek — Solitaire 3차와 같은 값) */
const RESULT_PEEK = '8px'

export function GameRecoil({ storageKey }: { storageKey: string }) {
  const [state, setState] = useState<RecoilState | null>(null)
  const [mode, setMode] = useState<Mode>('daily')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [best, setBest] = useState(0)
  const [streak, setStreak] = useState(0)
  const [floats, setFloats] = useState<FloatTag[]>([])
  const [fx, setFx] = useState<Fx[]>([])
  const [pulse, setPulse] = useState<Pulse | null>(null)
  // 누르고 끄는 중(당김) — 몸이 조준 축으로 눌리고 분사구가 당겨진다
  const [pulling, setPulling] = useState(false)
  const [kickSeq, setKickSeq] = useState(0)
  const [announce, setAnnounce] = useState('')
  // 1:1 도전(?vs=...) — 있으면 모든 판(Retry/New Game 포함)을 도전자의 시드로 시작한다.
  // 난이도는 시드 하위 2비트에 담겨 있어(engine.difficultyOfSeed) 시드만으로 같은 판·같은 규칙이 재현된다.
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const challengeRef = useRef<Challenge | null>(null)
  const [name, setName] = useState('')
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  // UTC date the on-screen daily board belongs to (null for practice/challenge). Streak and the share
  // card use this, not "now" — a board dealt before UTC midnight stays yesterday's board.
  const [boardDay, setBoardDay] = useState<string | null>(null)
  // false when the finished run was a replay of an already-finished board (didn't count toward best).
  const [countedBest, setCountedBest] = useState(true)
  // 카드 796 (R5): 끝낸 적 있는 Daily 시드(기존 recoil:daily-tried와 같은 값, 새 저장 키 0). 아직 끝낸 판이 없으면 헤더가 'Restart'.
  const [dailyTriedSeed, setDailyTriedSeed] = useState<number | null>(null)
  // 판 번호 — 같은 시드를 다시 해도(Retry) 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  // 진동도 소리와 같이 음소거를 따른다(react()는 프레임 루프 안이라 ref로 읽는다)
  const mutedRef = useRef(muted)
  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  const stateRef = useRef<RecoilState | null>(null)
  const modeRef = useRef<Mode>('daily')
  const difficultyRef = useRef<Difficulty>('normal')
  const trailRef = useRef<Array<{ x: number; y: number }>>([])
  const inputQueueRef = useRef<RecoilInput[]>([])
  const pressedRef = useRef(false)
  const prevPhaseRef = useRef<Phase | null>(null)
  const seqRef = useRef(0)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const shakeRef = useRef<SVGGElement | null>(null)
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const boardDayRef = useRef<string | null>(null)
  // Seeds whose run already finished: a later run on the same seed (Retry / Replay / Play again) is a
  // replay and never counts toward best — otherwise Retry farms a known board.
  const triedSeedsRef = useRef<Set<number>>(new Set())

  const setDay = useCallback((day: string | null) => {
    boardDayRef.current = day
    setBoardDay(day)
  }, [])

  const commit = useCallback((next: RecoilState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const resetCosmetics = useCallback(() => {
    trailRef.current = []
    inputQueueRef.current = []
    pressedRef.current = false
    setFloats([])
    setFx([])
    setPulse(null)
    setPulling(false)
    setAnnounce('')
  }, [])

  // Init (client only — no Date/Math.random during render).
  useEffect(() => {
    setBest(loadBest(storageKey))
    setStreak(currentStreak(loadStreak(DAILY_KEY)))
    const tried = loadDailyTried()
    if (tried !== null) {
      triedSeedsRef.current.add(tried)
      setDailyTriedSeed(tried)
    }
    setName(loadPlayerName())
    const incoming = parseChallenge(window.location.search)
    challengeRef.current = incoming
    setChallenge(incoming)
    prevPhaseRef.current = 'ready'
    if (incoming) {
      // Challenge runs are never 'daily' — no streak bump, no daily share card.
      const d = difficultyOfSeed(incoming.seed)
      modeRef.current = 'practice'
      difficultyRef.current = d
      setMode('practice')
      setDifficulty(d)
      setDay(null)
      commit(createGameForSeed(incoming.seed))
    } else {
      const day = todayUTC()
      setDay(day)
      commit(createGameForSeed(seedForDay(day)))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  // Clear any pending reduced-motion badge timers on unmount.
  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((t) => clearTimeout(t))
      timers.clear()
    }
  }, [])

  const hasBoard = state !== null
  useEffect(() => {
    if (hasBoard) boardRef.current?.focus({ preventScroll: true })
  }, [hasBoard])
  // 카드 796: 첫 발사 프레임이 AudioContext 생성으로 75~92ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && hasBoard)

  const startBoard = useCallback(
    (nextMode: Mode, diff: Difficulty, sameSeed: boolean) => {
      modeRef.current = nextMode
      const cur = stateRef.current
      const ch = challengeRef.current
      let g: RecoilState
      if (ch) {
        g = createGameForSeed(ch.seed)
        setDay(null)
      } else if (sameSeed && cur) {
        g = createGameForSeed(cur.seed) // same board → keeps its own boardDay
      } else if (nextMode === 'daily') {
        // Always today's board, recomputed now — never the (possibly pre-midnight) one on screen.
        const day = todayUTC()
        g = createGameForSeed(seedForDay(day))
        setDay(day)
      } else {
        g = createGameForSeed(seedWithDifficulty(freshSeed(), diff))
        setDay(null)
      }
      resetCosmetics()
      setShareStatus('idle')
      setCountedBest(true)
      setRun((r) => r + 1)
      prevPhaseRef.current = 'ready'
      commit(g)
      // Keep keyboard play working after clicking Retry / mode buttons (the overlay button unmounts).
      boardRef.current?.focus({ preventScroll: true })
    },
    [commit, resetCosmetics, setDay],
  )

  /** 먹은 자리 '+100'. 움직임 줄이기면 떠오르지 않고 제자리에 보였다가 FEEL_MS.float 뒤 사라진다(애니메이션 끝 이벤트가 없어서 타이머로). */
  const addFloat = useCallback(
    (x: number, y: number, bank: boolean, down = false) => {
      const seq = ++seqRef.current
      setFloats((b) => [...b, { seq, x, y, bank, down, text: floatText(STAR_PTS, BANK_PTS, bank) }])
      if (reducedRef.current) {
        const t = setTimeout(() => {
          timersRef.current.delete(t)
          setFloats((b) => b.filter((x) => x.seq !== seq))
        }, FEEL_MS.float)
        timersRef.current.add(t)
      }
    },
    [reducedRef],
  )

  const addFx = useCallback((items: Fx[]) => {
    if (items.length) setFx((cur) => [...cur, ...items].slice(-FX_MAX))
  }, [])

  /** Cosmetic + audio reaction to a batch of engine events (one call per frame). */
  const react = useCallback(
    (prev: RecoilState, next: RecoilState, evs: Set<RecoilEvent>) => {
      // 카드 796 2차: 사건 하나에 소리 하나(예전 우선순위 그대로) — 별은 이번 판 몇 번째인지로 음이 오르고, 튕김은 낮고 둥글게.
      for (const [ev, sound] of SOUND_PRIORITY) {
        if (evs.has(ev)) {
          const pitch = ev === 'star' || ev === 'bank' ? starPitch(next.collected - 1) : ev === 'bounce' ? BOUNCE_PITCH : undefined
          play(sound, pitch === undefined ? undefined : { pitch })
          if (!mutedRef.current) buzz(BUZZ[ev])
          break
        }
      }
      const rm = reducedRef.current
      const fresh = evs.has('star') ? next.stars.filter((st, i) => st.taken && !prev.stars[i].taken) : []
      if (evs.has('fire') && next.lastShot) {
        if (!rm) {
          const shot = next.lastShot
          const deg = dirDeg(shot.dir)
          const seq = ++seqRef.current
          addFx([{ seq, kind: 'puff', x: u(prev.x), y: u(prev.y), angle: deg, dx: 0, dy: 0, parts: spray(seq, 7, 0, 80, 26, 2.2) }])
          setPulse({ seq, kind: 'fire', axis: deg })
          setKickSeq((k) => k + 1)
          const el = shakeRef.current
          if (el) {
            el.style.animation = 'none'
            void el.getBoundingClientRect()
            el.style.animation = 'rc-shake .12s ease-out'
          }
        }
        if (next.ammo === 0 && prev.ammo > 0) setAnnounce('Out of ammo')
      } else if (evs.has('bounce') && !rm) {
        const axis = bounceAxis(prev, next, ARENA_W * FP, ARENA_H * FP)
        const at = contactPoint(axis, u(next.x), u(next.y), prev, SHIP_R) // 벽 면(판정 반지름) — 먼지가 벽돌 안에서 일지 않게
        const seq = ++seqRef.current
        // 먼지는 벽을 따라(축에 수직으로) 양쪽으로 퍼진다
        const side = axis === 0 ? Math.sign(prev.vx || 1) : Math.sign(prev.vy || 1)
        addFx([{ seq, kind: 'dust', x: at.x, y: at.y, angle: axis, dx: 0, dy: 0, parts: spray(seq, 5, side > 0 ? 180 : 0, 150, 9, 1.1) }])
        setPulse({ seq, kind: 'bounce', axis })
      }
      if (fresh.length) {
        if (!rm) {
          addFx(
            fresh.map((st) => {
              const seq = ++seqRef.current
              return { seq, kind: 'pop' as const, x: u(st.x), y: u(st.y), angle: 0, dx: u(next.x - st.x), dy: u(next.y - st.y), parts: spray(seq, 8, -90, 360, 18, 1.6) }
            }),
          )
        }
        // the engine flags bank per star; mark the last ones taken this frame
        const banked = next.bankShots - prev.bankShots
        // 마지막 별(승리)이면 끝 이름표(★ 5/5)가 배 위(또는 아래)에 붙는다 — '+100'은 그 반대쪽으로 띄워 겹치지 않게.
        // 판 위끝 가까이에서 먹은 별도 탄창 줄과 겹치지 않게 아래로 띄운다(카드 796).
        const end = endMark(next.phase, next.endReason, u(next.x), u(next.y), next.collected, next.stars.length)
        fresh.forEach((st, i) => addFloat(st.x, st.y, i >= fresh.length - banked, end ? !end.below : floatDown(u(st.y))))
        setAnnounce(banked > 0 ? 'Bank shot' : `Star ${next.collected} of ${next.stars.length}`)
      }
      if (evs.has('win')) setAnnounce('All stars collected')
      if (evs.has('lose')) setAnnounce(next.endReason === 'stalled' ? 'Lost: stalled' : 'Lost: drifted')
    },
    [play, reducedRef, addFloat, addFx],
  )

  // Real-time loop: fixed 60Hz ticks, runs only while flying. Frame time only decides *how many*
  // whole `step`s run this frame (accumulator, ≤4 per frame); physics never sees dt, and each queued
  // shot is consumed by exactly one tick. So a run is fully determined by seed + (tick, shot dir) —
  // identical on a 60Hz phone and a 144Hz monitor, which keeps challenge links fair.
  const phase = state?.phase
  useEffect(() => {
    if (phase !== 'flying') return
    let raf = 0
    let last: number | null = null
    let acc = 0
    const frame = (ts: number) => {
      if (last === null) last = ts
      acc += Math.min(ts - last, 100)
      last = ts
      const prev = stateRef.current
      if (!prev || prev.phase !== 'flying') return
      let s = prev
      const evs = new Set<RecoilEvent>()
      let n = 0
      while (acc >= TICK_MS && n < 4) {
        s = step(s, inputQueueRef.current.shift() ?? null)
        acc -= TICK_MS
        n++
        for (const e of s.events) evs.add(e)
        trailRef.current.push({ x: s.x, y: s.y })
        if (trailRef.current.length > TRAIL_LEN) trailRef.current.shift()
        if (isOver(s)) break
      }
      if (n === 4) acc = Math.min(acc, TICK_MS)
      if (s !== prev) {
        commit(s)
        react(prev, s, evs)
      }
      if (!isOver(s)) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [phase, commit, react])

  // End-of-game bookkeeping: exactly once on flying → won|lost.
  useEffect(() => {
    const s = stateRef.current
    if (!s) return
    const was = prevPhaseRef.current
    prevPhaseRef.current = s.phase
    if (was !== 'flying' || !isOver(s)) return
    const won = s.phase === 'won'
    const slug = storageKey.replace(/^best:/, '')
    // 도전 판은 같은 시드를 무한 Rematch할 수 있어 최고기록·스트릭에 넣지 않는다(보드 파밍 방지).
    // 같은 시드의 재도전(Retry/Replay)도 최고기록엔 넣지 않는다 — 시드의 첫 판만 센다.
    if (!challengeRef.current) {
      const first = !triedSeedsRef.current.has(s.seed)
      triedSeedsRef.current.add(s.seed)
      const day = boardDayRef.current
      if (day !== null) {
        saveDailyTried(s.seed)
        setDailyTriedSeed(s.seed >>> 0)
      }
      setCountedBest(first)
      if (first) {
        const nextBest = Math.max(loadBest(storageKey), s.score)
        saveBest(storageKey, nextBest)
        setBest(nextBest)
      }
      // 스트릭은 "그날의 판"을 그날 깼을 때만. 자정 전에 받은 판을 자정 후에 깨도 오늘로 치지 않는다.
      if (won && modeRef.current === 'daily' && day !== null && day === todayUTC()) {
        const bumped = bumpStreak(loadStreak(DAILY_KEY), day)
        saveStreak(DAILY_KEY, bumped)
        setStreak(bumped.streak)
      }
    }
    recordResult(slug, { won })
    if (challengeRef.current) sendHit(slug, 'challenge-done')
  }, [phase, storageKey])

  /** tick = 끄는 중·키보드로 조준이 한 칸 바뀔 때 작은 '똑'(카드 796 2차 — 당김 손맛). 마우스를 올려만 둔 조준은 소리 없음. */
  const aimTo = useCallback(
    (d: Dir, tick = false) => {
      const s = stateRef.current
      if (!s) return
      const next = setAim(s, d)
      if (next === s) return
      commit(next)
      if (tick) play('tick', { pitch: AIM_TICK_PITCH })
    },
    [commit, play],
  )

  const fire = useCallback(() => {
    const s = stateRef.current
    if (!s || isOver(s)) return
    if (s.phase === 'ready') {
      const next = step(s, { fire: s.aim })
      trailRef.current = [{ x: s.x, y: s.y }, { x: next.x, y: next.y }]
      commit(next)
      react(s, next, new Set(next.events))
      return
    }
    if (inputQueueRef.current.length < QUEUE_MAX) inputQueueRef.current.push({ fire: s.aim })
  }, [commit, react])

  // Daily: always (re)deal *today's* board — after UTC midnight that is a new board, not a replay of
  // the one on screen. Practice: a fresh board. (Retry is the same-seed replay.)
  const onNewGame = useCallback(() => {
    warm()
    startBoard(modeRef.current, difficultyRef.current, false)
  }, [startBoard, warm])

  const retry = useCallback(() => {
    warm()
    startBoard(modeRef.current, difficultyRef.current, true)
  }, [startBoard, warm])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      // Browser/OS shortcuts (Ctrl+R, Cmd+Enter, Alt+…) are never game input.
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // Keys bubbling from a focused overlay control (Retry, Rematch, share, links…) belong to that
      // control: preventDefault on Enter/Space would block its native activation.
      const t = e.target
      if (t !== e.currentTarget && t instanceof Element && t.closest('button, a, input, select, textarea, [role="button"]')) {
        return
      }
      const s = stateRef.current
      if (!s) return
      warm()
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          if (e.key === 'ArrowLeft') e.preventDefault()
          aimTo(rotateDir(s.aim, e.shiftKey ? -4 : -1), true)
          break
        case 'ArrowRight':
        case 'd':
        case 'D':
          if (e.key === 'ArrowRight') e.preventDefault()
          aimTo(rotateDir(s.aim, e.shiftKey ? 4 : 1), true)
          break
        case 'ArrowUp':
        case 'w':
        case 'W':
          if (e.key === 'ArrowUp') e.preventDefault()
          aimTo(12, true)
          break
        case 'ArrowDown':
        case 's':
        case 'S':
          if (e.key === 'ArrowDown') e.preventDefault()
          aimTo(4, true)
          break
        case ' ':
        case 'Enter':
          e.preventDefault()
          if (!e.repeat) fire()
          break
        case 'r':
        case 'R':
          retry()
          break
      }
    },
    [aimTo, fire, retry, warm],
  )

  const pointerAim = useCallback(
    (e: React.PointerEvent<Element>) => {
      const s = stateRef.current
      const svg = svgRef.current
      if (!s || !svg) return
      // 판 SVG의 화면 사각형 비율로만 바꾼다 — 화면 배율·판 크기가 달라도 같은 상대 위치면 같은 조준(recoilFeel.clientToArena)
      const p = clientToArena(e.clientX, e.clientY, svg.getBoundingClientRect(), ARENA_W, ARENA_H)
      if (!p) return
      const d = dirFromVector(Math.round(p.x * FP) - s.x, Math.round(p.y * FP) - s.y)
      if (d !== null) aimTo(d, pressedRef.current)
    },
    [aimTo],
  )

  const onPointerDown = useCallback(
    (e: React.PointerEvent<Element>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      // 터치는 가운데 조작 구역에서 시작해야 한다(위·아래 가장자리는 페이지 스크롤 띠).
      if (e.pointerType === 'touch' && !inPlayZone(e)) return
      warm()
      boardRef.current?.focus({ preventScroll: true })
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // ignore
      }
      pressedRef.current = true
      setPulling(true)
      pointerAim(e)
    },
    [pointerAim, warm],
  )
  const onPointerMove = useCallback(
    (e: React.PointerEvent<Element>) => {
      if (pressedRef.current || e.pointerType === 'mouse') pointerAim(e)
    },
    [pointerAim],
  )
  const onPointerUp = useCallback(() => {
    if (!pressedRef.current) return
    pressedRef.current = false
    setPulling(false)
    fire()
  }, [fire])
  const onPointerCancel = useCallback(() => {
    pressedRef.current = false
    setPulling(false)
  }, [])

  const switchMode = useCallback(
    (m: Mode) => {
      warm()
      setMode(m)
      startBoard(m, difficultyRef.current, false)
    },
    [startBoard, warm],
  )
  const switchDifficulty = useCallback(
    (d: Difficulty) => {
      warm()
      setDifficulty(d)
      difficultyRef.current = d
      if (modeRef.current === 'practice') startBoard('practice', d, false)
    },
    [startBoard, warm],
  )

  const leaveChallenge = useCallback(() => {
    warm()
    challengeRef.current = null
    setChallenge(null)
    clearChallengeParams()
    setMode('practice')
    startBoard('practice', difficultyRef.current, false)
  }, [startBoard, warm])

  // 결과 화면의 "친구에게 도전장": 방금 판의 시드(난이도 포함)+점수를 링크로. 받은 사람은 같은 판을 한다.
  const shareChallenge = useCallback(
    async (seed: number, score: number) => {
      const slug = storageKey.replace(/^best:/, '')
      const trimmed = name.trim()
      if (trimmed) savePlayerName(trimmed)
      const url = challengeUrl(window.location.origin, slug, { seed, score, name: trimmed })
      const text = `I scored ${score} in Recoil. Same stars, same walls — can you beat me? 🚀`
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Recoil challenge', text, url })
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

  // 카드 796: 마지막 별·멈춘 배를 판 위에 먼저 보이고 결과 창은 그 뒤(움직임 줄이기면 지연 0ms). 재시작·모드 전환이면 예약을 버린다.
  const endPhase = state && isOver(state) ? state.phase : null
  const reveal = useEndReveal(endPhase ? `${endPhase}:${run}` : null, recoilResultDelay(reduced))

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-150 select-none">
        <div className="rounded-xl bg-surface p-6" data-testid="recoil-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const s = state
  const cfg = s.config
  const over = isOver(s)
  const won = s.phase === 'won'
  const lost = s.phase === 'lost'
  const total = s.stars.length
  const left = total - s.collected
  const bankPts = s.bankShots * BANK_PTS
  const starPts = s.collected * STAR_PTS
  const ammoPts = won ? s.ammo * AMMO_PTS : 0
  const tBonus = won ? timeBonus(s.ticks) : 0
  const shipX = u(s.x)
  const shipY = u(s.y)
  const aimDeg = dirDeg(s.aim)
  const preview = !over && s.ammo > 0 ? predictPath(s, s.aim, PREVIEW_TICKS) : []
  const previewPts = [`${shipX},${shipY}`, ...preview.map((p) => `${u(p.x)},${u(p.y)}`)].join(' ')
  const trailPts = trailRef.current.map((p) => `${u(p.x)},${u(p.y)}`).join(' ')
  // 젤리 눈: 움직이면 갈 쪽, 멈춰 있으면 쏘면 갈 쪽(조준 반대)
  const look = lookVector(s.vx, s.vy, DIRS[s.aim])
  const mood: JellyMood = won ? 'win' : lost ? 'lose' : 'idle'
  const pull = pulling && !over && !reduced
  // 벽·틀에 닿아 있으면 닿은 쪽으로 눌린 몸(그림 반지름 > 판정 반지름이라 그냥 그리면 벽에 박혀 보인다)
  const squish = contactSquish(shipX, shipY, s.walls, ARENA_W, ARENA_H, JELLY_R, FP)

  const outcome = challenge && over ? compareChallenge(s.score, challenge.score) : null
  const challengeTitle = !outcome
    ? null
    : outcome.kind === 'win'
      ? `You beat ${challenge!.name}!`
      : outcome.kind === 'tie'
        ? `Dead even with ${challenge!.name}`
        : `${challenge!.name} still leads`

  /** Shared by both result overlays: challenge verdict (the share row lives in the strip under the board). */
  const challengeVerdict = (
    <>
      {outcome && (
        <p data-testid="challenge-result" className="text-base font-bold">
          {outcome.kind === 'win' && (
            <>
              🏆 +{outcome.diff} over {challenge!.name}&apos;s {challenge!.score}
            </>
          )}
          {outcome.kind === 'tie' && <>Both scored {challenge!.score} — break the tie</>}
          {outcome.kind === 'lose' && (
            <>
              {outcome.diff} short of {challenge!.score} ({outcome.pct}%) — one more?
            </>
          )}
        </p>
      )}
    </>
  )
  const shown = over && (reduced || reveal.shown)
  const dailyDone = dailyTriedSeed !== null && dailyTriedSeed === (s.seed >>> 0)
  const mark = endMark(s.phase, s.endReason, shipX, shipY, s.collected, total)
  // 카드 796: 결과 상자는 판(390 282px) 안에 들게 제목·합계·버튼만 — 점수 내역·도전 링크·안내는 판 아래 줄로(판이 늘지 않는다).
  const resultStrip = over && shown && (
    <ResultStrip armed={reveal.armed}>
      {won && (
        <p data-testid="recoil-breakdown" className="max-w-sm tabular-nums text-fg-muted">
          Stars {s.collected} × {STAR_PTS} = <span className="font-bold text-accent">{starPts}</span> · Bank {s.bankShots} ×{' '}
          {BANK_PTS} = <span className="font-bold text-accent">{bankPts}</span> · Win{' '}
          <span className="font-bold text-accent">+{WIN_BONUS}</span> · Ammo left {s.ammo} × {AMMO_PTS} ={' '}
          <span className="font-bold text-accent">{ammoPts}</span> · Time bonus <span className="font-bold text-accent">+{tBonus}</span>
        </p>
      )}
      {lost && left === 1 && <p className="font-bold text-accent">One star away — try saving a shot.</p>}
      {!challenge && !countedBest && (
        <p className="text-fg-muted">Replays of the same board don&apos;t count toward your best.</p>
      )}
      {s.score > 0 && (
        <ChallengeShareRow
          name={name}
          onName={setName}
          onShare={() => void shareChallenge(s.seed, s.score)}
          label={
            shareStatus === 'copied'
              ? 'Link copied!'
              : outcome?.kind === 'win'
                ? `Send it back to ${challenge!.name}`
                : 'Challenge a friend'
          }
        />
      )}
    </ResultStrip>
  )

  const hint = won
    ? `All ${total} stars in ${s.shotsFired} shots — ${s.score} points.`
    : lost
      ? `${s.endReason === 'stalled' ? 'Dead in space' : 'Drifted out'} with ${s.collected}/${total} stars.`
      : s.phase === 'ready'
        ? `Aim with ←/→ or point, fire with Space or release. Each shot pushes you the opposite way — collect all ${total} stars.`
        : s.ammo > 0
          ? 'No friction — fire along your motion to brake. Walls bounce for free.'
          : 'Out of ammo — drifting…'

  const headerExtra = challenge ? (
    <span
      className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm capitalize"
      data-testid="recoil-challenge-difficulty"
    >
      Challenge · {difficultyOfSeed(s.seed)}
    </span>
  ) : (
    <>
      <div className="flex overflow-hidden rounded-lg border border-border">
        <button
          onClick={() => switchMode('daily')}
          aria-pressed={mode === 'daily'}
          className={`px-2.5 py-1.5 text-sm font-semibold ${mode === 'daily' ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'}`}
        >
          Daily
        </button>
        <button
          onClick={() => switchMode('practice')}
          aria-pressed={mode === 'practice'}
          className={`px-2.5 py-1.5 text-sm font-semibold ${mode === 'practice' ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'}`}
        >
          Practice
        </button>
      </div>
      {mode === 'daily' ? (
        <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
          Streak <span className="font-bold text-accent">{streak}</span>
        </span>
      ) : (
        <div className="flex overflow-hidden rounded-lg border border-border">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              onClick={() => switchDifficulty(d)}
              aria-pressed={difficulty === d}
              className={`px-2.5 py-1.5 text-sm font-semibold capitalize ${difficulty === d ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'}`}
            >
              {d}
            </button>
          ))}
        </div>
      )}
    </>
  )

  return (
    <GameShell
      stats={[
        // 카드 796 2차: '+100'은 먹은 별 자리에서 뜬다(판 안) — 점수 칸의 공용 float은 이 게임만 끈다(칸 위로 잘리던 것)
        { label: 'Score', value: s.score, testId: 'score' },
        { label: 'Ammo', value: s.ammo, testId: 'ammo' },
        { label: 'Stars', value: `${s.collected}/${total}` },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      headerExtra={headerExtra}
      onNewGame={onNewGame}
      newGameLabel={newGameButtonLabel({ challenge: Boolean(challenge), over, mode, dailyDone })}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-150"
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
          {/* 비행 중엔 숨긴다 — 보드 바로 위라 모바일 오탭 한 번에 판이 날아간다. */}
          {(s.phase === 'ready' || over) && (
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
        ref={boardRef}
        data-testid="recoil-board"
        role="group"
        aria-label="Recoil arena"
        tabIndex={0}
        onKeyDown={onKeyDown}
        className={`relative select-none rounded-xl bg-surface p-2 outline-none focus-visible:ring-2 focus-visible:ring-accent sm:p-3 ${RC_BOARD_SHADOW}`}
        style={reduced ? undefined : { animation: 'rc-board-in .3s ease-out both' }}
      >
        {/* 탄창 = 꽃가루 알(해바라기 알 + ink 테두리, 쓴 알은 빈 고리) */}
        <div className="mb-2 flex items-center gap-3 px-1">
          <div
            data-testid="recoil-ammo"
            aria-label={`Ammo ${s.ammo} of ${cfg.ammo}`}
            role="img"
            className="flex flex-wrap items-center gap-1"
          >
            {Array.from({ length: cfg.ammo }, (_, i) => {
              const live = i < s.ammo
              const last = live && s.ammo === 1 && !reduced
              return (
                <span
                  key={i}
                  aria-hidden="true"
                  data-live={live || undefined}
                  className="block rounded-full"
                  style={{
                    width: 9,
                    height: 9,
                    background: live ? 'var(--garden-sunflower)' : 'transparent',
                    border: `1.5px solid ${live ? 'var(--garden-ink)' : 'color-mix(in srgb, var(--garden-ink) 32%, transparent)'}`,
                    boxShadow: live ? 'inset 0 -1.5px 0 color-mix(in srgb, var(--garden-ink-deep) 22%, transparent)' : undefined,
                    animation: last ? 'rc-pip .6s ease-in-out infinite alternate' : undefined,
                  }}
                />
              )
            })}
          </div>
          <span className="ml-auto whitespace-nowrap text-sm font-semibold tabular-nums text-fg-muted">
            {s.shotsFired} / par {cfg.parShots}
          </span>
        </div>

        {/* Drift bar */}
        {s.ammo === 0 && s.phase === 'flying' && (
          <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-border/40" aria-hidden="true">
            <div
              className="h-full w-full rounded-full"
              style={{
                background: 'var(--garden-coral-text)',
                transformOrigin: 'left',
                transform: `scaleX(${Math.max(0, 1 - s.driftTicks / DRIFT_LIMIT)})`,
              }}
            />
          </div>
        )}

        <div className="relative">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${ARENA_W} ${ARENA_H}`}
            className="block h-auto w-full cursor-crosshair"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            aria-hidden="true"
          >
            <g ref={shakeRef}>
              {/* 카드 796 2차: 낮 하늘 상자(점 격자·구름) + 테라코타 벽돌 — recoilArt */}
              <ArenaBackdrop />

              {s.stars.map((st) => (
                <g
                  key={st.id}
                  data-testid="recoil-star"
                  data-taken={st.taken}
                  transform={`translate(${u(st.x)} ${u(st.y)})`}
                >
                  {!st.taken && (
                    <g
                      style={
                        reduced
                          ? undefined
                          : { animation: `rc-bob 1.6s ease-in-out ${((st.id * 0.37) % 1.6).toFixed(2)}s infinite alternate` }
                      }
                    >
                      <StarArt />
                    </g>
                  )}
                </g>
              ))}

              {!reduced && trailPts && trailRef.current.length > 1 && (
                <polyline
                  points={trailPts}
                  fill="none"
                  stroke="var(--garden-apricot)"
                  strokeOpacity={0.75}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* 예고 길: ink-soft 점(하늘 위 5.12:1 이상). 끄는 중이면 조금 굵게 */}
              {preview.length > 0 && (
                <polyline
                  data-testid="recoil-preview"
                  points={previewPts}
                  fill="none"
                  stroke={PATH_INK}
                  strokeWidth={pull ? 2 : 1.5}
                  strokeDasharray="0.01 4"
                  strokeLinecap="round"
                />
              )}

              {(s.vx !== 0 || s.vy !== 0) && (
                <line
                  x1={shipX}
                  y1={shipY}
                  x2={shipX + (s.vx * 8) / 256}
                  y2={shipY + (s.vy * 8) / 256}
                  stroke={MOTION_INK}
                  strokeWidth={1.3}
                  strokeLinecap="round"
                />
              )}

              {/* 카드 796 끝 장면: 이기면 배 자리(마지막 별)에서 고리 두 겹이 번지고, 지면 멈춘 배가 붉게 깜빡인다 */}
              {mark && (
                <g data-testid="recoil-end-mark" data-kind={mark.kind} transform={`translate(${mark.x} ${mark.y})`} pointerEvents="none">
                  {(reduced ? [0] : [0, 1]).map((i) => (
                    <circle
                      key={i}
                      r={reduced ? 13 : 10}
                      fill="none"
                      stroke={mark.kind === 'win' ? WIN_INK : LOSE_INK}
                      strokeWidth={1.8}
                      style={
                        reduced
                          ? undefined
                          : { transformBox: 'fill-box', transformOrigin: 'center', animation: `rc-end-ring .6s ease-out ${i * 0.18}s both` }
                      }
                    />
                  ))}
                </g>
              )}

              {/* 주인공 살구 젤리 새싹(recoilArt). 분사구 = 조준, 눈 = 갈 쪽. 몸 스쿼시는 쏘기·튕김마다 처음부터(키 = seq). */}
              <g
                data-testid="recoil-ship"
                data-aim={s.aim}
                data-mood={mood}
                transform={`translate(${shipX} ${shipY})`}
                style={mark && mark.kind !== 'win' && !reduced ? { animation: 'rc-end-blink .2s steps(2, jump-none) 3' } : undefined}
              >
                {!over && (
                  <g transform={`rotate(${aimDeg})`}>
                    <g key={kickSeq} style={reduced || kickSeq === 0 ? undefined : { animation: 'rc-kick .14s ease-out both' }}>
                      <g transform={pull ? `translate(${-PULL.nozzleBack} 0)` : undefined}>
                        <Nozzle />
                      </g>
                    </g>
                  </g>
                )}
                <g
                  data-contact={squish ? Math.round(squish.deg) : undefined}
                  transform={squish ? `rotate(${squish.deg.toFixed(1)}) scale(${squish.k.toFixed(3)} ${squish.spread.toFixed(3)}) rotate(${(-squish.deg).toFixed(1)})` : undefined}
                >
                <g data-testid="recoil-jelly" data-pulse={pulse?.kind} transform={pulse ? `rotate(${pulse.axis})` : undefined}>
                  <g
                    key={pulse?.seq ?? 0}
                    style={
                      reduced || !pulse
                        ? undefined
                        : { animation: `${pulse.kind === 'fire' ? 'rc-sq-fire' : 'rc-sq-bounce'} ${(pulse.kind === 'fire' ? FEEL_MS.fire : FEEL_MS.bounce) / 1000}s ease-out both` }
                    }
                  >
                    <g transform={pulse ? `rotate(${-pulse.axis})` : undefined}>
                      <g transform={pull ? `rotate(${aimDeg}) scale(${PULL.along} ${PULL.across}) rotate(${-aimDeg})` : undefined}>
                        <g
                          style={
                            reduced
                              ? undefined
                              : won
                                ? { animation: 'rc-jelly-win .7s ease-out .1s both' }
                                : s.phase === 'ready' && !pull
                                  ? { animation: 'rc-breathe 1.8s ease-in-out infinite alternate' }
                                  : undefined
                          }
                        >
                          <JellyArt look={look} mood={mood} />
                        </g>
                      </g>
                    </g>
                  </g>
                </g>
                </g>
              </g>

              {/* 벽은 젤리 위 겹 — 닿아 있을 때 새싹·분사구 끝이 벽돌 위로 그려지지 않고 뒤로 가려진다. 먼지·꽃가루는 그 위 */}
              <WallLayer walls={s.walls} />
              {fx.map((f) => (
                <FxView key={f.seq} f={f} onDone={() => setFx((cur) => cur.filter((x) => x.seq !== f.seq))} />
              ))}
            </g>
          </svg>
          {/* 조작 구역: 위·아래 14%는 페이지 스크롤 띠(조준은 플레이어 기준 방향이라 가운데에서 충분). 같은 핸들러, 좌표는 svgRef rect로 계산. 취소(pointercancel)는 발사하지 않는다. */}
          <PlayZone
            top={0.14}
            bottom={0.14}
            className="cursor-crosshair"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          />

          {/* 먹은 자리 '+100'(은행이면 'BANK +150') — 크림 알약 위 coral 글자(5.11:1), 14px */}
          {floats.map((b) => (
            <span
              key={b.seq}
              data-testid={b.bank ? 'recoil-bank' : 'recoil-float'}
              data-dir={b.down ? 'down' : 'up'}
              aria-hidden="true"
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) setFloats((cur) => cur.filter((x) => x.seq !== b.seq))
              }}
              className="pointer-events-none absolute z-[4] whitespace-nowrap rounded-full border px-2 py-0.5 text-sm font-bold tabular-nums"
              style={{
                left: `${Math.min(90, Math.max(10, (u(b.x) / ARENA_W) * 100))}%`,
                top: `${(u(b.y) / ARENA_H) * 100}%`,
                transform: b.down ? 'translate(-50%, 60%)' : 'translate(-50%, -150%)',
                color: 'var(--garden-coral-text)',
                background: 'var(--garden-cream)',
                borderColor: 'var(--garden-ink)',
                boxShadow: '0 2px 0 color-mix(in srgb, var(--garden-ink-deep) 30%, transparent)',
                animation: reduced ? undefined : `${b.down ? 'rc-float-down' : 'rc-float'} ${FEEL_MS.float / 1000}s ease-out both`,
              }}
            >
              {b.text}
            </span>
          ))}

          {mark && (
            <span
              data-testid="recoil-end-label"
              aria-hidden="true"
              className="pointer-events-none absolute z-[4] whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 text-sm font-bold"
              style={{
                left: `${Math.min(88, Math.max(12, (mark.x / ARENA_W) * 100))}%`,
                top: `${(mark.y / ARENA_H) * 100}%`,
                transform: mark.below ? 'translate(-50%, 70%)' : 'translate(-50%, -170%)',
                color: mark.kind === 'win' ? WIN_INK : LOSE_INK,
                background: 'var(--garden-cream)',
                borderColor: mark.kind === 'win' ? WIN_INK : LOSE_INK,
                boxShadow: '0 2px 0 color-mix(in srgb, var(--garden-ink-deep) 30%, transparent)',
                animation: reduced ? undefined : 'rc-end-label .3s ease-out both',
              }}
            >
              {mark.label}
            </span>
          )}
        </div>

        <p aria-live="polite" className="sr-only">
          {announce}
        </p>

        {/* 카드 796: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 판을 두드리던 누름을 삼킨다.
            상자는 판 안에 든다(compact·제목·합계·버튼) — 판 크기·아래 Play next 자리가 결과 전후로 같다. */}
        <div data-recoil-result="" {...armGuard(reveal.armed)}>
          {/* 카드 796 2차: 종이 판 위라 정원 크림 상자(cozy). 밤 남색 덮개 대신 크림 35%(peek) — 하늘 상자 위쪽이 비쳐 끝 장면과 이어진다.
              네온 상자는 종이 판에서 꽃색 글자(제목·넛지·Next)가 크림 위 1.5~2:1로 흐려졌다. */}
          <GameOverlay
            show={won && shown}
            variant="win"
            title={challengeTitle ?? 'All stars!'}
            testId="you-win"
            tone="cozy"
            compact
            keepSeat
            peek={RESULT_PEEK}
          >
            <p className="text-base tabular-nums">
              Total <span className="font-bold text-accent">{s.score}</span>
              <span className="text-fg-muted">
                {' '}
                · {s.shotsFired} shots · par {cfg.parShots}
              </span>
            </p>
            {challengeVerdict}
            <div className="flex flex-wrap justify-center gap-2">
              {mode === 'daily' && !challenge && (
                <DailyShareButton
                  payload={() => {
                    const used = s.shotsFired
                    const par = cfg.parShots
                    const grade = gradeFewer(used, par)
                    const glyph = barGlyph(used, par, `${used} SHOTS · PAR ${par}`)
                    return {
                      gameName: 'Recoil',
                      dateISO: boardDay ?? todayUTC(),
                      accent: '#22d3ee',
                      lines: [],
                      streak,
                      url: `${window.location.origin}/recoil`,
                      isDaily: true,
                      grade,
                      scoreLine: `${s.score} PTS`,
                      glyph,
                      textSnippet: resultSnippet(
                        'Recoil',
                        boardDay ?? todayUTC(),
                        true,
                        grade,
                        glyph.cells,
                        par,
                        `all ${total} stars in ${used} shots`,
                      ),
                    }
                  }}
                />
              )}
              <GameButton onClick={onNewGame}>{challenge ? 'Rematch' : 'Play again'}</GameButton>
            </div>
          </GameOverlay>

          <GameOverlay
            show={lost && shown}
            variant={outcome?.kind === 'win' ? 'win' : 'lose'}
            title={challengeTitle ?? (s.endReason === 'stalled' ? 'Dead in space' : 'Drifted out')}
            testId="game-over"
            tone="cozy"
            compact
            keepSeat
            peek={RESULT_PEEK}
          >
            <p className="text-sm">
              {s.collected}/{total} stars — {left} left ·{' '}
              <span className="text-fg-muted">
                Score <span className="font-bold text-accent">{s.score}</span>
              </span>
            </p>
            {challengeVerdict}
            <GameButton onClick={retry}>{challenge ? 'Rematch' : 'Retry'}</GameButton>
          </GameOverlay>
        </div>

        <style>{RC_KEYFRAMES}</style>
      </div>
      {resultStrip}
    </GameShell>
  )
}
