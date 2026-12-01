'use client'

/**
 * Garden Turf(정원 땅따먹기) 비공개 프로토 — /tools/garden-turf. 스펙: docs/team/specs/2026-12-01-garden-turf.md
 * 모드: 한 기기 2인 / vs 컴퓨터(쉬움·보통, 사람 = 말랑이 선공). 저장 없음(새 저장 키를 만들지 않는다).
 * 입력: ① 내 말 탭 → 하늘색 칸 탭(떼는 순간 확정, 끌면 취소) ② 손잡이 점 탭 또는 누른 채 끌어 변 고르기 → 떼면 울타리.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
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
import { chooseMove, mulberry32, type Difficulty } from '@/lib/games/gardenturf/ai'
import { TAP_PX, fencePressMove, fencePressStart, wedgeSide, type FencePress } from '@/lib/games/gardenturf/input'
import { B, C, F, N, SIDES, TurfBoard, cellCx, cellCy, faceSrc, sideMid, type Face, type TurfView } from './TurfBoard'

export const RULES = [
  ['Move', 'one of your 2 pieces up to 2 tiles in a straight line (or stay).'],
  ['Fence', 'one side of the tile it lands on — every turn.'],
  ['Win', 'once fences split you from your rival, your pieces’ patches are your turf. Bigger turf wins.'],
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

export type Mode = { kind: 'duo' } | { kind: 'cpu'; level: Difficulty }

export function GardenTurf() {
  const [mode, setMode] = useState<Mode | null>(null)
  const [game, setGame] = useState(0)
  return (
    <div className="mx-auto w-full max-w-[440px] text-garden-ink">
      {mode === null ? (
        <ModeSelect
          onStart={(m) => {
            setMode(m)
            setGame((g) => g + 1)
          }}
        />
      ) : (
        <Play key={game} mode={mode} onMenu={() => setMode(null)} onAgain={() => setGame((g) => g + 1)} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 모드 선택
// ---------------------------------------------------------------------------

/** 첫 화면 미리보기용 판: 보통 vs 보통 고정 시드로 14수 둔 장면(결정적). */
function previewState(): TurfState {
  const rng = mulberry32(11)
  let s = initialState()
  for (let i = 0; i < 14; i++) {
    const m = chooseMove(s, 'normal', { rng, budgetMs: 1000 })
    if (!m) break
    s = applyMove(s, m)
  }
  return s
}

function ShapeBadge({ p, size = 22 }: { p: Player; size?: number }) {
  const sd = SIDES[p]
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden className="flex-none">
      {p === 0 ? <circle cx={11} cy={11} r={8.5} fill={sd.fill} stroke={sd.stroke} strokeWidth={2.4} /> : <path d="M11 1.8 L20.2 11 L11 20.2 L1.8 11Z" fill={sd.fill} stroke={sd.stroke} strokeWidth={2.4} />}
    </svg>
  )
}

