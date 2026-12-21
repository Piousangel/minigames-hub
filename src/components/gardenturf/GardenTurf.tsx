'use client'

/**
 * Garden Turf(정원 땅따먹기) — 공개 /garden-turf(#294) + 내부 확인용 /tools/garden-turf(internal). 스펙: docs/team/specs/2026-12-01-garden-turf.md
 * 모드: 한 기기 2인 / vs 컴퓨터(쉬움·보통, 사람 = 말랑이 선공). 저장 없음(새 저장 키를 만들지 않는다).
 * 이벤트(#343): 첫 수 turf_start, 끝 win/lose/draw·finish + 보조, Copy share_copy — 판마다 1회, sendHit 직접(recordResult 안 씀). internal은 0.
 * 결과 Copy(#344): 공유 한 줄 + 공개 주소 /garden-turf?ref=share-copy(메신저 유입은 referrer가 비어 태그로만 보인다). 화면의 공유 줄은 그대로.
 * 입력: ① 내 말 탭 → 하늘색 칸 탭(떼는 순간 확정, 끌면 취소) ② 손잡이 점 탭 또는 누른 채 끌어 변 고르기 → 떼면 울타리.
 * 배치: 폰은 한 줄(점수 → 안내 → 판 → 버튼), lg(1024+)는 판 왼쪽 + 오른쪽 칸(점수·안내·버튼·결과).
 * 결과는 판 아래(옆) 제자리 패널 — 고정 시트를 쓰지 않아 사이트 푸터가 겹치지 않는다(혹평 #2).
 * 손맛(카드 770): 말 뛰기·컴퓨터 수 예고·울타리 자라기·새 땅 물결·소리·진동, 판 끝 승패 연출 뒤 결과(turfFeel·TurfFx). 연출 상태는 엔진 상태(hist)와 따로.
 * 판 SVG는 끝나기 전후로 같은 자리(같은 요소)에 둔다 — 예전엔 끝나는 순간 다른 트리를 돌려줘 판이 새로 만들어지며 말·꽃 그림이 한 프레임 비었다.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  PIECE_OWNER,
  applyMove,
  cellSides,
  initialState,
  legalMoves,
  openSides,
  reachable,
  result,
  territory,
  type Cell,
  type Player,
  type Side,
  type TurfMove,
  type TurfState,
} from '@/lib/games/gardenturf/engine'
import { chooseMove, type Difficulty } from '@/lib/games/gardenturf/ai'
import { TAP_PX, fencePressMove, fencePressStart, wedgeSide, type FencePress } from '@/lib/games/gardenturf/input'
import { flowerLean, nearFlowers, regionLabels, shareLine, verdictLine } from '@/lib/games/gardenturf/summary'
import { GOAL_BOARD, PREVIEW_BOARD, decodeBoard } from '@/lib/games/gardenturf/demoBoards'
import { TURF_SLUG } from '@/lib/games/gardenturf/events'
import { tagShareUrl } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useTurfEvents } from './useTurfEvents'
import { B, C, F, N, SIDES, TurfBoard, cellCx, cellCy, faceSrc, sideMid, type Face, type Finger, type TurfFx, type TurfView } from './TurfBoard'
import { TURF_FX_CSS } from './TurfFx'
import { FEEL, finaleCues, finalePlan, hopMotion, moveCues, moveTimes, newSeals, outcomeOf, runCues, scheduleSheet, sealView, sealedCells, stackSeals, type Cue, type Outcome, type SealLayer } from './turfFeel'

export const RULES = [
  ['Move', 'one of your 2 pieces up to 2 tiles in a straight line (or stay).'],
  ['Fence', 'one side of the tile it lands on — every turn.'],
  ['Win', 'when fences split the two sides, count the flowers in patches with your pieces. Most flowers wins.'],
] as const
const SIDE_NAMES = ['top', 'right', 'bottom', 'left'] as const
/** 손잡이 점을 눌렀다고 보는 반경(화면 px). */
const DOT_HIT_PX = 22
/** 컴퓨터가 '생각 중'을 보여 주는 최소 시간(ms). 계산은 수 ms. */
export const CPU_DELAY_MS = 450

const BTN =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border-[2.5px] border-garden-ink bg-garden-cream px-4 text-base font-black text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none disabled:opacity-40'
const BTN_MAIN = `${BTN} bg-garden-sun`
const PILL =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream px-3 text-sm font-extrabold text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'
/** lg 두 칸 배치: 판 440px + 오른쪽 칸. */
const GRID = 'lg:grid lg:grid-cols-[440px_minmax(0,1fr)] lg:items-start lg:gap-x-6'
/** 판(왼쪽 칸)이 오른쪽 칸 줄 전부를 덮고, 남는 높이는 마지막 줄이 먹는다(오른쪽 칸 사이가 벌어지지 않게). */
const LEFT = 'lg:col-start-1 lg:row-start-1 lg:row-span-4'
const RIGHT = 'lg:col-start-2'

export type Mode = { kind: 'duo' } | { kind: 'cpu'; level: Difficulty }
type Sound = ReturnType<typeof useGameSound>

