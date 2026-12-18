'use client'

import { memo, useCallback, useEffect, useRef, useState } from 'react'
import {
  AXES,
  DAILY_CONFIG,
  DIFFICULTIES,
  EFFICIENCY_BONUS_MAX,
  createGame,
  layerKey,
  reduce,
  sliceAt,
  type Axis,
  type StrataAction,
  type StrataState,
} from '@/lib/games/strata/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { bumpStreak, currentStreak } from '@/lib/dailyStreak'
import { DailyShareButton } from '@/components/DailyShareButton'
import { todayUTC } from '@/lib/dailyDate'
import { barGlyph, gradeRatio, resultSnippet } from '@/lib/dailyShare'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import { LeaderboardStrip, ResultNudge, ResultStrip } from './ResultStrip'
import {
  DIG_CHIME_MS,
  END_CELL_STEP_MS,
  FEEL_MS,
  FX_HOLD_MS,
  RESULT_DELAY_MS,
  SPROUT_SLOTS,
  cellKind,
  cellWords,
  digSounds,
  endStamp,
  endView,
  eventSound,
  lidDelay,
  nextPlantStreak,
  overlapPct,
  plantSound,
  sliceBulbs,
  specks,
  sproutCount,
  type CellKind,
  type FeelSound,
} from './strataFeel'
import {
  BULB,
  Bloom,
  BulbSection,
  CORAL_TEXT,
  CrossBadge,
  DUG_BG,
  INK,
  LEAF_TEXT,
  MiniSlice,
  PlantedBulb,
  SOIL_BG,
  SOIL_BGS,
  SOIL_CHIP,
  SoilCracks,
  SproutSlot,
  Trowel,
  ink,
  soilVariant,
} from './strataArt'

type Mode = 'daily' | 'practice'
type Difficulty = 'easy' | 'normal' | 'hard'

interface StrataSave {
  score: number
  daily?: { lastDate: string; streak: number }
}

/** 데일리 연속기록 전용 키 — best:<slug>는 Number()로만 읽으므로 JSON을 절대 안 넣는다. */
const DAILY_KEY = 'strata:daily'

function loadDaily(): StrataSave['daily'] {
  try {
    const raw = localStorage.getItem(DAILY_KEY)
    if (!raw) return undefined
    const o = JSON.parse(raw) as Record<string, unknown>
    if (typeof o?.lastDate === 'string' && typeof o?.streak === 'number') {
      return { lastDate: o.lastDate, streak: o.streak }
    }
  } catch {
    // corrupt -> no streak
  }
  return undefined
}

/** 카드 825 2차: 결과 상자를 판 위쪽 몇 px부터(공용 GameOverlay peek — Lagline·Recoil과 같은 값). 아래 흙판의 끝 장면이 비친다. */
const RESULT_PEEK = '8px'

/**
 * Seed of the last daily board that was finished (win OR loss). A loss reveals the full answer,
 * so any later finish of the same daily seed is a replay: it never touches the streak, best or
 * stats. Keyed by the board's seed, not the finish date, so finishing yesterday's board after
 * UTC midnight can't burn today's daily.
 */
const DAILY_DONE_KEY = 'strata:daily-done'

function loadDailyDone(): string | null {
  try {
    return localStorage.getItem(DAILY_DONE_KEY)
  } catch {
    return null
  }
}

function saveDailyDone(seed: string): void {
  try {
    localStorage.setItem(DAILY_DONE_KEY, seed)
  } catch {
    // ignore storage failures
  }
}

function dailySeed(d: Date): number {
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate()
}

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function loadSave(storageKey: string): StrataSave {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { score: 0 }
    const n = Number(raw)
    if (Number.isFinite(n)) return { score: Math.max(0, Math.floor(n)), daily: loadDaily() }
  } catch {
    // corrupt -> reset
  }
  return { score: 0 }
}

function saveAll(storageKey: string, save: StrataSave): void {
  try {
    localStorage.setItem(storageKey, String(save.score))
    if (save.daily) localStorage.setItem(DAILY_KEY, JSON.stringify(save.daily))
  } catch {
    // ignore storage failures
  }
}

/** Inverse of engine's sliceAt row/col mapping (spec §3): (axis, layerIndex, row, col) -> (x,y,z). */
function cellToVoxel(axis: Axis, layerIndex: number, row: number, col: number): { x: number; y: number; z: number } {
  if (axis === 'z') return { x: col, y: row, z: layerIndex }
  if (axis === 'y') return { x: col, y: layerIndex, z: row }
  return { x: layerIndex, y: col, z: row }
}

const AXIS_LABEL: Record<Axis, string> = { x: 'X', y: 'Y', z: 'Z' }

/**
 * Compact static preview of the full solved shape, one z-layer at a time — used on the lose overlay.
 * 카드 825: 한 줄 가로 스크롤이던 것을 줄바꿈으로 — 390·360에서 상자가 438px가 되어 판(358)과 문서 폭(414)을 넘쳤다.
 * 카드 825 2차: 판과 같은 그림(단면 흙 위 자두색 알뿌리 단면)으로, 층 이름은 13px(판 안 13px 미만 글자 0).
 */
