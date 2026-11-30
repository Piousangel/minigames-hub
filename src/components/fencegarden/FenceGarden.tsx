'use client'

/**
 * 꽃담 정원 slice-1(#281) 비공개 프로토 — /tools/fence-garden.
 * 흐름: 시범 1/2(뛰기) → 시범 2/2(울타리) → 'Try it' 1턴 판(HOP_PROTO_PUZZLES[0]) → 1번 판(시드 141). Skip·'?'.
 * 저장 없음(본 적 있음 표시도 저장 키를 만들지 않는다 — 매 방문 시범부터, Skip 한 번).
 * 입력: 한 번 누름 = 한 동작(스펙 13장 G3-3). 판정은 엔진 garden.ts 순수 함수.
 */
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  HOP_PROTO_PUZZLES,
  applyMove,
  cellSides,
  hopGoal,
  initialState,
  legalMoves,
  reachable,
  regions,
  type Cell,
  type HopPuzzle,
  type HopState,
} from '@/lib/games/fencegarden/engine'
import {
  GARDEN_ONE,
  cutEdges,
  fencePressMove,
  fencePressStart,
  gardenPuzzle,
  hopPressMove,
  hopPressRelease,
  hopPressStart,
  leakPaths,
  resultLine,
  type FencePress,
  type HopPress,
  type Side,
} from '@/lib/games/fencegarden/garden'
import { B, C, F, GardenBoard, N, cellCx, cellCy, sideMid, type BoardView } from './GardenBoard'

export const GOAL_LINE = 'Keep every flower with Mallang, every burr out'
const SIDE_NAMES = ['top', 'right', 'bottom', 'left'] as const
/** 변 점을 눌렀다고 보는 반경(화면 px). 점 r 7 + 손가락 여유. */
const DOT_HIT_PX = 22

const BTN =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border-[2.5px] border-garden-ink bg-garden-cream px-4 text-base font-black text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'
const BTN_MAIN = `${BTN} bg-garden-sun`
const PILL =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream px-3 text-sm font-extrabold text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'

type Screen = 'demo1' | 'demo2' | 'trial' | 'play'

