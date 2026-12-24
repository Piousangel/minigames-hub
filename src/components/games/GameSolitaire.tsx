'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import {
  type Card,
  type State,
  SUITS,
  autoToFoundation,
  createGame,
  score as scoreOf,
  suitIndex,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
  wasteToTableau,
} from '@/lib/games/solitaire/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { loadStats, recordResult, winRate, type GameStats } from '@/lib/gameStats'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameOverlay } from '@/components/game-shell'
import {
  FLY_MS,
  PILE_DEPTH,
  RESULT_ARM_MS,
  SLIDE_MS,
  WIN_HOLD_MS,
  cardId,
  cascadeFrames,
  cascadePitch,
  cascadeTimeline,
  isStill,
  moveSounds,
  planMotion,
} from './solitaireFeel'
import {
  type DragGhost,
  type PendingMotion,
  captureMotion,
  liftCards,
  moveGhost,
  releaseGhost,
  returnGhost,
  runMotion,
  shakeSelected,
  stopMotion,
  unhideCards,
  winHop,
} from './solitaireMotion'
import {
  type DragSrc,
  type DropTarget,
  type DropZone,
  type Rect,
  canDrag,
  draggedCards,
  dropOnto,
  isDragStart,
  pickDropTarget,
} from './solitaireDrag'
import {
  CARD_H,
  CARD_W,
  CardBack,
  CardFace,
  DOUBLE_TAP_MS,
  DROP_HINT,
  DeckModeIcon,
  DrawModeIcon,
  EmptyColGlyph,
  EyeIcon,
  FinishIcon,
  HintIcon,
  MAX_UNDO_HISTORY,
  OVERLAY_SHIELD_MS,
  PICKED_RING,
  PauseIcon,
  RANK_LABEL,
  RecycleIcon,
  ReplayIcon,
  SCORE_DELTA_MS,
  SLOT_STYLE,
  SOLITAIRE_COLORS,
  SOL_VARS,
  SUIT_SYMBOL,
  SoundIcon,
  SuitIcon,
  TABLE_STYLE,
  UndoIcon,
  VictoryCrestSvg,
  computeHint,
  computeScoreBreakdown,
  dealLabel,
  downGap,
  drawStock,
  findSmartMove,
  formatTime,
  foundationCount,
  getLegalTargets,
  isAutoFinishReady,
  isDeadlocked,
  pileOffset,
  suitColor,
  upGap,
  type DeckColorMode,
  type DrawMode,
  type HintMove,
  type MoveSource,
  type Sel,
} from './solitaireArt'

/** Random-free seed for a "New deal": OK in the COMPONENT (never in the engine). */
function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

type PendingConfirm = { kind: 'new' } | { kind: 'replay' } | { kind: 'draw'; nextMode: DrawMode } | null
type InputModality = 'pointer' | 'keyboard'

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

function isFocusableVisible(el: HTMLElement, boundary: HTMLElement): boolean {
  if (el.closest('[hidden], [aria-hidden="true"]')) return false
  let cur: HTMLElement | null = el
  while (cur) {
    const style = window.getComputedStyle(cur)
    if (style.display === 'none' || style.visibility === 'hidden') return false
    if (cur === boundary) break
    cur = cur.parentElement
  }
  if (typeof el.getClientRects === 'function' && boundary.getClientRects().length > 0) {
    return el.getClientRects().length > 0
  }
  return true
}

const SHIELD_MS = Math.max(RESULT_ARM_MS, OVERLAY_SHIELD_MS)

/** 끌기 한 번(카드 776 3차 — D6). ghost가 null이면 아직 DRAG_SLOP_PX 전(떼면 탭). */
interface Drag {
  pointerId: number
  x0: number
  y0: number
  src: DragSrc
  ids: string[]
  ghost: DragGhost | null
  zones: DropZone[]
  lead: Rect | null
  hint: Element | null
  hintKey: string
  dx: number
  dy: number
}

const CLICK_AFTER_DRAG_MS = 400
const WASTE_FAN = 3

const boxOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}
const shifted = (r: Rect, dx: number, dy: number): Rect => ({ ...r, left: r.left + dx, top: r.top + dy })
const targetKey = (t: DropTarget | null) => (!t ? '' : t.kind === 'tableau' ? `t${t.col}` : 'f')

function readZones(board: HTMLElement): DropZone[] {
  const row = board.querySelector('[data-tableau-row]')
  const bottom = row ? row.getBoundingClientRect().bottom : 0
  const zones: DropZone[] = []
  board.querySelectorAll<HTMLElement>('[data-testid="tableau-col"]').forEach((el) => {
    const r = boxOf(el)
    zones.push({
      target: { kind: 'tableau', col: Number(el.dataset.col) },
      rect: { ...r, height: Math.max(r.height, bottom - r.top) },
    })
  })
  board.querySelectorAll('[data-testid="foundation"]').forEach((el) =>
    zones.push({ target: { kind: 'foundation' }, rect: boxOf(el) }),
  )
  return zones
}

function sourceEls(board: HTMLElement, s: State, src: DragSrc): { el: HTMLElement; id: string }[] | null {
  const out: { el: HTMLElement; id: string }[] = []
  for (const c of draggedCards(s, src)) {
    const id = cardId(c)
    const el = board.querySelector<HTMLElement>(
      src.kind === 'waste'
        ? `[data-testid="waste"] [data-card="${id}"]`
        : `[data-testid="tableau-card"][data-card="${id}"]`,
    )
    if (!el) return null
    out.push({ el, id })
  }
  return out.length ? out : null
}

const VICTORY_CASCADE_MS = 3800

const VICTORY_CARDS: readonly {
  id: string
  rank: string
  suit: 'S' | 'H' | 'D' | 'C'
  leftPct: number
  dir: 'l' | 'r'
  delayMs: number
}[] = [
  { id: 'v0', rank: 'K', suit: 'S', leftPct: 44, dir: 'l', delayMs: 0 },
  { id: 'v1', rank: 'K', suit: 'H', leftPct: 58, dir: 'r', delayMs: 140 },
  { id: 'v2', rank: 'K', suit: 'D', leftPct: 72, dir: 'l', delayMs: 280 },
  { id: 'v3', rank: 'K', suit: 'C', leftPct: 84, dir: 'l', delayMs: 420 },
  { id: 'v4', rank: 'Q', suit: 'S', leftPct: 44, dir: 'r', delayMs: 580 },
  { id: 'v5', rank: 'Q', suit: 'H', leftPct: 58, dir: 'l', delayMs: 740 },
  { id: 'v6', rank: 'Q', suit: 'D', leftPct: 72, dir: 'r', delayMs: 900 },
  { id: 'v7', rank: 'Q', suit: 'C', leftPct: 84, dir: 'l', delayMs: 1060 },
  { id: 'v8', rank: 'J', suit: 'S', leftPct: 44, dir: 'l', delayMs: 1220 },
  { id: 'v9', rank: 'J', suit: 'H', leftPct: 58, dir: 'r', delayMs: 1380 },
  { id: 'v10', rank: '10', suit: 'D', leftPct: 72, dir: 'l', delayMs: 1540 },
  { id: 'v11', rank: 'A', suit: 'C', leftPct: 84, dir: 'l', delayMs: 1700 },
]

/**
 * Pure DOM/SVG + CSS classic Solitaire victory card-bounce celebration behind the Deal Solved! modal.
 * Pure DOM rendering (preserves R7 DOM garden game invariant).
 * Automatically suppressed under prefers-reduced-motion and cleans up its finish timer 100%.
 */
