'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clearMismatch,
  flip,
  MEMORY_NAMES,
  newMemoryGame,
  PERFECT_MOVES,
  streakPitch,
  winSummary,
  type MemoryState,
  type WinSummary,
} from '@/lib/games/memory/engine'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { GardenFriend } from './MemoryArt'

const MISMATCH_MS = 900
/** 판 중간 New Game 뒤 Undo를 보여 주는 시간(체크리스트 8번: 판을 지우는 버튼은 되돌릴 수 있게). */
const UNDO_MS = 6000

const countMatched = (s: MemoryState) => s.cards.reduce((n, c) => n + (c.matched ? 1 : 0), 0)

/** 맞힘·틀림 진동. 음소거·미지원 환경에서는 아무것도 하지 않는다(2048과 같은 규칙). */
function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    navigator.vibrate(pattern)
  } catch {
    // 사용자 제스처 밖 호출·권한 정책으로 throw하는 브라우저가 있다 — 무시
  }
}

/** 카드 뒷면 무늬: 잎 카드 위 크림 꽃(이모지·물음표 대신). 장식이라 aria-hidden. */
function FlowerBack() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="h-[42%] w-[42%]">
      <g fill="currentColor" opacity="0.92" stroke="var(--memory-leaf-ink)" strokeWidth="0.8">
        <ellipse cx="16" cy="8.5" rx="4.6" ry="6.5" />
        <ellipse cx="16" cy="23.5" rx="4.6" ry="6.5" />
        <ellipse cx="8.5" cy="16" rx="6.5" ry="4.6" />
        <ellipse cx="23.5" cy="16" rx="6.5" ry="4.6" />
      </g>
      <circle cx="16" cy="16" r="4.2" fill="var(--garden-sunflower)" />
    </svg>
  )
}

/** 결과 꽃다발(#280): 맞힌 순서대로 정원 친구 8송이. reduced-motion이면 정지(globals.css). */
function Bouquet({ order }: { order: string[] }) {
  return (
    <ol className="flex items-end justify-center gap-0.5" data-testid="memory-bouquet" aria-label={`Garden bouquet: ${order.map((k) => MEMORY_NAMES[k] ?? k).join(', ')}`}>
      {order.map((k, i) => (
        <li
          key={k + i}
          data-kind={k}
          className="memory-bouquet-flower h-7 w-7 rounded-full p-0.5"
          style={{ animationDelay: `${i * 70}ms` }}
        >
          <GardenFriend kind={k} className="h-full w-full" />
        </li>
      ))}
    </ol>
  )
}

/** 결과 화면 한두 줄: 이번 기록 vs 이전 최고, 다음 목표(완벽 = 쌍 수만큼). */
function ResultLines({ summary, order, longest }: { summary: WinSummary; order: string[]; longest: number }) {
  const { kind, moves, prevBest, gap, perfect } = summary
  const main =
    kind === 'first'
      ? `${moves} moves — your first best!`
      : kind === 'best'
        ? `${moves} moves — ${-gap} fewer than ${prevBest}`
        : kind === 'tie'
          ? `${moves} moves — ties your best`
          : `${moves} moves · Best ${prevBest}`
  const next = perfect
    ? 'Perfect — not a single wrong flip!'
    : kind === 'short'
      ? `${gap} more than your best. Beat ${prevBest}?`
      : `Next goal: ${Math.max(PERFECT_MOVES, moves - 1)} moves · perfect is ${PERFECT_MOVES}`
  return (
    <div className="flex flex-col items-center gap-1" data-testid="memory-result">
      <Bouquet order={order} />
      <p className="font-semibold tabular-nums text-garden-ink">{main}</p>
      <p className="text-sm font-semibold text-garden-ink-soft">{next}</p>
      <p className="memory-longest text-sm font-semibold tabular-nums">Longest streak {longest}</p>
    </div>
  )
}

