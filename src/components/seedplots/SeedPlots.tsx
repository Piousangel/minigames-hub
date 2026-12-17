'use client'

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  applyMove,
  cellOf,
  colOf,
  dailyPuzzle,
  KINDS,
  moveOf,
  N,
  placementCells,
  practicePuzzle,
  puzzleHash,
  QUEUE_LEN,
  replay,
  ROTATIONS,
  rowOf,
  SHAPES,
  SOIL,
  STONE,
  stateHash,
  type Color,
  type Piece,
  type Puzzle,
} from '@/lib/games/seedplots/engine'

/**
 * 모종 화단(가칭, 카드 #712) 화면. PR-A에서는 비공개 /tools/seed-plots 전용이다 — 저장 키·계측·registry 0.
 * 상태는 모드마다 따로 든 수 열(moves)뿐이고 매번 엔진 replay로 만든다 → 공개 PR-B의 진행 저장은 이 수 열만 저장하면 된다.
 * 모드 전환(Today ↔ Practice)은 서로의 진행을 건드리지 않는다. 오늘의 판 날짜는 처음 연 날로 고정(자정에 판이 바뀌지 않음).
 * 조작: 든 모종을 화단으로 끌어 놓기 · 칸을 탭해 자리를 고르고 한 번 더 탭(또는 Plant)해 심기 · 든 모종 탭 = 회전 ·
 * 키보드(화단에 포커스): 화살표 = 자리, R = 회전, Enter/Space = 심기. 화면 글자는 영어(공개 PR-B에서 그대로 쓴다). 색은 var(--garden-*)만.
 * 모양: 모종 타일은 둥근 흙 타일 + 꽃 무늬(색마다 모양도 다름), 돌은 정원석, 수확한 칸은 꽃이 핀다. 광택 각진 블록 0.
 */

type Mode = 'daily' | 'practice'

const FLOWER: Record<Color, { name: string; fill: string }> = {
  1: { name: 'lavender', fill: 'var(--garden-lavender)' },
  2: { name: 'apricot', fill: 'var(--garden-apricot)' },
  3: { name: 'sunflower', fill: 'var(--garden-sunflower)' },
}

function practiceSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0]
}

/**
 * 색마다 다른 꽃 무늬(색을 못 가려도 모양으로 가린다): 라벤더 = 네 잎 · 살구 = 튤립 · 해바라기 = 여덟 잎.
 * 모종 타일에서는 바탕이 꽃색이고 무늬는 종이색(bud), 수확한 칸에서는 꽃색으로 활짝 핀다(open).
 */
function FlowerGlyph({ color, open = false }: { color: Color; open?: boolean }) {
  const stroke = { stroke: 'var(--garden-ink)', strokeWidth: 2 }
  const fill = open ? FLOWER[color].fill : 'var(--garden-paper)'
  const r = open ? 1 : 0.72
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
      <g transform={`translate(20 20) scale(${r}) translate(-20 -20)`}>
        {color === 1 && (
          <>
            {[
              [20, 10],
              [30, 20],
              [20, 30],
              [10, 20],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="7" style={{ fill, ...stroke }} />
            ))}
            <circle cx="20" cy="20" r="5" style={{ fill: 'var(--garden-sun)', ...stroke }} />
          </>
        )}
        {color === 2 && (
          <>
            <path d="M10 14 L15 20 L20 11 L25 20 L30 14 L29 27 Q20 34 11 27 Z" style={{ fill, ...stroke, strokeLinejoin: 'round' }} />
            <path d="M20 31 V37" style={{ ...stroke, strokeLinecap: 'round' }} />
          </>
        )}
        {color === 3 && (
          <>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <ellipse key={a} cx="20" cy="9.5" rx="4.2" ry="7" transform={`rotate(${a} 20 20)`} style={{ fill, ...stroke, strokeWidth: 1.6 }} />
            ))}
            <circle cx="20" cy="20" r="6" style={{ fill: 'var(--garden-ink-soft)', ...stroke }} />
          </>
        )}
      </g>
    </svg>
  )
}