export function GardenTurf({ internal = false }: { internal?: boolean } = {}) {
  const [mode, setMode] = useState<Mode | null>(null)
  const [game, setGame] = useState(0)
  // 소리(카드 770): 공용 useGameSound(음소거 minigames:muted 공용 — 새 저장 키 0). 판(Play)이 바뀌어도 소리 장치는 하나.
  // 소리 장치는 모드 고르기 화면의 쉬는 틈에 미리 만들어 멈춰 두고(링크로 들어와 이미 활성화된 문서에서도 첫 누름 전 오디오가 돌지 않게),
  // 모드 버튼을 누를 때 warm()이 깨운다(소리 없음, 음소거면 안 만듦). 효과음·버튼 프레임에서 만들면 CPU 4배에서 ~75ms 멈춘다(카드 767).
  const sound = useGameSound()
  useIdleWarm(sound.warm, !sound.muted)
  // 첫 입력 전 쉬는 틈에 예시 판(goalBoard)을 미리 풀어 둔다(카드 770, 음소거 여부와 무관).
  useIdleWarm(goalBoard, true)
  return (
    <div className="mx-auto w-full max-w-[440px] text-garden-ink lg:max-w-[736px]" data-testid="garden-turf">
      {/* 연출 CSS는 첫 화면부터 한 번만 둔다(카드 770): 모드 버튼 클릭 때 <style>이 새로 들어가면 문서 전체 스타일·레이아웃이 다시 계산됐다. */}
      <style>{TURF_FX_CSS}</style>
      {mode === null ? (
        <ModeSelect
          internal={internal}
          onStart={(m) => {
            sound.warm()
            setMode(m)
            setGame((g) => g + 1)
          }}
        />
      ) : (
        <Play key={game} mode={mode} track={!internal} sound={sound} onMenu={() => setMode(null)} onAgain={() => setGame((g) => g + 1)} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 모드 선택
// ---------------------------------------------------------------------------

/** 첫 화면 미리보기용 판: 보통 vs 보통 고정 시드 14수(상수 — 렌더 중 AI 계산 없음, demoBoards.test가 재계산과 대조). */
function previewState(): TurfState {
  return decodeBoard(PREVIEW_BOARD)
}

function ShapeBadge({ p, size = 22 }: { p: Player; size?: number }) {
  const sd = SIDES[p]
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden className="flex-none">
      {p === 0 ? <circle cx={11} cy={11} r={8.5} fill={sd.fill} stroke={sd.stroke} strokeWidth={2.4} /> : <path d="M11 1.8 L20.2 11 L11 20.2 L1.8 11Z" fill={sd.fill} stroke={sd.stroke} strokeWidth={2.4} />}
    </svg>
  )
}

function Face({ p, face = 'idle', size = 34 }: { p: Player; face?: Face; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- 정적 내보내기, 작은 얼굴
  return <img src={faceSrc(p, face)} alt="" width={size} height={Math.round(size * 1.06)} className="flex-none object-contain" style={{ width: size, height: Math.round(size * 1.06) }} />
}

function ModeSelect({ onStart, internal }: { onStart: (m: Mode) => void; internal: boolean }) {
  const [level, setLevel] = useState<Difficulty>('easy')
  const demo = useMemo(previewState, [])
  const turf = useMemo(() => sealedTurf(demo), [demo])
  return (
    <section aria-label="Choose a mode" data-testid="gt-menu" className={`pt-1 ${GRID}`}>
      <div className="flex items-center gap-3 lg:row-span-2 lg:block">
        <TurfBoard view={{ s: demo, turf }} label="Garden Turf preview" className="block h-auto w-[128px] flex-none sm:w-[150px] lg:w-[440px]" />
        <div className="min-w-0 lg:hidden">
          <Tagline internal={internal} />
        </div>
      </div>
      <div className={RIGHT}>
        <div className="hidden lg:block">
          <Tagline internal={internal} />
        </div>
        <ol className="mt-3 space-y-1.5 rounded-2xl border-2 border-garden-ink bg-garden-cream px-3 py-2.5 lg:mt-3" data-testid="gt-rules">
          {RULES.map(([k, v], i) => (
            <li key={k} className="flex items-start gap-2 text-[14px] font-bold leading-snug">
              <span aria-hidden className="mt-px grid h-6 w-6 flex-none place-items-center rounded-full border-2 border-garden-ink bg-garden-sun text-[13px] font-black">
                {i + 1}
              </span>
              <span>
                <b className="font-black">{k}</b> {v}
              </span>
            </li>
          ))}
        </ol>
        <h2 className="mt-3 text-[13px] font-black uppercase tracking-[0.12em] text-garden-coral-text">Choose who plays</h2>
        <button type="button" className={`${BTN_MAIN} mt-1.5 w-full justify-start gap-2.5 px-3`} onClick={() => onStart({ kind: 'duo' })}>
          <span aria-hidden className="flex -space-x-2">
            <Face p={0} size={28} />
            <Face p={1} size={28} />
          </span>
          <span>2 players · one device</span>
        </button>
        <div className="mt-2.5 rounded-2xl border-2 border-garden-ink bg-garden-cream p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[14px] font-black">
              <Face p={1} face="think" size={26} /> vs Computer
            </span>
            <div role="radiogroup" aria-label="Difficulty" className="flex gap-1.5">
              {(['easy', 'normal'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  role="radio"
                  aria-checked={level === lv}
                  onClick={() => setLevel(lv)}
                  className={`min-h-11 min-w-[72px] rounded-full border-2 border-garden-ink px-3 text-sm font-extrabold ${level === lv ? 'bg-garden-ink text-garden-cream' : 'bg-garden-paper text-garden-ink'}`}
                >
                  {lv === 'easy' ? 'Easy' : 'Normal'}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className={`${BTN} mt-2 w-full`} onClick={() => onStart({ kind: 'cpu', level })}>
            Play the computer
          </button>
        </div>
        {internal && <p className="mt-2 text-center text-[13px] font-bold text-garden-ink-soft">Internal preview · the public page is /garden-turf</p>}
      </div>
    </section>
  )
}

function Tagline({ internal }: { internal: boolean }) {
  return (
    <>
      {internal && <p className="text-[22px] font-black leading-none">Garden Turf</p>}
      <p className="text-[17px] font-black leading-snug lg:text-[22px]">Fence in more flowers than your rival.</p>
      <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-extrabold">
        <ShapeBadge p={0} size={18} /> Mallang <span className="text-garden-ink-soft">vs</span> <ShapeBadge p={1} size={18} /> Tori
      </p>
    </>
  )
}

// ---------------------------------------------------------------------------
// 판
// ---------------------------------------------------------------------------

/** 한 편 말만 있는 영역 칸 → 그 편(확정된 땅). 끝난 판이면 전부. */
function sealedTurf(s: TurfState): (Player | null)[] {
  const t = territory(s)
  return Array.from(t.region, (r) => (t.owner[r] === 0 || t.owner[r] === 1 ? (t.owner[r] as Player) : null))
}

/** 첫 수 안내: 고를 칸 — 갈 수 있는 칸 중 판 가운데에 가장 가까운 칸(제자리 제외). */
function hintTile(s: TurfState, piece: number): Cell {
  const mid = (N - 1) / 2
  const d = (c: Cell) => Math.abs(Math.floor(c / N) - mid) + Math.abs((c % N) - mid)
  const opts = reachable(s, piece).filter((c) => c !== s.pieces[piece])
  return opts.sort((a, b) => d(a) - d(b) || a - b)[0] ?? s.pieces[piece]
}

type Entry = { s: TurfState; m: TurfMove | null; from: Cell | null }
/**
 * 연출 상태(카드 770) — 엔진 상태(hist·pending)와 따로 둔다. '어떻게 보여 줄지'만 담고, 판정·컴퓨터 수·이벤트는 이 값을 읽지 않는다.
 * lead = 마지막 수의 땅 물결 시작(ms, 판 끝 연출이 그때 시작), prior = 마지막 수 전에 이미 보이던 땅.
 */
type Feel = {
  hops?: Record<number, { from: Cell; n: number; lead: number }>
  grow?: { edge: number; at: number; key: number }
  trailAt?: number
  seal?: SealLayer[]
  lead?: number
  prior?: ReadonlySet<Cell>
}
type Press = { kind: 'tap'; id: number; x0: number; y0: number; cell: Cell; cancelled: boolean } | { kind: 'fence'; id: number; x0: number; y0: number; st: FencePress }

function Play({ mode, track, sound, onMenu, onAgain }: { mode: Mode; track: boolean; sound: Sound; onMenu: () => void; onAgain: () => void }) {
  const [hist, setHist] = useState<Entry[]>(() => [{ s: initialState(), m: null, from: null }])
  const [selected, setSelected] = useState<number | null>(null)
  const [pending, setPending] = useState<{ piece: number; to: Cell } | null>(null)
  const [preview, setPreview] = useState<Side | null>(null)
  const [blocked, setBlocked] = useState<Side | null>(null)
  const [confirm, setConfirm] = useState<'restart' | 'menu' | null>(null)
  const press = useRef<Press | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [feel, setFeel] = useState<Feel>({})
  const feelKey = useRef(0)
  /** 결과 머리를 띄웠는가 — 판이 끝나면 연출 뒤(finale.sheetAt)에 켜진다. */
  const [sheet, setSheet] = useState(false)
  const { reduced, reducedRef } = useReducedMotion()
  const { play, warm, muted, toggleMuted } = sound
  const mutedRef = useRef(muted)
  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  /** 효과음 한 칸 + 진동(음소거면 진동도 0, 탭이 숨으면 둘 다 버린다 — 돌아올 때 한꺼번에 나지 않게). */
  const fire = useCallback(
    (c: Cue) => {
      if (typeof document !== 'undefined' && document.hidden) return
      play(c.sfx, c.pitch !== undefined ? { pitch: c.pitch } : undefined)
      if (c.buzz !== undefined && !mutedRef.current && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(c.buzz)
    },
    [play],
  )
  /** 걸어 둔 소리 시간표(되돌리기·언마운트면 남은 것을 버린다). */
  const cueStops = useRef<(() => void)[]>([])
  const stopCues = () => {
    cueStops.current.forEach((f) => f())
    cueStops.current = []
  }
  useEffect(() => () => cueStops.current.forEach((f) => f()), [])

  /**
   * 수 하나가 엔진에 들어간 뒤의 연출(화면·소리만): 울타리 자라기·새 땅 물결·'+N'·소리 시간표. 컴퓨터 수는 고른 말을 먼저 들어 올린 뒤 뛴다.
   * before·after·m은 엔진이 이미 정한 값 — 여기서는 읽기만 한다.
   */
  const afterMove = useCallback(
    (before: TurfState, after: TurfState, m: TurfMove, who: 'human' | 'cpu') => {
      const calm = reducedRef.current
      const from = before.pieces[m.piece]
      const t = moveTimes(N, from, m.to, who, calm)
      const ended = result(after).over
      const seals = ended ? [] : newSeals(before, after)
      const key = ++feelKey.current
      setFeel((f) => ({
        hops: who === 'cpu' ? { ...f.hops, [m.piece]: { from, n: (f.hops?.[m.piece]?.n ?? 0) + 1, lead: FEEL.cueMs } } : f.hops,
        grow: { edge: m.fence, at: t.fenceAt, key },
        trailAt: who === 'cpu' ? t.landAt : undefined,
        // 앞 수의 물결·'+N'은 이번 수가 땅을 얻든 말든 그대로 둔다(컴퓨터가 450ms 뒤에 두면 큰 땅 물결·'+N'이 중간에 잘렸다)
        seal: seals.length > 0 ? stackSeals(f.seal, { ...sealView(seals, t.sealAt), key }) : f.seal,
        lead: t.sealAt,
        prior: ended ? sealedCells(before) : undefined,
      }))
      cueStops.current.push(runCues(moveCues(t, who, seals, mode.kind === 'cpu', calm), fire))
    },
    [fire, mode.kind, reducedRef],
  )

  const cur = hist[hist.length - 1]
  const s = cur.s
  const res = useMemo(() => result(s), [s])
  const over = res.over
  const cpu = mode.kind === 'cpu'
  const cpuTurn = cpu && s.turn === 1 && !over
  const humanTurn = !over && !cpuTurn
  const names: [string, string] = cpu ? ['You', 'Tori'] : [SIDES[0].name, SIDES[1].name]

  // 분석 이벤트(#343): 판마다 시작·결과·Copy 1회 — useTurfEvents
  const copied = useTurfEvents({ track, mode, ply: s.ply, over, winner: res.winner })

  // 컴퓨터 차례: '생각 중'을 먼저 그린 뒤 계산(수 ms) → 둔다. 수 고르기·두는 시각은 예전 그대로이고, 연출(afterMove)은 둔 뒤에 화면에만 얹는다.
  useEffect(() => {
    if (mode.kind !== 'cpu' || s.turn !== 1 || over) return
    const t = window.setTimeout(() => {
      const m = chooseMove(s, mode.level, { rng: Math.random })
      if (!m) return
      const next = applyMove(s, m)
      setHist((h) => [...h, { s: next, m, from: s.pieces[m.piece] }])
      afterMove(s, next, m, 'cpu')
    }, CPU_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [s, mode, over, afterMove])

  const movable = useMemo(() => {
    const set = new Set<number>()
    if (humanTurn) for (const m of legalMoves(s)) set.add(m.piece)
    return set
  }, [s, humanTurn])
  const reach = useMemo(() => (selected !== null && humanTurn && !pending ? reachable(s, selected) : []), [s, selected, humanTurn, pending])
  const open = pending ? openSides(s, pending.to) : []
  const phase: 'pick' | 'move' | 'fence' | 'cpu' | 'over' = over ? 'over' : cpuTurn ? 'cpu' : pending ? 'fence' : selected !== null ? 'move' : 'pick'
  /** 첫 판 안내: 말랑이의 첫 수 동안만(저장 없이 매 판 — 한 수면 끝난다). */
  const coach = s.ply === 0 && humanTurn

  const clearInput = () => {
    setSelected(null)
    setPending(null)
    setPreview(null)
    setBlocked(null)
    press.current = null
  }
  // 끝난 판은 되돌리지 않는다(예전처럼 — 연출 중에도 버튼은 보이되 꺼 둔다)
  const canUndo = over ? false : cpu ? !cpuTurn && hist.some((e, i) => i < hist.length - 1 && e.s.turn === 0) : hist.length > 1
  const undo = () => {
    clearInput()
    stopCues()
    setFeel({})
    setHist((h) => {
      // 2인: 한 수만. 컴퓨터전: 내 마지막 수 직전(말랑이 차례였던 마지막 상태)으로
      if (!cpu) return h.length > 1 ? h.slice(0, -1) : h
      for (let i = h.length - 2; i >= 0; i--) if (h[i].s.turn === 0) return h.slice(0, i + 1)
      return h
    })
  }
  const moveBack = () => {
    if (pending) {
      // 말이 원래 칸으로 뛰어 돌아간다(화면만)
      const back = { from: pending.to, lead: 0 }
      setFeel((f) => ({ ...f, hops: { ...f.hops, [pending.piece]: { ...back, n: (f.hops?.[pending.piece]?.n ?? 0) + 1 } } }))
      play('move')
    }
    setPending(null)
    setPreview(null)
    setBlocked(null)
  }
  /** Restart·Menu: 둔 수가 있으면 한 번 묻는다(혹평 #5). 끝난 판(결과 연출 중)은 잃을 것이 없어 바로 — 예약된 결과·소리는 판이 사라지며 취소된다. */
  const ask = (what: 'restart' | 'menu') => {
    if (s.ply === 0 || over) {
      if (what === 'restart') onAgain()
      else onMenu()
      return
    }
    clearInput()
    setConfirm(what)
  }

  const toBoard = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect()
    const k = B / r.width
    return { x: (clientX - r.left) * k, y: (clientY - r.top) * k, k }
  }
  const cellAt = (x: number, y: number): Cell | null => {
    const c = Math.floor((x - F) / C)
    const r = Math.floor((y - F) / C)
    return c < 0 || r < 0 || c >= N || r >= N ? null : r * N + c
  }
  const showSide = (side: Side | null) => {
    if (side !== null && !open.includes(side)) {
      if (side !== blocked) play('mismatch') // 막힌 변: 낮게 내려가는 소리
      setPreview(null)
      setBlocked(side)
    } else {
      setPreview(side)
      setBlocked(null)
    }
  }

  const tapCell = (cell: Cell) => {
    if (selected !== null && reach.includes(cell)) {
      const from = s.pieces[selected]
      setPending({ piece: selected, to: cell })
      setSelected(null)
      // 뛰기(화면만): 출발 칸 → 고른 칸. 뜰 때 뿅, 내려앉을 때 쿵(움직임 줄이기면 뿅만)
      setFeel((f) => ({ ...f, hops: { ...f.hops, [selected]: { from, n: (f.hops?.[selected]?.n ?? 0) + 1, lead: 0 } } }))
      const landAt = reducedRef.current ? 0 : FEEL.squashMs + hopMotion(N, from, cell).flightMs
      fire({ at: 0, sfx: 'merge', pitch: 0.8, buzz: 10 })
      if (landAt > 0) cueStops.current.push(runCues([{ at: landAt, sfx: 'move' }], fire))
      return
    }
    const i = s.pieces.indexOf(cell)
    if (i !== -1 && PIECE_OWNER[i] === s.turn && movable.has(i)) {
      if (i !== selected) play('flip') // 말 집기: 작은 똑
      setSelected(i)
    } else setSelected(null)
  }

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!humanTurn || confirm !== null || press.current !== null) return
    warm() // 사용자 입력 안에서 소리 장치를 깨운다(만들기는 모드 버튼에서 미리)
    const b = toBoard(e.clientX, e.clientY)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    if (!pending) {
      const cell = cellAt(b.x, b.y)
      if (cell === null) return
      press.current = { kind: 'tap', id: e.pointerId, x0: e.clientX, y0: e.clientY, cell, cancelled: false }
      return
    }
    let start: Side | null = null
    let near = DOT_HIT_PX
    for (const side of open) {
      const [mx, my] = sideMid(pending.to, side)
      const d = Math.hypot(mx - b.x, my - b.y) / b.k
      if (d <= near) {
        near = d
        start = side
      }
    }
    if (start === null) start = wedgeSide((b.x - cellCx(pending.to)) / C, (b.y - cellCy(pending.to)) / C)
    const st = fencePressStart(start)
    press.current = { kind: 'fence', id: e.pointerId, x0: e.clientX, y0: e.clientY, st }
    showSide(st.side)
  }
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'tap') {
      if (Math.hypot(dx, dy) >= TAP_PX) pr.cancelled = true
      return
    }
    pr.st = fencePressMove(pr.st, dx, dy)
    showSide(pr.st.side)
  }
  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    press.current = null
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'tap') {
      if (!pr.cancelled && Math.hypot(dx, dy) < TAP_PX) tapCell(pr.cell)
      return
    }
    const side = fencePressMove(pr.st, dx, dy).side
    setPreview(null)
    if (side === null || !pending) return
    if (!open.includes(side)) {
      setBlocked(side)
      return
    }
    setBlocked(null)
    const m: TurfMove = { piece: pending.piece, to: pending.to, fence: cellSides(N, pending.to)[side]! }
    setHist((h) => [...h, { s: applyMove(h[h.length - 1].s, m), m, from: h[h.length - 1].s.pieces[m.piece] }])
    setPending(null)
    afterMove(s, applyMove(s, m), m, 'human')
  }
  const onCancel = () => {
    press.current = null
    setPreview(null)
  }

  const turf = useMemo(() => sealedTurf(s), [s])
  const near = useMemo(() => nearFlowers(s), [s])
  const leanMap = useMemo(() => (s.ply > 0 ? flowerLean(s) : null), [s])
  const final = useMemo(() => (over ? { labels: regionLabels(s), region: territory(s).region } : null), [s, over])

  // 판 끝(카드 770): 결과 이벤트는 끝난 수에서 바로(useTurfEvents), 승패 연출·소리·결과 머리는 시간표대로.
  // 판이 다시 열리거나(Restart·Again·Menu = 이 Play가 사라짐) 연출 중 화면이 바뀌면 effect 정리가 남은 예약을 버린다.
  const outcome: Outcome = useMemo(() => outcomeOf(cpu, res.winner), [cpu, res.winner])
  const finale = useMemo(() => (over ? finalePlan(s, outcome, feel.lead ?? 0, reduced, feel.prior) : null), [over, s, outcome, feel.lead, feel.prior, reduced])
  useEffect(() => {
    if (!finale) {
      setSheet(false)
      return
    }
    const stop = runCues(finaleCues(finale), fire)
    const stopSheet = scheduleSheet(() => setSheet(true), finale.sheetAt)
    return () => {
      stop()
      stopSheet()
    }
  }, [finale, fire])
  /** 결과 머리·발을 보이는가: 연출 뒤(움직임 줄이기면 바로). */
  const showResult = over && (sheet || finale?.sheetAt === 0)

  const faces: [Face, Face] = over
    ? resultFaces(res.winner)
    : cpuTurn
      ? ['idle', 'think']
      : ['idle', 'idle']

  // 첫 수 안내 그림: 말 고르기 → 칸 → 울타리 끌기
  let finger: Finger | null = null
  if (coach && confirm === null) {
    if (phase === 'pick') {
      const c = s.pieces[0]
      finger = { x: cellCx(c) + 6, y: cellCy(c) + 8, rings: true }
    } else if (phase === 'move' && selected !== null) {
      const hint = hintTile(s, selected)
      finger = { x: cellCx(hint) + 6, y: cellCy(hint) + 8 }
    } else if (phase === 'fence' && pending && preview === null) {
      const side = open.includes(2) ? 2 : open[0]
      const d: [number, number][] = [
        [0, -40],
        [40, 0],
        [0, 40],
        [-40, 0],
      ]
      if (side !== undefined) finger = { x: cellCx(pending.to), y: cellCy(pending.to), drag: d[side] }
    }
  }

  const fx: TurfFx = { calm: reduced, hops: feel.hops, grow: feel.grow, trailAt: feel.trailAt, seal: feel.seal, finale: finale ?? undefined }
  const view: TurfView = {
    s,
    turf,
    reach,
    selected,
    pending,
    open: pending ? [0, 1, 2, 3].filter((k) => cellSides(N, pending.to)[k] !== null && open.includes(k as Side)) as Side[] : [],
    preview,
    turnOf: humanTurn ? s.turn : null,
    faces,
    over,
    last: cur.m && cur.from !== null && !pending && !over ? { from: cur.from, to: cur.m.to, fence: cur.m.fence } : null,
    labels: final?.labels,
    region: final?.region,
    finger,
    lean: over ? null : leanMap,
    fx,
  }

  const who = names[s.turn]
  const guide: [string, string] =
    phase === 'cpu'
      ? ['Tori is thinking…', '']
      : phase === 'pick'
        ? [
            cpu ? 'Your turn — tap a blue Mallang' : `${who}'s turn — tap ${s.turn === 0 ? 'a blue Mallang' : 'an orange Tori'}`,
            '',
          ]
        : phase === 'move'
          ? ['Tap a blue tile — or the piece again to stay', '']
          : phase === 'fence'
            ? [
                'Tap a yellow dot on the tile edge to fence it',
                blocked !== null ? `The ${SIDE_NAMES[blocked]} side is already closed.` : preview !== null ? `Let go to fence the ${SIDE_NAMES[preview]} side · slide back to cancel` : '',
              ]
            : [outcome.kind === 'draw' ? 'Fenced apart — counting the flowers…' : cpu ? (outcome.kind === 'win' ? 'Fenced apart — your garden blooms!' : 'Fenced apart — Tori’s garden wins this time…') : 'Fenced apart — counting the flowers…', '']

  const board = (
    <TurfBoard
      ref={svgRef}
      view={view}
      label="Garden Turf board"
      className="block h-auto w-full touch-none select-none"
      style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
      data-phase={phase}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onLostPointerCapture={(e) => {
        if (press.current?.id === e.pointerId) onCancel()
      }}
    />
  )

  // 판(가운데 칸)은 끝나기 전후로 같은 자리·같은 요소다(key="board") — 끝나는 순간 판 SVG를 새로 만들면 말·꽃 그림이 한 프레임 비었다(카드 770).
  // 위 칸: 진행 중 = 점수·안내, 끝난 뒤 연출 동안 = 점수·끝 안내, 연출 뒤 = 결과 머리. 아래 칸: 버튼 → 결과 발.
  // 카드 770 D5: 390 폰에서는 첫 3수(ply < 3) 뒤 안내 띠를 접어 판 위 머리를 한 줄 줄인다(끝 연출·lg 오른쪽 칸은 유지).
  const hideGuideMobile = !coach && s.ply >= 3 && !over
  return (
    <section
      aria-label="Garden Turf game"
      data-testid="gt-play"
      data-phase={phase}
      data-turn={s.turn}
      data-ply={s.ply}
      data-result={showResult ? '' : undefined}
      className={`${GRID} lg:grid-rows-[auto_1fr]`}
    >
      <div key="top" className={RIGHT}>
        {showResult ? (
          <ResultHead names={names} res={res} outcome={outcome} calm={reduced} />
        ) : (
          <>
            <ScoreBar names={names} score={res.score} near={near} ply={s.ply} turn={over ? null : s.turn} thinking={cpuTurn} cpuLevel={cpu ? mode.level : null} />
            <div className={hideGuideMobile ? 'hidden lg:my-3 lg:block' : 'my-1.5 lg:my-3'} data-mobile-collapsed={hideGuideMobile ? '' : undefined}>
              {coach ? (
                <Coach phase={phase} cpu={cpu} />
              ) : (
                <div className="flex min-h-11 items-center gap-2" data-testid="gt-guide" aria-live="polite">
                  {(phase === 'pick' || phase === 'move' || phase === 'fence') && (
                    // 매 턴 두 걸음을 늘 함께 보인다(지금 걸음만 칠함) — 이동 뒤 울타리가 온다는 예고(혹평 r5 #1)
                    <span className="flex flex-none items-center gap-0.5" aria-label={phase === 'fence' ? 'Step 2 of 2: fence' : 'Step 1 of 2: move'}>
                      <span className={`rounded-full border-2 px-1.5 py-0.5 text-[13px] font-black ${phase === 'fence' ? 'border-transparent text-garden-ink-soft' : 'border-garden-ink bg-[#cfeeff]'}`}>1 Move</span>
                      <ArrowIcon />
                      <span className={`rounded-full border-2 px-1.5 py-0.5 text-[13px] font-black ${phase === 'fence' ? 'border-garden-ink bg-garden-sun' : 'border-transparent text-garden-ink-soft'}`}>2 Fence</span>
                    </span>
                  )}
                  {/* 한 줄만(혹평 r3 #5): 울타리 단계에서 막힌 변·미리보기 피드백이 있을 때만 그 문장으로 바꾼다 */}
                  <p className="text-[14px] font-extrabold leading-tight lg:text-[15px]">{phase === 'fence' && (blocked !== null || preview !== null) ? guide[1] : guide[0]}</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <div key="board" className={`${showResult ? 'mt-2 lg:mt-0' : hideGuideMobile ? 'mt-1.5 lg:mt-0' : ''} ${LEFT}`}>
        {board}
      </div>
      <div key="foot" className={`${RIGHT} ${showResult ? '' : 'mt-2.5 lg:relative lg:mt-0'}`}>
        {showResult ? (
          <ResultFoot res={res} mode={mode} calm={reduced} onCopied={copied} onAgain={onAgain} onMenu={onMenu} />
        ) : (
          <>
            {/* lg: 소리 버튼(아래 버튼 줄 끝)이 이 줄 오른쪽에 올라온다 — 오른쪽 칸이 좁아 버튼 줄에 두면 혼자 다음 줄로 떨어졌다 */}
            <details className="mb-3 mr-[52px] hidden rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/70 px-3 py-1.5 lg:block">
              <summary className="cursor-pointer text-[13px] font-black">? How to play</summary>
              <ol className="mt-1 space-y-1">
                {RULES.map(([k, v], i) => (
                  <li key={k} className="text-[13px] font-bold leading-snug text-garden-ink-soft">
                    {i + 1}. <b className="font-black text-garden-ink">{k}</b> {v}
                  </li>
                ))}
              </ol>
            </details>
            {confirm ? (
              <div role="dialog" aria-label={confirm === 'restart' ? 'Restart this game?' : 'Leave this game?'} className="rounded-2xl border-2 border-garden-ink bg-garden-cream p-2.5">
                <p className="text-center text-[15px] font-black">{confirm === 'restart' ? 'Restart this game?' : 'Leave this game?'}</p>
                <p className="text-center text-[13px] font-bold text-garden-ink-soft">The fences on this board will be lost.</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className={`${BTN} flex-1 px-2`} onClick={() => setConfirm(null)}>
                    Keep playing
                  </button>
                  <button
                    type="button"
                    className={`${BTN} flex-1 border-garden-coral-text px-2 text-garden-coral-text`}
                    onClick={() => {
                      setConfirm(null)
                      if (confirm === 'restart') onAgain()
                      else onMenu()
                    }}
                  >
                    {confirm === 'restart' ? 'Restart' : 'Leave'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
                {pending && (
                  <button type="button" className={`${PILL} gap-1`} aria-label="↶ Move back" onClick={moveBack}>
                    <UndoIcon />
                    Move back
                  </button>
                )}
                {!pending && (
                  <button type="button" className={`${PILL} gap-1`} aria-label="↶ Undo" onClick={undo} disabled={!canUndo} aria-disabled={!canUndo}>
                    <UndoIcon />
                    Undo
                  </button>
                )}
                <button type="button" className={`${PILL} gap-1`} aria-label="↺ Restart" onClick={() => ask('restart')}>
                  <RestartIcon />
                  Restart
                </button>
                <button type="button" className={PILL} onClick={() => ask('menu')}>
                  Menu
                </button>
                <SoundToggle muted={muted} onClick={toggleMuted} />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}

/** 버튼 화살표 아이콘(카드 770): 웹 글꼴(Nunito latin)에 없는 ↶·↺·→ 글자를 직접 그리면 첫 클릭 Layout에서 시스템 대체 글꼴 찾기(FontCache::FallbackFontForCharacter)가 ~67ms 걸린다. */
function UndoIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  )
}
function RestartIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  )
}
function ArrowIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="flex-none text-garden-ink-soft">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  )
}

/** 소리 켜기·끄기(공용 음소거 minigames:muted — 다른 게임과 같은 값, 새 저장 키 0). 음소거면 진동도 0. */
function SoundToggle({ muted, onClick }: { muted: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${PILL} px-0 lg:absolute lg:-top-1 lg:right-0`} onClick={onClick} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted} data-testid="gt-sound">
      <svg aria-hidden viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M16 8.8a4.6 4.6 0 0 1 0 6.4M18.6 6.4a8 8 0 0 1 0 11.2" />}
      </svg>
    </button>
  )
}

/** 끝난 판 표정: 이긴 편 웃음·진 편 울상, 무승부는 둘 다 보통. 실제 판과 첫 수 안내 예시 판이 같이 쓴다(카드 748 — 예시 판은 상수로 박혀 진 편이 웃었다). */
function resultFaces(winner: Player | null): [Face, Face] {
  if (winner === null) return ['idle', 'idle']
  return winner === 0 ? ['happy', 'sad'] : ['sad', 'happy']
}

/** 첫 수 안내 띠: 세 걸음 중 지금 걸음을 칠한다. 판 위 손가락 그림과 짝. */
function Coach({ phase, cpu }: { phase: string; cpu: boolean }) {
  const steps = [
    ['pick', 'Tap a Mallang to pick it'],
    ['move', 'Tap a blue tile to move there'],
    ['fence', 'Tap a yellow dot to build a fence'],
  ] as const
  const at = steps.findIndex(([k]) => k === phase)
  return (
    <div data-testid="gt-coach" aria-live="polite" className="flex items-stretch gap-2 rounded-2xl border-2 border-garden-ink bg-[#efe6ff] px-2 py-1 lg:flex-col lg:py-1.5">
      <GoalPicture />
      <div className="min-w-0 flex-1">
      {/* 폰: 머리 줄·예시 판은 숨겨 판 위 머리를 줄인다(카드 770 D5) — 지금 걸음 알약 한 줄이 곧 안내 */}
      <p className="hidden text-[13px] font-black text-[#5a34a8] lg:block">{cpu ? 'Your first move' : 'First move — Mallang starts'}</p>
      {/* 폰: 지금 걸음 하나만 한 줄로(11px 보조 줄 제거 — 카드 770 D5). lg: 세 걸음 목록 */}
      {/* rounded-2xl: 폰에서 알약이 줄바꿈돼도 둥근 끝이 글자를 깎지 않게 */}
      <p className="rounded-2xl border-2 border-garden-ink bg-garden-sun px-2.5 py-1 text-[13px] font-black leading-tight lg:hidden" data-testid="gt-coach-step">
        {at + 1}/3 · {steps[Math.max(0, at)][1]}
      </p>
      <ol className="mt-1 hidden gap-1 lg:flex lg:flex-col">
        {steps.map(([k, label], i) => (
          <li
            key={k}
            aria-current={i === at ? 'step' : undefined}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full lg:justify-start lg:px-2.5 lg:py-1 lg:text-[13.5px] border-2 px-1 py-0.5 text-[13px] font-black leading-tight ${i === at ? 'border-garden-ink bg-garden-sun' : i < at ? 'border-transparent bg-garden-cream text-garden-ink-soft line-through' : 'border-transparent bg-garden-cream text-garden-ink-soft'}`}
          >
            <span aria-hidden>{i + 1}</span> <span className="truncate">{label}</span>
          </li>
        ))}
      </ol>
      </div>
    </div>
  )
}

/** 첫 판 안내 그림(규칙 3번): 보통 대 보통 고정 시드로 끝까지 둔 판(상수 GOAL_BOARD) — 갈린 땅 색 + 넓이 숫자, 옆에 한 줄 설명.
 *  예전엔 여기서 AI로 56수를 동기 계산했다(≈183ms, 첫 판이 뜨는 순간 멈춤 — 리뷰 ②). 상수는 demoBoards.test가 재계산과 대조. */
let goalCache: { s: TurfState; turf: (Player | null)[]; region: Int32Array; labels: ReturnType<typeof regionLabels>; score: [number, number]; winner: Player | null } | null = null
function goalBoard() {
  if (goalCache) return goalCache
  const s = decodeBoard(GOAL_BOARD)
  const r = result(s)
  goalCache = { s, turf: sealedTurf(s), region: territory(s).region, labels: regionLabels(s), score: r.score, winner: r.winner }
  return goalCache
}
const GoalPicture = memo(function GoalPicture() {
  const g = useMemo(goalBoard, [])
  return (
    <figure className="hidden flex-none items-center gap-2 lg:flex lg:w-full" data-testid="gt-goal">
      <TurfBoard view={{ s: g.s, turf: g.turf, region: g.region, labels: g.labels, over: true, faces: resultFaces(g.winner) }} label="Example of a finished garden" className="block h-auto w-[76px] flex-none lg:w-[110px]" />
      <figcaption className="w-auto text-[13px] font-extrabold leading-tight">
        Fenced apart = game over. <span className="text-[#5a34a8]">Most flowers wins</span> — here {Math.max(...g.score)} beats {Math.min(...g.score)}.
      </figcaption>
    </figure>
  )
})

/**
 * 점수 칸: 큰 숫자 = 이미 울타리로 내 영역에 넣은 꽃(확정). 둘째 수부터 '+k near'(울타리를 따라 내 말이 더 가까운 꽃, 추정)를 작게.
 * 첫 수 전에는 양쪽이 같은 추정이라 숨긴다(#331 ④). 끝나면 결과 패널의 확정값.
 */
function ScoreBar({ names, score, near, ply, turn, thinking, cpuLevel }: { names: [string, string]; score: [number, number]; near: [number, number]; ply: number; turn: Player | null; thinking: boolean; cpuLevel: Difficulty | null }) {
  return (
    <div className="flex items-stretch gap-2 pt-3 lg:pt-2" data-testid="gt-score">
      {([0, 1] as const).map((p) => {
        const on = turn === p
        return (
          <div
            key={p}
            data-side={p}
            data-active={on ? '' : undefined}
            className={`relative flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl border-garden-ink px-2 pb-1 pt-1.5 ${on ? 'border-[3px] shadow-garden-button' : 'border-2 bg-garden-paper opacity-75'}`}
            style={on ? { background: `color-mix(in srgb, ${SIDES[p].land} 45%, #fff3dc)` } : undefined}
          >
            {/* 배지는 카드 위 테두리에 걸친 탭 — 13px로 올려도 아래 끝이 이름 줄 위에서 멈춘다(카드 770 D5) */}
            {on && (
              <span className="absolute -top-[18px] left-2 rounded-full border-2 border-garden-ink bg-garden-sun px-1.5 text-[13px] font-black uppercase leading-[16px] tracking-tight" data-testid="gt-turn-tag">
                {thinking ? 'thinking…' : names[p] === 'You' ? 'your turn' : 'to move'}
              </span>
            )}
            <Face p={p} face={p === 1 && thinking ? 'think' : 'idle'} size={34} />
            <div className="min-w-0 leading-tight">
              {/* 1366 오른쪽 칸은 카드 폭이 좁아 'Tori · Normal'이 잘렸다(#433) — 잘라 숨기지 말고 난이도를 다음 줄로(lg는 늘 둘째 줄, 가운뎃점 없이) */}
              <p className="flex flex-wrap items-center gap-x-1 text-[13px] font-black">
                <ShapeBadge p={p} size={14} />
                {names[p]}
                {p === 1 && cpuLevel && (
                  <span className="whitespace-nowrap text-[13px] font-bold text-garden-ink-soft lg:w-full">
                    <span className="lg:hidden">· </span>
                    {cpuLevel === 'easy' ? 'Easy' : 'Normal'}
                  </span>
                )}
              </p>
              <p className="flex items-center gap-1 text-[13px] font-bold text-garden-ink-soft" title="Flowers already fenced into this side's patches">
                <FlowerIcon size={15} />
                <b className="text-[17px] font-black text-garden-ink" data-testid={`gt-score-${p}`}>{score[p]}</b>
                <span>{score[p] === 1 ? 'flower' : 'flowers'}</span>
              </p>
              {ply > 0 && near[p] > score[p] && (
                <p className="text-[13px] font-bold leading-tight text-garden-ink-soft" data-testid={`gt-near-${p}`} title="Open flowers this side's pieces are closer to">
                  +{near[p] - score[p]} likely (ringed)
                </p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** 0 → 목표까지 세어 올라가는 숫자(줄이기 설정이면 바로 목표). */
function useCountUp(target: number, ms = 900): number {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setV(target)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms)
      setV(Math.round(target * (1 - (1 - k) * (1 - k))))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

function FinalScore({ p, name, score, win }: { p: Player; name: string; score: number; win: boolean }) {
  const v = useCountUp(score)
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border-2 border-garden-ink px-2 py-1 ${win ? 'bg-garden-sun' : 'bg-garden-paper'}`} style={win ? undefined : { background: `color-mix(in srgb, ${SIDES[p].land} 35%, #fffaf0)` }}>
      <ShapeBadge p={p} size={18} />
      <span className="min-w-0 truncate text-[13px] font-extrabold">{name}</span>
      <span className="ml-auto"><FlowerIcon size={20} /></span>
      <span className="text-[28px] font-black leading-none tabular-nums" data-testid={`gt-final-${p}`} aria-label={`${name} ${score} flowers`}>
        {v}
      </span>
    </div>
  )
}

/** 결과 머리 색(카드 770): 이김 = 해바라기 노랑, 짐 = 저녁 라벤더(판의 시든 땅·흐림과 짝), 비김 = 크림. 정원 토큰만(하드코딩 색 0). */
const HEAD_TONE: Record<Outcome['kind'], string> = {
  win: 'border-garden-ink/35 bg-garden-sunflower/45',
  lose: 'border-garden-ink/35 bg-garden-lavender/35',
  draw: 'border-garden-ink/30 bg-garden-cream',
}

/** 결과 머리(판 위 / lg 오른쪽 칸): 승패 + 한 줄 + 세어 올라가는 넓이. 판의 승패 연출 뒤에 떠오른다. */
function ResultHead({ names, res, outcome, calm }: { names: [string, string]; res: ReturnType<typeof result>; outcome: Outcome; calm: boolean }) {
  const { winner, score } = res
  const title = winner === null ? "It's a draw" : names[winner] === 'You' ? 'You win!' : `${names[winner]} wins!`
  return (
    <div role="region" aria-label="Result" data-outcome={outcome.kind} className={`pt-1 lg:pt-0 ${calm ? '' : 'gtx-rise'}`}>
      <div className={`-mx-1 flex items-center gap-2 rounded-2xl border-2 px-2 py-1 ${HEAD_TONE[outcome.kind]}`}>
        {winner !== null && (
          <span className="relative flex flex-none">
            <Face p={winner} face="happy" size={36} />
            {/* 컴퓨터에 졌으면 말랑이 시무룩한 얼굴을 곁에 — 누가 졌는지 얼굴로도 */}
            {outcome.kind === 'lose' && (
              <span className="absolute -bottom-1 -right-3">
                <Face p={0} face="sad" size={22} />
              </span>
            )}
          </span>
        )}
        <div className={`min-w-0 ${outcome.kind === 'lose' ? 'pl-2' : ''}`}>
          <h3 className={`text-[24px] font-black leading-none ${outcome.kind === 'lose' ? 'text-garden-ink-soft' : ''}`} data-testid="gt-result">
            {title}
          </h3>
          <p className="mt-0.5 text-[13.5px] font-bold leading-snug" data-testid="gt-verdict">
            {verdictLine(res, names)}
          </p>
        </div>
      </div>
      <div className="mt-1.5 flex items-stretch gap-2 lg:mt-3 lg:flex-col">
        {([0, 1] as const).map((p) => (
          <FinalScore key={p} p={p} name={names[p]} score={score[p]} win={winner === p} />
        ))}
      </div>
    </div>
  )
}

/** 결과 Copy에 붙는 주소 — 공개 페이지(내부 /tools 판에서 복사해도 같은 주소) + 유입 태그(#344). */
const SHARE_URL = tagShareUrl(`${siteConfig.url}/${TURF_SLUG}`, 'copy')

/** 결과 발(판 아래 / lg 오른쪽 칸): 범례 + 공유 문구 + Copy·Again·Change mode. */
function ResultFoot({ res, mode, calm, onCopied, onAgain, onMenu }: { res: ReturnType<typeof result>; mode: Mode; calm: boolean; onCopied: () => void; onAgain: () => void; onMenu: () => void }) {
  const [copied, setCopied] = useState(false)
  const share = shareLine(res.score, mode)
  return (
    <div className={`mt-2 lg:mt-3 ${calm ? '' : 'gtx-rise'}`}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] font-bold text-garden-ink-soft">
        <span className="flex items-center gap-1">
          <Swatch p={0} /> Mallang’s turf
        </span>
        <span className="flex items-center gap-1">
          <Swatch p={1} /> Tori’s turf
        </span>
        <span className="flex items-center gap-1">
          <Swatch p={null} /> nobody’s (no piece) · <FlowerIcon size={13} /> = 1 point
        </span>
      </p>
      <p className="mt-1.5 flex items-center gap-2 rounded-xl bg-garden-cream px-3 py-1.5 text-[13.5px] font-extrabold">
        <span aria-hidden className="text-[13px] font-black uppercase tracking-[0.08em] text-garden-coral-text">Share</span>
        <span data-testid="gt-share">{share}</span>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`${BTN} px-2`}
          onClick={() => {
            void navigator.clipboard?.writeText(`${share}\n${SHARE_URL}`).then(
              () => {
                setCopied(true)
                onCopied() // share_copy: 복사 성공만, 판마다 1회
              },
              () => setCopied(false),
            )
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" className={`${BTN_MAIN} order-first col-span-2 px-2 text-[18px]`} onClick={onAgain}>
          Again
        </button>
        <button type="button" className={`${BTN} whitespace-nowrap px-2`} onClick={onMenu}>
          Change mode
        </button>
      </div>
    </div>
  )
}

/** 범례 견본: 판과 같은 빗금(말랑이)·점(토리)·빈 땅. */
function Swatch({ p }: { p: Player | null }) {
  return (
    <svg width={18} height={14} viewBox="0 0 18 14" aria-hidden className="flex-none">
      <rect x={1} y={1} width={16} height={12} rx={3} fill={p === null ? '#f6efdc' : SIDES[p].land} stroke={p === null ? '#c9bda0' : SIDES[p].stroke} strokeWidth={2} />
      {p === 0 && <path d="M4 12 L12 2 M9 12 L16 4" stroke={SIDES[0].stroke} strokeWidth={1.6} strokeOpacity={0.6} />}
      {p === 1 && [5, 9, 13].map((x) => <circle key={x} cx={x} cy={7} r={1.4} fill={SIDES[1].stroke} fillOpacity={0.7} />)}
    </svg>
  )
}

/** 꽃 한 송이(점수 단위) — 판의 꽃 칸과 같은 그림. */
function FlowerIcon({ size = 16 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- 정적 내보내기, 작은 아이콘
  return <img src="/art/plop-flower.webp" alt="" width={size} height={Math.round(size * 1.08)} className="inline-block flex-none object-contain" style={{ width: size, height: Math.round(size * 1.08) }} />
}