function AnswerPreview({ voxels, size }: { voxels: boolean[]; size: number }) {
  return (
    <div className="flex max-w-[17rem] flex-wrap justify-center gap-1.5 pb-1 sm:max-w-none sm:gap-2" data-testid="answer-preview">
      {Array.from({ length: size }, (_, z) => (
        <div key={z} className="flex flex-shrink-0 flex-col items-center gap-0.5">
          <span className="text-[13px] font-semibold leading-4 text-fg-muted">Z{z + 1}</span>
          <div
            className="overflow-hidden rounded-md border-[1.5px]"
            style={{ borderColor: INK, width: size > 5 ? 38 : 44, height: size > 5 ? 38 : 44 }}
          >
            <MiniSlice grid={sliceAt(voxels, size, 'z', z)} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** 추측 칸 크기(px) — 390 첫 화면에 Submit까지 들게(좁은 화면), 넓은 화면은 크게 */
const CELL_CLASS: Record<number, string> = {
  4: 'h-11 w-11 md:h-12 md:w-12',
  5: 'h-9 w-9 md:h-11 md:w-11',
  6: 'h-8 w-8 md:h-10 md:w-10',
}

/** 질의 칩 크기(px) — 좁은 화면은 32(누르는 영역은 hit-44), 넓은 화면은 판 높이에 맞춰 크게 */
const CHIP_CLASS: Record<number, string> = {
  4: 'h-9 w-9 md:h-11 md:w-11',
  5: 'h-8 w-8 md:h-10 md:w-10',
  // 6줄(Hard)은 폰에서 28px — 360 폭에서 칩 6개 + 남은 수가 칸 안에 들어가게(32px면 칸을 10px 넘었다, 리뷰 반영). 누름 자리는 hit-44가 넓힌다.
  6: 'h-7 w-7 md:h-9 md:w-9',
}

/** 넓은 화면 질의 칸 아래 그림 설명(첫 10초 — 무엇을 누르고 무엇이 보이는지). 좁은 화면은 칸이 좁아 숨긴다. */
function Legend() {
  const item = 'flex items-center gap-2'
  const icon = 'relative block h-7 w-7 shrink-0 overflow-hidden rounded-md border-[1.5px]'
  return (
    <ul className="mt-auto hidden flex-col gap-1.5 pt-3 text-[13px] font-semibold text-fg-muted md:flex" data-testid="strata-legend">
      <li className={item}>
        <span className={`${icon} flex items-center justify-center text-sm font-bold`} style={{ background: SOIL_CHIP, color: BULB, borderColor: INK }} aria-hidden="true">
          1
        </span>
        Dig a slice — uses 1 dig
      </li>
      <li className={item}>
        <span className={icon} style={{ background: DUG_BG, borderColor: 'var(--garden-ink-soft)' }} aria-hidden="true">
          <span className="absolute inset-[9%]">
            <BulbSection />
          </span>
        </span>
        Bulb in a dug slice
      </li>
      <li className={item}>
        <span className={icon} style={{ background: SOIL_BG, borderColor: ink(55) }} aria-hidden="true">
          <span className="absolute inset-[4%]">
            <PlantedBulb />
          </span>
        </span>
        Your planted guess — tap soil to plant
      </li>
    </ul>
  )
}

/** 알갱이 한 묶음(칸 가운데 또는 흙판 가운데에서). 한 번 그리면 다시 그리지 않는다. */
const SpeckBurst = memo(function SpeckBurst({ seq, kind, left, top }: { seq: number; kind: 'plant' | 'crumbs'; left: string; top: string }) {
  const ms = kind === 'plant' ? FEEL_MS.specks : FEEL_MS.crumbs
  return (
    <div data-fx={kind} aria-hidden="true" className="pointer-events-none absolute z-20" style={{ left, top, width: 0, height: 0 }}>
      {specks(kind, seq).map((p, i) => (
        <span
          key={i}
          className="absolute block rounded-full"
          style={
            {
              width: p.size,
              height: p.size,
              left: -p.size / 2,
              top: -p.size / 2,
              background: p.color,
              border: `1px solid ${ink(45)}`,
              '--dx': `${p.dx.toFixed(1)}px`,
              '--dy': `${p.dy.toFixed(1)}px`,
              animation: `${kind === 'plant' ? 'st-pt' : 'st-crumb'} ${ms}ms cubic-bezier(.2,.7,.3,1) ${p.delay}ms both`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
})

/** 칸 위 그림(종류별). anim = 이번에 막 생긴 칸이면 연출 이름·지연, 아니면 정지 그림. */
function CellArt({
  kind,
  row,
  popDelay,
  plantAnim,
  endAnim,
  reduced,
}: {
  kind: CellKind
  row: number
  /** 단면이 솟는 지연(ms) — null이면 정지 그림 */
  popDelay: number | null
  plantAnim: boolean
  /** 끝 장면 꽃·시듦을 돌릴지(끝난 순간 보던 층에서 한 번) */
  endAnim: boolean
  reduced: boolean
}) {
  const pop = !reduced && popDelay !== null ? { animation: `st-pop ${FEEL_MS.pop}ms cubic-bezier(.3,1.4,.5,1) ${popDelay}ms both` } : undefined
  const plant = !reduced && plantAnim ? { animation: `st-plant ${FEEL_MS.plant}ms cubic-bezier(.3,1.3,.5,1) both` } : undefined
  switch (kind) {
    case 'soil':
    case 'dug':
      return null
    case 'section':
    case 'missed':
      return (
        <span className="pointer-events-none absolute inset-[9%]" style={pop}>
          <BulbSection />
        </span>
      )
    case 'planted':
      return (
        <span className="pointer-events-none absolute inset-[4%]" style={plant}>
          <PlantedBulb />
        </span>
      )
    case 'match':
    case 'found':
      return (
        <>
          <span className="pointer-events-none absolute inset-[5%]" style={pop}>
            <BulbSection ring />
          </span>
          <span className="pointer-events-none absolute inset-[14%]" style={plant}>
            <PlantedBulb />
          </span>
        </>
      )
    case 'conflict':
    case 'wilt':
      return (
        <>
          <span
            className="pointer-events-none absolute inset-[3px] rounded-[5px] border-2 border-dashed"
            style={{ borderColor: CORAL_TEXT }}
          />
          <span
            className="pointer-events-none absolute inset-[10%]"
            style={kind === 'wilt' ? (endAnim && !reduced ? { animation: `st-wilt 360ms ease-out ${row * END_CELL_STEP_MS}ms both` } : undefined) : plant}
          >
            <PlantedBulb wilted={kind === 'wilt'} />
          </span>
          <span className="pointer-events-none absolute -right-1 -top-1 h-3.5 w-3.5">
            <CrossBadge />
          </span>
        </>
      )
    case 'bloom':
      return (
        <span
          className="pointer-events-none absolute -inset-[6%] z-10"
          style={endAnim && !reduced ? { animation: `st-bloom ${FEEL_MS.bloom}ms cubic-bezier(.3,1.5,.5,1) ${row * END_CELL_STEP_MS}ms both` } : undefined}
        >
          <Bloom alt={row % 2 === 1} />
        </span>
      )
  }
}

/**
 * 제출 옆 새싹 막대: 틀린 제출 뒤 겹침 정도만큼 새싹(10칸) + 'N/125 match · P%' 글. 새 제출마다 새싹이 차례로 돋는다(움직임 줄이기면 정지).
 * 제출 전엔 빈 흙 둔덕 10개와 'Sprouts = overlap'. 엔진이 알려 주는 일치 수·겹침(iou)만 쓴다(칸별 정답은 알려 주지 않는다).
 */
function SproutMeter({ last, seq, reduced }: { last: StrataState['lastSubmit']; seq: number; reduced: boolean }) {
  const grown = last ? sproutCount(last.iou) : 0
  return (
    <div className="flex flex-col items-center gap-0.5" data-testid="submit-feedback" data-submitted={last ? '' : undefined}>
      <div className="flex items-end gap-px" data-testid="strata-sprouts" data-count={grown} aria-hidden="true">
        {Array.from({ length: SPROUT_SLOTS }, (_, i) => (
          <span
            key={`${seq}-${i}`}
            className="block h-4 w-3.5"
            style={
              !reduced && i < grown
                ? { animation: `st-sprout ${FEEL_MS.sprout}ms cubic-bezier(.3,1.4,.5,1) ${i * FEEL_MS.sproutStep}ms both`, transformOrigin: '50% 100%' }
                : undefined
            }
          >
            <SproutSlot grown={i < grown} />
          </span>
        ))}
      </div>
      <p className="whitespace-nowrap text-[13px] font-semibold leading-4 text-fg-muted">
        {last ? `${last.matches}/${last.total} match · ${overlapPct(last.iou)}%` : 'Sprouts = overlap'}
      </p>
    </div>
  )
}

/** 카드 825 2차 연출(움직임 줄이기면 쓰지 않는다 — 각 요소가 reduced일 때 animation을 달지 않는다) */
const STRATA_KEYFRAMES = `
  @keyframes st-board-in { from { opacity: 0; transform: scale(.98) } to { opacity: 1; transform: none } }
  @keyframes st-end-stamp { from { opacity: 0; transform: scale(1.15) } to { opacity: 1; transform: scale(1) } }
  @keyframes st-shake-a {
    0%, 100% { transform: translateX(0) }
    20% { transform: translateX(-5px) rotate(-.6deg) }
    45% { transform: translateX(4px) rotate(.5deg) }
    70% { transform: translateX(-2px) }
  }
  @keyframes st-shake-b {
    0%, 100% { transform: translateX(0) }
    20% { transform: translateX(-5px) rotate(-.6deg) }
    45% { transform: translateX(4px) rotate(.5deg) }
    70% { transform: translateX(-2px) }
  }
  @keyframes st-lid {
    0% { opacity: 1; transform: none }
    55% { opacity: .95; transform: translateY(-22%) rotate(-5deg) }
    100% { opacity: 0; transform: translateY(-60%) rotate(-9deg) scale(.86) }
  }
  @keyframes st-pop { 0% { opacity: 0; transform: scale(.4) } 70% { opacity: 1; transform: scale(1.1) } 100% { opacity: 1; transform: scale(1) } }
  @keyframes st-plant { 0% { opacity: 0; transform: translateY(-9px) scale(.6) } 70% { opacity: 1; transform: translateY(1px) scale(1.06, .94) } 100% { opacity: 1; transform: none } }
  @keyframes st-pt { 0% { opacity: 1; transform: translate(0, 0) scale(1) } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(.5) } }
  @keyframes st-crumb { 0% { opacity: 1; transform: translate(0, 0) scale(.6) } 55% { opacity: 1; transform: translate(calc(var(--dx) * .8), calc(var(--dy) * .8)) scale(1) } 100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + 18px)) scale(.8) } }
  @keyframes st-sprout { 0% { transform: scaleY(.2); opacity: .2 } 70% { transform: scaleY(1.12); opacity: 1 } 100% { transform: none; opacity: 1 } }
  @keyframes st-bloom { 0% { opacity: 0; transform: translateY(18%) scale(.2) } 65% { opacity: 1; transform: translateY(-4%) scale(1.12) } 100% { opacity: 1; transform: none } }
  @keyframes st-crack { 0% { opacity: 0 } 18% { opacity: 1 } 70% { opacity: .8 } 100% { opacity: 0 } }
  @keyframes st-wilt { 0% { transform: none; opacity: 1 } 100% { transform: rotate(-12deg) translateY(4%); opacity: .7 } }
  @keyframes st-chip-in { 0% { opacity: 0; transform: scale(.6) } 100% { opacity: 1; transform: none } }
  @keyframes st-count { 0% { transform: scale(1.45); color: var(--garden-coral-text) } 100% { transform: none } }
`

export function GameStrata({ storageKey }: { storageKey: string }) {
  // SSR safety: build the board only on the client.
  const [state, setState] = useState<StrataState | null>(null)
  const [mode, setMode] = useState<Mode>('daily')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [best, setBest] = useState(0)
  const [streak, setStreak] = useState(0)
  const [guessFocus, setGuessFocus] = useState({ row: 0, col: 0 })
  // 카드 825 2차 손맛: 틀린 제출(흙 부스러기·흔들림·새싹), 막 판 층(흙 뚜껑이 걷힘), 막 심은 칸(내려앉음·흙 알갱이)
  const [wrongSeq, setWrongSeq] = useState(0)
  const [digFx, setDigFx] = useState<{ seq: number; key: string } | null>(null)
  const [plantFx, setPlantFx] = useState<{ seq: number; key: string; cell: number } | null>(null)
  // 끝 장면 연출(안 판 층 뚜껑이 줄마다 걷힘·꽃·시듦) — 끝난 순간 보던 층에서 한 번만
  const [endFx, setEndFx] = useState(false)
  // True when the finished board was a repeat of an already-finished daily (doesn't count).
  const [dailyReplay, setDailyReplay] = useState(false)
  // 판 번호 — Daily 다시 하기(같은 시드)여도 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced } = useReducedMotion()
  // 카드 825: 첫 입력 프레임이 AudioContext 생성으로 85~117ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<StrataState | null>(null)
  const modeRef = useRef<Mode>('daily')
  const prevResult = useRef<StrataState['result']>('playing')
  const prevBestRef = useRef(0)
  const guessCellRefs = useRef<(HTMLButtonElement | null)[]>([])
  // 화살표 키로 옮긴 때만 칸에 포커스를 준다(예전: 판이 바뀔 때마다 첫 칸이 포커스를 가져가 로드 때부터 고리가 보였다)
  const focusByKey = useRef(false)
  const fxSeq = useRef(0)
  const plantStreak = useRef<{ key: string; n: number } | null>(null)
  const chimeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (chimeTimer.current) clearTimeout(chimeTimer.current)
    },
    [],
  )
  // 한 번만 도는 연출은 다 돈 뒤 끈다 — 켜 둔 채면 층을 오가거나 옆 칸을 심을 때 다시 마운트되며 처음부터 다시 돈다
  useEffect(() => {
    if (!digFx) return
    const t = setTimeout(() => setDigFx(null), FX_HOLD_MS.dig)
    return () => clearTimeout(t)
  }, [digFx])
  useEffect(() => {
    if (!plantFx) return
    const t = setTimeout(() => setPlantFx(null), FX_HOLD_MS.plant)
    return () => clearTimeout(t)
  }, [plantFx])
  useEffect(() => {
    if (!endFx) return
    const t = setTimeout(() => setEndFx(false), FX_HOLD_MS.end)
    return () => clearTimeout(t)
  }, [endFx])

  const commit = useCallback((next: StrataState) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Init board + hydrate save (client only).
  useEffect(() => {
    const save = loadSave(storageKey)
    setBest(save.score)
    prevBestRef.current = save.score
    setStreak(currentStreak(save.daily))
    const g = createGame(DAILY_CONFIG, dailySeed(new Date()))
    prevResult.current = 'playing'
    commit(g)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const startBoard = useCallback(
    (nextMode: Mode, diff: Difficulty) => {
      modeRef.current = nextMode
      const g =
        nextMode === 'daily'
          ? createGame(DAILY_CONFIG, dailySeed(new Date()))
          : createGame(DIFFICULTIES[diff], freshSeed())
      prevResult.current = 'playing'
      setGuessFocus({ row: 0, col: 0 })
      setRun((r) => r + 1)
      setDigFx(null)
      setPlantFx(null)
      plantStreak.current = null
      commit(g)
    },
    [commit],
  )

  const persistEnd = useCallback(
    (next: StrataState) => {
      if (modeRef.current === 'daily') {
        const boardSeed = String(next.seed)
        if (loadDailyDone() === boardSeed) {
          setDailyReplay(true)
          return
        }
        saveDailyDone(boardSeed)
      }
      setDailyReplay(false)
      const save = loadSave(storageKey)
      prevBestRef.current = save.score
      let nextSave: StrataSave = { ...save, score: Math.max(save.score, next.score) }
      if (modeRef.current === 'daily' && next.result === 'won') {
        const bumped = bumpStreak(save.daily)
        nextSave = { ...nextSave, daily: bumped }
        setStreak(bumped.streak)
      }
      setBest(nextSave.score)
      saveAll(storageKey, nextSave)
      recordResult(storageKey.replace(/^best:/, ''), { won: next.result === 'won' })
    },
    [storageKey],
  )

  const playFeel = useCallback(
    (s: FeelSound | null) => {
      if (s) play(s.name, s.pitch === undefined ? undefined : { pitch: s.pitch })
    },
    [play],
  )

  /** 엔진 한 걸음. 질의·칠하기 소리는 dig·plantAt이 내고, 여기선 그 밖의 사건 소리만(틀린 제출 = 흙 '쿵'). */
  const dispatch = useCallback(
    (action: StrataAction): StrataState | null => {
      const prev = stateRef.current
      if (!prev) return null
      const next = reduce(prev, action)
      commit(next)

      if (action.type !== 'query' && action.type !== 'toggleVoxel') playFeel(eventSound(next.lastEvent))
      else if (next.lastEvent === 'illegal') playFeel(eventSound('illegal'))

      if (next.lastEvent === 'submit-wrong') setWrongSeq((n) => n + 1)
      if (action.type === 'reset' || action.type === 'new') {
        setDigFx(null)
        setPlantFx(null)
        setEndFx(false)
        plantStreak.current = null
      } else if (layerKey(next.activeLayer.axis, next.activeLayer.index) !== layerKey(prev.activeLayer.axis, prev.activeLayer.index)) {
        // 보는 층이 바뀌면 그 층의 한 번 연출은 끝(돌아와도 다시 돌지 않는다). 새로 판 층은 dig()가 이 뒤에 다시 켠다.
        setDigFx(null)
        setPlantFx(null)
        setEndFx(false)
      }

      if (next.result !== 'playing' && prevResult.current === 'playing') {
        persistEnd(next)
        prevResult.current = next.result
        // 끝 장면: 놀이 중 연출(막 판 층·막 심은 칸)은 끄고, 끝난 순간 보는 층에서만 뚜껑·꽃·시듦
        setDigFx(null)
        setPlantFx(null)
        setEndFx(true)
        // 카드 825 2차: 끝 장면은 알뿌리가 있는 층에서(빈 층이면 꽃도 숨은 모양도 안 보인다) — 화면 넘기기만
        const view = endView(next.voxels, next.size, next.activeLayer)
        if (view) {
          const moved = reduce(next, { type: 'setLayer', ...view })
          commit(moved)
          return moved
        }
        return next
      }
      prevResult.current = next.result
      return next
    },
    [commit, playFeel, persistEnd],
  )

  /**
   * 카드 825 2차: 질의(모종삽) — 그 층을 파고 추측 판을 그 층으로 넘긴다(예전엔 다른 축을 질의하면 판에 아무것도 안 보였다).
   * 새로 판 층은 흙 뚜껑이 대각선으로 걷히며 단면이 솟고, 단면 소리가 뒤따른다. 이미 판 층은 넘기기만(질의 수 그대로 — 엔진 규칙).
   */
  const dig = useCallback(
    (axis: Axis, index: number) => {
      const next = dispatch({ type: 'query', axis, index })
      if (!next || (next.lastEvent !== 'query' && next.lastEvent !== 'query-repeat')) return
      const { now, later } = digSounds(next.lastEvent, sliceBulbs(next.lastSlice?.grid ?? []))
      playFeel(now)
      if (chimeTimer.current) clearTimeout(chimeTimer.current)
      chimeTimer.current = later ? setTimeout(() => playFeel(later), DIG_CHIME_MS) : null
      if (next.activeLayer.axis !== axis || next.activeLayer.index !== index) dispatch({ type: 'setLayer', axis, index })
      if (next.lastEvent === 'query') setDigFx({ seq: ++fxSeq.current, key: layerKey(axis, index) })
    },
    [dispatch, playFeel],
  )

  /** 지금 보는 층의 (row, col) 칸에 심기/뽑기. 같은 층에서 이어 심으면 음이 오른다. */
  const plantAt = useCallback(
    (row: number, col: number) => {
      const s = stateRef.current
      if (!s || s.result !== 'playing') return
      const { axis, index } = s.activeLayer
      const { x, y, z } = cellToVoxel(axis, index, row, col)
      const next = dispatch({ type: 'toggleVoxel', x, y, z })
      if (!next || next.lastEvent !== 'toggle') return
      const planted = next.guess[x + y * next.size + z * next.size * next.size]
      const key = layerKey(axis, index)
      const slice = next.revealed[key]?.[row]?.[col] ?? null
      if (planted) {
        plantStreak.current = nextPlantStreak(plantStreak.current, key)
        setPlantFx({ seq: ++fxSeq.current, key, cell: row * next.size + col })
      } else plantStreak.current = null
      playFeel(plantSound(planted, slice, plantStreak.current?.n ?? 1))
    },
    [dispatch, playFeel],
  )

  const onNewGame = useCallback(() => {
    if (mode === 'daily') {
      setRun((r) => r + 1)
      dispatch({ type: 'reset' })
    } else startBoard('practice', difficulty)
  }, [mode, difficulty, dispatch, startBoard])

  const switchMode = useCallback(
    (m: Mode) => {
      setMode(m)
      startBoard(m, difficulty)
    },
    [difficulty, startBoard],
  )

  const switchDifficulty = useCallback(
    (d: Difficulty) => {
      setDifficulty(d)
      if (modeRef.current === 'practice') startBoard('practice', d)
    },
    [startBoard],
  )

  // Global shortcuts: [ ] layer step, 1/2/3 axis, g query, s submit, r new game.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      const s = stateRef.current
      if (!s) return
      if (/^[\[\]123gGsSrR]$/.test(e.key)) warm()
      switch (e.key) {
        case '[': {
          e.preventDefault()
          const idx = s.activeLayer.index - 1
          if (idx >= 0) dispatch({ type: 'setLayer', axis: s.activeLayer.axis, index: idx })
          break
        }
        case ']': {
          e.preventDefault()
          const idx = s.activeLayer.index + 1
          if (idx < s.size) dispatch({ type: 'setLayer', axis: s.activeLayer.axis, index: idx })
          break
        }
        case '1':
          e.preventDefault()
          dispatch({ type: 'setLayer', axis: 'x', index: s.activeLayer.index })
          break
        case '2':
          e.preventDefault()
          dispatch({ type: 'setLayer', axis: 'y', index: s.activeLayer.index })
          break
        case '3':
          e.preventDefault()
          dispatch({ type: 'setLayer', axis: 'z', index: s.activeLayer.index })
          break
        case 'g':
        case 'G':
          e.preventDefault()
          dig(s.activeLayer.axis, s.activeLayer.index)
          break
        case 's':
        case 'S':
          e.preventDefault()
          dispatch({ type: 'submit' })
          break
        case 'r':
        case 'R':
          e.preventDefault()
          onNewGame()
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch, dig, onNewGame, warm])

  // 카드 825: 맞힌 모양·진 판의 정답을 추측 칸 위에 먼저 보이고 결과 창은 그 뒤(움직임 줄이기면 짧게). 새 판이면 예약을 버린다.
  const reveal = useEndReveal(
    state && state.result !== 'playing' ? `${state.result}:${state.seed}:${run}` : null,
    resultDelay(RESULT_DELAY_MS, reduced),
  )

  // Roving focus inside the guess grid: arrow keys move, native Enter/Space activates.
  const onGuessGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const s = stateRef.current
      if (!s) return
      const size = s.size
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault()
          focusByKey.current = true
          setGuessFocus((f) => ({ ...f, col: (f.col - 1 + size) % size }))
          break
        case 'ArrowRight':
          e.preventDefault()
          focusByKey.current = true
          setGuessFocus((f) => ({ ...f, col: (f.col + 1) % size }))
          break
        case 'ArrowUp':
          e.preventDefault()
          focusByKey.current = true
          setGuessFocus((f) => ({ ...f, row: (f.row - 1 + size) % size }))
          break
        case 'ArrowDown':
          e.preventDefault()
          focusByKey.current = true
          setGuessFocus((f) => ({ ...f, row: (f.row + 1) % size }))
          break
      }
    },
    [],
  )

  useEffect(() => {
    if (!state || !focusByKey.current) return
    focusByKey.current = false
    const i = guessFocus.row * state.size + guessFocus.col
    guessCellRefs.current[i]?.focus()
  }, [guessFocus, state])

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-150 select-none">
        <div className="rounded-xl bg-surface p-6" data-testid="strata-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const size = state.size
  const won = state.result === 'won'
  const lost = state.result === 'lost'
  const canAct = state.result === 'playing'
  const shown = !canAct && reveal.shown
  const stamp = endStamp(state.result)
  const { axis: viewAxis, index: viewIndex } = state.activeLayer
  const viewKey = layerKey(viewAxis, viewIndex)
  const viewSlice = state.revealed[viewKey] ?? null
  const viewDug = viewSlice !== null
  // 끝난 판: 지금 보는 층의 정답(맞힌 판은 내 추측 = 정답). 안 판 층이었으면 흙 뚜껑이 줄마다 걷히며 드러난다.
  const answer = canAct ? null : sliceAt(state.voxels, size, viewAxis, viewIndex)
  const freshDig = canAct && digFx?.key === viewKey ? digFx : null
  const endLid = !canAct && !viewDug && endFx
  const cellClass = CELL_CLASS[size] ?? CELL_CLASS[5]
  const chipClass = CHIP_CLASS[size] ?? CHIP_CLASS[5]

  const hint = won
    ? 'Solved! Every bulb you planted bloomed.'
    : lost
      ? 'Out of attempts — the hidden bulbs are dug up below.'
      : 'Dig slices to see bulb cross-sections, plant your guess in the soil layer by layer, then submit.'

  const headerExtra = (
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
      <GameButton variant="ghost" onClick={() => dispatch({ type: 'giveUp' })} disabled={!canAct}>
        Give Up
      </GameButton>
    </>
  )

  const efficiencyBonus = Math.round(EFFICIENCY_BONUS_MAX * (state.queriesLeft / state.config.querySlices))
  const bulbsHere = viewSlice ? sliceBulbs(viewSlice) : 0

  return (
    <GameShell
      // 카드 825 2차: 질의·제출 남은 수는 판 안(모종삽 옆·Submit 버튼)에 둔다 — 머리 칸이 390에서 3줄 → 2줄, Submit이 첫 화면 안
      stats={[{ label: 'Best', value: best, testId: 'score' }]}
      headerExtra={headerExtra}
      onNewGame={onNewGame}
      newGameLabel={won || lost ? 'Play again' : mode === 'daily' ? 'Replay Daily' : 'New Shape'}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-150"
    >
      <div
        className="relative rounded-2xl border-2 p-2.5 sm:p-4"
        style={{
          background: 'var(--garden-cream)',
          borderColor: ink(30),
          boxShadow: `0 4px 0 ${ink(22)}`,
          animation: reduced ? undefined : 'st-board-in .3s ease-out both',
        }}
        data-testid="strata-board"
        data-view={viewKey}
        onPointerDownCapture={() => warm()}
      >
        <div className="flex flex-col gap-2.5 md:flex-row md:gap-3">
          {/* 질의(모종삽): 축마다 층 칩. 안 판 층 = 짙은 흙 + 번호, 판 층 = 그 단면 작은 지도. 지금 보는 층은 산호 고리. */}
          <div
            role="group"
            aria-label="Dig slices"
            className="flex items-center gap-2 rounded-xl border border-border px-2 py-2 md:flex-1 md:flex-col md:items-stretch md:px-3"
            style={{ background: 'var(--garden-paper)' }}
          >
            <div className="flex flex-col gap-1.5">
              {AXES.map((axis) => (
                <div key={axis} className="flex items-center gap-1.5">
                  <span className="w-4 text-center text-sm font-bold text-fg-muted" aria-hidden="true">
                    {AXIS_LABEL[axis]}
                  </span>
                  <div className="flex gap-1.5">
                    {Array.from({ length: size }, (_, i) => {
                      const key = layerKey(axis, i)
                      const grid = state.revealed[key]
                      const dug = grid !== undefined
                      const viewing = viewAxis === axis && viewIndex === i
                      const disabled = !dug && state.queriesLeft <= 0
                      return (
                        <button
                          key={i}
                          type="button"
                          data-testid="query-cell"
                          data-axis={axis}
                          data-index={i}
                          data-dug={dug ? '' : undefined}
                          aria-label={`${AXIS_LABEL[axis]} slice ${i + 1}${dug ? `, dug, ${sliceBulbs(grid)} bulbs` : ''}`}
                          aria-current={viewing ? 'true' : undefined}
                          disabled={disabled}
                          onClick={() => dig(axis, i)}
                          className={`hit-44 btn-press relative flex items-center justify-center overflow-hidden rounded-md border-[1.5px] text-sm font-bold shadow-[0_2px_0_rgba(58,36,16,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-40 ${chipClass}`}
                          style={{
                            background: dug ? undefined : SOIL_CHIP,
                            color: BULB,
                            borderColor: INK,
                            outline: viewing ? `2.5px solid ${CORAL_TEXT}` : undefined,
                            outlineOffset: viewing ? 2 : undefined,
                          }}
                        >
                          {dug ? (
                            <span
                              className="absolute inset-0"
                              style={!reduced && digFx?.key === key ? { animation: 'st-chip-in .28s ease-out both' } : undefined}
                            >
                              <MiniSlice grid={grid} />
                            </span>
                          ) : (
                            i + 1
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            {/* 남은 질의 수(모종삽) */}
            <div
              className="ml-auto flex min-w-[52px] flex-col items-center text-center md:ml-0 md:mt-2 md:flex-row md:justify-center md:gap-2"
              data-testid="strata-dig-counter"
              aria-label={`${state.queriesLeft} digs left`}
            >
              <Trowel className="h-6 w-6" />
              <span
                key={state.queriesLeft}
                data-testid="queries"
                className="text-xl font-extrabold leading-6 tabular-nums text-fg"
                style={reduced || state.queriesUsed === 0 ? undefined : { animation: 'st-count .3s ease-out both' }}
              >
                {state.queriesLeft}
              </span>
              <span className="text-[13px] font-semibold leading-4 text-fg-muted">digs left</span>
            </div>
            <Legend />
          </div>

          {/* 추측 판(흙밭): 지금 보는 층 하나 */}
          <div
            role="group"
            aria-label="Your guess"
            className="rounded-xl border border-border px-2 py-2 md:flex-1 md:px-3"
            style={{ background: 'var(--garden-paper)' }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex overflow-hidden rounded-lg border border-border">
                {AXES.map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    onClick={() => dispatch({ type: 'setLayer', axis, index: viewIndex })}
                    aria-pressed={viewAxis === axis}
                    aria-label={`View ${AXIS_LABEL[axis]} layers`}
                    className={`min-h-9 min-w-9 px-2.5 text-sm font-bold ${viewAxis === axis ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'}`}
                  >
                    {AXIS_LABEL[axis]}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous layer"
                  disabled={viewIndex <= 0}
                  onClick={() => dispatch({ type: 'setLayer', axis: viewAxis, index: viewIndex - 1 })}
                  className="hit-44 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-lg font-bold text-fg disabled:opacity-30"
                >
                  ‹
                </button>
                <span className="min-w-[3.25rem] text-center text-sm font-semibold tabular-nums text-fg" data-testid="active-layer">
                  {AXIS_LABEL[viewAxis]} {viewIndex + 1}/{size}
                </span>
                <button
                  type="button"
                  aria-label="Next layer"
                  disabled={viewIndex >= size - 1}
                  onClick={() => dispatch({ type: 'setLayer', axis: viewAxis, index: viewIndex + 1 })}
                  className="hit-44 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-lg font-bold text-fg disabled:opacity-30"
                >
                  ›
                </button>
              </div>
            </div>

            <div
              onKeyDown={onGuessGridKeyDown}
              data-testid="strata-soil"
              data-dug={viewDug || !canAct ? '' : undefined}
              className="relative mx-auto grid w-fit gap-[3px] rounded-lg border-2 p-1.5"
              style={{
                gridTemplateColumns: `repeat(${size}, auto)`,
                borderColor: INK,
                background: '#ead2a6',
                // 틀린 제출마다 흔들림을 다시(이름을 번갈아 바꿔 다시 그리지 않고 재생 — 칸을 다시 만들면 질의 뚜껑 연출이 되풀이된다)
                animation: wrongSeq > 0 && !reduced ? `${wrongSeq % 2 ? 'st-shake-a' : 'st-shake-b'} .32s ease-in-out` : undefined,
              }}
            >
              {Array.from({ length: size }, (_, row) =>
                Array.from({ length: size }, (_, col) => {
                  const { x, y, z } = cellToVoxel(viewAxis, viewIndex, row, col)
                  const on = state.guess[x + y * size + z * size * size]
                  const kind = cellKind({
                    planted: on,
                    slice: viewSlice ? (viewSlice[row]?.[col] ?? false) : null,
                    answer: answer?.[row]?.[col] ?? false,
                    result: state.result,
                  })
                  const i = row * size + col
                  const focused = guessFocus.row === row && guessFocus.col === col
                  const soilBg = kind === 'soil' || kind === 'planted'
                  // 흙 뚜껑: 막 판 층(대각선 순서) 또는 끝난 판에서 안 판 층(줄 순서)
                  const lidAt = freshDig ? lidDelay(row, col) : endLid ? row * END_CELL_STEP_MS : null
                  const popDelay = lidAt === null ? null : lidAt + FEEL_MS.lid / 2
                  const plantNow = plantFx !== null && plantFx.key === viewKey && plantFx.cell === i
                  return (
                    <button
                      key={i}
                      ref={(el) => {
                        guessCellRefs.current[i] = el
                      }}
                      type="button"
                      data-testid="guess-cell"
                      data-kind={kind}
                      aria-pressed={on}
                      aria-label={`Cell row ${row + 1} column ${col + 1}, ${cellWords(kind)}`}
                      tabIndex={focused ? 0 : -1}
                      onFocus={() => setGuessFocus({ row, col })}
                      onClick={() => plantAt(row, col)}
                      disabled={!canAct}
                      className={`relative block rounded-[7px] border-[1.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-default ${cellClass}`}
                      style={{ background: soilBg ? SOIL_BGS[soilVariant(row, col)] : DUG_BG, borderColor: soilBg ? ink(55) : 'var(--garden-ink-soft)' }}
                    >
                      <CellArt key={kind} kind={kind} row={row} popDelay={popDelay} plantAnim={plantNow} endAnim={endFx} reduced={reduced} />
                      {lidAt !== null && !reduced && (
                        <span
                          key={freshDig ? `l${freshDig.seq}` : 'end'}
                          aria-hidden="true"
                          data-lid=""
                          className="pointer-events-none absolute -inset-px rounded-[7px]"
                          style={{ background: SOIL_BG, animation: `st-lid ${FEEL_MS.lid}ms ease-in ${lidAt}ms both` }}
                        />
                      )}
                    </button>
                  )
                }),
              )}
              {won && !reduced && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-20" style={{ animation: `st-crack ${FEEL_MS.crack}ms ease-out both` }}>
                  <SoilCracks />
                </span>
              )}
              {plantFx && plantFx.key === viewKey && !reduced && (
                <SpeckBurst
                  key={`s${plantFx.seq}`}
                  seq={plantFx.seq}
                  kind="plant"
                  left={`${((plantFx.cell % size) + 0.5) * (100 / size)}%`}
                  top={`${(Math.floor(plantFx.cell / size) + 0.5) * (100 / size)}%`}
                />
              )}
              {wrongSeq > 0 && !reduced && <SpeckBurst key={`c${wrongSeq}`} seq={wrongSeq} kind="crumbs" left="50%" top="50%" />}
            </div>

            {stamp ? (
              // 카드 825 끝 장면 이름표 — 끝난 판에선 쓸 일 없는 질의 버튼 자리(같은 높이)에
              <p
                data-testid="strata-end-mark"
                className="mt-2 flex h-9 w-full items-center justify-center rounded-lg border-2 text-sm font-bold"
                style={{
                  color: won ? LEAF_TEXT : CORAL_TEXT,
                  borderColor: won ? LEAF_TEXT : CORAL_TEXT,
                  background: 'var(--garden-cream)',
                  animation: reduced ? undefined : 'st-end-stamp .35s ease-out both',
                }}
              >
                {stamp}
              </p>
            ) : viewDug ? (
              <p
                data-testid="strata-slice-note"
                className="mt-2 flex h-9 w-full items-center justify-center whitespace-nowrap rounded-lg text-[13px] font-semibold text-fg"
                style={{ background: 'var(--garden-cream)' }}
              >
                {bulbsHere > 0 ? `${bulbsHere} bulb${bulbsHere === 1 ? '' : 's'} here — plant on the rings` : 'Empty slice — no bulbs here'}
              </p>
            ) : state.queriesLeft > 0 ? (
              <button
                type="button"
                onClick={() => dig(viewAxis, viewIndex)}
                className="btn-press mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border-[1.5px] text-sm font-bold shadow-[0_2px_0_rgba(58,36,16,0.3)]"
                style={{ background: SOIL_CHIP, color: BULB, borderColor: INK }}
              >
                Dig this layer · uses 1 dig
              </button>
            ) : (
              <p className="mt-2 flex h-9 w-full items-center justify-center whitespace-nowrap rounded-lg text-[13px] font-semibold text-fg-muted">
                No digs left — plant what you know
              </p>
            )}
          </div>
        </div>

        {/* Actions: 제출 + 새싹 막대(제출 전엔 빈 흙 둔덕 — 새싹 수 = 겹침 정도라는 걸 미리 보인다). 390 첫 화면 안에 둘 다. */}
        <div className="mt-2.5 flex items-center justify-center gap-3">
          <GameButton data-testid="submit-guess" onClick={() => dispatch({ type: 'submit' })} disabled={!canAct} className="min-h-11 shrink-0 px-5">
            Submit ({state.submitsLeft} left)
          </GameButton>
          <SproutMeter last={state.lastSubmit} seq={wrongSeq} reduced={reduced} />
        </div>

        {/* 카드 825: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. 리더보드·넛지는 판 아래 줄로 옮겨
            상자가 판 안에 든다(예전 1366: 판 382 → 480·524px). */}
        <div {...armGuard(reveal.armed)}>
        <GameOverlay show={won && shown} variant="win" title="Shape found!" testId="you-win" tone="cozy" peek={RESULT_PEEK} compact minimal>
          <div className="flex flex-col items-center gap-1 text-sm">
            <p>
              Score <span className="font-bold text-accent">{state.score}</span>
            </p>
            <p>
              Efficiency bonus <span className="font-bold text-accent">+{efficiencyBonus}</span>
            </p>
            <p>
              Queries used <span className="font-bold text-accent">{state.queriesUsed}</span> · Submits used{' '}
              <span className="font-bold text-accent">{state.submitsUsed}</span>
            </p>
            {mode === 'daily' && (
              <p>
                Streak <span className="font-bold text-accent">{streak}</span>
              </p>
            )}
            {mode === 'daily' && dailyReplay && (
              <p className="text-[13px] text-fg-muted" data-testid="daily-replay-note">
                Replay — today&apos;s daily already counted, so this doesn&apos;t change your streak or best.
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {mode === 'daily' && !dailyReplay && (
              <DailyShareButton
                payload={() => {
                  const grade = gradeRatio(state.score, prevBestRef.current, state.score > prevBestRef.current)
                  const glyph = barGlyph(state.queriesUsed, state.config.querySlices, 'QUERIES USED')
                  return {
                    gameName: 'Strata',
                    dateISO: todayUTC(),
                    accent: '#22d3ee',
                    lines: [],
                    streak,
                    url: `${window.location.origin}/strata`,
                    isDaily: true,
                    grade,
                    scoreLine: `${state.score} PTS`,
                    glyph,
                    textSnippet: resultSnippet(
                      'Strata',
                      todayUTC(),
                      true,
                      grade,
                      glyph.cells,
                      state.config.querySlices,
                      `solved with ${state.queriesUsed} queries used`,
                    ),
                  }
                }}
              />
            )}
            <GameButton onClick={onNewGame}>Play again</GameButton>
          </div>
        </GameOverlay>

        <GameOverlay show={lost && shown} variant="lose" title="Out of attempts" testId="game-over" tone="cozy" peek={RESULT_PEEK} compact minimal>
          <div className="flex flex-col items-center gap-2 text-sm">
            <p>
              Final score <span className="font-bold text-accent">{state.score}</span>
            </p>
            {state.lastSubmit && (
              <p className="text-[13px] text-fg-muted">
                Your guess matched {state.lastSubmit.matches}/{state.lastSubmit.total} cells · {overlapPct(state.lastSubmit.iou)}% overlap
              </p>
            )}
            <AnswerPreview voxels={state.voxels} size={size} />
          </div>
          <GameButton onClick={onNewGame}>Play again</GameButton>
        </GameOverlay>
        </div>

        <style>{STRATA_KEYFRAMES}</style>
      </div>

      {/* 카드 825: 결과 창이 뜨면 판 아래에 넛지·주간 리더보드 줄(예전 결과 상자 안 줄과 같은 부품·문구·조건) */}
      {shown && (
        <ResultStrip armed={reveal.armed}>
          <ResultNudge show={shown} />
          <LeaderboardStrip show={shown} tone="garden" />
        </ResultStrip>
      )}
    </GameShell>
  )
}