export function FenceGarden() {
  const [screen, setScreen] = useState<Screen>('demo1')
  /** 1번 판을 한 번이라도 열었는지 — '?'로 시범을 다시 봐도 판 진행은 그대로 둔다. */
  const [playOpened, setPlayOpened] = useState(false)
  const one = useMemo(() => gardenPuzzle(), [])
  const toPlay = () => {
    setPlayOpened(true)
    setScreen('play')
  }
  const showHelp = () => setScreen('demo1')
  return (
    <div className="mx-auto w-full max-w-[440px] text-garden-ink">
      {screen === 'demo1' && <DemoHop onSkip={toPlay} onNext={() => setScreen('demo2')} />}
      {screen === 'demo2' && <DemoFence onSkip={toPlay} onNext={() => setScreen('trial')} />}
      {screen === 'trial' && <GardenPlay puzzle={HOP_PROTO_PUZZLES[0]} mode="trial" onHelp={showHelp} onDone={toPlay} />}
      {playOpened && (
        <div hidden={screen !== 'play'}>
          <GardenPlay puzzle={one} mode="play" no={GARDEN_ONE.no} onHelp={showHelp} />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 머리·안내 줄·턴 점
// ---------------------------------------------------------------------------

function TopBar({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2 pb-1 pt-2">
      <div className="min-w-0">
        <h2 className="text-[22px] font-black leading-tight">{title}</h2>
        <p className="text-xs font-bold text-garden-ink-soft" data-testid="fg-goal">
          {sub}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">{right}</div>
    </div>
  )
}

function Guide({ n, text, sub }: { n: 1 | 2; text: string; sub?: string }) {
  return (
    <div className="my-2 flex min-h-10 items-center gap-2" data-testid="fg-guide">
      <span
        aria-hidden
        className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full border-2 border-garden-ink text-[13px] font-extrabold ${n === 1 ? 'bg-[#cfeeff]' : 'bg-garden-sun'}`}
      >
        {n}
      </span>
      <p className="text-[15px] font-extrabold leading-tight">
        {text}
        {sub && <span className="block text-[13px] font-bold text-garden-ink-soft">{sub}</span>}
      </p>
    </div>
  )
}

/** 턴 점: 쓴 턴 = 채움(최소 안 잎색, 최소 넘김 살구색) · 남은 턴 = 빈 점 · 점선 = 최소를 넘는 턴. */
function TurnDots({ used, limit, min, label }: { used: number; limit: number; min: number; label: string }) {
  return (
    <div>
      <div className="flex items-center gap-[5px]">
        {Array.from({ length: limit }, (_, i) => {
          const on = i < used
          const over = i >= min
          return (
            <span
              key={i}
              aria-hidden
              className={`h-[18px] w-[18px] rounded-full border-2 border-garden-ink ${on ? (over ? 'bg-garden-apricot' : 'bg-garden-leaf') : 'bg-garden-cream'} ${!on && over ? 'border-dashed' : ''}`}
            />
          )
        })}
        <span className="ml-1.5 text-sm font-extrabold" data-testid="fg-turns">
          {label}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] font-bold leading-snug text-garden-ink-soft">
        <span className="text-garden-leaf">●</span> used · <span className="text-garden-apricot">●</span> over fewest · ○ left · dashed = past fewest ({min})
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 시범 2장(그림 — 입력 없음). 판 = HOP_PROTO_PUZZLES[0](p1-split), 하늘색 칸 = reachable.
// ---------------------------------------------------------------------------

const TRIAL = HOP_PROTO_PUZZLES[0]

function DemoHop({ onSkip, onNext }: { onSkip: () => void; onNext: () => void }) {
  const s = initialState(TRIAL)
  const view: BoardView = {
    puzzle: TRIAL,
    pos: s.pos,
    fences: s.fences,
    reach: reachable(TRIAL, s),
    finger: { x: cellCx(s.pos) + 6, y: cellCy(s.pos) + 8, rings: true },
  }
  return (
    <section aria-label="How to play 1 of 2" data-testid="fg-demo1">
      <TopBar title="How to play · 1 of 2" sub={GOAL_LINE} />
      <Guide n={1} text="Tap a blue tile — or Mallang to stay" sub="Hop up to 2 tiles. A press that slides 12px or more does nothing." />
      <GardenBoard view={view} label="Demo garden: hop step" className="block h-auto w-full" />
      <p className="mx-2 mt-2 text-center text-[17px] font-black">This garden: stay here, then fence.</p>
      <div className="mt-3 flex justify-center gap-2.5">
        <button type="button" className={`${BTN} min-w-[110px]`} onClick={onSkip}>
          Skip
        </button>
        <button type="button" className={`${BTN_MAIN} min-w-[160px]`} onClick={onNext}>
          Next: fence →
        </button>
      </div>
    </section>
  )
}

function DemoFence({ onSkip, onNext }: { onSkip: () => void; onNext: () => void }) {
  const s = initialState(TRIAL)
  // 1턴 해 = 제자리 + 오른 변(가운데 담의 빈 칸). 맨 아래 줄에서 → 수평 끌기 그림.
  const done = applyMove(s, { to: s.pos, fence: cellSides(N, s.pos)[1]! })
  const reg = regions(N, done.fences)
  const mine = Array.from({ length: N * N }, (_, c) => c).filter((c) => reg[c] === reg[s.pos])
  const view: BoardView = {
    puzzle: TRIAL,
    pos: s.pos,
    fences: s.fences,
    mine,
    open: openSides(TRIAL, s, s.pos),
    preview: 1,
    finger: { x: cellCx(21) - 10, y: cellCy(21), drag: [56, 0] },
  }
  return (
    <section aria-label="How to play 2 of 2" data-testid="fg-demo2">
      <TopBar title="How to play · 2 of 2" sub={GOAL_LINE} />
      <Guide n={2} text="Drag toward a side, let go to build" sub="Press anywhere — the drag direction picks the side. Slide back to where you pressed to cancel." />
      <GardenBoard view={view} label="Demo garden: fence step" className="block h-auto w-full" />
      <p className="mx-2 mt-2 text-center text-[17px] font-black">Drag → = right side. Gap closed: flowers in, burrs out.</p>
      <div className="mt-3 flex justify-center gap-2.5">
        <button type="button" className={`${BTN} min-w-[110px]`} onClick={onSkip}>
          Skip
        </button>
        <button type="button" className={`${BTN_MAIN} min-w-[160px]`} onClick={onNext}>
          Try it (1 turn)
        </button>
      </div>
    </section>
  )
}

/** 말랑이 칸의 열린 변(판 테두리·이미 막힌 변 제외). */
function openSides(p: HopPuzzle, s: HopState, pos: Cell): Side[] {
  const out: Side[] = []
  cellSides(p.n, pos).forEach((e, k) => {
    if (e !== null && !s.fences.has(e)) out.push(k as Side)
  })
  return out
}

// ---------------------------------------------------------------------------
// 실제 판(시범 1턴 판 · 1번 판 공용)
// ---------------------------------------------------------------------------

type Press =
  | { kind: 'hop'; id: number; x0: number; y0: number; cell: Cell; st: HopPress }
  | { kind: 'fence'; id: number; x0: number; y0: number; st: FencePress }

function GardenPlay({ puzzle: p, mode, no, onHelp, onDone }: { puzzle: HopPuzzle; mode: 'trial' | 'play'; no?: number; onHelp: () => void; onDone?: () => void }) {
  const start = useMemo(() => initialState(p), [p])
  const [hist, setHist] = useState<HopState[]>([start])
  /** 뛰었지만 아직 울타리를 안 친 칸(② 단계). */
  const [pending, setPending] = useState<Cell | null>(null)
  const [preview, setPreview] = useState<Side | null>(null)
  const [blocked, setBlocked] = useState<Side | null>(null)
  const [copied, setCopied] = useState(false)
  const press = useRef<Press | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const s = hist[hist.length - 1]
  const used = hist.length - 1
  const min = p.min ?? 1
  const won = hopGoal(p, s) && used > 0
  const outOfTurns = !won && used >= p.turns
  const stuck = !won && !outOfTurns && pending === null && legalMoves(p, s).length === 0
  const lost = outOfTurns || stuck
  const over = won || lost
  const phase: 'hop' | 'fence' = pending === null ? 'hop' : 'fence'
  const pos = pending ?? s.pos
  const reach = useMemo(() => (phase === 'hop' && !over ? reachable(p, s) : []), [p, s, phase, over])
  const open = phase === 'fence' ? openSides(p, s, pos) : []

  const reset = () => {
    setHist([start])
    setPending(null)
    setPreview(null)
    setBlocked(null)
    setCopied(false)
    press.current = null
  }
  const undo = () => {
    setPreview(null)
    setBlocked(null)
    if (pending !== null) setPending(null)
    else if (hist.length > 1) setHist((h) => h.slice(0, -1))
  }

  /** 화면 좌표 → viewBox 좌표와 배율(viewBox 단위 / 화면 px). */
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

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (over || press.current !== null) return
    const b = toBoard(e.clientX, e.clientY)
    if (phase === 'hop') {
      const cell = cellAt(b.x, b.y)
      if (cell === null || !reach.includes(cell)) return // 그 밖의 탭 = 아무 일 없음
      e.currentTarget.setPointerCapture?.(e.pointerId)
      press.current = { kind: 'hop', id: e.pointerId, x0: e.clientX, y0: e.clientY, cell, st: hopPressStart() }
      return
    }
    // ② 울타리: 판 어디서 눌러도 된다. 열린 변 점을 누르면 그 변 미리보기.
    let dot: Side | null = null
    for (const side of open) {
      const [mx, my] = sideMid(pos, side)
      if (Math.hypot(mx - b.x, my - b.y) / b.k <= DOT_HIT_PX) dot = side
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const st = fencePressStart(dot)
    press.current = { kind: 'fence', id: e.pointerId, x0: e.clientX, y0: e.clientY, st }
    showSide(st.side)
  }
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'hop') {
      pr.st = hopPressMove(pr.st, dx, dy)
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
    if (pr.kind === 'hop') {
      if (hopPressRelease(pr.st, dx, dy) === 'tap') setPending(pr.cell)
      return
    }
    const side = fencePressMove(pr.st, dx, dy).side
    setPreview(null)
    setBlocked(null)
    if (side === null || !open.includes(side) || pending === null) return // 취소·막힌 변
    const fence = cellSides(p.n, pending)[side]!
    setHist((h) => [...h, applyMove(h[h.length - 1], { to: pending, fence })])
    setPending(null)
  }
  const onCancel = () => {
    press.current = null
    setPreview(null)
    setBlocked(null)
  }

  // 실패 화면: 목표까지 더 필요한 울타리(최소 절단)·새는 길
  const cut = useMemo(() => (lost ? cutEdges(p, s) : null), [lost, p, s])
  const leaks = useMemo(() => (lost ? leakPaths(p, s) : []), [lost, p, s])
  const mine = useMemo(() => {
    if (!won) return []
    const reg = regions(p.n, s.fences)
    return Array.from({ length: p.n * p.n }, (_, c) => c).filter((c) => reg[c] === reg[s.pos])
  }, [won, p, s])

  const view: BoardView = {
    puzzle: p,
    pos,
    fences: s.fences,
    face: won ? 'happy' : lost ? 'sad' : 'wave',
    reach,
    mine,
    open: over ? [] : open,
    preview,
    bad: lost ? p.weeds.filter((w) => leaks.some((l) => l[0] === w)) : [],
    leaks,
    cut: cut ?? [],
  }

  const title = mode === 'trial' ? 'Try it · 1 turn' : `Fence Garden #${no}`
  const sub = won ? 'Solved' : lost ? 'Out of turns' : GOAL_LINE
  const turnLabel = won ? `${used} ${used === 1 ? 'turn' : 'turns'}` : lost ? `${used} of ${p.turns} turns used` : `Turn ${used + 1} of ${p.turns} · fewest ${min}`
  const canUndo = !won && (pending !== null || hist.length > 1)
  const share = no !== undefined ? resultLine(no, used, min) : ''

  return (
    <section aria-label={title} data-testid={mode === 'trial' ? 'fg-trial' : 'fg-play'}>
      <TopBar
        title={title}
        sub={sub}
        right={
          <>
            {canUndo && !lost && (
              <button type="button" className={PILL} onClick={undo}>
                ↶ Undo
              </button>
            )}
            <button type="button" className={PILL} onClick={onHelp} aria-label="How to play">
              ?
            </button>
          </>
        }
      />
      <TurnDots used={used} limit={p.turns} min={min} label={turnLabel} />
      {!over &&
        (phase === 'hop' ? (
          <Guide n={1} text="Tap a blue tile to hop" sub="Tap Mallang to stay." />
        ) : (
          <Guide
            n={2}
            text="Drag toward a side, let go to build"
            sub={blocked !== null ? `The ${SIDE_NAMES[blocked]} side is already closed.` : preview !== null ? `Let go to fence the ${SIDE_NAMES[preview]} side · slide back to cancel` : 'Slide back to where you pressed to cancel.'}
          />
        ))}
      {over && <div className="h-2" />}
      <GardenBoard
        ref={svgRef}
        view={view}
        label={mode === 'trial' ? 'Try-it garden' : `Fence Garden #${no} board`}
        className="block h-auto w-full touch-none select-none"
        style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
        data-phase={over ? 'over' : phase}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onLostPointerCapture={(e) => {
          // 떼기(onUp) 뒤에도 불린다 — 아직 누름이 남아 있을 때만 취소
          if (press.current?.id === e.pointerId) onCancel()
        }}
      />
      {!over && (
        <div className="mt-3 flex justify-center">
          <button type="button" className={`${BTN} min-w-[120px]`} onClick={reset}>
            ↺ Restart
          </button>
        </div>
      )}

      {won && (
        <Sheet label="Result">
          {mode === 'trial' ? (
            <>
              <h3 className="text-2xl font-black">That&apos;s the whole game</h3>
              <p className="mt-1 text-[15px] font-bold">Flowers in, burrs out — in {used} turn{used === 1 ? '' : 's'}.</p>
              <div className="mt-3 flex gap-2.5">
                <button type="button" className={`${BTN} flex-1`} onClick={reset}>
                  Again
                </button>
                <button type="button" className={`${BTN_MAIN} flex-[2]`} onClick={onDone}>
                  Garden #1 →
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-2xl font-black">Garden #{no} fenced</h3>
                  <p className="text-sm font-bold text-garden-leaf-text">{used <= min ? 'Same as the fewest possible' : `Fewest is ${min} — can you match it?`}</p>
                </div>
                <p className="text-[44px] font-black leading-none text-garden-coral">
                  {used}
                  <span className="text-lg text-garden-ink"> {used === 1 ? 'turn' : 'turns'}</span>
                </p>
              </div>
              <p className="my-3 rounded-xl border-2 border-garden-ink bg-garden-paper px-3 py-2.5 font-mono text-sm font-bold" data-testid="fg-share">
                {share}
              </p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  className={`${BTN} flex-1`}
                  onClick={() => {
                    void navigator.clipboard?.writeText(share).then(() => setCopied(true), () => setCopied(false))
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button type="button" className={`${BTN_MAIN} flex-[2]`} onClick={reset}>
                  Play again
                </button>
              </div>
              <p className="mt-3 text-center text-[13px] font-bold text-garden-ink-soft">Private prototype · garden #1 only</p>
            </>
          )}
        </Sheet>
      )}
      {lost && (
        <Sheet label="Out of turns">
          <h3 className="text-2xl font-black">{failTitle(cut, stuck)}</h3>
          <p className="mt-1 text-[15px] font-bold">
            {cut && cut.length > 0
              ? `The red dash${cut.length > 1 ? 'es' : ''} would have closed it — ${leaks.length > 1 ? 'the burrs still reach' : 'a burr still reaches'} Mallang along the red path.`
              : 'A flower is fenced away from Mallang — undo or try again.'}
          </p>
          <p className="mb-3 mt-1 text-sm font-bold text-garden-ink-soft">Fewest here: {min} turns.</p>
          <div className="flex gap-2.5">
            {hist.length > 1 && (
              <button type="button" className={`${BTN} flex-1`} onClick={undo}>
                ↶ Undo 1
              </button>
            )}
            <button type="button" className={`${BTN_MAIN} flex-[2]`} onClick={reset}>
              Try again
            </button>
          </div>
          {mode === 'trial' && (
            <button type="button" className="mt-3 w-full text-center text-[13px] font-bold text-garden-ink-soft underline" onClick={onDone}>
              Skip to Garden #1
            </button>
          )}
        </Sheet>
      )}
    </section>
  )
}

function failTitle(cut: readonly number[] | null, stuck: boolean): string {
  if (cut === null) return stuck ? 'Mallang is boxed in' : 'A flower got cut off'
  if (cut.length === 1) return 'One fence short'
  return `${cut.length} fences short`
}

/** 결과·실패 시트: 폰은 아래에서 올라오는 시트(판 위쪽은 보이게), md 이상은 판 아래 카드. */
function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-label={label} className="fixed inset-x-0 bottom-0 z-[44] mx-auto w-full max-w-[440px] rounded-t-3xl border-t-[3px] border-garden-ink bg-garden-cream px-4 pb-6 pt-4 shadow-garden-sheet md:static md:mt-4 md:rounded-3xl md:border-[3px] md:pb-4 md:shadow-garden-island">
      {children}
    </div>
  )
}