export function GameMemory({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<MemoryState | null>(null)
  const [best, setBest] = useState(0) // 최소 moves. 0 = 기록 없음
  const bestRef = useRef(0)
  // 이 판을 시작할 때의 최고 기록 — 결과 요약을 렌더 중 계산할 기준(승리 저장으로 best가 바뀌어도 그대로)
  const [runBest, setRunBest] = useState(0)
  const boardRef = useRef<HTMLDivElement>(null)
  // 판 중간 New Game 직전 판(되돌리기용). null = Undo 없음
  const [undoSnap, setUndoSnap] = useState<MemoryState | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { play, muted, toggleMuted } = useGameSound()
  const mutedRef = useRef(muted)
  useEffect(() => {
    mutedRef.current = muted
  }, [muted])
  // Previous-state trackers used to derive sound cues from state transitions.
  const prevMatched = useRef(0)
  const prevMoves = useRef(0)
  const prevFaceUp = useRef(0)
  const prevWon = useRef(false)

  const syncPrev = useCallback((s: MemoryState) => {
    prevMatched.current = countMatched(s)
    prevMoves.current = s.moves
    prevFaceUp.current = s.faceUp.length
    prevWon.current = s.won
  }, [])

  const dropUndo = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current)
    undoTimer.current = null
    setUndoSnap(null)
  }, [])

  const restart = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    dropUndo()
    const s = newMemoryGame(Math.random)
    syncPrev(s)
    setRunBest(bestRef.current)
    setState(s)
  }, [dropUndo, syncPrev])

  useEffect(() => {
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    const b = Number.isFinite(stored) && stored > 0 ? stored : 0
    bestRef.current = b
    setBest(b)
    setRunBest(b)
  }, [restart, storageKey])

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
    },
    [],
  )

  // 판 중간(한 수 이상, 아직 안 끝남)이면 지우기 전에 Undo를 남긴다. 그 밖엔 바로 새 판.
  const onNewGame = useCallback(() => {
    const cur = state
    const inProgress = !!cur && !cur.won && cur.moves > 0
    restart()
    if (!inProgress || !cur) return
    setUndoSnap(clearMismatch(cur))
    undoTimer.current = setTimeout(() => {
      undoTimer.current = null
      setUndoSnap(null)
    }, UNDO_MS)
  }, [state, restart])

  const undoNewGame = useCallback(() => {
    if (!undoSnap) return
    if (timer.current) clearTimeout(timer.current)
    syncPrev(undoSnap) // 되돌린 판으로 소리 기준을 맞춘다(되돌리기에 'match' 소리가 나지 않게)
    setState(undoSnap)
    dropUndo()
    // Undo 버튼이 사라지므로 포커스가 body로 새지 않게 판으로 옮긴다(체크리스트 4번)
    requestAnimationFrame(() => boardRef.current?.focus())
  }, [undoSnap, dropUndo, syncPrev])

  // Sound cues driven off state transitions (win > match > mismatch > flip).
  // 승리 순간에 한 번: 결과 요약(이전 최고와 비교) → 최소 moves 기록 저장.
  useEffect(() => {
    if (!state) return
    const matched = countMatched(state)
    const faceUp = state.faceUp.length
    if (state.won && !prevWon.current) {
      play('win')
      const prevBest = bestRef.current
      if (prevBest === 0 || state.moves < prevBest) {
        bestRef.current = state.moves
        setBest(state.moves)
        localStorage.setItem(storageKey, String(state.moves))
      }
      // 개인 기록: 완료 판수 누적(메모리는 패배 없음 → 항상 승) → 스탯 패널이 읽는다.
      recordResult(storageKey.replace(/^best:/, ''), { won: true })
    } else if (matched > prevMatched.current) {
      play('match', { pitch: streakPitch(state.streak) }) // 꽃길 연속: 이어 맞힐수록 한 음씩(#280)
      if (!mutedRef.current) vibrate(12)
    } else if (state.moves > prevMoves.current) {
      play('mismatch')
      if (!mutedRef.current) vibrate([8, 50, 8])
    } else if (faceUp === 1 && faceUp !== prevFaceUp.current) play('flip')
    syncPrev(state)
  }, [state, play, storageKey, syncPrev])

  const handleFlip = useCallback(
    (index: number) => {
      if (timer.current) {
        clearTimeout(timer.current)
        timer.current = null
      }
      if (undoSnap) dropUndo() // 새 판을 실제로 시작하면 되돌리기는 끝
      setState((s) => {
        if (!s) return s
        const base = s.faceUp.length >= 2 ? clearMismatch(s) : s
        return flip(base, index)
      })
    },
    [undoSnap, dropUndo],
  )

  // 미스매치 자동 정리
  useEffect(() => {
    if (!state || state.faceUp.length < 2) return
    timer.current = setTimeout(() => setState((s) => (s ? clearMismatch(s) : s)), MISMATCH_MS)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [state])

  const stats = [
    { label: 'Moves', value: state?.moves ?? 0, testId: 'moves' },
    { label: 'Best', value: best > 0 ? best : '—', testId: 'best' },
  ]
  // 꽃길 연속 2쌍째부터 칩 — 그동안 안내 문구를 짧게 해 한 줄(아래 페이지가 튀지 않게)
  const streaking = !undoSnap && !!state && state.streak >= 2 && !state.won
  // 늘 44px 높이 — Undo가 나타나고 사라질 때 아래 페이지가 튀지 않게.
  // 문구는 항상 렌더되는 live region 안에서만 바꿔 스크린리더가 'New board dealt.'를 읽는다.
  const hint = (
    <span className="inline-flex min-h-11 items-center gap-2" data-testid={undoSnap ? 'memory-undo-bar' : undefined}>
      <span role="status" aria-live="polite">
        {undoSnap ? 'New board dealt.' : streaking ? 'Keep it blooming!' : 'Flip two cards and find every matching pair.'}
      </span>
      {streaking && (
        <span
          key={state.streak}
          data-testid="memory-streak"
          className="memory-streak-chip inline-flex items-center gap-1 whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 text-sm font-bold tabular-nums"
        >
          <GardenFriend kind="sunflower" className="h-4 w-4" />
          Bloom streak ×{state.streak}
        </span>
      )}
      {undoSnap && (
        <GameButton variant="ghost" onClick={undoNewGame} data-testid="memory-undo" className="min-h-11 px-4">
          Undo
        </GameButton>
      )}
    </span>
  )

  if (!state) {
    return (
      <GameShell stats={stats} onNewGame={restart} newGameDisabled muted={muted} onToggleMute={toggleMuted} hint={hint}>
        <div className="aspect-square rounded-xl bg-surface" data-testid="memory-loading" />
      </GameShell>
    )
  }

  const mismatched = state.faceUp.length === 2
  // 렌더 중 계산: 승리 첫 프레임부터 제목·문구가 확정된다(나중에 'You win!' → 'New best!'로 바뀌지 않게)
  const summary = state.won ? winSummary(state.moves, runBest) : null

  return (
    <GameShell stats={stats} onNewGame={onNewGame} muted={muted} onToggleMute={toggleMuted} hint={hint}>
      <div
        ref={boardRef}
        tabIndex={-1}
        className="anim-board-in relative grid aspect-square grid-cols-4 gap-2 memory-bed rounded-xl border-2 p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-garden-sunflower"
        data-testid="memory-board"
      >
        {state.cards.map((card, i) => {
          const open = state.faceUp.includes(i)
          const shown = card.matched || open
          const shaking = mismatched && open
          // 뒤집힌 카드 테두리: 고르는 중 = 해바라기, 틀림 = 산호, 맞힘 = 잎 + ✓ 배지(색만으로 구분하지 않게)
          // ring-inset: 카드 안쪽에 그려 2px 간격에서 이웃 카드와 붙어 보이지 않게
          const ring = `ring-[3px] ring-inset ${card.matched ? 'ring-[#b5e39c]' : shaking ? 'ring-garden-danger' : 'ring-garden-sunflower'}`
          return (
            <button
              key={card.id}
              data-testid="memory-card"
              data-shown={shown}
              data-matched={card.matched}
              aria-label={shown ? (card.matched ? `${MEMORY_NAMES[card.kind]} matched` : MEMORY_NAMES[card.kind]) : 'face-down card'}
              onClick={() => handleFlip(i)}
              className={`memory-card btn-press relative aspect-square rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-sunflower ${shaking ? 'anim-shake' : ''} ${
                card.matched ? 'anim-match' : ''
              }`}
            >
              <span className="memory-card-inner" data-flipped={shown}>
                <span className="memory-face memory-face-front memory-leaf border-2 transition-colors">
                  <FlowerBack />
                </span>
                <span className={`memory-face memory-face-back bg-garden-cream ${ring}`}>
                  <GardenFriend kind={card.kind} className="h-[72%] w-[72%]" />
                  {card.matched && <span aria-hidden="true" className="memory-bloom" />}
                  {card.matched && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-garden-leaf-text text-xs font-bold text-white"
                    >
                      ✓
                    </span>
                  )}
                </span>
              </span>
            </button>
          )
        })}
        <GameOverlay
          show={state.won}
          variant="win"
          title={summary?.kind === 'best' ? 'New best!' : 'You win!'}
          testId="game-over"
          tone="cozy"
          compact
        >
          {summary && <ResultLines summary={summary} order={state.matchOrder} longest={state.bestStreak} />}
          <GameButton onClick={restart} className="px-4 py-2">
            Play again
          </GameButton>
        </GameOverlay>
      </div>
    </GameShell>
  )
}