function VictoryBounceCascade({ active, deckMode }: { active: boolean; deckMode: DeckColorMode }) {
  const [alive, setAlive] = useState(false)

  useEffect(() => {
    if (!active) {
      setAlive(false)
      return
    }
    setAlive(true)
    const timer = window.setTimeout(() => setAlive(false), VICTORY_CASCADE_MS)
    return () => {
      window.clearTimeout(timer)
      setAlive(false)
    }
  }, [active])

  if (!active || !alive) return null

  return (
    <div
      data-testid="solitaire-victory-cascade"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-xl sm:rounded-2xl"
    >
      {VICTORY_CARDS.map((card) => {
        const ink = suitColor(card.suit, deckMode)
        return (
          <div
            key={card.id}
            data-victory-card={card.id}
            className={`sol-victory-card ${card.dir === 'l' ? 'sol-victory-arc-l' : 'sol-victory-arc-r'} absolute flex flex-col justify-between rounded-[var(--sol-r)] border p-1 sm:p-1.5`}
            style={{
              left: `${card.leftPct}%`,
              top: '13%',
              width: 'clamp(34px, 11.5%, 64px)',
              height: 'var(--sol-h)',
              animationDelay: `${card.delayMs}ms`,
              background: `linear-gradient(180deg, ${SOLITAIRE_COLORS.cardBg}, ${SOLITAIRE_COLORS.cardBgBottom})`,
              borderColor: SOLITAIRE_COLORS.cardBorder,
              color: ink,
              boxShadow: `0 3px 6px ${SOLITAIRE_COLORS.cardShadow}`,
            }}
          >
            <span className="inline-flex items-center text-[10px] font-extrabold leading-none sm:text-xs">
              <span>{card.rank}</span>
              <SuitIcon suit={card.suit} className="ml-[1px] h-[0.82em] w-[0.82em] shrink-0" />
            </span>
            <div className="flex flex-1 items-center justify-center">
              <SuitIcon suit={card.suit} className="h-4 w-4 sm:h-6 sm:w-6" />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TopCards({ pile, depth = 2, deckMode }: { pile: readonly Card[]; depth?: number; deckMode: DeckColorMode }) {
  return (
    <>
      {pile.slice(-depth).map((c) => (
        <div key={cardId(c)} data-card={cardId(c)} className="absolute inset-0">
          <CardFace card={c} deckMode={deckMode} />
        </div>
      ))}
    </>
  )
}

// Component-scoped Botanical Conservatory Klondike Table CSS (0 hardcoded hex/rgba, 0 globals.css edits).
const SOL_STYLE = `
@keyframes sol-delta-pop {
  0%   { transform: translate(-50%, 4px) scale(0.92); opacity: 0; }
  20%  { transform: translate(-50%, 0) scale(1); opacity: 1; }
  80%  { transform: translate(-50%, -2px) scale(1); opacity: 1; }
  100% { transform: translate(-50%, -4px) scale(0.96); opacity: 0; }
}
@keyframes sol-hint-pulse {
  0%, 100% { box-shadow: 0 0 0 2.5px ${SOLITAIRE_COLORS.hintRing}, 0 0 0 4px ${SOLITAIRE_COLORS.selectedOuter}; }
  50%      { box-shadow: 0 0 0 3.5px ${SOLITAIRE_COLORS.hintRing}, 0 0 0 5px ${SOLITAIRE_COLORS.selectedOuter}; }
}
@keyframes sol-victory-bounce-l {
  0%   { transform: translate3d(0, 0, 0) rotate(0deg); opacity: 0; }
  8%   { transform: translate3d(-14px, -18px, 0) rotate(-6deg); opacity: 0.96; }
  38%  { transform: translate3d(-64px, 178px, 0) rotate(-14deg); opacity: 0.96; }
  58%  { transform: translate3d(-102px, 74px, 0) rotate(-20deg); opacity: 0.94; }
  82%  { transform: translate3d(-144px, 192px, 0) rotate(-26deg); opacity: 0.85; }
  100% { transform: translate3d(-176px, 134px, 0) rotate(-30deg); opacity: 0; }
}
@keyframes sol-victory-bounce-r {
  0%   { transform: translate3d(0, 0, 0) rotate(0deg); opacity: 0; }
  8%   { transform: translate3d(12px, -18px, 0) rotate(6deg); opacity: 0.96; }
  38%  { transform: translate3d(44px, 178px, 0) rotate(13deg); opacity: 0.96; }
  58%  { transform: translate3d(68px, 78px, 0) rotate(19deg); opacity: 0.94; }
  82%  { transform: translate3d(92px, 192px, 0) rotate(24deg); opacity: 0.85; }
  100% { transform: translate3d(114px, 138px, 0) rotate(28deg); opacity: 0; }
}
main[data-world="garden"]:has([data-solitaire-root]) [data-testid="objective"] {
  text-wrap: balance;
}
main[data-world="garden"]:has([data-solitaire-root]) [data-testid="objective"] > span:last-child {
  min-height: 21px;
}
main[data-world="garden"]:has([data-solitaire-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (max-width: 639px) {
  main[data-world="garden"] [data-garden-board]:has([data-solitaire-root]) {
    padding-inline: 0.25rem;
  }
}
[data-solitaire-root] .sol-grid-7 {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  column-gap: var(--sol-gap);
}
[data-solitaire-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-solitaire-root] [data-testid="game-shell-stats"] {
  gap: 3px;
  align-items: center;
  flex-wrap: nowrap;
}
[data-solitaire-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 3px;
  align-items: center;
  flex-wrap: nowrap;
}
[data-solitaire-root] [data-testid="game-shell-stats"] > div,
[data-solitaire-root] [data-testid="game-shell-header"] button {
  border-color: ${SOLITAIRE_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${SOLITAIRE_COLORS.pillBg};
  color: ${SOLITAIRE_COLORS.inkDeep};
}
[data-solitaire-root] [data-testid="game-shell-stats"] > div {
  position: relative;
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 2px;
  padding-block: 0;
  font-size: 0.6875rem;
  line-height: 1.1;
  width: 42px;
}
[data-solitaire-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.5625rem;
  line-height: 1.1;
  color: ${SOLITAIRE_COLORS.inkSoft};
}
[data-solitaire-root] [data-testid="game-shell-stats"] > div > span:nth-child(2) {
  color: ${SOLITAIRE_COLORS.statAccentInk};
}
[data-solitaire-root] [data-testid="game-shell-header"] button[data-testid="solitaire-new-btn"] {
  min-width: 58px;
  height: 2.75rem;
  padding-inline: 7px;
  font-size: 0.6875rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
  background-color: ${SOLITAIRE_COLORS.primaryBtnBg};
  border-color: ${SOLITAIRE_COLORS.primaryBtnShadow};
  color: ${SOLITAIRE_COLORS.primaryBtnInk};
}
@media (min-width: 385px) {
  [data-solitaire-root] [data-testid="game-shell-stats"] {
    gap: 4px;
  }
  [data-solitaire-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 4px;
  }
  [data-solitaire-root] [data-testid="game-shell-stats"] > div {
    width: 47px;
    padding-inline: 3px;
    font-size: 0.75rem;
  }
  [data-solitaire-root] [data-testid="game-shell-header"] button[data-testid="solitaire-new-btn"] {
    min-width: 66px;
    padding-inline: 9px;
    font-size: 0.75rem;
  }
}
@media (min-width: 640px) {
  [data-solitaire-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-solitaire-root] [data-testid="game-shell-stats"] {
    gap: 0.375rem;
  }
  [data-solitaire-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.375rem;
  }
  [data-solitaire-root] [data-testid="game-shell-stats"] > div {
    width: 78px;
    padding-inline: 8px;
    font-size: 0.875rem;
  }
  [data-solitaire-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-solitaire-root] [data-testid="game-shell-header"] button[data-testid="solitaire-new-btn"] {
    min-width: 92px;
    padding-inline: 12px;
    font-size: 0.8125rem;
  }
}
[data-solitaire-root] .sol-focus:focus-visible,
[data-solitaire-root] [data-testid="game-shell-header"] button:focus-visible,
[data-solitaire-root] [data-testid="solitaire-board"]:focus-visible {
  outline: 3px solid ${SOLITAIRE_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-solitaire-root] [data-testid="solitaire-board"] .sol-focus:focus-visible {
  outline: 3px solid ${SOLITAIRE_COLORS.boardFocusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-solitaire-root] [role="dialog"] .sol-focus:focus-visible,
[data-solitaire-root] [role="alertdialog"] .sol-focus:focus-visible {
  outline: 3px solid ${SOLITAIRE_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-solitaire-root] .sol-card-btn:focus-visible {
  outline: 2.5px solid ${SOLITAIRE_COLORS.boardFocusRing};
  outline-offset: 1px;
  z-index: 30 !important;
}
[data-solitaire-root] .sol-primary-btn {
  background-color: ${SOLITAIRE_COLORS.primaryBtnBg};
  color: ${SOLITAIRE_COLORS.primaryBtnInk};
  border: 2px solid ${SOLITAIRE_COLORS.primaryBtnShadow};
  box-shadow: 0 2px 0 ${SOLITAIRE_COLORS.primaryBtnShadow};
}
[data-solitaire-root] .sol-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-solitaire-root] .sol-forest-btn {
  background-color: ${SOLITAIRE_COLORS.forestBtnBg};
  color: ${SOLITAIRE_COLORS.forestBtnInk};
  border: 2px solid ${SOLITAIRE_COLORS.forestBtnShadow};
  box-shadow: 0 2px 0 ${SOLITAIRE_COLORS.forestBtnShadow};
}
[data-solitaire-root] .sol-forest-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-solitaire-root] .sol-secondary-btn {
  background-color: ${SOLITAIRE_COLORS.secondaryBtnBg};
  color: ${SOLITAIRE_COLORS.secondaryBtnInk};
  border: 1.5px solid ${SOLITAIRE_COLORS.secondaryBtnBorder};
  box-shadow: 0 2px 0 ${SOLITAIRE_COLORS.secondaryBtnBorder};
}
[data-solitaire-root] .sol-secondary-btn:hover:not(:disabled) {
  background-color: ${SOLITAIRE_COLORS.secondaryBtnHoverBg};
}
[data-solitaire-root] .sol-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-solitaire-root] [data-testid="game-shell-header"] button:disabled,
[data-solitaire-root] [data-testid="game-shell-header"] button[data-testid="solitaire-new-btn"]:disabled {
  opacity: 1;
  background-color: ${SOLITAIRE_COLORS.disabledBtnBg};
  border-color: ${SOLITAIRE_COLORS.disabledBtnBorder};
  border-width: 1.5px;
  border-style: solid;
  color: ${SOLITAIRE_COLORS.disabledBtnInk};
  box-shadow: none;
  transform: none !important;
  transition: none;
  cursor: not-allowed;
}
[data-solitaire-root] [data-testid="solitaire-board"] .sol-tool-btn:disabled {
  opacity: 1;
  background-color: ${SOLITAIRE_COLORS.boardDisabledBtnBg};
  border-color: ${SOLITAIRE_COLORS.boardDisabledBtnBorder};
  border-width: 1.5px;
  border-style: solid;
  color: ${SOLITAIRE_COLORS.boardDisabledBtnInk};
  box-shadow: none;
  transform: none !important;
  transition: none;
  cursor: not-allowed;
}
[data-solitaire-root] .sol-hint-active {
  box-shadow: 0 0 0 3px ${SOLITAIRE_COLORS.hintRing}, 0 0 0 4.5px ${SOLITAIRE_COLORS.selectedOuter};
  animation: sol-hint-pulse 1.2s ease-in-out infinite;
}
[data-solitaire-root] .sol-delta-pill {
  animation: sol-delta-pop ${SCORE_DELTA_MS}ms ease-out forwards;
}
[data-solitaire-root] .sol-victory-card {
  opacity: 0;
  will-change: transform, opacity;
}
[data-solitaire-root] .sol-victory-arc-l {
  animation: sol-victory-bounce-l 1950ms cubic-bezier(0.28, 0.04, 0.36, 1) forwards;
}
[data-solitaire-root] .sol-victory-arc-r {
  animation: sol-victory-bounce-r 1950ms cubic-bezier(0.28, 0.04, 0.36, 1) forwards;
}
[data-solitaire-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: auto !important;
}
[data-solitaire-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel],
[data-solitaire-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel] * {
  pointer-events: none !important;
}
[data-solitaire-root] [role="alertdialog"] {
  z-index: 40;
  background-color: ${SOLITAIRE_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-solitaire-root] [data-overlay-panel] {
  width: 100%;
  max-width: 344px;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.375rem;
  padding: 0.75rem 0.875rem;
}
[data-solitaire-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-solitaire-root][data-lb-open="false"] [data-testid="overlay-submit-form"],
[data-solitaire-root][data-lb-open="false"] [data-overlay-panel] > div:has(> [data-testid="overlay-submit"]) {
  display: none;
}
[data-solitaire-root] [data-testid="overlay-goal-hint"] {
  color: ${SOLITAIRE_COLORS.overlayGoalInk};
}
[data-solitaire-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${SOLITAIRE_COLORS.disabledBtnBg} !important;
  border-color: ${SOLITAIRE_COLORS.disabledBtnBorder} !important;
  color: ${SOLITAIRE_COLORS.disabledBtnInk} !important;
  cursor: not-allowed;
}
[data-solitaire-root] [data-testid="overlay-leaderboard"]:hover,
[data-solitaire-root] [data-testid="overlay-support"]:hover,
[data-solitaire-root] [data-testid="overlay-submit-rename"]:hover,
[data-solitaire-root] [data-testid="overlay-rank"],
[data-solitaire-root] [role="alertdialog"] .text-garden-danger-text {
  color: ${SOLITAIRE_COLORS.statAccentInk} !important;
}
[data-solitaire-root] [data-testid="overlay-submit-done"] {
  color: ${SOLITAIRE_COLORS.deltaInk} !important;
}
[data-solitaire-root] [data-testid="overlay-next-game"],
[data-solitaire-root] [data-testid="overlay-leaderboard"],
[data-solitaire-root] [data-testid="overlay-support"],
[data-solitaire-root] [data-testid="overlay-submit-rename"] {
  min-height: 44px;
  padding-inline: 8px;
}
@media (prefers-reduced-motion: reduce) {
  [data-solitaire-root] *,
  [data-solitaire-root] *::before,
  [data-solitaire-root] *::after {
    animation: none !important;
    transition: none !important;
  }
  [data-solitaire-root] .btn-press:active,
  [data-solitaire-root] .sol-primary-btn:active,
  [data-solitaire-root] .sol-forest-btn:active,
  [data-solitaire-root] .sol-secondary-btn:active,
  [data-solitaire-root] .sol-card-btn {
    transform: none !important;
  }
  [data-solitaire-root] [role="alertdialog"] > canvas,
  [data-solitaire-root] [data-testid="solitaire-victory-cascade"] {
    display: none !important;
  }
}
`

export function GameSolitaire({ storageKey }: { storageKey: string }) {
  // SSR safety: build the deal on the client only (never Date/random in render).
  const [state, setState] = useState<State | null>(null)
  const [dealSeed, setDealSeed] = useState<number>(0)
  const [drawMode, setDrawMode] = useState<DrawMode>(3)
  const [deckMode, setDeckMode] = useState<DeckColorMode>('2-color')
  const [history, setHistory] = useState<State[]>([])
  const [sel, setSel] = useState<Sel>(null)
  const [hintMove, setHintMove] = useState<HintMove | null>(null)
  const [statusNote, setStatusNote] = useState<string | null>(null)
  const [best, setBest] = useState(0)
  const [stats, setStats] = useState<GameStats>({ plays: 0, wins: 0 })
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [manuallyEnded, setManuallyEnded] = useState(false)
  const [endReason, setEndReason] = useState<'deadlock' | 'early' | null>(null)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [lbExpanded, setLbExpanded] = useState(false)
  const [cascade, setCascade] = useState<State | null>(null)
  const [victoryCascade, setVictoryCascade] = useState(false)
  const [resultShown, setResultShown] = useState(false)
  const [holdH, setHoldH] = useState<number | null>(null)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [scoreDelta, setScoreDelta] = useState<{ id: number; amount: number } | null>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef<State | null>(null)
  const dealSeedRef = useRef<number>(0)
  const drawModeRef = useRef<DrawMode>(3)
  const bestRef = useRef(0)
  const prevOverRef = useRef(false)
  const lossRecordedRef = useRef(false)
  const pausedRef = useRef(false)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const manuallyEndedRef = useRef(false)
  const viewingBoardRef = useRef(false)
  const accumulatedMsRef = useRef(0)
  const tickStartRef = useRef<number | null>(null)

  const boardRef = useRef<HTMLDivElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const pendingRef = useRef<PendingMotion | null>(null)
  const timers = useRef<number[]>([])
  const busyRef = useRef(false)
  const overlayGuardRef = useRef(false)
  const overlayGuardTimerRef = useRef<number | null>(null)
  const deltaTimerRef = useRef<number | null>(null)
  const focusTimerRef = useRef<number | null>(null)
  const deltaSeqRef = useRef(0)
  const lastTapRef = useRef<{ key: string; at: number } | null>(null)
  const lastWasteDoubleHandledAtRef = useRef(0)
  const lastModalityRef = useRef<InputModality>('pointer')
  const modalTriggerRef = useRef<HTMLElement | null>(null)
  const pauseModalRef = useRef<HTMLDivElement>(null)
  const confirmModalRef = useRef<HTMLDivElement>(null)
  const cancelConfirmBtnRef = useRef<HTMLButtonElement>(null)
  const resumeBtnRef = useRef<HTMLButtonElement>(null)

  const dragRef = useRef<Drag | null>(null)
  const detachDragRef = useRef<(() => void) | null>(null)
  const returningRef = useRef<(() => void) | null>(null)
  const draggedRef = useRef<{ at: number; els: Element[] } | null>(null)
  const slug = storageKey.replace(/^best:/, '')
  const slugRef = useRef(slug)
  slugRef.current = slug

  const commit = useCallback((next: State) => {
    stateRef.current = next
    setState(next)
  }, [])

  const syncElapsedNow = useCallback((): number => {
    const runningMs = tickStartRef.current !== null ? Math.max(0, Date.now() - tickStartRef.current) : 0
    const sec = Math.floor((accumulatedMsRef.current + runningMs) / 1000)
    setElapsed(sec)
    return sec
  }, [])

  const freezeElapsed = useCallback((): number => {
    if (tickStartRef.current !== null) {
      accumulatedMsRef.current += Math.max(0, Date.now() - tickStartRef.current)
      tickStartRef.current = null
    }
    const sec = Math.floor(accumulatedMsRef.current / 1000)
    setElapsed(sec)
    return sec
  }, [])

  const resetElapsed = useCallback(() => {
    accumulatedMsRef.current = 0
    tickStartRef.current = null
    setElapsed(0)
  }, [])

  const clearOverlayGuard = useCallback(() => {
    if (overlayGuardTimerRef.current !== null) {
      window.clearTimeout(overlayGuardTimerRef.current)
      overlayGuardTimerRef.current = null
    }
    overlayGuardRef.current = false
    setOverlayGuard(false)
  }, [])

  const armOverlayGuard = useCallback(() => {
    clearOverlayGuard()
    overlayGuardRef.current = true
    setOverlayGuard(true)
    overlayGuardTimerRef.current = window.setTimeout(() => {
      overlayGuardTimerRef.current = null
      overlayGuardRef.current = false
      setOverlayGuard(false)
    }, SHIELD_MS)
  }, [clearOverlayGuard])

  const clearDelta = useCallback(() => {
    if (deltaTimerRef.current !== null) {
      window.clearTimeout(deltaTimerRef.current)
      deltaTimerRef.current = null
    }
    setScoreDelta(null)
  }, [])

  const showScoreDelta = useCallback(
    (amount: number) => {
      if (amount <= 0 || reducedRef.current) return
      clearDelta()
      const id = ++deltaSeqRef.current
      setScoreDelta({ id, amount })
      deltaTimerRef.current = window.setTimeout(() => {
        deltaTimerRef.current = null
        setScoreDelta(null)
      }, SCORE_DELTA_MS)
    },
    [clearDelta, reducedRef],
  )

  const clearFocusTimer = useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = null
    }
  }, [])

  // Bootstrap (client only).
  useEffect(() => {
    let loadedBest = 0
    try {
    const stored = Number(localStorage.getItem(storageKey))
      loadedBest = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0
    } catch {
      loadedBest = 0
    }
    bestRef.current = loadedBest
    setBest(loadedBest)
    setStats(loadStats(slugRef.current))
    const seed = freshSeed()
    dealSeedRef.current = seed
    setDealSeed(seed)
    prevOverRef.current = false
    accumulatedMsRef.current = 0
    tickStartRef.current = null
    setHistory([])
    setSel(null)
    setElapsed(0)
    commit(createGame(seed))
  }, [storageKey, commit])

  // Independent 1-second timer: starts ONLY on first valid move/draw (moves > 0),
  // stops immediately on pause, confirm, win, round-end, blur, or tab hidden.
  const timerActive = Boolean(
    state &&
      state.status === 'playing' &&
      state.moves > 0 &&
      !paused &&
      !pendingConfirm &&
      !manuallyEnded,
  )
  useEffect(() => {
    if (!timerActive) {
      freezeElapsed()
      return
    }
    if (tickStartRef.current === null) {
      tickStartRef.current = Date.now()
    }
    const id = window.setInterval(() => {
      syncElapsedNow()
    }, 1000)
    return () => {
      window.clearInterval(id)
      freezeElapsed()
    }
  }, [timerActive, syncElapsedNow, freezeElapsed])

  // Auto-pause on window blur or tab hidden; stay Paused when returning!
  useEffect(() => {
    const autoPause = () => {
      const s = stateRef.current
      if (!s || s.status !== 'playing' || s.moves === 0) return
      if (pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
      freezeElapsed()
      pausedRef.current = true
      modalTriggerRef.current = null
      setPaused(true)
    }
    const onVisibilityChange = () => {
      if (document.hidden) autoPause()
    }
    window.addEventListener('blur', autoPause)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('blur', autoPause)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [freezeElapsed])

  useIdleWarm(warm, !muted, { timeout: 2000, fallbackMs: 1200 })

  // -- Motion & timers -------------------------------------------------------

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])

  const abortDrag = useCallback(() => {
    detachDragRef.current?.()
    detachDragRef.current = null
    const d = dragRef.current
    dragRef.current = null
    if (d?.ghost) {
      d.hint?.removeAttribute('data-drop-hint')
      releaseGhost(d.ghost)
    }
    returningRef.current?.()
  }, [])

  const cancelFx = useCallback(() => {
    abortDrag()
    draggedRef.current = null
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
    pendingRef.current = null
    busyRef.current = false
    clearOverlayGuard()
    clearDelta()
    setCascade(null)
    setVictoryCascade(false)
    setHoldH(null)
    stopMotion(boardRef.current, fxRef.current)
  }, [abortDrag, clearOverlayGuard, clearDelta])

  useEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t)
      timers.current = []
      if (overlayGuardTimerRef.current !== null) window.clearTimeout(overlayGuardTimerRef.current)
      if (deltaTimerRef.current !== null) window.clearTimeout(deltaTimerRef.current)
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
    },
    [],
  )

  const stage = useCallback(
    (prev: State, next: State, ms: number) => {
      const board = boardRef.current
      if (reducedRef.current || !board) return
      const plan = planMotion(prev, next)
      if (!isStill(plan)) pendingRef.current = captureMotion(board, fxRef.current, plan, ms)
    },
    [reducedRef],
  )

  const celebrate = useCallback(
    (landAt: number) => {
      if (reducedRef.current) {
        play('win')
        setResultShown(true)
        armOverlayGuard()
        busyRef.current = true
        later(() => {
          busyRef.current = false
        }, SHIELD_MS)
        return
      }
      busyRef.current = true
      later(() => {
        play('win')
        if (boardRef.current) winHop(boardRef.current)
        if (!reducedRef.current) setVictoryCascade(true)
      }, landAt)
      later(() => {
        fxRef.current?.replaceChildren()
        setResultShown(true)
        armOverlayGuard()
      }, landAt + WIN_HOLD_MS)
      later(() => {
        busyRef.current = false
      }, landAt + WIN_HOLD_MS + SHIELD_MS)
    },
    [later, play, reducedRef, armOverlayGuard],
  )

  const refuse = useCallback(() => {
    play('error')
    if (!reducedRef.current && boardRef.current) shakeSelected(boardRef.current)
    setSel(null)
  }, [play, reducedRef])

  // Single-source Best persistence.
  const persistBest = useCallback(
    (s: number) => {
      let prev = bestRef.current
      try {
      const stored = Number(localStorage.getItem(storageKey))
        prev = Math.max(prev, Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0)
      } catch {
        // storage unavailable
      }
      if (s > prev) {
        try {
          localStorage.setItem(storageKey, String(s)) // PLAIN NUMBER — leaderboard reads Number()
        } catch {
          /* storage unavailable */
        }
        bestRef.current = s
        setBest(s)
      }
      return slug
    },
    [storageKey, slug],
  )

  const persistWin = useCallback(
    (next: State) => {
      const s = scoreOf(next)
      const currentSlug = persistBest(s)
      const nextStats = recordResult(currentSlug, { won: true })
      setStats(nextStats ?? loadStats(currentSlug))
    },
    [persistBest],
  )

  const apply = useCallback(
    (next: State, forced?: 'move' | 'match' | 'flip'): boolean => {
      const prev = stateRef.current
      if (!prev || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return false
      if (next === prev) {
        refuse()
        return false
      }
      const prevFound = foundationCount(prev)
      const nextFound = foundationCount(next)

      stage(prev, next, SLIDE_MS)
      setHistory((h) => {
        const appended = [...h, prev]
        return appended.length > MAX_UNDO_HISTORY ? appended.slice(appended.length - MAX_UNDO_HISTORY) : appended
      })
      commit(next)
      setSel(null)
      setHintMove(null)
      setStatusNote(null)

      if (nextFound > prevFound) {
        showScoreDelta((nextFound - prevFound) * 100)
      }
      const nextScore = scoreOf(next)
      if (nextScore > bestRef.current) {
        persistBest(nextScore)
      }

      const won = next.status === 'won' && !prevOverRef.current
      if (!won) {
        if (forced) play(forced)
        else
          for (const cue of moveSounds(prev, next)) {
            if (cue.at > 0) later(() => play(cue.name), cue.at)
            else play(cue.name)
          }
      }
      if (won) {
        freezeElapsed()
        prevOverRef.current = true
        setViewingBoard(false)
        viewingBoardRef.current = false
        setLbExpanded(false)
        persistWin(next)
        celebrate(SLIDE_MS)
      }
      return true
    },
    [commit, play, persistBest, persistWin, refuse, stage, later, celebrate, showScoreDelta, freezeElapsed],
  )

  const startDeal = useCallback(
    (seed: number, nextDrawMode?: DrawMode) => {
      cancelFx()
      clearFocusTimer()
      resetElapsed()
      setResultShown(false)
      prevOverRef.current = false
      pausedRef.current = false
      pendingConfirmRef.current = null
      manuallyEndedRef.current = false
      viewingBoardRef.current = false
      lossRecordedRef.current = false
      lastTapRef.current = null
      lastWasteDoubleHandledAtRef.current = 0
      dealSeedRef.current = seed
      setDealSeed(seed)
      if (nextDrawMode) {
        drawModeRef.current = nextDrawMode
        setDrawMode(nextDrawMode)
      }
      setPaused(false)
      setPendingConfirm(null)
      setManuallyEnded(false)
      setEndReason(null)
      setViewingBoard(false)
      setLbExpanded(false)
      setVictoryCascade(false)
      setHistory([])
      setSel(null)
      setHintMove(null)
      setStatusNote(null)
      commit(createGame(seed))
    },
    [commit, cancelFx, clearFocusTimer, resetElapsed],
  )

  const endDeadlockRound = useCallback(() => {
    const cur = stateRef.current
    if (
      !cur ||
      cur.status === 'won' ||
      manuallyEndedRef.current ||
      busyRef.current ||
      pausedRef.current ||
      pendingConfirmRef.current
    ) {
      return
    }
    abortDrag()
    freezeElapsed()
    manuallyEndedRef.current = true
    setEndReason(isDeadlocked(cur, drawModeRef.current) ? 'deadlock' : 'early')
    setManuallyEnded(true)
    setViewingBoard(false)
    viewingBoardRef.current = false
    setLbExpanded(false)
    setSel(null)
    setHintMove(null)
    setStatusNote(null)
    armOverlayGuard()
    busyRef.current = true
    later(() => {
      busyRef.current = false
    }, SHIELD_MS)
    play('lose')
    const s = scoreOf(cur)
    if (s > bestRef.current) persistBest(s)
    if (!lossRecordedRef.current) {
      lossRecordedRef.current = true
      const nextStats = recordResult(slug, { won: false })
      setStats(nextStats ?? loadStats(slug))
    }
  }, [abortDrag, freezeElapsed, armOverlayGuard, later, play, persistBest, slug])

  const undo = useCallback(() => {
    const cur = stateRef.current
    if (!cur || busyRef.current || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current || cur.status === 'won') {
      return
    }
    abortDrag()
    const target = history[history.length - 1]
    if (target) stage(cur, target, SLIDE_MS)
    setResultShown(false)
    setHoldH(null)
    setHistory((h) => {
      if (h.length === 0) return h
      const prev = h[h.length - 1]
      commit(prev)
      prevOverRef.current = prev.status === 'won'
      setSel(null)
      setHintMove(null)
      setStatusNote(null)
      play('flip')
      return h.slice(0, -1)
    })
  }, [commit, play, history, stage, abortDrag])

  const doAutoFinish = useCallback(() => {
    const s = stateRef.current
    if (!s || busyRef.current || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
    abortDrag()
    draggedRef.current = null
    const final = autoToFoundation(s)
    const frames = final === s || reducedRef.current ? [] : cascadeFrames(s)
    if (frames.length === 0) {
      apply(final)
      return
    }
    const tl = cascadeTimeline(frames.length)
    const show = (i: number) => {
      stage(i === 0 ? s : frames[i - 1], frames[i], FLY_MS)
      setCascade(frames[i])
      play('match', { pitch: cascadePitch(i, frames.length) })
    }
    busyRef.current = true
    freezeElapsed()
    const row = boardRef.current?.querySelector('[data-tableau-row]')
    if (row) setHoldH(row.getBoundingClientRect().height)
    show(0)
    for (let i = 1; i < frames.length; i++) later(() => show(i), tl.departAt[i])
    later(() => setCascade(null), tl.landAt)
    setHistory((h) => [...h, s])
    commit(final)
    setSel(null)
    setHintMove(null)
    setStatusNote(null)
    if (final.status === 'won' && !prevOverRef.current) {
      prevOverRef.current = true
      setViewingBoard(false)
      viewingBoardRef.current = false
      setLbExpanded(false)
      persistWin(final)
      celebrate(tl.landAt)
    } else {
      later(() => {
        busyRef.current = false
        setHoldH(null)
      }, tl.landAt)
    }
  }, [abortDrag, apply, commit, play, persistWin, stage, later, celebrate, reducedRef, freezeElapsed])

  const showHintMove = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing' || busyRef.current || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
    const nextHint = computeHint(s, drawModeRef.current)
    // Mutual exclusivity: showing a hint always clears any gold selection highlight
    setSel(null)
    if (!nextHint) {
      setHintMove(null)
      setStatusNote('No moves left — Undo, Replay, or finish round.')
      play('error')
      return
    }
    setHintMove(nextHint)
    setStatusNote(nextHint.reason)
    play('flip')
  }, [play])

  // -- Modals (Pause & UX#8 Confirm) with modality-aware focus handoff & restore --

  const closeConfirm = useCallback(
    (via: InputModality) => {
      pendingConfirmRef.current = null
      setPendingConfirm(null)
      clearFocusTimer()
      if (via === 'keyboard' && modalTriggerRef.current) {
        const target = modalTriggerRef.current
        modalTriggerRef.current = null
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null
          target.focus()
        }, 0)
      } else {
        modalTriggerRef.current = null
      }
    },
    [clearFocusTimer],
  )

  const requestResetOrDraw = useCallback(
    (
      action: { kind: 'new' } | { kind: 'replay' } | { kind: 'draw'; nextMode: DrawMode },
      trigger: HTMLElement | null,
      modality: InputModality,
    ) => {
      if (overlayGuardRef.current || pendingConfirmRef.current || pausedRef.current) return
      const s = stateRef.current
      const isFinished = !s || s.status === 'won' || manuallyEndedRef.current
      if (!s || s.moves === 0 || isFinished) {
        if (action.kind === 'new') startDeal(freshSeed())
        else if (action.kind === 'replay') startDeal(dealSeedRef.current || freshSeed())
        else {
          drawModeRef.current = action.nextMode
          setDrawMode(action.nextMode)
          setHintMove(null)
          setStatusNote(null)
        }
        return
      }
      freezeElapsed()
      lastModalityRef.current = modality
      modalTriggerRef.current = trigger
      pendingConfirmRef.current = action
      setPendingConfirm(action)
      if (modality === 'pointer' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    },
    [startDeal, freezeElapsed],
  )

  const confirmResetAction = useCallback(() => {
    const current = pendingConfirmRef.current
    if (!current) return
    clearFocusTimer()
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    modalTriggerRef.current = null
    if (current.kind === 'new') startDeal(freshSeed())
    else if (current.kind === 'replay') startDeal(dealSeedRef.current || freshSeed())
    else startDeal(dealSeedRef.current || freshSeed(), current.nextMode)
  }, [startDeal, clearFocusTimer])

  const openPause = useCallback(
    (trigger: HTMLElement | null, modality: InputModality) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing' || manuallyEndedRef.current || pendingConfirmRef.current || pausedRef.current || overlayGuardRef.current || busyRef.current) {
        return
      }
      freezeElapsed()
      lastModalityRef.current = modality
      modalTriggerRef.current = trigger
      pausedRef.current = true
      setPaused(true)
      if (modality === 'pointer' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    },
    [freezeElapsed],
  )

  const resumeFromPause = useCallback(
    (via: InputModality) => {
      pausedRef.current = false
      setPaused(false)
      clearFocusTimer()
      if (via === 'keyboard' && modalTriggerRef.current) {
        const target = modalTriggerRef.current
        modalTriggerRef.current = null
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null
          target.focus()
        }, 0)
      } else {
        modalTriggerRef.current = null
      }
    },
    [clearFocusTimer],
  )

  useEffect(() => {
    if (pendingConfirm && lastModalityRef.current === 'keyboard') {
      cancelConfirmBtnRef.current?.focus()
    }
  }, [pendingConfirm])

  useEffect(() => {
    if (paused && !pendingConfirm && lastModalityRef.current === 'keyboard') {
      resumeBtnRef.current?.focus()
    }
  }, [paused, pendingConfirm])

  const onHeaderMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button === 0 && e.target instanceof Element && e.target.closest('button')) {
      e.preventDefault()
    }
  }, [])

  const onHeaderClick = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.detail > 0 && e.target instanceof Element) {
      const btn = e.target.closest('button')
      if (btn instanceof HTMLElement) btn.blur()
    }
  }, [])

  const swallowWhileBusy = useCallback((e: React.SyntheticEvent) => {
    const d = draggedRef.current
    if (d && performance.now() - d.at >= CLICK_AFTER_DRAG_MS) draggedRef.current = null
    const active = draggedRef.current
    const afterDrag = !!active && active.els.some((el) => el.contains(e.target as Node))
    if (!busyRef.current && !overlayGuardRef.current && !afterDrag && !dragRef.current?.ghost) return
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const shown = cascade ?? state
  useLayoutEffect(() => {
    const p = pendingRef.current
    pendingRef.current = null
    if (p && boardRef.current && fxRef.current) runMotion(boardRef.current, fxRef.current, p)
  }, [shown])

  // -- Card & Pile Interactions ----------------------------------------------

  const runSmartMove = useCallback(
    (src: MoveSource): boolean => {
      const s = stateRef.current
      if (!s) return false
      const smart = findSmartMove(s, src)
      if (!smart) return false
      return apply(smart.nextState)
    },
    [apply],
  )

  const onStock = useCallback(() => {
    const s = stateRef.current
    if (!s || dragRef.current?.ghost || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current || busyRef.current) {
      return
    }
    apply(drawStock(s, drawModeRef.current), 'move')
  }, [apply])

  const onWaste = useCallback(() => {
    const s = stateRef.current
    if (!s || s.waste.length === 0 || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
    const now = Date.now()
    if (sel?.kind === 'waste') {
      setHintMove(null)
      if (lastTapRef.current?.key === 'waste' && now - lastTapRef.current.at < DOUBLE_TAP_MS) {
        lastTapRef.current = null
        lastWasteDoubleHandledAtRef.current = now
        if (!runSmartMove({ kind: 'waste' })) setSel(null)
      } else {
        lastTapRef.current = null
        setSel(null)
      }
      return
    }
    setSel({ kind: 'waste' })
    setHintMove(null)
    setStatusNote(null)
    lastTapRef.current = { key: 'waste', at: now }
  }, [sel, runSmartMove])

  const onWasteDouble = useCallback(() => {
    const s = stateRef.current
    if (!s || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
    if (Date.now() - lastWasteDoubleHandledAtRef.current < DOUBLE_TAP_MS) return
    lastTapRef.current = null
    runSmartMove({ kind: 'waste' })
  }, [runSmartMove])

  const onFoundation = useCallback(
    (fi: number) => {
      const s = stateRef.current
      if (!s || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
      if (!sel) {
        play('error')
        return
      }
      if (sel.kind === 'waste') {
        const card = s.waste[s.waste.length - 1]
        if (card && suitIndex(card.suit) === fi) apply(wasteToFoundation(s))
        else refuse()
      } else if (sel.index === s.tableau[sel.col].length - 1) {
        const card = s.tableau[sel.col][sel.index]
        if (card && suitIndex(card.suit) === fi) apply(tableauToFoundation(s, sel.col))
        else refuse()
      } else {
        refuse()
      }
    },
    [apply, sel, play, refuse],
  )

  const onTableauCard = useCallback(
    (col: number, index: number) => {
      const s = stateRef.current
      if (!s || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
      const card = s.tableau[col][index]
      if (!card?.faceUp) return
      const now = Date.now()
      const tapKey = `t:${col}:${index}`

      if (!sel) {
        setSel({ kind: 'tableau', col, index })
        setHintMove(null)
        setStatusNote(null)
        lastTapRef.current = { key: tapKey, at: now }
        return
      }
      if (sel.kind === 'tableau' && sel.col === col) {
        setHintMove(null)
        setStatusNote(null)
        if (sel.index === index) {
          if (lastTapRef.current?.key === tapKey && now - lastTapRef.current.at < DOUBLE_TAP_MS) {
            lastTapRef.current = null
            if (!runSmartMove({ kind: 'tableau', col, index })) setSel(null)
          } else {
            lastTapRef.current = null
            setSel(null)
          }
        } else {
          setSel({ kind: 'tableau', col, index })
          lastTapRef.current = { key: tapKey, at: now }
        }
        return
      }
      if (sel.kind === 'waste') apply(wasteToTableau(s, col))
      else apply(tableauToTableau(s, sel.col, sel.index, col))
    },
    [apply, sel, runSmartMove],
  )

  const onTableauCardDouble = useCallback(
    (col: number, index: number) => {
      const s = stateRef.current
      if (!s || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
      lastTapRef.current = null
      if (index === s.tableau[col].length - 1) {
        const toFound = tableauToFoundation(s, col)
        if (toFound !== s) {
          apply(toFound)
          return
        }
      }
      runSmartMove({ kind: 'tableau', col, index })
    },
    [apply, runSmartMove],
  )

  const onEmptyColumn = useCallback(
    (col: number) => {
      const s = stateRef.current
      if (!s || !sel || pausedRef.current || pendingConfirmRef.current || manuallyEndedRef.current) return
      if (sel.kind === 'waste') apply(wasteToTableau(s, col))
      else apply(tableauToTableau(s, sel.col, sel.index, col))
    },
    [apply, sel],
  )

  // -- Precision Drag & Drop (single landing card/slot highlight, zero full-column wireframe!) --

  const beginDrag = useCallback(
    (e: React.PointerEvent, src: DragSrc) => {
      if (
        e.button !== 0 ||
        !e.isPrimary ||
        busyRef.current ||
        pausedRef.current ||
        pendingConfirmRef.current ||
        manuallyEndedRef.current ||
        dragRef.current
      ) {
        return
      }
      const s = stateRef.current
      if (!s || !canDrag(s, src)) return
      returningRef.current?.()
      dragRef.current = {
        pointerId: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        src,
        ids: [],
        ghost: null,
        zones: [],
        lead: null,
        hint: null,
        hintKey: '',
        dx: 0,
        dy: 0,
      }

      /** Highlight ONLY the exact single landing card or empty slot (never the full column box!). */
      const showHint = (d: Drag, t: DropTarget | null) => {
        const key = targetKey(t)
        if (key === d.hintKey) return
        d.hintKey = key
        d.hint?.removeAttribute('data-drop-hint')
        d.hint = null
        const board = boardRef.current
        const cur = stateRef.current
        if (!t || !board || !cur || dropOnto(cur, d.src, t) === cur) return
        if (t.kind === 'tableau') {
          const colEl = board.querySelector(`[data-testid="tableau-col"][data-col="${t.col}"]`)
          if (colEl) {
            const cards = colEl.querySelectorAll('[data-testid="tableau-card"]')
            d.hint = cards.length > 0 ? cards[cards.length - 1] : colEl.querySelector('[data-testid="empty-col"]')
          }
        } else {
          d.hint = board.querySelector(`[data-testid="foundation"][data-suit="${draggedCards(cur, d.src)[0]?.suit}"]`)
        }
        d.hint?.setAttribute('data-drop-hint', '')
      }

      const detach = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
        window.removeEventListener('blur', blur)
        if (detachDragRef.current === detach) detachDragRef.current = null
      }

      const move = (ev: PointerEvent) => {
        const d = dragRef.current
        if (!d || ev.pointerId !== d.pointerId) return
        const dx = ev.clientX - d.x0
        const dy = ev.clientY - d.y0
        if (!d.ghost) {
          if (!isDragStart(dx, dy)) return
          const board = boardRef.current
          const fx = fxRef.current
          const cur = stateRef.current
          const cards = board && cur && !busyRef.current ? sourceEls(board, cur, d.src) : null
          if (!board || !fx || !cards) {
            dragRef.current = null
            detach()
            return
          }
          d.ids = cards.map((c) => c.id)
          d.zones = readZones(board)
          d.lead = boxOf(cards[0].el)
          d.ghost = liftCards(board, fx, cards)
          setSel(null)
          setHintMove(null)
        }
        if (ev.cancelable) ev.preventDefault()
        d.dx = dx
        d.dy = dy
        moveGhost(d.ghost, dx, dy)
        showHint(d, pickDropTarget(shifted(d.lead!, dx, dy), d.zones, d.src))
      }

      const finish = (d: Drag, dx: number, dy: number, drop: boolean) => {
        detach()
        dragRef.current = null
        const g = d.ghost
        if (!g) return
        draggedRef.current = { at: performance.now(), els: g.hidden.map((el) => el.closest('button') ?? el) }
        showHint(d, null)
        const cur = stateRef.current
        const same = !!cur && draggedCards(cur, d.src).map(cardId).join() === d.ids.join()
        const t = drop && same ? pickDropTarget(shifted(d.lead!, dx, dy), d.zones, d.src) : null
        const next = cur && t ? dropOnto(cur, d.src, t) : cur
        if (cur && next && next !== cur) {
          unhideCards(g)
          apply(next)
          releaseGhost(g)
          return
        }
        if (t) play('error')
        returningRef.current = returnGhost(
          g,
          dx,
          dy,
          reducedRef.current ? 0 : SLIDE_MS,
          () => {
            returningRef.current = null
          },
          Boolean(t),
        )
      }

      const end = (ev: PointerEvent) => {
        const d = dragRef.current
        if (!d || ev.pointerId !== d.pointerId) return
        finish(d, ev.clientX - d.x0, ev.clientY - d.y0, ev.type === 'pointerup')
      }

      const blur = () => {
        const d = dragRef.current
        if (d) finish(d, d.dx, d.dy, false)
      }

      detachDragRef.current?.()
      detachDragRef.current = detach
      window.addEventListener('pointermove', move, { passive: false })
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)
      window.addEventListener('blur', blur)
    },
    [apply, play, reducedRef],
  )

  useEffect(() => abortDrag, [abortDrag])

  // -- Keyboard shortcuts & 3-modal Tab focus trap (ZERO Enter/Space hijacking on interactive controls!) --

  const handleShortcutKey = useCallback(
    (e: KeyboardEvent | React.KeyboardEvent, isBoardEvent: boolean) => {
      // Avoid double-firing when board onKeyDown bubbles up to window keydown
      if (!isBoardEvent && boardRef.current && e.target instanceof Node && boardRef.current.contains(e.target)) {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return
      if (pendingConfirmRef.current || pausedRef.current) return
      const s = stateRef.current
      const ended = Boolean(s && (s.status === 'won' || manuallyEndedRef.current))
      const endOverlayOpen = !viewingBoardRef.current && Boolean(rootRef.current?.querySelector('[role="alertdialog"]'))
      if (ended && (endOverlayOpen || (e.key !== 'n' && e.key !== 'N'))) return
      if ((busyRef.current || dragRef.current?.ghost) && e.key !== 'n' && e.key !== 'N') return

      const onInteractive =
        e.target instanceof Element &&
        Boolean(e.target.closest('button, a, input, select, textarea, [role="button"]'))

      // Never hijack Enter or Space when focus is on an interactive button/card/link!
      if (e.key === 'Enter' || e.key === ' ') {
        if (onInteractive) return
        if (e.key === ' ') {
          e.preventDefault()
          warm()
          onStock()
        }
        return
      }

      switch (e.key) {
        case 'd':
        case 'D':
          e.preventDefault()
          warm()
          onStock()
          break
        case 'z':
        case 'Z':
        case 'u':
        case 'U':
          e.preventDefault()
          warm()
          undo()
          break
        case 'h':
        case 'H':
          e.preventDefault()
          warm()
          showHintMove()
          break
        case 'a':
        case 'A':
          if (s && isAutoFinishReady(s)) {
            e.preventDefault()
            warm()
            doAutoFinish()
          }
          break
        case 'p':
        case 'P':
          if (s && s.status === 'playing' && !manuallyEndedRef.current) {
            e.preventDefault()
            const pauseBtn = rootRef.current?.querySelector<HTMLElement>('[data-testid="solitaire-pause-btn"]') ?? null
            openPause(pauseBtn, 'keyboard')
          }
          break
        case 'c':
        case 'C':
          e.preventDefault()
          setDeckMode((m) => (m === '2-color' ? '4-color' : '2-color'))
          break
        case 'n':
        case 'N': {
          e.preventDefault()
          warm()
          const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
          requestResetOrDraw({ kind: 'new' }, trigger, 'keyboard')
          break
        }
        case 'r':
        case 'R': {
          e.preventDefault()
          warm()
          const trigger = rootRef.current?.querySelector<HTMLElement>('[data-testid="solitaire-replay-btn"]') ?? null
          requestResetOrDraw({ kind: 'replay' }, trigger, 'keyboard')
          break
        }
        case 'Escape':
          e.preventDefault()
          warm()
          setSel(null)
          setHintMove(null)
          setStatusNote(null)
          break
      }
    },
    [onStock, undo, showHintMove, doAutoFinish, openPause, requestResetOrDraw, warm],
  )

  const onBoardKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      lastModalityRef.current = 'keyboard'
      handleShortcutKey(e, true)
    },
    [handleShortcutKey],
  )

  useEffect(() => {
    const onPointerDown = () => {
      lastModalityRef.current = 'pointer'
    }
    const onKeyDown = (e: KeyboardEvent) => {
      lastModalityRef.current = 'keyboard'

      // 1) Active modal Tab focus trap & Escape handling (confirm, pause, end overlay)
      const activeModal: HTMLElement | null = pendingConfirmRef.current
        ? confirmModalRef.current
        : pausedRef.current
          ? pauseModalRef.current
          : !viewingBoardRef.current && (manuallyEndedRef.current || stateRef.current?.status === 'won')
            ? (rootRef.current?.querySelector<HTMLElement>('[role="alertdialog"]') ?? null)
            : null

      if (activeModal) {
        if (e.key === 'Tab') {
          const focusables = [...activeModal.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter((el) =>
            isFocusableVisible(el, activeModal),
          )
          if (focusables.length > 0) {
            const first = focusables[0]
            const last = focusables[focusables.length - 1]
            const cur = document.activeElement as HTMLElement | null
            if (e.shiftKey) {
              if (!cur || !activeModal.contains(cur) || cur === first) {
                e.preventDefault()
                last.focus()
              }
            } else if (!cur || !activeModal.contains(cur) || cur === last) {
              e.preventDefault()
              first.focus()
            }
          }
          return
        }
        if (e.key === 'Escape') {
          if (pendingConfirmRef.current) {
            e.preventDefault()
            closeConfirm('keyboard')
            return
          }
          if (pausedRef.current) {
            e.preventDefault()
            resumeFromPause('keyboard')
            return
          }
        }
        // Consistent 'n'/'N' shortcut on end overlay regardless of whether focus is inside or outside the board.
        if (
          !pendingConfirmRef.current &&
          !pausedRef.current &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          !e.repeat &&
          !isTypingTarget(e.target) &&
          (e.key === 'n' || e.key === 'N')
        ) {
          if (!overlayGuardRef.current && !busyRef.current) {
            e.preventDefault()
            warm()
            startDeal(freshSeed())
          }
        }
        return
      }

      handleShortcutKey(e, false)
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [closeConfirm, resumeFromPause, handleShortcutKey, startDeal, warm])

  // -- Derived UI State ------------------------------------------------------

  const legalTargets = useMemo(
    () => (state ? getLegalTargets(state, sel) : { foundations: new Set<number>(), tableauCols: new Set<number>() }),
    [state, sel],
  )

  const won = state?.status === 'won'
  const showEndOverlay = Boolean((won && resultShown) || manuallyEnded) && !viewingBoard
  const gameOver = Boolean(won || manuallyEnded)
  const autoReady = state ? isAutoFinishReady(state) : false
  const deadlocked = state && !manuallyEnded ? isDeadlocked(state, drawMode) : false
  const view = cascade ?? state
  const viewScore = view ? scoreOf(view) : 0
  const breakdown = useMemo(
    () => (state ? computeScoreBreakdown(state) : { foundationCards: 0, foundationPoints: 0, clearBonus: 0, total: 0 }),
    [state],
  )
  const displayBest = Math.max(best, viewScore)
  const foundCount = view ? foundationCount(view) : 0
  const headerLocked = Boolean(showEndOverlay || paused || pendingConfirm)

  const renderHeader = (scoreVal: number, bestVal: number, movesVal: number, timeSec: number, isReady: boolean) => (
    <div
      data-testid="game-shell-header"
      className="mb-1.5 flex min-h-11 flex-nowrap items-center justify-between gap-1 sm:mb-2 sm:gap-2"
      onMouseDown={onHeaderMouseDown}
      onClick={onHeaderClick}
    >
      <div data-testid="game-shell-stats" className="flex min-w-0 flex-nowrap items-center">
        <div className="flex flex-col items-center whitespace-nowrap leading-tight">
          <span className="font-semibold uppercase tracking-tight">Score</span>
          <span data-testid="score" className="tabular-nums font-extrabold">
            {scoreVal}
          </span>
          {scoreDelta && !reduced && (
            <span
              key={scoreDelta.id}
              data-testid="solitaire-score-delta"
              aria-hidden="true"
              className="anim-float sol-delta-pill pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[11px] font-extrabold leading-none"
              style={{
                backgroundColor: SOLITAIRE_COLORS.deltaBg,
                borderColor: SOLITAIRE_COLORS.deltaBorder,
                color: SOLITAIRE_COLORS.deltaInk,
              }}
            >
              +{scoreDelta.amount}
            </span>
          )}
        </div>
        <div className="flex flex-col items-center whitespace-nowrap leading-tight">
          <span className="font-semibold uppercase tracking-tight">Best</span>
          <span data-testid="best" className="tabular-nums font-extrabold">
            {bestVal}
          </span>
        </div>
        <div className="flex flex-col items-center whitespace-nowrap leading-tight">
          <span className="font-semibold uppercase tracking-tight">Moves</span>
          <span data-testid="moves" className="tabular-nums font-extrabold">
            {movesVal}
          </span>
        </div>
        <div className="flex flex-col items-center whitespace-nowrap leading-tight">
          <span className="font-semibold uppercase tracking-tight">Time</span>
          <span data-testid="time" className="tabular-nums font-extrabold">
            {formatTime(timeSec)}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center">
        <button
          type="button"
          data-testid="solitaire-mute-btn"
          disabled={!isReady}
          onClick={toggleMuted}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          className="btn-press sol-focus sol-tool-btn inline-flex h-11 w-11 items-center justify-center transition-colors"
        >
          <SoundIcon muted={muted} />
        </button>
        <button
          type="button"
          data-testid="solitaire-pause-btn"
          disabled={!isReady || gameOver || Boolean(pendingConfirm)}
          onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
            const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
            if (paused) resumeFromPause(modality)
            else openPause(e.currentTarget, modality)
          }}
          aria-label={paused ? 'Resume game' : 'Pause game'}
          aria-pressed={paused}
          className="btn-press sol-focus sol-tool-btn inline-flex h-11 w-11 items-center justify-center transition-colors"
        >
          <PauseIcon paused={paused} />
        </button>
        <button
          type="button"
          data-testid="solitaire-new-btn"
          disabled={!isReady || headerLocked}
          aria-hidden={showEndOverlay ? 'true' : undefined}
          tabIndex={showEndOverlay ? -1 : 0}
          onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
            warm()
            const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
            requestResetOrDraw({ kind: 'new' }, e.currentTarget, modality)
          }}
          className="btn-press sol-focus sol-tool-btn inline-flex h-11 items-center justify-center whitespace-nowrap transition-colors"
        >
          New deal
        </button>
      </div>
    </div>
  )

  const footerHint = (
    <p className="mt-1.5 text-center text-xs leading-tight" style={{ color: SOLITAIRE_COLORS.inkSoft }}>
      <span className="sm:hidden">Drag or tap to move · Double-tap for home</span>
      <span className="hidden sm:inline">Drag or click to move · Double-click for home · Space Draw · Z Undo · H Hint · P Pause</span>
    </p>
  )

  // SSR / pre-hydration skeleton matched to exact mounted dimensions -> <= 0.001 cold CLS!
  if (!state || !view) {
    return (
      <div data-solitaire-root="" className="mx-auto w-full select-none">
        <style>{SOL_STYLE}</style>
        <div className="mx-auto w-full max-w-full select-none">
          {renderHeader(0, 0, 0, 0, false)}
          <div
            data-testid="solitaire-board"
            className={`relative rounded-xl border-2 p-1.5 sm:rounded-2xl sm:p-3 ${SOL_VARS}`}
            style={TABLE_STYLE}
          >
            <div className="mb-1.5 h-11 sm:mb-2" />
            <div className="mb-2 sm:mb-3" style={{ height: 'var(--sol-h)' }} />
            <div style={{ minHeight: 'var(--sol-row-min)' }} />
            <div className="mt-1.5 h-9 sm:mt-2" />
            <div className="mt-1.5 h-11 sm:mt-2" />
          </div>
          {footerHint}
        </div>
      </div>
    )
  }

  const isSelectedTableau = (col: number, index: number) =>
    sel?.kind === 'tableau' && sel.col === col && index >= sel.index
  const wasteSelected = sel?.kind === 'waste'
  const isHintStock = hintMove?.from.kind === 'stock'
  const isHintWaste = hintMove?.from.kind === 'waste'
  const isHintToFoundation = (fi: number) => hintMove?.to.kind === 'foundation' && hintMove.to.fi === fi
  const isHintFromTableau = (col: number, index: number) =>
    hintMove?.from.kind === 'tableau' && hintMove.from.col === col && index >= hintMove.from.index
  const isHintToTableau = (col: number) => hintMove?.to.kind === 'tableau' && hintMove.to.col === col

  const trans = reduced ? undefined : 'transform 120ms ease, box-shadow 120ms ease'
  const wasteVisible = drawMode === 3 ? view.waste.slice(-WASTE_FAN) : view.waste.slice(-2)

  return (
    <div
      ref={rootRef}
      data-solitaire-root=""
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      data-lb-open={lbExpanded ? 'true' : 'false'}
      className="mx-auto w-full select-none"
    >
      <style>{SOL_STYLE}</style>
      <div className="mx-auto w-full max-w-full select-none">
        {renderHeader(viewScore, displayBest, view.moves, elapsed, true)}
        <div
          ref={boardRef}
          role="group"
          aria-label="Solitaire botanical card table"
          tabIndex={0}
          onKeyDown={onBoardKeyDown}
          onClickCapture={swallowWhileBusy}
          onDoubleClickCapture={swallowWhileBusy}
          onPointerDown={() => warm()}
          className={`relative rounded-xl border-2 p-1.5 sm:rounded-2xl sm:p-3 ${SOL_VARS}`}
          style={TABLE_STYLE}
          data-testid="solitaire-board"
        >
          {/* Conservatory info strip: Deal #, Home progress, Draw 1/3 toggle, 2C/4C deck toggle */}
          <div
            className="mb-1.5 flex h-11 items-center justify-between gap-1 rounded-lg px-2 sm:mb-2 sm:gap-2 sm:px-3"
            style={{ backgroundColor: SOLITAIRE_COLORS.feltDeep }}
          >
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold sm:gap-3 sm:text-sm" style={{ color: SOLITAIRE_COLORS.zoneLabelInk }}>
              <span data-testid="deal-number" className="whitespace-nowrap font-bold tracking-tight">
                Deal #{dealLabel(dealSeed)}
              </span>
              <span className="tabular-nums whitespace-nowrap text-[11px] font-semibold sm:text-xs" data-testid="home-progress">
                Home {foundCount}/52
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                data-testid="draw-mode-toggle"
                disabled={gameOver || paused || Boolean(pendingConfirm)}
                onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
                  const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
                  requestResetOrDraw(
                    { kind: 'draw', nextMode: drawMode === 3 ? 1 : 3 },
                    e.currentTarget,
                    modality,
                  )
                }}
                aria-pressed={drawMode === 1}
                aria-label={drawMode === 3 ? 'Switch to Draw 1 mode' : 'Switch to Draw 3 mode'}
                className="btn-press sol-focus sol-secondary-btn sol-tool-btn inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1.5 text-[11px] font-bold transition-colors sm:px-2.5 sm:text-xs"
              >
                <DrawModeIcon mode={drawMode} disabled={gameOver || paused || Boolean(pendingConfirm)} />
                <span className="whitespace-nowrap">Draw {drawMode}</span>
              </button>

              <button
                type="button"
                data-testid="deck-color-toggle"
                disabled={gameOver || paused || Boolean(pendingConfirm)}
                onClick={() => setDeckMode((m) => (m === '2-color' ? '4-color' : '2-color'))}
                aria-pressed={deckMode === '4-color'}
                aria-label={deckMode === '4-color' ? 'Switch to 2-color classic deck' : 'Switch to 4-color botanical deck'}
                className="btn-press sol-focus sol-secondary-btn sol-tool-btn inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1.5 text-[11px] font-bold transition-colors sm:px-2.5 sm:text-xs"
              >
                <DeckModeIcon fourColor={deckMode === '4-color'} disabled={gameOver || paused || Boolean(pendingConfirm)} />
                <span className="whitespace-nowrap">{deckMode === '4-color' ? '4-Color' : '2-Color'}</span>
              </button>
            </div>
          </div>

          {/* Top Row: Stock (col 1) | Waste Fan (cols 2-3) | 4 Foundations (cols 4-7) */}
          <div className="sol-grid-7 mb-2 items-start sm:mb-3">
            {/* Stock */}
            <button
              type="button"
              onClick={onStock}
              disabled={gameOver || paused || Boolean(pendingConfirm)}
              aria-label={view.stock.length > 0 ? `Stock, ${view.stock.length} cards` : 'Recycle waste'}
              data-testid="stock"
              className={`btn-press sol-card-btn relative ${CARD_W} ${CARD_H} touch-manipulation rounded-[var(--sol-r)] transition-transform ${
                isHintStock ? 'sol-hint-active' : ''
              }`}
            >
              {view.stock.length > 0 ? (
                <>
                  <CardBack />
                  <span
                    data-testid="stock-count"
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1 right-1 rounded-md border px-1 py-0.5 text-[10px] font-extrabold leading-none tabular-nums sm:text-xs"
                    style={{
                      backgroundColor: SOLITAIRE_COLORS.stockBadgeBg,
                      borderColor: SOLITAIRE_COLORS.stockBadgeBorder,
                      color: SOLITAIRE_COLORS.stockBadgeInk,
                    }}
                  >
                    {view.stock.length}
                  </span>
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center" style={SLOT_STYLE}>
                  <RecycleIcon />
                </div>
              )}
            </button>

            {/* Waste (spans 2 columns so Draw-3 3-card fan displays full rank & suit on every card!) */}
            <div className={`relative col-span-2 ${CARD_H}`}>
              <button
                type="button"
                onClick={onWaste}
                onDoubleClick={onWasteDouble}
                onPointerDown={(e) => beginDrag(e, { kind: 'waste' })}
                disabled={view.waste.length === 0 || gameOver || paused || Boolean(pendingConfirm)}
                aria-label={
                  view.waste.length > 0
                    ? `Waste top ${RANK_LABEL(view.waste[view.waste.length - 1].rank)}${view.waste[view.waste.length - 1].suit}`
                    : 'Waste, empty'
                }
                data-testid="waste"
                data-selected={wasteSelected}
                className={`btn-press sol-card-btn relative h-full w-full rounded-[var(--sol-r)] transition-transform ${
                  view.waste.length > 0 ? 'touch-none' : 'touch-manipulation'
                }`}
              >
                {view.waste.length > 0 ? (
                  wasteVisible.map((c, i, fan) => {
                    const isTop = i === fan.length - 1
                    return (
                      <div
                        key={cardId(c)}
                        data-card={cardId(c)}
                        className={`absolute top-0 ${CARD_H} rounded-[var(--sol-r)] ${
                          isTop && isHintWaste ? 'sol-hint-active' : ''
                        }`}
                        style={{
                          width: 'calc((100% - var(--sol-gap)) / 2)',
                          left: drawMode === 3 ? `calc(${i} * var(--sol-waste-step))` : '0%',
                          zIndex: i + 1,
                          transform: isTop && wasteSelected && !reduced ? 'translateY(-3px)' : undefined,
                          boxShadow: isTop && wasteSelected ? PICKED_RING : undefined,
                          transition: reduced ? undefined : 'left 150ms ease, transform 120ms ease, box-shadow 120ms ease',
                        }}
                      >
                        <CardFace card={c} dim={isTop && wasteSelected} deckMode={deckMode} />
                      </div>
                    )
                  })
                ) : (
                  <div
                    className="h-full"
                    style={{ ...SLOT_STYLE, width: 'calc((100% - var(--sol-gap)) / 2)' }}
                  />
                )}
              </button>
            </div>

            {/* 4 Foundations */}
            {SUITS.map((suit, fi) => {
              const pile = view.foundations[fi]
              const topCard = pile[pile.length - 1]
              const legalDrop = legalTargets.foundations.has(fi)
              const hintDest = isHintToFoundation(fi)
              return (
                <button
                  key={suit}
                  type="button"
                  onClick={() => onFoundation(fi)}
                  disabled={gameOver || paused || Boolean(pendingConfirm)}
                  aria-label={`${SUIT_SYMBOL[suit]} foundation${topCard ? `, top ${RANK_LABEL(topCard.rank)}` : ', empty'}`}
                  data-testid="foundation"
                  data-suit={suit}
                  data-legal-target={legalDrop ? 'true' : undefined}
                  className={`btn-press sol-card-btn relative ${CARD_W} ${CARD_H} touch-manipulation rounded-[var(--sol-r)] transition-transform ${DROP_HINT} ${
                    hintDest ? 'sol-hint-active' : ''
                  }`}
                  style={{
                    boxShadow: legalDrop ? `0 0 0 2.5px ${SOLITAIRE_COLORS.legalRing}` : undefined,
                  }}
                >
                  {topCard ? (
                    <TopCards pile={pile} depth={cascade ? PILE_DEPTH : 2} deckMode={deckMode} />
                  ) : (
                    <div
                      data-empty-foundation=""
                      className="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-[var(--sol-r)] border-2 border-dashed"
                      style={{
                        backgroundColor: hintDest
                          ? SOLITAIRE_COLORS.hintSlotBg
                          : legalDrop
                            ? SOLITAIRE_COLORS.legalHomeBg
                            : SOLITAIRE_COLORS.homeMatBg,
                        borderColor: hintDest
                          ? SOLITAIRE_COLORS.hintRing
                          : legalDrop
                            ? SOLITAIRE_COLORS.legalRing
                            : SOLITAIRE_COLORS.homeMatBorder,
                        color: hintDest
                          ? SOLITAIRE_COLORS.hintBannerInk
                          : legalDrop
                            ? SOLITAIRE_COLORS.legalWatermarkInk
                            : SOLITAIRE_COLORS.homeWatermarkInk,
                        boxShadow: legalDrop || hintDest ? undefined : SOLITAIRE_COLORS.homeMatShadow,
                      }}
                    >
                      <SuitIcon suit={suit} className="h-[46%] w-[58%]" />
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Tableau: 7 aligned columns with dynamic vertical compression & single-card target highlighting */}
          <div
            data-tableau-row=""
            className="sol-grid-7 isolate min-h-[var(--sol-row-min)] items-start"
            style={{ minHeight: holdH ?? undefined }}
          >
            {view.tableau.map((column, col) => {
              const downs = column.filter((c) => !c.faceUp).length
              const gap = upGap(Math.max(0, column.length - 1 - downs), downs)
              const dGap = downGap(column.length)
              let up = 0
              let down = 0
              const positions = column.map((c) => {
                const y = pileOffset(up, down, gap, dGap)
                if (c.faceUp) up++
                else down++
                return y
              })
              const height = column.length === 0 ? 'var(--sol-h)' : `calc(${positions[positions.length - 1]} + var(--sol-h) + 4px)`
              const legalCol = legalTargets.tableauCols.has(col)
              const hintDestCol = isHintToTableau(col)

              return (
                <div
                  key={col}
                  data-testid="tableau-col"
                  data-col={col}
                  data-legal-target={legalCol ? 'true' : undefined}
                  className={`relative ${CARD_W} rounded-[var(--sol-r)]`}
                  style={{ minHeight: height }}
                >
                  {column.length === 0 ? (
                    <button
                      type="button"
                      data-testid="empty-col"
                      onClick={() => onEmptyColumn(col)}
                      disabled={gameOver || paused || Boolean(pendingConfirm)}
                      aria-label={`Empty column ${col + 1}`}
                      className={`btn-press sol-card-btn flex ${CARD_H} w-full touch-manipulation items-center justify-center rounded-[var(--sol-r)] transition-colors ${DROP_HINT} ${
                        hintDestCol ? 'sol-hint-active' : ''
                      }`}
                      style={{
                        border: `2px dashed ${
                          hintDestCol
                            ? SOLITAIRE_COLORS.hintRing
                            : legalCol
                              ? SOLITAIRE_COLORS.legalRing
                              : SOLITAIRE_COLORS.slotBorder
                        }`,
                        backgroundColor: hintDestCol
                          ? SOLITAIRE_COLORS.hintSlotBg
                          : legalCol
                            ? SOLITAIRE_COLORS.legalSlotBg
                            : SOLITAIRE_COLORS.slotBg,
                        color: SOLITAIRE_COLORS.slotGlyphInk,
                        boxShadow: legalCol ? `0 0 0 2px ${SOLITAIRE_COLORS.legalRing}` : undefined,
                      }}
                    >
                      <EmptyColGlyph />
                    </button>
                  ) : (
                    column.map((card, index) => {
                      if (!card.faceUp) {
                        return (
                          <div
                            key={cardId(card)}
                            data-testid="tableau-card"
                            aria-label="Face-down card"
                            className={`absolute left-0 ${CARD_W} ${CARD_H} touch-manipulation rounded-[var(--sol-r)]`}
                            style={{ top: positions[index], zIndex: index + 1 }}
                          >
                            <CardBack />
                          </div>
                        )
                      }
                      const selectedRun = isSelectedTableau(col, index)
                      const isBottom = index === column.length - 1
                      const highlightDrop = isBottom && legalCol
                      const hintFrom = isHintFromTableau(col, index)
                      const hintDest = isBottom && hintDestCol
                      return (
                        <button
                          key={cardId(card)}
                          type="button"
                          onClick={() => onTableauCard(col, index)}
                          onDoubleClick={() => onTableauCardDouble(col, index)}
                          onPointerDown={(e) => beginDrag(e, { kind: 'tableau', col, index })}
                          disabled={gameOver || paused || Boolean(pendingConfirm)}
                          aria-label={`${RANK_LABEL(card.rank)} of ${card.suit}`}
                          data-testid="tableau-card"
                          data-card={cardId(card)}
                          data-selected={selectedRun}
                          data-legal-target={highlightDrop ? 'true' : undefined}
                          className={`btn-press sol-card-btn absolute left-0 ${CARD_W} ${CARD_H} touch-none rounded-[var(--sol-r)] transition-transform ${DROP_HINT} ${
                            hintFrom || hintDest ? 'sol-hint-active' : ''
                          }`}
                          style={{
                            top: positions[index],
                            zIndex: index + 1,
                            transform: selectedRun && !reduced ? 'translateY(-3px)' : undefined,
                            boxShadow: selectedRun
                              ? PICKED_RING
                              : highlightDrop
                                ? `0 0 0 2.5px ${SOLITAIRE_COLORS.legalRing}`
                                : undefined,
                            transition: trans,
                          }}
                        >
                          <CardFace card={card} dim={selectedRun} deckMode={deckMode} />
                        </button>
                      )
                    })
                  )}
                </div>
              )
            })}
          </div>

          {/* Fixed-height contextual status / hint / automatic deadlock banner (0px reflow) */}
          <div className="mt-1.5 min-h-9 sm:mt-2" data-testid="solitaire-status-bar">
            {viewingBoard && gameOver ? (
              <div
                className="flex min-h-11 items-center justify-between gap-2 rounded-lg border-2 px-2.5 py-1 text-xs font-bold sm:text-sm"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.modalBg,
                  borderColor: SOLITAIRE_COLORS.modalBorder,
                  color: SOLITAIRE_COLORS.inkDeep,
                }}
              >
                <span>Viewing finished board</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="solitaire-return-results-btn"
                    onClick={() => {
                      viewingBoardRef.current = false
                      setViewingBoard(false)
                    }}
                    className="btn-press sol-focus sol-secondary-btn inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-bold transition-colors"
                  >
                    Results
                  </button>
                  <button
                    type="button"
                    data-testid="solitaire-viewing-new-btn"
                    onClick={() => startDeal(freshSeed())}
                    className="btn-press sol-focus sol-primary-btn inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-extrabold transition-colors"
                  >
                    New deal
                  </button>
                </div>
              </div>
            ) : deadlocked ? (
              <div
                role="status"
                aria-live="polite"
                data-testid="solitaire-deadlock-banner"
                className="flex min-h-11 items-center justify-between gap-2 rounded-lg border-2 px-2.5 py-1 text-xs font-bold sm:text-sm"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.deadlockBg,
                  borderColor: SOLITAIRE_COLORS.deadlockBorder,
                  color: SOLITAIRE_COLORS.deadlockInk,
                }}
              >
                <span className="truncate">No moves left — Undo, Replay, or finish round</span>
                <button
                  type="button"
                  data-testid="solitaire-finish-deadlock-btn"
                  disabled={paused || Boolean(pendingConfirm)}
                  onClick={endDeadlockRound}
                  className="btn-press sol-focus sol-primary-btn sol-tool-btn inline-flex min-h-9 shrink-0 items-center rounded-lg px-2.5 text-xs font-extrabold transition-colors"
                >
                  End round
                </button>
              </div>
            ) : statusNote ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-9 items-center rounded-lg border px-2.5 py-1 text-xs font-semibold sm:text-sm"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.hintBannerBg,
                  borderColor: SOLITAIRE_COLORS.hintBannerBorder,
                  color: SOLITAIRE_COLORS.hintBannerInk,
                }}
              >
                {statusNote}
              </div>
            ) : (
              <div
                className="flex h-9 items-center justify-between rounded-lg px-2.5 text-xs font-medium"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.feltDeep,
                  color: SOLITAIRE_COLORS.zoneLabelInk,
                }}
              >
                <span className="truncate">
                  {autoReady ? (
                    'All cards uncovered — Auto-finish ready!'
                  ) : sel ? (
                    <>
                      <span className="sm:hidden">Tap a glowing pile to move, or tap again for home.</span>
                      <span className="hidden sm:inline">Click a glowing pile to move, or double-click for home.</span>
                    </>
                  ) : (
                    <>
                      <span className="sm:hidden">Build foundations A→K · Stack alternating K→A.</span>
                      <span className="hidden sm:inline">Build foundations A→K by suit · Stack alternating colors K→A.</span>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Fixed 4-slot bottom action bar (0px button jump, NO dangerous surrender button!) */}
          <div className="mt-1.5 grid grid-cols-4 gap-1 sm:mt-2 sm:gap-2">
            <button
              type="button"
              data-testid="solitaire-undo-btn"
              onClick={undo}
              disabled={history.length === 0 || gameOver || paused || Boolean(pendingConfirm)}
              className="btn-press sol-focus sol-secondary-btn sol-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <UndoIcon />
              <span>Undo</span>
            </button>

            <button
              type="button"
              data-testid="solitaire-hint-btn"
              onClick={showHintMove}
              disabled={gameOver || deadlocked || paused || Boolean(pendingConfirm)}
              className="btn-press sol-focus sol-secondary-btn sol-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <HintIcon />
              <span>Hint</span>
            </button>

            <button
              type="button"
              data-testid="solitaire-auto-btn"
              aria-label="Auto-finish"
              onClick={doAutoFinish}
              disabled={!autoReady || gameOver || paused || Boolean(pendingConfirm)}
              className={`btn-press sol-focus sol-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm ${
                autoReady && !gameOver ? 'sol-forest-btn' : 'sol-secondary-btn'
              }`}
            >
              <FinishIcon />
              <span className="sm:hidden">Auto</span>
              <span className="hidden sm:inline">Auto-finish</span>
            </button>

            <button
              type="button"
              data-testid="solitaire-replay-btn"
              disabled={gameOver || paused || Boolean(pendingConfirm)}
              onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
                warm()
                const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
                requestResetOrDraw({ kind: 'replay' }, e.currentTarget, modality)
              }}
              className="btn-press sol-focus sol-secondary-btn sol-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <ReplayIcon />
              <span>Replay</span>
            </button>
          </div>

          {/* FX Layer: flying cards & drag ghosts (managed by solitaireMotion; above tableau, below modals) */}
          <div ref={fxRef} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ zIndex: 15 }} />

          {/* Classic Solitaire victory bouncing-card cascade (pure DOM/SVG + CSS; disabled under prefers-reduced-motion) */}
          <VictoryBounceCascade active={Boolean(victoryCascade && won && !reduced && !viewingBoard)} deckMode={deckMode} />

          {/* Pause Modal (covers felt to prevent peeking, Tab-trapped, modality-aware focus) */}
          {paused && !pendingConfirm && !gameOver && (
            <div
              ref={pauseModalRef}
              role="dialog"
              aria-modal="true"
              aria-label="Game paused"
              data-testid="gate-paused"
              className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: SOLITAIRE_COLORS.overlayBackdrop }}
            >
              <div
                className="flex w-full max-w-[310px] flex-col items-center gap-3 rounded-2xl border-[3px] px-5 py-5 text-center"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.modalBg,
                  borderColor: SOLITAIRE_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${SOLITAIRE_COLORS.modalShadow}`,
                  color: SOLITAIRE_COLORS.inkDeep,
                }}
              >
                <p className="text-xl font-extrabold tracking-tight">Game Paused</p>
                <p className="text-xs font-semibold sm:text-sm" style={{ color: SOLITAIRE_COLORS.inkSoft }}>
                  Deal #{dealLabel(dealSeed)} · Draw {drawMode} · {state.moves} moves · {formatTime(elapsed)}
                </p>
                <div className="flex w-full flex-col gap-2">
                  <button
                    ref={resumeBtnRef}
                    type="button"
                    data-testid="solitaire-resume-btn"
                    onClick={(e: ReactMouseEvent<HTMLButtonElement>) =>
                      resumeFromPause(e.detail === 0 ? 'keyboard' : 'pointer')
                    }
                    className="btn-press sol-focus sol-forest-btn inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-extrabold transition-colors"
                  >
                    Resume
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="solitaire-pause-replay-btn"
                      onClick={() => startDeal(dealSeedRef.current || freshSeed())}
                      className="btn-press sol-focus sol-secondary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm"
                    >
                      Replay
                    </button>
                    <button
                      type="button"
                      data-testid="solitaire-pause-new-btn"
                      onClick={() => startDeal(freshSeed())}
                      className="btn-press sol-focus sol-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm"
                    >
                      New deal
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* UX#8 Confirmation Modal for mid-game New Deal / Replay / Draw Mode switch */}
          {pendingConfirm && (
            <div
              ref={confirmModalRef}
              role="dialog"
              aria-modal="true"
              aria-label={
                pendingConfirm.kind === 'new'
                  ? 'Start a new deal?'
                  : pendingConfirm.kind === 'replay'
                    ? `Replay Deal #${dealLabel(dealSeed)}?`
                    : `Switch to Draw ${pendingConfirm.nextMode}?`
              }
              data-testid="solitaire-confirm-dialog"
              className="absolute inset-0 z-35 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: SOLITAIRE_COLORS.overlayBackdrop }}
            >
              <div
                className="flex w-full max-w-[310px] flex-col items-center gap-3 rounded-2xl border-[3px] px-5 py-5 text-center"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.modalBg,
                  borderColor: SOLITAIRE_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${SOLITAIRE_COLORS.modalShadow}`,
                  color: SOLITAIRE_COLORS.inkDeep,
                }}
              >
                <p className="text-lg font-extrabold tracking-tight">
                  {pendingConfirm.kind === 'new'
                    ? 'Start a new deal?'
                    : pendingConfirm.kind === 'replay'
                      ? `Replay Deal #${dealLabel(dealSeed)}?`
                      : `Switch to Draw ${pendingConfirm.nextMode}?`}
                </p>
                <p className="text-xs font-medium sm:text-sm" style={{ color: SOLITAIRE_COLORS.inkSoft }}>
                  Current progress ({state.moves} moves, {formatTime(elapsed)}) will be reset.
                </p>
                <div className="grid w-full grid-cols-2 gap-2">
                  <button
                    ref={cancelConfirmBtnRef}
                    type="button"
                    data-testid="solitaire-confirm-cancel"
                    onClick={(e: ReactMouseEvent<HTMLButtonElement>) =>
                      closeConfirm(e.detail === 0 ? 'keyboard' : 'pointer')
                    }
                    className="btn-press sol-focus sol-secondary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="solitaire-confirm-ok"
                    onClick={confirmResetAction}
                    className="btn-press sol-focus sol-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-extrabold transition-colors"
                  >
                    {pendingConfirm.kind === 'new'
                      ? 'New deal'
                      : pendingConfirm.kind === 'replay'
                        ? 'Replay'
                        : `Draw ${pendingConfirm.nextMode}`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Victory / Round Ended Overlay (400ms shield, dark scrim, unified Best, breakdown, stats, View board, collapsible LB) */}
          <GameOverlay
            show={showEndOverlay}
            variant={won ? 'win' : 'lose'}
            title={won ? 'Deal Solved!' : 'Round Ended'}
            testId="game-over"
            tone="cozy"
            compact
          >
            {won && <VictoryCrestSvg />}
            <div className="flex w-full flex-col items-center gap-1 text-xs sm:text-sm" style={{ color: SOLITAIRE_COLORS.inkDeep }}>
              {!won && (
                <p data-testid="solitaire-end-reason" className="text-xs font-bold" style={{ color: SOLITAIRE_COLORS.inkDeep }}>
                  {endReason === 'deadlock' ? 'No more moves available' : 'Round ended early'}
                </p>
              )}
              <p className="font-semibold" style={{ color: SOLITAIRE_COLORS.inkSoft }}>
                Deal #{dealLabel(dealSeed)} · Moves {state.moves} · Time {formatTime(elapsed)}
              </p>
              <div
                className="flex w-full items-center justify-center gap-4 rounded-xl border px-3 py-1.5"
                style={{
                  backgroundColor: SOLITAIRE_COLORS.pillBg,
                  borderColor: SOLITAIRE_COLORS.modalRule,
                }}
              >
                <span>
                  Score <strong className="font-extrabold" style={{ color: SOLITAIRE_COLORS.statAccentInk }}>{breakdown.total}</strong>
                </span>
                <span>
                  Best{' '}
                  <strong data-testid="modal-best" className="font-extrabold" style={{ color: SOLITAIRE_COLORS.inkDeep }}>
                    {displayBest}
                  </strong>
                </span>
              </div>
              <p className="text-[11px] font-medium" style={{ color: SOLITAIRE_COLORS.inkSoft }}>
                {won
                  ? `Cards +${breakdown.foundationPoints} + Clear +${breakdown.clearBonus}`
                  : `Cards +${breakdown.foundationPoints} (${breakdown.foundationCards}/52 home)`}
              </p>
              {stats.plays > 0 && (
                <p data-testid="solitaire-stats-summary" className="text-[11px] font-semibold" style={{ color: SOLITAIRE_COLORS.inkSoft }}>
                  Record: {stats.wins}/{stats.plays} won ({winRate(stats)}%)
                </p>
              )}
            </div>
            <div className="flex w-full items-center justify-center gap-2">
              <button
                type="button"
                data-testid="solitaire-win-new-btn"
                onClick={() => {
                  if (overlayGuardRef.current || busyRef.current) return
                  startDeal(freshSeed())
                }}
                className="btn-press sol-focus sol-primary-btn inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-2.5 text-sm font-extrabold transition-colors sm:px-3"
              >
                New deal
              </button>
              <button
                type="button"
                data-testid="solitaire-win-replay-btn"
                onClick={() => {
                  if (overlayGuardRef.current || busyRef.current) return
                  startDeal(dealSeedRef.current || freshSeed())
                }}
                className="btn-press sol-focus sol-secondary-btn inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-2.5 text-sm font-bold transition-colors sm:px-3"
              >
                Replay
              </button>
            </div>
            <div className="flex w-full items-center justify-center gap-1.5 sm:gap-2">
              <button
                type="button"
                data-testid="solitaire-view-board-btn"
                onClick={() => {
                  if (overlayGuardRef.current || busyRef.current) return
                  viewingBoardRef.current = true
                  setViewingBoard(true)
                }}
                className="btn-press sol-focus sol-secondary-btn inline-flex min-h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 text-xs font-bold transition-colors sm:px-2.5"
              >
                <EyeIcon />
                <span>View board</span>
              </button>
              {displayBest > 0 && (
                <button
                  type="button"
                  data-testid="solitaire-lb-toggle"
                  aria-expanded={lbExpanded}
                  onClick={() => {
                    if (overlayGuardRef.current || busyRef.current) return
                    setLbExpanded((open) => !open)
                  }}
                  className="btn-press sol-focus sol-secondary-btn inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-2 text-xs font-bold transition-colors sm:px-2.5"
                >
                  {lbExpanded ? 'Hide submit' : 'Submit score'}
                </button>
              )}
            </div>
          </GameOverlay>
        </div>
        {footerHint}
      </div>
    </div>
  )
}