function StoneGlyph() {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
      <path
        d="M7 27c-2-7 2-15 9-17 6-2 12 0 16 5 3 4 3 10 0 13-4 4-11 5-17 4-4 0-7-2-8-5z"
        style={{ fill: 'var(--garden-cream-shade)', stroke: 'var(--garden-ink)', strokeWidth: 2.4, strokeLinejoin: 'round' }}
      />
      <path d="M14 17c3-2 7-3 10-1" style={{ fill: 'none', stroke: 'var(--garden-ink-soft)', strokeWidth: 1.8, strokeLinecap: 'round' }} />
    </svg>
  )
}

/** 모종 타일: 둥근 꽃색 흙 타일 + 꽃봉오리(광택·각진 면 0). */
function SeedTile({ color }: { color: Color }) {
  return (
    <div className="h-full w-full rounded-[30%] border-2 border-[var(--garden-ink)] p-[1px]" style={{ background: FLOWER[color].fill }}>
      <FlowerGlyph color={color} />
    </div>
  )
}

/** 모종 조각 미리보기(든 것·다음 것). */
function PiecePreview({ piece, rot, cell }: { piece: Piece; rot: number; cell: number }) {
  const sh = SHAPES[piece.kind][rot]
  const set = new Set(sh.rc.map(([r, c]) => r * 4 + c))
  return (
    <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${sh.w}, ${cell}px)` }} aria-hidden="true">
      {Array.from({ length: sh.h * sh.w }, (_, i) => {
        const r = (i / sh.w) | 0
        const c = i % sh.w
        return set.has(r * 4 + c) ? (
          <div key={i} style={{ width: cell, height: cell }}>
            <SeedTile color={piece.color} />
          </div>
        ) : (
          <div key={i} style={{ width: cell, height: cell }} />
        )
      })}
    </div>
  )
}

/** 탭과 끌기를 가르는 거리(px, 가로 + 세로): 누른 자리에서 이만큼 넘게 움직여야 끌기로 친다. */
const DRAG_SLOP = 10

const pieceName = (p: Piece) => `${FLOWER[p.color].name} ${KINDS[p.kind].name}`

/** 칸 (r, c)를 가운데로 두는 기준 칸(조각이 화단 안에 들어가게 자른다). */
function anchorAround(cell: number, kind: number, rot: number): number {
  const sh = SHAPES[kind][rot]
  const r = Math.min(Math.max(rowOf(cell) - ((sh.h - 1) >> 1), 0), N - sh.h)
  const c = Math.min(Math.max(colOf(cell) - ((sh.w - 1) >> 1), 0), N - sh.w)
  return cellOf(r, c)
}

/** 기준 칸을 조각이 화단 안에 들어가게 자른다. */
function clampAnchor(anchor: number, kind: number, rot: number): number {
  const sh = SHAPES[kind][rot]
  return cellOf(Math.min(rowOf(anchor), N - sh.h), Math.min(colOf(anchor), N - sh.w))
}

export function SeedPlots({ date }: { date: string }) {
  // 오늘의 판 날짜는 처음 연 날로 고정한다 — 탭을 연 채 UTC 자정을 넘겨도 하던 판이 사라지지 않는다.
  const [dailyDate] = useState(date)
  const [mode, setMode] = useState<Mode>('daily')
  const [dailyMoves, setDailyMoves] = useState<number[]>([])
  const [practice, setPractice] = useState<{ seed: number; moves: number[] } | null>(null)
  const [rot, setRot] = useState(0)
  const [anchor, setAnchor] = useState(cellOf(2, 2))
  /**
   * 든 모종 끌기: 포인터 id · 누른 자리 · 끌기 시작했나(누른 자리에서 DRAG_SLOP 넘게) · 화단 위로 따라갔나.
   * 끌고 뗀 직후(500ms 안) 따라오는 click(회전)은 건너뛴다.
   */
  const drag = useRef<{ id: number; x: number; y: number; dragging: boolean; moved: boolean } | null>(null)
  const dragEndedAt = useRef<number | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLHeadingElement>(null)
  const cellId = `${useId()}-cell-`

  const moves = useMemo(() => (mode === 'daily' ? dailyMoves : (practice?.moves ?? [])), [mode, dailyMoves, practice?.moves])
  const puzzle: Puzzle = useMemo(() => (mode === 'daily' ? dailyPuzzle(dailyDate) : practicePuzzle(practice?.seed ?? 0)), [mode, dailyDate, practice?.seed])
  const game = useMemo(() => replay(puzzle, moves), [puzzle, moves])
  const playing = game.status === 'play'
  const held = playing ? puzzle.queue[game.placed] : null
  const next = game.placed + 1 < QUEUE_LEN ? puzzle.queue[game.placed + 1] : null
  const at = held ? clampAnchor(anchor, held.kind, rot) : anchor
  const move = moveOf(rot, at)
  const ghost = held ? (placementCells(held.kind, rot, at) ?? []) : []
  const fits = held ? applyMove(puzzle, game, move) !== game : false
  const ghostSet = new Set(ghost)
  const bloom = new Map(game.last?.bloom ?? [])

  // 판이 끝나면 결과 시트로 포커스를 옮긴다(스크린 리더가 바로 읽도록).
  useEffect(() => {
    if (!playing) sheetRef.current?.focus()
  }, [playing])

  const pushMove = (m: number) => {
    if (mode === 'daily') setDailyMoves((ms) => [...ms, m])
    else setPractice((p) => (p ? { seed: p.seed, moves: [...p.moves, m] } : p))
    setRot(0)
  }
  const plant = () => {
    if (held && fits) pushMove(move)
  }
  const rotate = () => {
    if (held) setRot((r) => (r + 1) % ROTATIONS)
  }
  /** 모드 전환: 다른 모드의 진행은 그대로 둔다. 지금 모드 버튼을 다시 눌러도 아무 일 없음. */
  const switchMode = (m: Mode) => {
    if (m === mode) return
    if (m === 'practice' && !practice) setPractice({ seed: practiceSeed(), moves: [] })
    setMode(m)
    setRot(0)
  }
  const newPractice = () => {
    setPractice({ seed: practiceSeed(), moves: [] })
    setMode('practice')
    setRot(0)
  }
  /** 하던 연습 판이 있으면(안 끝남) 오늘의 판 결과 시트에서 그 판으로 돌아간다 — 새 판으로 덮지 않는다. */
  const practiceOpen = useMemo(() => (practice ? replay(practicePuzzle(practice.seed), practice.moves).status === 'play' : false), [practice])

  /** 화면 좌표 → 칸. lift = 칸 수만큼 위로 띄워 읽는다(터치 끌기는 1 — 손가락이 모종을 가리지 않게). */
  const cellFromPoint = (x: number, y: number, lift: number): number | null => {
    const el = boardRef.current
    if (!el) return null
    const box = el.getBoundingClientRect()
    const size = box.width / N
    const c = Math.floor((x - box.left) / size)
    const r = Math.floor((y - box.top - lift * size) / size)
    if (r < 0 || r >= N || c < 0 || c >= N) return null
    return cellOf(r, c)
  }
  const onTrayDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!held) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false, moved: false }
  }
  /**
   * 놓기로 칠 칸: 누른 자리에서 DRAG_SLOP 넘게 끌었거나 보정 전 실제 좌표가 화단 안일 때만(아니면 null = 탭).
   * 터치의 한 칸 위 보정 때문에, 화단 바로 아래 버튼 윗부분을 제자리에서 탭해도 7번째 줄로 읽히는 것을 막는다(#723 리뷰).
   */
  const dropCell = (d: { x: number; y: number; dragging: boolean }, e: ReactPointerEvent): number | null => {
    if (!d.dragging && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > DRAG_SLOP) d.dragging = true
    if (!d.dragging && cellFromPoint(e.clientX, e.clientY, 0) === null) return null
    return cellFromPoint(e.clientX, e.clientY, e.pointerType === 'touch' ? 1 : 0)
  }
  const onTrayMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !held) return
    const cell = dropCell(d, e)
    if (cell === null) return
    d.moved = true
    setAnchor(anchorAround(cell, held.kind, rot))
  }
  /**
   * 끌어 놓기 끝: 놓은 자리는 이 이벤트의 좌표로 다시 계산한다(마지막 pointermove의 자리 갱신이 아직 화면에 안 붙었을 수
   * 있어서 — 빠르게 던져 놓아도 손가락 밑에 심긴다). 화단 위에서 놓으면 심기, 화단 밖이면 자리만 남긴다.
   */
  const onTrayUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const cell = dropCell(d, e)
    if (cell === null) {
      if (d.moved) dragEndedAt.current = e.timeStamp
      return // 안 끌고 뗀 탭 = click(회전)
    }
    dragEndedAt.current = e.timeStamp
    if (!held) return
    const a = anchorAround(cell, held.kind, rot)
    setAnchor(a)
    const m = moveOf(rot, a)
    if (applyMove(puzzle, game, m) !== game) pushMove(m)
  }
  const onTrayClick = (e: { timeStamp: number }) => {
    const ended = dragEndedAt.current
    dragEndedAt.current = null
    if (ended !== null && e.timeStamp - ended < 500) return
    rotate()
  }
  /** 칸 탭: 자리를 그 칸으로. 이미 그 자리이고 심을 수 있으면 심는다. */
  const onCellClick = (cell: number) => {
    if (!held) return
    const a = anchorAround(cell, held.kind, rot)
    if (a === at && fits) plant()
    else setAnchor(a)
  }
  const onBoardKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!held) return
    const sh = SHAPES[held.kind][rot]
    const r = rowOf(at)
    const c = colOf(at)
    const to = (nr: number, nc: number) => setAnchor(cellOf(Math.min(Math.max(nr, 0), N - sh.h), Math.min(Math.max(nc, 0), N - sh.w)))
    const k = e.key
    if (k === 'ArrowUp') to(r - 1, c)
    else if (k === 'ArrowDown') to(r + 1, c)
    else if (k === 'ArrowLeft') to(r, c - 1)
    else if (k === 'ArrowRight') to(r, c + 1)
    else if (k === 'r' || k === 'R') rotate()
    else if (k === 'Enter' || k === ' ') plant()
    else return
    e.preventDefault()
  }

  const h = game.last
  const message = !playing
    ? null
    : h
      ? `Harvest! ${h.lines.length} ${h.lines.length === 1 ? 'line' : 'lines'}${h.pure ? ` · ${h.pure} all one color ×3` : ''}${h.lines.length > 1 ? ` · ×${h.lines.length} at once` : ''} — +${h.points}`
      : game.placed === 0
        ? 'Drag the seedling onto the bed, or tap a square and tap again to plant.'
        : 'Fill a row or column to harvest it. One color in the line = ×3.'

  return (
    <section
      className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-2 text-[var(--garden-ink)]"
      aria-label="Seed Plots"
      data-sp-puzzle={puzzleHash(puzzle)}
      data-sp-state={stateHash(puzzle, game)}
      data-sp-status={game.status}
      data-sp-score={game.score}
      data-sp-placed={game.placed}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Mode">
          {(['daily', 'practice'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => switchMode(m)}
              className={`min-h-11 rounded-full border-2 border-[var(--garden-ink)] px-4 text-sm font-extrabold ${mode === m ? 'bg-[var(--garden-cream-shade)]' : 'bg-[var(--garden-paper)]'}`}
            >
              {m === 'daily' ? 'Today' : 'Practice'}
            </button>
          ))}
        </div>
        <div className="text-right leading-none">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Score</div>
          <div className="text-[28px] font-black text-[var(--garden-coral)]">
            {game.score}
          </div>
        </div>
      </div>

      <p className="min-h-10 text-center text-sm font-bold" aria-live="polite" data-sp-message>
        {message}
      </p>

      <div
        ref={boardRef}
        role="grid"
        tabIndex={0}
        aria-label="Garden bed, 7 by 7"
        aria-describedby="sp-keys"
        aria-activedescendant={`${cellId}${at}`}
        onKeyDown={onBoardKey}
        className="grid w-full select-none gap-[3px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-leaf-deep)] p-1.5 outline-none focus-visible:ring-4 focus-visible:ring-[var(--garden-sun)]"
        style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))` }}
        data-sp-board
        data-sp-anchor={at}
      >
        {Array.from({ length: N }, (_, r) => (
          <div key={r} role="row" className="contents">
            {Array.from({ length: N }, (_, c) => {
              const cell = cellOf(r, c)
              const v = game.cells[cell]
              const inGhost = ghostSet.has(cell)
              const bloomed = bloom.get(cell)
              const label =
                v === STONE
                  ? 'stone'
                  : v === SOIL
                    ? bloomed
                      ? `${FLOWER[bloomed].name} bloom, harvested`
                      : 'soil'
                    : `${FLOWER[v as Color].name} seedling`
              return (
                <div
                  key={cell}
                  role="gridcell"
                  id={`${cellId}${cell}`}
                  aria-label={`Row ${r + 1}, column ${c + 1}: ${label}`}
                  data-sp-cell={cell}
                  data-sp-v={v}
                  data-sp-ghost={inGhost ? (fits ? 'fit' : 'blocked') : undefined}
                  onClick={() => onCellClick(cell)}
                  className="relative aspect-square min-h-11 rounded-[30%] bg-[var(--garden-cream-2)]"
                >
                  {v === STONE && <StoneGlyph />}
                  {v !== STONE && v !== SOIL && <SeedTile color={v as Color} />}
                  {v === SOIL && bloomed && (
                    <div className="absolute inset-0 opacity-60">
                      <FlowerGlyph color={bloomed} open />
                    </div>
                  )}
                  {inGhost && held && (
                    <div
                      className="pointer-events-none absolute inset-0 rounded-[30%] border-[3px] border-dashed"
                      style={{ borderColor: fits ? 'var(--garden-ink)' : 'var(--garden-danger-text)' }}
                    >
                      {fits && v === SOIL && (
                        <div className="h-full w-full opacity-60">
                          <SeedTile color={held.color} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <p id="sp-keys" className="sr-only">
        Arrow keys move the seedling, R rotates it, Enter plants it.
      </p>
      <p className="sr-only" aria-live="polite" data-sp-where>
        {held ? `${pieceName(held)} at row ${rowOf(at) + 1}, column ${colOf(at) + 1}${fits ? '' : ' — no room here'}` : ''}
      </p>

      {playing && held ? (
        <div className="flex w-full items-stretch justify-center gap-2">
          <button
            type="button"
            onClick={onTrayClick}
            onPointerDown={onTrayDown}
            onPointerMove={onTrayMove}
            onPointerUp={onTrayUp}
            onPointerCancel={() => {
              drag.current = null
            }}
            aria-label={`Seedling: ${pieceName(held)}. Tap to rotate, or drag it onto the bed.`}
            className="flex min-h-[96px] min-w-[120px] flex-col items-center justify-center gap-1 rounded-[16px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-cream)] px-3 py-2 touch-none"
            data-sp-held={`${held.kind}:${held.color}:${rot}`}
          >
            <PiecePreview piece={held} rot={rot} cell={20} />
            <span className="text-[11px] font-extrabold uppercase tracking-wide">Tap to rotate</span>
          </button>
          <div className="flex min-w-[84px] flex-col items-center justify-center gap-1 rounded-[16px] border-2 border-dashed border-[var(--garden-ink-soft)] px-2 py-2" aria-label={next ? `Next: ${pieceName(next)}` : 'Last seedling'} role="img">
            {next ? <PiecePreview piece={next} rot={0} cell={12} /> : null}
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">{next ? 'Next' : 'Last one'}</span>
          </div>
          <button
            type="button"
            onClick={plant}
            disabled={!fits}
            data-sp-plant
            className="min-h-12 min-w-[88px] self-center rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-4 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none disabled:bg-[var(--garden-cream-2)] disabled:text-[var(--garden-ink-soft)] disabled:shadow-none"
          >
            Plant
          </button>
        </div>
      ) : (
        <section className="w-full max-w-[340px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-3 text-center" aria-labelledby="sp-result" data-sp-result>
          <h2 id="sp-result" ref={sheetRef} tabIndex={-1} className="text-sm font-extrabold outline-none">
            {game.status === 'done' ? 'Every seedling is planted!' : 'No room for this seedling — the bed is finished.'}
          </h2>
          <div className="text-[36px] font-black leading-tight text-[var(--garden-coral)]">{game.score}</div>
          <p className="mb-2 text-sm font-bold">
            points · {game.harvests} {game.harvests === 1 ? 'line' : 'lines'} harvested · {game.placed} of {QUEUE_LEN} planted
          </p>
          <button
            type="button"
            onClick={mode === 'daily' && practiceOpen ? () => switchMode('practice') : newPractice}
            className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-5 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none"
          >
            {mode === 'practice' ? 'New practice bed' : practiceOpen ? 'Back to your practice bed' : 'Play a practice bed'}
          </button>
        </section>
      )}

      <p className="text-center text-xs font-semibold text-[var(--garden-ink-soft)]">
        Fill every open square of a row or column to harvest it — stones count as filled. One color in the line scores ×3, and lines harvested together multiply.
      </p>
    </section>
  )
}
