'use client'

import { useMemo, useState, type ReactNode } from 'react'
import {
  aroundCount,
  canCheck,
  cellOf,
  CHECK,
  colCount,
  dailyPuzzle,
  hasTree,
  N,
  PER_LINE,
  practicePuzzle,
  puzzleHash,
  replay,
  rowCount,
  stateHash,
  touchingCells,
  type Puzzle,
} from '@/lib/games/rockgrove/engine'

/**
 * 바위 셈 숲(가칭, 카드 #711) 화면. PR-A에서는 비공개 /tools/rock-grove 전용이다 — 저장 키·계측·registry 0.
 * 상태는 수 열(moves)만 들고 매번 엔진 replay로 만든다 → 공개 PR-B의 진행 저장은 이 수 열만 저장하면 된다.
 * 칸 = 버튼(탭 = 나무 ↔ 비움, 바위 칸은 비활성). 줄·칸 계수기는 첫 탭부터 찬다. 닿은 나무·넘친 바위는 규칙 표시일 뿐
 * 답 정보는 0이다. 확인은 줄·칸이 다 차고 닿은 나무가 없을 때만 열리고, 피드백은 틀린 나무 '개수'뿐이다.
 * 화면 글자는 영어(공개 PR-B에서 그대로 쓴다). 색은 var(--garden-*)만.
 */

type Mode = 'daily' | 'practice'

function practiceSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0]
}

function TreeIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="17" y="24" width="6" height="11" rx="2" style={{ fill: 'var(--garden-ink-soft)', stroke: 'var(--garden-ink)', strokeWidth: 2 }} />
      <circle cx="20" cy="17" r="12" style={{ fill: 'var(--garden-leaf)', stroke: 'var(--garden-ink)', strokeWidth: 2.4 }} />
      <circle cx="15" cy="13" r="3" style={{ fill: 'var(--garden-clover)' }} />
    </svg>
  )
}

function RockShape({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="absolute inset-0 m-auto">
      <path d="M7 27c-2-7 2-15 9-17 6-2 12 0 16 5 3 4 3 10 0 13-4 4-11 5-17 4-4 0-7-2-8-5z" style={{ fill: 'var(--garden-cream-shade)', stroke: 'var(--garden-ink)', strokeWidth: 2.4, strokeLinejoin: 'round' }} />
    </svg>
  )
}

/** 줄·칸 계수기: 2칸 점(찬 만큼 채움), 넘치면 위험색 */
function Counter({ n, label }: { n: number; label: string }) {
  const over = n > PER_LINE
  return (
    <div className="flex items-center justify-center gap-[3px]" aria-label={`${label}: ${n} of ${PER_LINE} trees`} data-rg-count={n}>
      {[0, 1].map((i) => (
        <span
          key={i}
          className="block h-2.5 w-2.5 rounded-full border-2"
          style={{
            borderColor: over ? 'var(--garden-danger-text)' : 'var(--garden-ink)',
            background: over ? 'var(--garden-danger)' : i < n ? 'var(--garden-leaf-deep)' : 'transparent',
          }}
        />
      ))}
    </div>
  )
}

function RuleChip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <li className="flex items-center gap-1 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-2 py-0.5 text-[11px] font-extrabold leading-tight">
      {children}
      <span>{label}</span>
    </li>
  )
}