function ModeSelect({ onStart }: { onStart: (m: Mode) => void }) {
  const [level, setLevel] = useState<Difficulty>('easy')
  const demo = useMemo(previewState, [])
  const turf = useMemo(() => sealedTurf(demo), [demo])
  return (
    <section aria-label="Choose a mode" data-testid="gt-menu" className="pt-2">
      <div className="flex items-center gap-3">
        <TurfBoard view={{ s: demo, turf }} label="Garden Turf preview" className="block h-auto w-[118px] flex-none sm:w-[132px]" />
        <div className="min-w-0">
          <h2 className="text-[26px] font-black leading-none">Garden Turf</h2>
          <p className="mt-1 text-[13px] font-bold leading-snug text-garden-ink-soft">Fence off more garden than your rival.</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-extrabold">
            <ShapeBadge p={0} size={18} /> Mallang <span className="text-garden-ink-soft">vs</span> <ShapeBadge p={1} size={18} /> Tori
          </p>
        </div>
      </div>
      <ol className="mt-3 space-y-1.5 rounded-2xl border-2 border-garden-ink bg-garden-cream px-3 py-2.5" data-testid="gt-rules">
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
      <button type="button" className={`${BTN_MAIN} mt-3 w-full`} onClick={() => onStart({ kind: 'duo' })}>
        2 players · one device
      </button>
      <div className="mt-3 rounded-2xl border-2 border-garden-ink bg-garden-cream p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] font-black">vs Computer</span>
          <div role="radiogroup" aria-label="Difficulty" className="flex gap-1.5">
            {(['easy', 'normal'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                role="radio"
                aria-checked={level === lv}
                onClick={() => setLevel(lv)}
                className={`min-h-11 min-w-[76px] rounded-full border-2 border-garden-ink px-3 text-sm font-extrabold ${level === lv ? 'bg-garden-ink text-garden-cream' : 'bg-garden-paper text-garden-ink'}`}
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
      <p className="mt-2 text-center text-[12px] font-bold text-garden-ink-soft">Private prototype · not listed</p>
    </section>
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

type Entry = { s: TurfState; m: TurfMove | null; from: Cell | null }
type Press = { kind: 'tap'; id: number; x0: number; y0: number; cell: Cell; cancelled: boolean } | { kind: 'fence'; id: number; x0: number; y0: number; st: FencePress }

function Play({ mode, onMenu, onAgain }: { mode: Mode; onMenu: () => void; onAgain: () => void }) {
  const [hist, setHist] = useState<Entry[]>(() => [{ s: initialState(), m: null, from: null }])
  const [selected, setSelected] = useState<number | null>(null)
  const [pending, setPending] = useState<{ piece: number; to: Cell } | null>(null)
  const [preview, setPreview] = useState<Side | null>(null)
  const [blocked, setBlocked] = useState<Side | null>(null)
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

  const clearInput = () => {
    setSelected(null)
    setPending(null)
    setPreview(null)
    setBlocked(null)
    press.current = null
  }
  const canUndo = cpu && !cpuTurn && hist.some((e, i) => i < hist.length - 1 && e.s.turn === 0)
  const undo = () => {
    clearInput()
    setHist((h) => {
      // 내 마지막 수 직전(말랑이 차례였던 마지막 상태)으로
      for (let i = h.length - 2; i >= 0; i--) if (h[i].s.turn === 0) return h.slice(0, i + 1)
      return h
    })
  }
  const moveBack = () => {
    setPending(null)
    setPreview(null)
    setBlocked(null)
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
    if (!humanTurn || press.current !== null) return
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
  const dimEmpty = useMemo(() => {
    if (!over) return undefined
    const t = territory(s)
    return Array.from(t.region, (r) => t.owner[r] === -1)
  }, [s, over])

  const faces: [Face, Face] = over
    ? res.winner === null
      ? ['idle', 'idle']
      : res.winner === 0
        ? ['happy', 'sad']
        : ['sad', 'happy']
    : cpuTurn
      ? ['idle', 'think']
      : ['idle', 'idle']

  const view: TurfView = {
    s,
    turf,
    dimEmpty,
    reach,
    selected,
    pending,
    open: pending ? [0, 1, 2, 3].filter((k) => cellSides(N, pending.to)[k] !== null && open.includes(k as Side)) as Side[] : [],
    preview,
    turnOf: humanTurn ? s.turn : null,
    faces,
    over,
    last: cur.m && cur.from !== null && !pending ? { from: cur.from, to: cur.m.to, fence: cur.m.fence } : null,
  }

  const who = names[s.turn]
  const guide: [string, string] =
    phase === 'cpu'
      ? ['Tori is thinking…', 'Watch for the glowing fence.']
      : phase === 'pick'
        ? [
            cpu ? 'Your turn — tap one of your pieces' : `${who}'s turn — tap a ${s.turn === 0 ? 'round' : 'diamond'}-base piece`,
            cur.m ? `Glowing fence = ${names[(1 - s.turn) as Player]}'s last move.` : 'Dashed rings show whose pieces can move.',
          ]
        : phase === 'move'
          ? ['Tap a blue tile to move', 'Tap the same piece again to stay put.']
          : phase === 'fence'
            ? [
                'Tap a dot — or drag toward a side',
                blocked !== null ? `The ${SIDE_NAMES[blocked]} side is already closed.` : preview !== null ? `Let go to fence the ${SIDE_NAMES[preview]} side · slide back to cancel` : 'Fence one side of this tile to end your turn.',
              ]
            : ['', '']

  return (
    <section aria-label="Garden Turf game" data-testid="gt-play" data-phase={phase} data-turn={s.turn} data-ply={s.ply}>
      <ScoreBar names={names} score={res.score} turn={over ? null : s.turn} thinking={cpuTurn} cpuLevel={cpu ? mode.level : null} />
      {!over ? (
        <div className="my-1.5 flex min-h-11 items-center gap-2" data-testid="gt-guide" aria-live="polite">
          <ShapeBadge p={s.turn} size={24} />
          {(phase === 'pick' || phase === 'move' || phase === 'fence') && (
            <span
              aria-label={phase === 'fence' ? 'Step 2 of 2' : 'Step 1 of 2'}
              className={`flex-none rounded-full border-2 border-garden-ink px-2 py-0.5 text-[12px] font-black ${phase === 'fence' ? 'bg-garden-sun' : 'bg-[#cfeeff]'}`}
            >
              {phase === 'fence' ? '2 Fence' : '1 Move'}
            </span>
          )}
          <p className="text-[15px] font-extrabold leading-tight">
            {guide[0]}
            <span className="block text-[12.5px] font-bold text-garden-ink-soft">{guide[1]}</span>
          </p>
        </div>
      ) : (
        <div className="h-2" />
      )}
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
      {!over && (
        <div className="mt-2.5 flex flex-wrap justify-center gap-2">
          {pending && (
            <button type="button" className={PILL} onClick={moveBack}>
              ↶ Move back
            </button>
          )}
          {cpu && !pending && (
            <button type="button" className={PILL} onClick={undo} disabled={!canUndo} aria-disabled={!canUndo}>
              ↶ Undo
            </button>
          )}
          <button type="button" className={PILL} onClick={onAgain}>
            ↺ Restart
          </button>
          <button type="button" className={PILL} onClick={onMenu}>
            Menu
          </button>
        </div>
      )}
      {over && (
        <ResultSheet names={names} res={res} cpu={cpu} onUndo={canUndo ? undo : null} onAgain={onAgain} onMenu={onMenu} plies={s.ply} />
      )}
    </section>
  )
}

function ScoreBar({ names, score, turn, thinking, cpuLevel }: { names: [string, string]; score: [number, number]; turn: Player | null; thinking: boolean; cpuLevel: Difficulty | null }) {
  return (
    <div className="flex items-stretch gap-2 pt-2" data-testid="gt-score">
      {([0, 1] as const).map((p) => {
        const on = turn === p
        return (
          <div
            key={p}
            data-side={p}
            data-active={on ? '' : undefined}
            className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl border-garden-ink px-2 py-1 ${on ? 'border-[3px] bg-garden-cream shadow-garden-button' : 'border-2 bg-garden-paper opacity-80'}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- 정적 내보내기, 작은 얼굴 */}
            <img src={faceSrc(p, p === 1 && thinking ? 'think' : 'idle')} alt="" width={34} height={36} className="h-9 w-[34px] flex-none object-contain" />
            <div className="min-w-0 leading-tight">
              <p className="flex items-center gap-1 truncate text-[13px] font-black">
                <ShapeBadge p={p} size={14} />
                {names[p]}
                {p === 1 && cpuLevel && <span className="text-[11px] font-bold text-garden-ink-soft">· {cpuLevel === 'easy' ? 'Easy' : 'Normal'}</span>}
              </p>
              <p className="text-[12px] font-bold text-garden-ink-soft">
                Turf <b className="text-[15px] font-black text-garden-ink" data-testid={`gt-score-${p}`}>{score[p]}</b> {score[p] === 1 ? 'tile' : 'tiles'}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ResultSheet({
  names,
  res,
  cpu,
  onUndo,
  onAgain,
  onMenu,
  plies,
}: {
  names: [string, string]
  res: ReturnType<typeof result>
  cpu: boolean
  onUndo: (() => void) | null
  onAgain: () => void
  onMenu: () => void
  plies: number
}) {
  const { winner, score, largest } = res
  const title = winner === null ? "It's a draw" : cpu ? (winner === 0 ? 'You win!' : 'Tori wins') : `${names[winner]} wins!`
  const tieNote =
    score[0] === score[1]
      ? winner === null
        ? `Same turf and same biggest patch (${largest[0]}).`
        : `Same turf — biggest single patch decides: ${largest[0]} vs ${largest[1]}.`
      : `${names[score[0] > score[1] ? 0 : 1]} holds ${Math.abs(score[0] - score[1])} more ${Math.abs(score[0] - score[1]) === 1 ? 'tile' : 'tiles'} (${plies} fences built).`
  return (
    <Sheet label="Result">
      <h3 className="text-2xl font-black" data-testid="gt-result">
        {title}
      </h3>
      <div className="mt-2 flex items-center gap-2">
        {([0, 1] as const).map((p) => (
          <div key={p} className={`flex flex-1 items-center gap-2 rounded-xl border-2 border-garden-ink px-2.5 py-1.5 ${winner === p ? 'bg-garden-sun' : 'bg-garden-paper'}`}>
            <ShapeBadge p={p} size={20} />
            <span className="min-w-0 truncate text-sm font-extrabold">{names[p]}</span>
            <span className="ml-auto text-[26px] font-black leading-none" data-testid={`gt-final-${p}`}>
              {score[p]}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[13px] font-bold text-garden-ink-soft">{tieNote} Striped = Mallang’s turf, dotted = Tori’s, grey = nobody’s (no piece inside).</p>
      <div className="mt-3 flex gap-2">
        {cpu && onUndo && (
          <button type="button" className={`${BTN} flex-1 px-2`} onClick={onUndo}>
            ↶ Undo
          </button>
        )}
        <button type="button" className={`${BTN} flex-1 px-2`} onClick={onMenu}>
          Change mode
        </button>
        <button type="button" className={`${BTN_MAIN} flex-[1.4] px-2`} onClick={onAgain}>
          Play again
        </button>
      </div>
    </Sheet>
  )
}

/** 결과 시트: 모든 폭에서 아래에서 올라오는 시트(1366×768에서도 버튼이 첫 화면 안, 판 색칠은 위에 보이게). */
function Sheet({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="dialog" aria-label={label} className="fixed inset-x-0 bottom-0 z-[44] mx-auto w-full max-w-[440px] rounded-t-3xl border-x-0 border-t-[3px] border-garden-ink bg-garden-cream px-4 pb-5 pt-3 shadow-garden-sheet md:border-x-[3px]">
      {children}
    </div>
  )
}
