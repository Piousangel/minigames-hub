'use client'

/**
 * Garden Turf(정원 땅따먹기) — 공개 /garden-turf(#294) + 내부 확인용 /tools/garden-turf(internal). 스펙: docs/team/specs/2026-12-01-garden-turf.md
 * 모드: 한 기기 2인 / vs 컴퓨터(쉬움·보통, 사람 = 말랑이 선공). 저장 없음(새 저장 키를 만들지 않는다).
 * 이벤트(#343): 첫 수 turf_start, 끝 win/lose/draw·finish + 보조, Copy share_copy — 판마다 1회, sendHit 직접(recordResult 안 씀). internal은 0.
 * 결과 Copy(#344): 공유 한 줄 + 공개 주소 /garden-turf?ref=share-copy(메신저 유입은 referrer가 비어 태그로만 보인다). 화면의 공유 줄은 그대로.
 * 입력: ① 내 말 탭 → 하늘색 칸 탭(떼는 순간 확정, 끌면 취소) ② 손잡이 점 탭 또는 누른 채 끌어 변 고르기 → 떼면 울타리.
 * 배치: 폰은 한 줄(점수 → 안내 → 판 → 버튼), lg(1024+)는 판 왼쪽 + 오른쪽 칸(점수·안내·버튼·결과).
 * 결과는 판 아래(옆) 제자리 패널 — 고정 시트를 쓰지 않아 사이트 푸터가 겹치지 않는다(혹평 #2).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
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
import { useTurfEvents } from './useTurfEvents'
import { B, C, F, N, SIDES, TurfBoard, cellCx, cellCy, faceSrc, sideMid, type Face, type Finger, type TurfView } from './TurfBoard'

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

export function GardenTurf({ internal = false }: { internal?: boolean } = {}) {
  const [mode, setMode] = useState<Mode | null>(null)
  const [game, setGame] = useState(0)
  return (
    <div className="mx-auto w-full max-w-[440px] text-garden-ink lg:max-w-[736px]" data-testid="garden-turf">
      {mode === null ? (
        <ModeSelect
          internal={internal}
          onStart={(m) => {
            setMode(m)
            setGame((g) => g + 1)
          }}
        />
      ) : (
        <Play key={game} mode={mode} track={!internal} onMenu={() => setMode(null)} onAgain={() => setGame((g) => g + 1)} />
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
              <span aria-hidden className="mt-px grid h-[22px] w-[22px] flex-none place-items-center rounded-full border-2 border-garden-ink bg-garden-sun text-[12px] font-black">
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
        {internal && <p className="mt-2 text-center text-[12px] font-bold text-garden-ink-soft">Internal preview · the public page is /garden-turf</p>}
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
type Press = { kind: 'tap'; id: number; x0: number; y0: number; cell: Cell; cancelled: boolean } | { kind: 'fence'; id: number; x0: number; y0: number; st: FencePress }

function Play({ mode, track, onMenu, onAgain }: { mode: Mode; track: boolean; onMenu: () => void; onAgain: () => void }) {
  const [hist, setHist] = useState<Entry[]>(() => [{ s: initialState(), m: null, from: null }])
  const [selected, setSelected] = useState<number | null>(null)
  const [pending, setPending] = useState<{ piece: number; to: Cell } | null>(null)
  const [preview, setPreview] = useState<Side | null>(null)
  const [blocked, setBlocked] = useState<Side | null>(null)
  const [confirm, setConfirm] = useState<'restart' | 'menu' | null>(null)
  const press = useRef<Press | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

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

  // 컴퓨터 차례: '생각 중'을 먼저 그린 뒤 계산(수 ms) → 둔다.
  useEffect(() => {
    if (mode.kind !== 'cpu' || s.turn !== 1 || over) return
    const t = window.setTimeout(() => {
      const m = chooseMove(s, mode.level, { rng: Math.random })
      if (m) setHist((h) => [...h, { s: applyMove(s, m), m, from: s.pieces[m.piece] }])
    }, CPU_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [s, mode, over])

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
  const canUndo = cpu ? !cpuTurn && hist.some((e, i) => i < hist.length - 1 && e.s.turn === 0) : hist.length > 1
  const undo = () => {
    clearInput()
    setHist((h) => {
      // 2인: 한 수만. 컴퓨터전: 내 마지막 수 직전(말랑이 차례였던 마지막 상태)으로
      if (!cpu) return h.length > 1 ? h.slice(0, -1) : h
      for (let i = h.length - 2; i >= 0; i--) if (h[i].s.turn === 0) return h.slice(0, i + 1)
      return h
    })
  }
  const moveBack = () => {
    setPending(null)
    setPreview(null)
    setBlocked(null)
  }
  /** Restart·Menu: 둔 수가 있으면 한 번 묻는다(혹평 #5). */
  const ask = (what: 'restart' | 'menu') => {
    if (s.ply === 0) {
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
      setPreview(null)
      setBlocked(side)
    } else {
      setPreview(side)
      setBlocked(null)
    }
  }

  const tapCell = (cell: Cell) => {
    if (selected !== null && reach.includes(cell)) {
      setPending({ piece: selected, to: cell })
      setSelected(null)
      return
    }
    const i = s.pieces.indexOf(cell)
    if (i !== -1 && PIECE_OWNER[i] === s.turn && movable.has(i)) setSelected(i)
    else setSelected(null)
  }

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!humanTurn || confirm !== null || press.current !== null) return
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
  }
  const onCancel = () => {
    press.current = null
    setPreview(null)
  }

  const turf = useMemo(() => sealedTurf(s), [s])
  const near = useMemo(() => nearFlowers(s), [s])
  const leanMap = useMemo(() => (s.ply > 0 ? flowerLean(s) : null), [s])
  const final = useMemo(() => (over ? { labels: regionLabels(s), region: territory(s).region } : null), [s, over])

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
            : ['', '']

  const board = (
    <TurfBoard
      ref={svgRef}
      view={view}
      label="Garden Turf board"
      className={`block h-auto w-full touch-none select-none ${over ? '' : LEFT}`}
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

  if (over) {
    return (
      <section aria-label="Garden Turf game" data-testid="gt-play" data-phase={phase} data-turn={s.turn} data-ply={s.ply} className={`${GRID} lg:grid-rows-[auto_1fr]`}>
        <ResultHead names={names} res={res} />
        <div className={`mt-2 lg:mt-0 ${LEFT}`}>{board}</div>
        <ResultFoot res={res} mode={mode} onCopied={copied} onAgain={onAgain} onMenu={onMenu} />
      </section>
    )
  }

  return (
    <section aria-label="Garden Turf game" data-testid="gt-play" data-phase={phase} data-turn={s.turn} data-ply={s.ply} className={`${GRID} lg:grid-rows-[auto_auto_1fr]`}>
      <div className={RIGHT}>
        <ScoreBar names={names} score={res.score} near={near} ply={s.ply} turn={s.turn} thinking={cpuTurn} cpuLevel={cpu ? mode.level : null} />
      </div>
      <div className={`${RIGHT} my-1.5 lg:my-3`}>
        {coach ? (
          <Coach phase={phase} cpu={cpu} />
        ) : (
          <div className="flex min-h-11 items-center gap-2" data-testid="gt-guide" aria-live="polite">
            {(phase === 'pick' || phase === 'move' || phase === 'fence') && (
              // 매 턴 두 걸음을 늘 함께 보인다(지금 걸음만 칠함) — 이동 뒤 울타리가 온다는 예고(혹평 r5 #1)
              <span className="flex flex-none items-center gap-0.5" aria-label={phase === 'fence' ? 'Step 2 of 2: fence' : 'Step 1 of 2: move'}>
                <span className={`rounded-full border-2 px-1.5 py-0.5 text-[11.5px] font-black ${phase === 'fence' ? 'border-transparent text-garden-ink-soft' : 'border-garden-ink bg-[#cfeeff]'}`}>1 Move</span>
                <span aria-hidden className="text-[11px] font-black text-garden-ink-soft">→</span>
                <span className={`rounded-full border-2 px-1.5 py-0.5 text-[11.5px] font-black ${phase === 'fence' ? 'border-garden-ink bg-garden-sun' : 'border-transparent text-garden-ink-soft'}`}>2 Fence</span>
              </span>
            )}
            {/* 한 줄만(혹평 r3 #5): 울타리 단계에서 막힌 변·미리보기 피드백이 있을 때만 그 문장으로 바꾼다 */}
            <p className="text-[15px] font-extrabold leading-tight">{phase === 'fence' && (blocked !== null || preview !== null) ? guide[1] : guide[0]}</p>
          </div>
        )}
      </div>
      {board}
      <div className={`${RIGHT} mt-2.5 lg:mt-0`}>
        <details className="mb-3 hidden rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/70 px-3 py-1.5 lg:block">
          <summary className="cursor-pointer text-[13px] font-black">? How to play</summary>
          <ol className="mt-1 space-y-1">
            {RULES.map(([k, v], i) => (
              <li key={k} className="text-[12.5px] font-bold leading-snug text-garden-ink-soft">
                {i + 1}. <b className="font-black text-garden-ink">{k}</b> {v}
              </li>
            ))}
          </ol>
        </details>
        {confirm ? (
          <div role="dialog" aria-label={confirm === 'restart' ? 'Restart this game?' : 'Leave this game?'} className="rounded-2xl border-2 border-garden-ink bg-garden-cream p-2.5">
            <p className="text-center text-[15px] font-black">{confirm === 'restart' ? 'Restart this game?' : 'Leave this game?'}</p>
            <p className="text-center text-[12.5px] font-bold text-garden-ink-soft">The fences on this board will be lost.</p>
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
              <button type="button" className={PILL} onClick={moveBack}>
                ↶ Move back
              </button>
            )}
            {!pending && (
              <button type="button" className={PILL} onClick={undo} disabled={!canUndo} aria-disabled={!canUndo}>
                ↶ Undo
              </button>
            )}
            <button type="button" className={PILL} onClick={() => ask('restart')}>
              ↺ Restart
            </button>
            <button type="button" className={PILL} onClick={() => ask('menu')}>
              Menu
            </button>
          </div>
        )}
      </div>
    </section>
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
    <div data-testid="gt-coach" aria-live="polite" className="flex items-stretch gap-2 rounded-2xl border-2 border-garden-ink bg-[#efe6ff] px-2 py-1.5 lg:flex-col">
      <GoalPicture />
      <div className="min-w-0 flex-1">
      {/* 폰: 머리 줄은 숨김(360×740에서 Restart가 첫 화면 밖으로 밀림) — 걸음 알약이 곧 안내 */}
      <p className="hidden text-[12.5px] font-black text-[#5a34a8] lg:block">{cpu ? 'Your first move' : 'First move — Mallang starts'}</p>
      {/* 폰: 지금 걸음 하나만 온전한 문장으로(칩 셋은 잘렸다 — 혹평 r3 #5). lg: 세 걸음 목록 */}
      {/* rounded-2xl: 폰에서 알약이 3~4줄로 접히면 rounded-full의 둥근 끝이 첫 글자('1/3'의 1)·줄 끝 글자를 깎았다(#433) */}
      <p className="rounded-2xl border-2 border-garden-ink bg-garden-sun px-2.5 py-0.5 text-[13px] font-black leading-tight lg:hidden" data-testid="gt-coach-step">
        {at + 1}/3 · {steps[Math.max(0, at)][1]}
        {at < 2 && <span className="block text-[11px] font-bold text-garden-ink-soft">next: {steps[at + 1][1].toLowerCase()}</span>}
      </p>
      <ol className="mt-1 hidden gap-1 lg:flex lg:flex-col">
        {steps.map(([k, label], i) => (
          <li
            key={k}
            aria-current={i === at ? 'step' : undefined}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full lg:justify-start lg:px-2.5 lg:py-1 lg:text-[13.5px] border-2 px-1 py-0.5 text-[12px] font-black leading-tight ${i === at ? 'border-garden-ink bg-garden-sun' : i < at ? 'border-transparent bg-garden-cream text-garden-ink-soft line-through' : 'border-transparent bg-garden-cream text-garden-ink-soft'}`}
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
function GoalPicture() {
  const g = useMemo(goalBoard, [])
  return (
    <figure className="flex flex-none items-center gap-2 lg:w-full" data-testid="gt-goal">
      <TurfBoard view={{ s: g.s, turf: g.turf, region: g.region, labels: g.labels, over: true, faces: resultFaces(g.winner) }} label="Example of a finished garden" className="block h-auto w-[76px] flex-none lg:w-[110px]" />
      <figcaption className="w-[92px] text-[11.5px] font-extrabold leading-tight lg:w-auto lg:text-[13px]">
        Fenced apart = game over. <span className="text-[#5a34a8]">Most flowers wins</span> — here {Math.max(...g.score)} beats {Math.min(...g.score)}.
      </figcaption>
    </figure>
  )
}

/**
 * 점수 칸: 큰 숫자 = 이미 울타리로 내 영역에 넣은 꽃(확정). 둘째 수부터 '+k near'(울타리를 따라 내 말이 더 가까운 꽃, 추정)를 작게.
 * 첫 수 전에는 양쪽이 같은 추정이라 숨긴다(#331 ④). 끝나면 결과 패널의 확정값.
 */
function ScoreBar({ names, score, near, ply, turn, thinking, cpuLevel }: { names: [string, string]; score: [number, number]; near: [number, number]; ply: number; turn: Player | null; thinking: boolean; cpuLevel: Difficulty | null }) {
  return (
    <div className="flex items-stretch gap-2 pt-2 lg:pt-0" data-testid="gt-score">
      {([0, 1] as const).map((p) => {
        const on = turn === p
        return (
          <div
            key={p}
            data-side={p}
            data-active={on ? '' : undefined}
            className={`relative flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl border-garden-ink px-2 py-1 ${on ? 'border-[3px] shadow-garden-button' : 'border-2 bg-garden-paper opacity-75'}`}
            style={on ? { background: `color-mix(in srgb, ${SIDES[p].land} 45%, #fff3dc)` } : undefined}
          >
            {/* 배지는 카드 위 테두리에 걸친 탭 — 아래 끝이 이름 줄 위에서 멈춘다(예전 -top-2.5는 'You'를 덮음, #433). 자리 차지 0이라 판·버튼 위치 불변 */}
            {on && (
              <span className="absolute -top-[15px] left-2 rounded-full border-2 border-garden-ink bg-garden-sun px-1.5 text-[10.5px] font-black uppercase leading-[14px] tracking-wide" data-testid="gt-turn-tag">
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
                  <span className="whitespace-nowrap text-[11px] font-bold text-garden-ink-soft lg:w-full">
                    <span className="lg:hidden">· </span>
                    {cpuLevel === 'easy' ? 'Easy' : 'Normal'}
                  </span>
                )}
              </p>
              <p className="flex items-center gap-1 text-[12px] font-bold text-garden-ink-soft" title="Flowers already fenced into this side's patches">
                <FlowerIcon size={15} />
                <b className="text-[17px] font-black text-garden-ink" data-testid={`gt-score-${p}`}>{score[p]}</b>
                <span>{score[p] === 1 ? 'flower' : 'flowers'}</span>
              </p>
              {ply > 0 && near[p] > score[p] && (
                <p className="text-[11px] font-bold leading-tight text-garden-ink-soft" data-testid={`gt-near-${p}`} title="Open flowers this side's pieces are closer to">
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

/** 결과 머리(판 위 / lg 오른쪽 칸): 승패 + 한 줄 + 세어 올라가는 넓이. */
function ResultHead({ names, res }: { names: [string, string]; res: ReturnType<typeof result> }) {
  const { winner, score } = res
  const title = winner === null ? "It's a draw" : names[winner] === 'You' ? 'You win!' : `${names[winner]} wins!`
  return (
    <div role="region" aria-label="Result" className={`${RIGHT} pt-2 lg:pt-0`}>
      <div className="flex items-center gap-2">
        {winner !== null && <Face p={winner} face="happy" size={36} />}
        <div className="min-w-0">
          <h3 className="text-[24px] font-black leading-none" data-testid="gt-result">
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
function ResultFoot({ res, mode, onCopied, onAgain, onMenu }: { res: ReturnType<typeof result>; mode: Mode; onCopied: () => void; onAgain: () => void; onMenu: () => void }) {
  const [copied, setCopied] = useState(false)
  const share = shareLine(res.score, mode)
  return (
    <div className={`${RIGHT} mt-2 lg:mt-3`}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] font-bold text-garden-ink-soft">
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
        <span aria-hidden className="text-[11px] font-black uppercase tracking-[0.1em] text-garden-coral-text">Share</span>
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