export function RockGrove({ date }: { date: string }) {
  const [mode, setMode] = useState<Mode>('daily')
  const [seed, setSeed] = useState(0)
  const [moves, setMoves] = useState<number[]>([])

  const puzzle: Puzzle = useMemo(() => (mode === 'daily' ? dailyPuzzle(date) : practicePuzzle(seed)), [mode, date, seed])
  const game = useMemo(() => replay(puzzle, moves), [puzzle, moves])
  const rockAt = useMemo(() => new Map(puzzle.rocks.map((k) => [k.cell, k.n])), [puzzle])
  const touching = useMemo(() => new Set(touchingCells(game.rows)), [game.rows])
  const ready = canCheck(game)
  const solved = game.status === 'solved'

  const push = (m: number) => setMoves((ms) => [...ms, m])
  /** 새 판 시작. 지금 모드의 버튼을 다시 눌러도 진행은 지우지 않는다(새 연습 판은 완성 시트 버튼으로). */
  const start = (m: Mode) => {
    if (m === 'practice') setSeed(practiceSeed())
    setMode(m)
    setMoves([])
  }

  const message = solved
    ? null
    : game.lastWrong !== null && !ready
      ? `Last check: ${game.lastWrong} ${game.lastWrong === 1 ? 'tree was' : 'trees were'} wrong.`
      : game.lastWrong !== null
        ? `${game.lastWrong} ${game.lastWrong === 1 ? 'tree is' : 'trees are'} wrong. Move some and check again.`
        : ready
          ? 'Every row and column has 2 trees — check it!'
          : 'Plant 2 trees in every row and column.'

  return (
    <section
      className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-2 text-[var(--garden-ink)]"
      aria-label="Rock Grove"
      data-rg-puzzle={puzzleHash(puzzle)}
      data-rg-state={stateHash(puzzle, game)}
      data-rg-status={game.status}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Mode">
          {(['daily', 'practice'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => m !== mode && start(m)}
              className={`min-h-11 rounded-full border-2 border-[var(--garden-ink)] px-4 text-sm font-extrabold ${mode === m ? 'bg-[var(--garden-cream-shade)]' : 'bg-[var(--garden-paper)]'}`}
            >
              {m === 'daily' ? 'Today' : 'Practice'}
            </button>
          ))}
        </div>
        <div className="text-right leading-none">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Checks</div>
          <div className="text-[28px] font-black text-[var(--garden-coral)]" aria-live="polite" data-rg-checks={game.checks}>
            {game.checks}
          </div>
        </div>
      </div>

      <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Rules">
        <RuleChip label="2 per row & column">
          <span className="flex">
            <TreeIcon size={16} />
            <TreeIcon size={16} />
          </span>
        </RuleChip>
        <RuleChip label="Never side by side">
          <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
            <circle cx="7" cy="8" r="5.5" style={{ fill: 'var(--garden-leaf)', stroke: 'var(--garden-ink)', strokeWidth: 1.6 }} />
            <circle cx="23" cy="8" r="5.5" style={{ fill: 'var(--garden-leaf)', stroke: 'var(--garden-ink)', strokeWidth: 1.6 }} />
            <path d="M12 3l6 10M18 3l-6 10" style={{ stroke: 'var(--garden-danger-text)', strokeWidth: 2.2, strokeLinecap: 'round' }} />
          </svg>
        </RuleChip>
        <RuleChip label="Rock = trees around it">
          <span className="relative grid h-4 w-4 place-items-center text-[9px] font-black">
            <RockShape size={16} />
            <span className="relative">3</span>
          </span>
        </RuleChip>
      </ul>

      <div
        className="grid w-full gap-1 rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-1.5"
        style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr)) 22px` }}
        role="group"
        aria-label="Grove, 6 by 6"
      >
        {Array.from({ length: N }, (_, r) => (
          <div key={r} className="contents">
            {Array.from({ length: N }, (_, c) => {
              const cell = cellOf(r, c)
              const rock = rockAt.get(cell)
              if (rock !== undefined) {
                const around = aroundCount(game.rows, cell)
                const over = around > rock
                return (
                  <div
                    key={cell}
                    role="img"
                    aria-label={`Rock ${rock}: ${around} of ${rock} trees around`}
                    className="relative grid aspect-square min-h-11 place-items-center rounded-[10px] bg-[var(--garden-cream-2)]"
                    data-rg-rock={rock}
                  >
                    <RockShape size={44} />
                    <span
                      className="relative text-xl font-black"
                      style={{ color: over ? 'var(--garden-danger-text)' : around === rock ? 'var(--garden-leaf-text)' : 'var(--garden-ink)' }}
                    >
                      {rock}
                    </span>
                  </div>
                )
              }
              const tree = hasTree(game.rows, cell)
              const bad = touching.has(cell)
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={solved}
                  onClick={() => push(cell)}
                  aria-label={`Row ${r + 1}, column ${c + 1}: ${tree ? 'tree' : 'grass'}`}
                  aria-pressed={tree}
                  data-rg-cell={cell}
                  className={`grid aspect-square min-h-11 place-items-center rounded-[10px] border-2 outline-none focus-visible:ring-4 focus-visible:ring-[var(--garden-sun)] ${bad ? 'border-[var(--garden-danger-text)] bg-[var(--garden-apricot)]' : 'border-[var(--garden-cream-shade)] bg-[var(--garden-paper)]'}`}
                  style={{ touchAction: 'manipulation' }}
                >
                  {tree && <TreeIcon size={34} />}
                </button>
              )
            })}
            <div className="grid place-items-center">
              <Counter n={rowCount(game.rows, r)} label={`Row ${r + 1}`} />
            </div>
          </div>
        ))}
        <div className="contents">
          {Array.from({ length: N }, (_, c) => (
            <div key={c} className="grid h-5 place-items-center">
              <Counter n={colCount(game.rows, c)} label={`Column ${c + 1}`} />
            </div>
          ))}
          <div aria-hidden />
        </div>
      </div>

      {solved ? (
        <div className="w-full max-w-[340px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-3 text-center" data-rg-result>
          <div className="text-sm font-extrabold">The grove is complete!</div>
          <div className="text-[36px] font-black leading-tight text-[var(--garden-coral)]">{game.checks}</div>
          <div className="mb-2 text-sm font-bold">{game.checks === 1 ? 'check — solved on the first try' : 'checks'}</div>
          <button
            type="button"
            onClick={() => start('practice')}
            className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-5 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none"
          >
            {mode === 'daily' ? 'Play a practice grove' : 'New practice grove'}
          </button>
        </div>
      ) : (
        <div className="flex w-full flex-col items-center gap-1.5">
          <p className="min-h-5 text-center text-sm font-bold" aria-live="polite" data-rg-message>
            {message}
          </p>
          <button
            type="button"
            disabled={!ready}
            onClick={() => push(CHECK)}
            data-rg-check
            className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-8 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none disabled:bg-[var(--garden-cream-2)] disabled:text-[var(--garden-ink-soft)] disabled:shadow-none"
          >
            Check
          </button>
        </div>
      )}

      <p className="text-center text-xs font-semibold text-[var(--garden-ink-soft)]">
        Tap grass to plant a tree, tap again to clear. Each rock counts the trees in the 8 squares around it. Fewer checks is better.
      </p>
    </section>
  )
}
