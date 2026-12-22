'use client'

import { PlayZone, inPlayZone } from '@/components/game-shell/PlayZone'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  isSolved,
  keyOf,
  levelCount,
  loadLevel,
  move,
  reset,
  tileAt,
  type Cell,
  type Direction,
  type GameState,
} from '@/lib/games/sokoban/engine'
import {
  BUMP_DURATION_MS,
  chapterThemeOf,
  countTargetsPlaced,
  createHistoryStacks,
  findDeadlockedBoxes,
  findTapPath,
  formatMoves,
  formatPushes,
  GARDEN_CHAPTERS,
  GARDEN_LEVELS,
  levelClearStatus,
  levelSpecOf,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  popRedoSnapshot,
  popUndoSnapshot,
  pushUndoSnapshot,
  SOKOBAN_COLORS,
  statusHintCopy,
  SWIPE_THRESHOLD_PX,
  wallNeighbors,
  type ChapterTheme,
  type HistoryStacks,
  type WallConnectivity,
} from '@/lib/games/sokoban/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const KEY_DIRS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
}

const bestKey = (storageKey: string, level: number) => `${storageKey}:lvl${level}`

function loadBest(storageKey: string, level: number): number | null {
  const raw = localStorage.getItem(bestKey(storageKey, level))
  const n = Number(raw)
  return raw !== null && Number.isFinite(n) && n > 0 ? n : null
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16 9l5 6M21 9l-5 6"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 7L4 12l5 5M5 12h9a6 6 0 1 1 0 12h-1"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function RedoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M15 7l5 5-5 5M19 12h-9a6 6 0 1 0 0 12h1"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function StarIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path d="M12 2.4l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 16.95l-5.7 3.01 1.09-6.35-4.62-4.5 6.38-.93L12 2.4Z" />
    </svg>
  )
}

function RestartIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M4 12a8 8 0 1 0 2.3-5.6L4 8.5M4 4v4.5h4.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M6 9l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M5 12.5l4.8 4.8L19 7.5"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 3L2.8 19.5a1 1 0 0 0 .87 1.5h16.66a1 1 0 0 0 .87-1.5L12 3Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M12 9.5v4.5M12 17.2h.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function ArrowIcon({ dir }: { dir: Direction }) {
  const path =
    dir === 'up'
      ? 'M12 5v14M6 11l6-6 6 6'
      : dir === 'down'
        ? 'M12 19V5M6 13l6 6 6-6'
        : dir === 'left'
          ? 'M5 12h14M11 6l-6 6 6 6'
          : 'M19 12H5M13 6l6 6-6 6'
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d={path} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function WallTile({ conn, theme }: { conn: WallConnectivity; theme: ChapterTheme }) {
  const tl = !conn.top && !conn.left ? '6px' : '0'
  const tr = !conn.top && !conn.right ? '6px' : '0'
  const br = !conn.bottom && !conn.right ? '6px' : '0'
  const bl = !conn.bottom && !conn.left ? '6px' : '0'
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 block overflow-hidden"
      style={{
        backgroundColor: theme.wallBody,
        borderTopLeftRadius: tl,
        borderTopRightRadius: tr,
        borderBottomRightRadius: br,
        borderBottomLeftRadius: bl,
        boxShadow: [
          !conn.top ? `inset 0 3px 0 ${theme.wallTopHighlight}` : '',
          !conn.bottom ? `inset 0 -4px 0 ${theme.wallBottomShadow}` : '',
          !conn.left ? `inset 2px 0 0 ${theme.wallTopHighlight}` : '',
          !conn.right ? `inset -2px 0 0 ${theme.wallBottomShadow}` : '',
        ]
          .filter(Boolean)
          .join(', '),
      }}
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" preserveAspectRatio="none">
        <line
          x1="0"
          y1="16"
          x2="32"
          y2="16"
          stroke={theme.wallMortar}
          strokeWidth="1.4"
          opacity="0.7"
        />
        <line
          x1="16"
          y1="0"
          x2="16"
          y2="16"
          stroke={theme.wallMortar}
          strokeWidth="1.4"
          opacity="0.7"
        />
        <line
          x1="8"
          y1="16"
          x2="8"
          y2="32"
          stroke={theme.wallMortar}
          strokeWidth="1.4"
          opacity="0.55"
        />
        <line
          x1="24"
          y1="16"
          x2="24"
          y2="32"
          stroke={theme.wallMortar}
          strokeWidth="1.4"
          opacity="0.55"
        />
        {!conn.top && (
          <line
            x1="4"
            y1="3.2"
            x2="28"
            y2="3.2"
            stroke={theme.wallAccent}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.75"
          />
        )}
      </svg>
    </span>
  )
}

function TargetMarker({ underPlayer }: { underPlayer: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute flex items-center justify-center ${
        underPlayer ? 'inset-[4%]' : 'inset-[16%]'
      }`}
    >
      <svg viewBox="0 0 40 40" className="h-full w-full">
        {underPlayer ? (
          <>
            <polygon
              points="20,2 38,20 20,38 2,20"
              fill={SOKOBAN_COLORS.targetFill}
              stroke={SOKOBAN_COLORS.targetRing}
              strokeWidth="3.2"
            />
            <circle cx="20" cy="4" r="2.2" fill={SOKOBAN_COLORS.targetCenter} />
            <circle cx="36" cy="20" r="2.2" fill={SOKOBAN_COLORS.targetCenter} />
            <circle cx="20" cy="36" r="2.2" fill={SOKOBAN_COLORS.targetCenter} />
            <circle cx="4" cy="20" r="2.2" fill={SOKOBAN_COLORS.targetCenter} />
          </>
        ) : (
          <>
            <polygon
              points="20,3 37,20 20,37 3,20"
              fill={SOKOBAN_COLORS.targetFill}
              stroke={SOKOBAN_COLORS.targetRing}
              strokeWidth="3"
            />
            <circle
              cx="20"
              cy="20"
              r="7.5"
              fill="none"
              stroke={SOKOBAN_COLORS.targetRing}
              strokeWidth="2.6"
            />
            <circle cx="20" cy="20" r="3" fill={SOKOBAN_COLORS.targetCenter} />
          </>
        )}
      </svg>
    </span>
  )
}

function CratePiece({
  settled,
  deadlocked,
  animClass,
}: {
  settled: boolean
  deadlocked: boolean
  animClass: string
}) {
  const outer = deadlocked
    ? SOKOBAN_COLORS.boxDeadlockFrame
    : settled
      ? SOKOBAN_COLORS.boxSettledFrame
      : SOKOBAN_COLORS.boxFrame
  const body = deadlocked
    ? SOKOBAN_COLORS.boxDeadlockBody
    : settled
      ? SOKOBAN_COLORS.boxSettledBody
      : SOKOBAN_COLORS.boxBody
  const inner = deadlocked
    ? SOKOBAN_COLORS.boxDeadlockBody
    : settled
      ? SOKOBAN_COLORS.boxSettledInner
      : SOKOBAN_COLORS.boxInner

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-[10%] block ${animClass}`}
      data-box-state={deadlocked ? 'deadlocked' : settled ? 'settled' : 'normal'}
    >
      <svg viewBox="0 0 40 40" className="h-full w-full">
        <rect x="2" y="2" width="36" height="36" rx="6" fill={body} stroke={outer} strokeWidth="3.2" />
        <rect x="7" y="7" width="26" height="26" rx="3" fill={inner} stroke={outer} strokeWidth="2" />
        {!settled && (
          <>
            <line x1="8" y1="8" x2="32" y2="32" stroke={outer} strokeWidth="2.6" strokeLinecap="round" />
            <line x1="32" y1="8" x2="8" y2="32" stroke={outer} strokeWidth="2.6" strokeLinecap="round" />
            {!deadlocked && (
              <line
                x1="7"
                y1="5.5"
                x2="33"
                y2="5.5"
                stroke={SOKOBAN_COLORS.boxHighlight}
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </>
        )}
        {settled && (
          <path
            d="M12 20.5L17.8 26.2L28.5 14.2"
            fill="none"
            stroke={SOKOBAN_COLORS.boxSettledCheck}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {deadlocked && (
        <span
          data-testid="sokoban-deadlock-badge"
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black leading-none"
          style={{
            backgroundColor: SOKOBAN_COLORS.boxDeadlockBadgeBg,
            color: SOKOBAN_COLORS.boxDeadlockBadgeInk,
            border: `1.5px solid ${SOKOBAN_COLORS.boxSettledCheck}`,
          }}
        >
          !
        </span>
      )}
    </span>
  )
}

function GardenerPiece({
  facing,
  animClass,
}: {
  facing: Direction
  animClass: string
}) {
  const eyeOffset =
    facing === 'left'
      ? { dx: -3.2, dy: 0 }
      : facing === 'right'
        ? { dx: 3.2, dy: 0 }
        : facing === 'up'
          ? { dx: 0, dy: -3.2 }
          : { dx: 0, dy: 2.2 }

  const brimShift =
    facing === 'left'
      ? 'translate(-2, 0)'
      : facing === 'right'
        ? 'translate(2, 0)'
        : facing === 'up'
          ? 'translate(0, -2)'
          : 'translate(0, 1.5)'

  return (
    <span
      aria-hidden="true"
      data-facing={facing}
      className={`pointer-events-none absolute inset-[13%] block ${animClass}`}
    >
      <svg viewBox="0 0 40 40" className="h-full w-full">
        {/* Tunic shoulders */}
        <ellipse
          cx="20"
          cy="28"
          rx="12.5"
          ry="8.5"
          fill={SOKOBAN_COLORS.playerTunic}
          stroke={SOKOBAN_COLORS.playerOutline}
          strokeWidth="2.4"
        />
        {/* Face */}
        <circle
          cx="20"
          cy="20"
          r="9.5"
          fill={SOKOBAN_COLORS.playerFace}
          stroke={SOKOBAN_COLORS.playerOutline}
          strokeWidth="2.2"
        />
        {/* Straw sun hat */}
        <g transform={brimShift}>
          <ellipse
            cx="20"
            cy="12.5"
            rx="13"
            ry="4.8"
            fill={SOKOBAN_COLORS.playerHat}
            stroke={SOKOBAN_COLORS.playerOutline}
            strokeWidth="2"
          />
          <path
            d="M12.5 12.2C13 6.5 27 6.5 27.5 12.2Z"
            fill={SOKOBAN_COLORS.playerHat}
            stroke={SOKOBAN_COLORS.playerOutline}
            strokeWidth="2"
          />
          <line
            x1="13.2"
            y1="11.6"
            x2="26.8"
            y2="11.6"
            stroke={SOKOBAN_COLORS.playerHatBand}
            strokeWidth="2.2"
          />
        </g>
        {/* Directional eyes */}
        {facing !== 'up' && (
          <>
            <circle
              cx={16.5 + eyeOffset.dx}
              cy={20.5 + eyeOffset.dy}
              r="1.9"
              fill={SOKOBAN_COLORS.playerEye}
            />
            <circle
              cx={23.5 + eyeOffset.dx}
              cy={20.5 + eyeOffset.dy}
              r="1.9"
              fill={SOKOBAN_COLORS.playerEye}
            />
          </>
        )}
      </svg>
    </span>
  )
}

export function GameSokoban({ storageKey }: { storageKey: string }) {
  // Deterministic initial level (no rng/storage) avoids first-paint skeleton height jump (CLS).
  const [state, setState] = useState<GameState>(() => loadLevel(0))
  const [best, setBest] = useState<number | null>(null)
  const [solved, setSolved] = useState(false)
  const [solveSeen, setSolveSeen] = useState(false)
  const [nudge, setNudge] = useState<{ dir: Direction; key: number } | null>(null)
  const [bump, setBump] = useState<{ dir: Direction; key: number } | null>(null)
  const [pushes, setPushes] = useState(0)
  const [facing, setFacing] = useState<Direction>('right')
  const [isNewBest, setIsNewBest] = useState(false)
  const [clearedLevels, setClearedLevels] = useState<ReadonlySet<number>>(() => new Set())
  const [atParLevels, setAtParLevels] = useState<ReadonlySet<number>>(() => new Set())
  const [overlayShielded, setOverlayShielded] = useState(false)
  const [levelPickerOpen, setLevelPickerOpen] = useState(false)
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false)
  const [walkTrail, setWalkTrail] = useState<ReadonlySet<string>>(() => new Set())

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement | null>(null)
  const boardGridRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<GameState>(state)
  const stacksRef = useRef<HistoryStacks>(createHistoryStacks())
  const solvedRef = useRef(false)
  const pushesRef = useRef(0)
  const facingRef = useRef<Direction>('right')
  const nudgeSeq = useRef(0)
  const bumpSeq = useRef(0)
  const lastBumpAudioAtRef = useRef(-Infinity)
  const solvedAtRef = useRef(-Infinity)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const bumpTimerRef = useRef<number | null>(null)
  const trailTimerRef = useRef<number | null>(null)
  const pointerStartRef = useRef<{ x: number; y: number; inZone: boolean } | null>(null)
  const lastBoardPointerAtRef = useRef(-Infinity)
  const levelPickerOpenRef = useRef(false)
  const confirmRestartOpenRef = useRef(false)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const levelPickerCloseBtnRef = useRef<HTMLButtonElement | null>(null)

  levelPickerOpenRef.current = levelPickerOpen
  confirmRestartOpenRef.current = confirmRestartOpen

  const clearTimers = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    if (bumpTimerRef.current !== null) {
      window.clearTimeout(bumpTimerRef.current)
      bumpTimerRef.current = null
    }
    if (trailTimerRef.current !== null) {
      window.clearTimeout(trailTimerRef.current)
      trailTimerRef.current = null
    }
    setOverlayShielded(false)
  }, [])

  const clearTimersRef = useRef(clearTimers)
  clearTimersRef.current = clearTimers

  const activateOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
    }
    solvedAtRef.current = Date.now()
    setOverlayShielded(true)
    overlayShieldTimerRef.current = window.setTimeout(() => {
      overlayShieldTimerRef.current = null
      setOverlayShielded(false)
    }, OVERLAY_SHIELD_MS)
  }, [])

  const activateOverlayShieldRef = useRef(activateOverlayShield)
  activateOverlayShieldRef.current = activateOverlayShield

  const triggerBump = useCallback(
    (dir: Direction) => {
      facingRef.current = dir
      setFacing(dir)
      const now = Date.now()
      if (now - lastBumpAudioAtRef.current >= 120) {
        lastBumpAudioAtRef.current = now
        play('bump')
      }
      if (reducedRef.current) return
      bumpSeq.current += 1
      setBump({ dir, key: bumpSeq.current })
      if (bumpTimerRef.current !== null) window.clearTimeout(bumpTimerRef.current)
      bumpTimerRef.current = window.setTimeout(() => {
        bumpTimerRef.current = null
        setBump(null)
      }, BUMP_DURATION_MS)
    },
    [play, reducedRef],
  )

  const triggerBumpRef = useRef(triggerBump)
  triggerBumpRef.current = triggerBump

  useEffect(
    () => () => {
      clearTimersRef.current()
    },
    [],
  )

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const startLevel = useCallback(
    (index: number) => {
      clearTimersRef.current()
      stacksRef.current = createHistoryStacks()
      solvedRef.current = false
      pushesRef.current = 0
      facingRef.current = 'right'
      solvedAtRef.current = -Infinity
      setSolved(false)
      setSolveSeen(false)
      setNudge(null)
      setBump(null)
      setPushes(0)
      setFacing('right')
      setIsNewBest(false)
      setLevelPickerOpen(false)
      setConfirmRestartOpen(false)
      setWalkTrail(new Set())
      const s = loadLevel(index)
      commit(s)
      setBest(loadBest(storageKey, s.levelIndex))
    },
    [commit, storageKey],
  )

  // Initial mount — level 0.
  useEffect(() => {
    startLevel(0)
  }, [startLevel])

  // Sync in-memory clear/At-Par badges when a loaded level already has a recorded best.
  useEffect(() => {
    if (best === null) return
    const idx = state.levelIndex
    setClearedLevels((prev) => {
      if (prev.has(idx)) return prev
      const updated = new Set(prev)
      updated.add(idx)
      return updated
    })
    if (best <= levelSpecOf(idx).par) {
      setAtParLevels((prev) => {
        if (prev.has(idx)) return prev
        const updated = new Set(prev)
        updated.add(idx)
        return updated
      })
    }
  }, [best, state.levelIndex])

  // Focus safety when dialogs open/close or solved activates.
  useEffect(() => {
    if (confirmRestartOpen) confirmCancelBtnRef.current?.focus()
  }, [confirmRestartOpen])

  useEffect(() => {
    if (levelPickerOpen) levelPickerCloseBtnRef.current?.focus()
  }, [levelPickerOpen])

  useEffect(() => {
    if (!solved) return
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active) && !isTypingTarget(active)) {
      active.blur()
    }
  }, [solved])

  const doMove = useCallback(
    (dir: Direction) => {
      const s = stateRef.current
      if (!s || solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) return
      const next = move(s, dir)
      if (next === s) {
        triggerBumpRef.current(dir)
        return
      }

      const pushed = s.boxes.has(keyOf(next.player.row, next.player.col))
      pushUndoSnapshot(stacksRef.current, {
        boxes: [...s.boxes],
        player: { ...s.player },
        moves: s.moves,
        pushes: pushesRef.current,
        facing: facingRef.current,
      })
      const nextPushes = pushesRef.current + (pushed ? 1 : 0)
      pushesRef.current = nextPushes
      facingRef.current = dir
      setPushes(nextPushes)
      setFacing(dir)
      setBump(null)
      commit(next)

      // Nudge/step animation cue.
      nudgeSeq.current += 1
      if (!reducedRef.current) setNudge({ dir, key: nudgeSeq.current })

      // Did a box land on (or slide off) a target this step?
      let onTargetBefore = 0
      let onTargetAfter = 0
      for (const k of s.boxes) {
        const [r, c] = k.split(',').map(Number)
        if (s.targets[r][c]) onTargetBefore++
      }
      for (const k of next.boxes) {
        const [r, c] = k.split(',').map(Number)
        if (next.targets[r][c]) onTargetAfter++
      }

      if (isSolved(next)) {
        solvedRef.current = true
        setSolved(true)
        setClearedLevels((prev) => {
          const updated = new Set(prev)
          updated.add(next.levelIndex)
          return updated
        })
        if (next.moves <= levelSpecOf(next.levelIndex).par) {
          setAtParLevels((prev) => {
            const updated = new Set(prev)
            updated.add(next.levelIndex)
            return updated
          })
        }
        activateOverlayShieldRef.current()
        play('win')
        // 개인 기록: 클리어한 레벨 수 누적(소코반은 패배 없음 → 항상 승) → 스탯 패널이 읽는다.
        recordResult(storageKey.replace(/^best:/, ''), { won: true })
        const prevBest = loadBest(storageKey, next.levelIndex)
        if (prevBest === null || next.moves < prevBest) {
          localStorage.setItem(bestKey(storageKey, next.levelIndex), String(next.moves))
          setBest(next.moves)
          setIsNewBest(true)
        } else {
          setBest(prevBest)
          setIsNewBest(false)
        }
      } else if (onTargetAfter > onTargetBefore) {
        play('match') // a box just settled onto a target
      } else if (onTargetAfter < onTargetBefore) {
        play('flip') // a box slid off a target
      } else {
        play('move')
      }
    },
    [commit, play, reducedRef, storageKey],
  )

  const handleCellTap = useCallback(
    (targetRow: number, targetCol: number) => {
      const s = stateRef.current
      if (!s || solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) return
      const plan = findTapPath(s, targetRow, targetCol)
      if (!plan) return

      if (plan.kind === 'push') {
        doMove(plan.directions[0])
        return
      }

      // Walk along shortest BFS path in one responsive step with accurate move count & single-press Undo.
      let cur = s
      for (const d of plan.directions) {
        const step = move(cur, d)
        if (step === cur) break
        cur = step
      }
      if (cur === s) return

      const lastDir = plan.directions[plan.directions.length - 1]
      pushUndoSnapshot(stacksRef.current, {
        boxes: [...s.boxes],
        player: { ...s.player },
        moves: s.moves,
        pushes: pushesRef.current,
        facing: facingRef.current,
      })
      facingRef.current = lastDir
      setFacing(lastDir)
      setBump(null)
      commit(cur)

      nudgeSeq.current += 1
      if (!reducedRef.current) {
        setNudge({ dir: lastDir, key: nudgeSeq.current })
        setWalkTrail(new Set(plan.cells.map((cell: Cell) => keyOf(cell.row, cell.col))))
        if (trailTimerRef.current !== null) window.clearTimeout(trailTimerRef.current)
        trailTimerRef.current = window.setTimeout(() => {
          trailTimerRef.current = null
          setWalkTrail(new Set())
        }, 220)
      }
      play('move')
    },
    [commit, doMove, play, reducedRef],
  )

  const undo = useCallback(() => {
    const s = stateRef.current
    if (!s || solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) return
    const snap = popUndoSnapshot(stacksRef.current, {
      boxes: [...s.boxes],
      player: { ...s.player },
      moves: s.moves,
      pushes: pushesRef.current,
      facing: facingRef.current,
    })
    if (!snap) return
    pushesRef.current = snap.pushes
    facingRef.current = snap.facing
    setPushes(snap.pushes)
    setFacing(snap.facing)
    setNudge(null)
    setBump(null)
    setWalkTrail(new Set())
    commit({ ...s, boxes: new Set(snap.boxes), player: snap.player, moves: snap.moves })
    play('flip')
  }, [commit, play])

  const redo = useCallback(() => {
    const s = stateRef.current
    if (!s || solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) return
    const snap = popRedoSnapshot(stacksRef.current, {
      boxes: [...s.boxes],
      player: { ...s.player },
      moves: s.moves,
      pushes: pushesRef.current,
      facing: facingRef.current,
    })
    if (!snap) return
    const nextState: GameState = {
      ...s,
      boxes: new Set(snap.boxes),
      player: snap.player,
      moves: snap.moves,
    }
    const beforePlaced = countTargetsPlaced(s).placed
    const afterPlaced = countTargetsPlaced(nextState).placed
    pushesRef.current = snap.pushes
    facingRef.current = snap.facing
    setPushes(snap.pushes)
    setFacing(snap.facing)
    setNudge(null)
    setBump(null)
    setWalkTrail(new Set())
    commit(nextState)
    play(afterPlaced > beforePlaced ? 'match' : 'move')
  }, [commit, play])

  const restartLevelNow = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    clearTimersRef.current()
    stacksRef.current = createHistoryStacks()
    solvedRef.current = false
    pushesRef.current = 0
    facingRef.current = 'right'
    solvedAtRef.current = -Infinity
    setSolved(false)
    setSolveSeen(false)
    setNudge(null)
    setBump(null)
    setPushes(0)
    setFacing('right')
    setIsNewBest(false)
    setConfirmRestartOpen(false)
    setLevelPickerOpen(false)
    setWalkTrail(new Set())
    commit(reset(s))
  }, [commit])

  const requestRestart = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    setLevelPickerOpen(false)
    if (solvedRef.current || s.moves === 0) {
      restartLevelNow()
      return
    }
    setConfirmRestartOpen(true)
  }, [restartLevelNow])

  const nextLevel = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    startLevel((s.levelIndex + 1) % levelCount)
  }, [startLevel])

  // Keyboard controls — guarded against modifiers, IME, typing targets, solved state, and modals.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'Escape') {
        if (confirmRestartOpenRef.current) {
          e.preventDefault()
          setConfirmRestartOpen(false)
        } else if (levelPickerOpenRef.current) {
          e.preventDefault()
          setLevelPickerOpen(false)
        }
        return
      }

      if (confirmRestartOpenRef.current || levelPickerOpenRef.current) return

      if (e.key === 'r' || e.key === 'R') {
        if (e.repeat) return
        e.preventDefault()
        requestRestart()
        return
      }

      if (solvedRef.current) return

      if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault()
        redo()
        return
      }
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      const dir = KEY_DIRS[e.key]
      if (dir) {
        e.preventDefault()
        doMove(dir)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doMove, redo, requestRestart, undo])

  const resolveCellFromEvent = useCallback(
    (clientX: number, clientY: number, target: EventTarget | null): Cell | null => {
      const s = stateRef.current
      if (!s) return null
      const grid = boardGridRef.current
      if (grid) {
        const rect = grid.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          const col = Math.floor(((clientX - rect.left) / rect.width) * s.width)
          const row = Math.floor(((clientY - rect.top) / rect.height) * s.height)
          if (row >= 0 && row < s.height && col >= 0 && col < s.width) {
            return { row, col }
          }
        }
      }
      if (target instanceof Element) {
        const cellEl = target.closest<HTMLElement>('[data-row][data-col]')
        if (cellEl) {
          const row = Number(cellEl.dataset.row)
          const col = Number(cellEl.dataset.col)
          if (Number.isInteger(row) && Number.isInteger(col)) return { row, col }
        }
      }
      return null
    },
    [],
  )

  const onBoardPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    lastBoardPointerAtRef.current = Date.now()
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      inZone: e.pointerType !== 'touch' || inPlayZone(e),
    }
  }, [])

  const onBoardPointerCancel = useCallback(() => {
    lastBoardPointerAtRef.current = Date.now()
    pointerStartRef.current = null
  }, [])

  const onBoardPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) {
        pointerStartRef.current = null
        return
      }
      lastBoardPointerAtRef.current = Date.now()
      const start = pointerStartRef.current
      pointerStartRef.current = null
      if (!start) return

      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_THRESHOLD_PX) {
        if (!start.inZone) return
        doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
        return
      }

      const cell = resolveCellFromEvent(e.clientX, e.clientY, e.target)
      if (cell) handleCellTap(cell.row, cell.col)
    },
    [doMove, handleCellTap, resolveCellFromEvent],
  )

  // Compat-click guard: blocks pointer-originated click (detail > 0) within 500ms; passes AT detail === 0.
  const onBoardClick = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (solvedRef.current || confirmRestartOpenRef.current || levelPickerOpenRef.current) return
      if (e.detail > 0 && Date.now() - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS) {
        return
      }
      const cell = resolveCellFromEvent(e.clientX, e.clientY, e.target)
      if (cell) handleCellTap(cell.row, cell.col)
    },
    [handleCellTap, resolveCellFromEvent],
  )

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const onOverlayNext = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - solvedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      nextLevel()
    },
    [blurOnPointer, nextLevel],
  )

  const onOverlayReplay = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - solvedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      restartLevelNow()
    },
    [blurOnPointer, restartLevelNow],
  )

  const onOverlayViewBoard = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - solvedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      setSolveSeen(true)
    },
    [blurOnPointer],
  )

  const onShowResult = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      blurOnPointer(e)
      setSolveSeen(false)
    },
    [blurOnPointer],
  )

  const deadlock = useMemo(() => findDeadlockedBoxes(state), [state])
  const targetCounts = useMemo(() => countTargetsPlaced(state), [state])

  const spec = levelSpecOf(state.levelIndex)
  const chapter = chapterThemeOf(state.levelIndex)
  const isLastLevel = state.levelIndex === levelCount - 1
  const hasDeadlock = !solved && deadlock.boxes.size > 0
  const hintCopy = statusHintCopy(
    solved ? (isLastLevel ? 'all-cleared' : 'solved') : hasDeadlock ? 'deadlock' : 'playing',
  )

  const mobileHint = (
    <span className="sm:hidden" data-testid="sokoban-mobile-hint">
      {hintCopy.mobile}
    </span>
  )

  const stats = [
    { label: 'Moves', value: state.moves, testId: 'moves' },
    { label: 'Par', value: spec.par, testId: 'sokoban-par' },
    { label: 'Best', value: best !== null ? best : '—', testId: 'sokoban-best' },
  ]

  const headerExtra = (
    <button
      type="button"
      data-testid="sokoban-level-trigger"
      onClick={(e) => {
        blurOnPointer(e)
        setConfirmRestartOpen(false)
        setLevelPickerOpen((open) => !open)
      }}
      aria-expanded={levelPickerOpen}
      aria-haspopup="dialog"
      aria-label={`Select level, currently level ${state.levelIndex + 1} of ${levelCount}`}
      className="btn-press sok-focus sok-level-trigger flex h-11 flex-col items-center justify-center whitespace-nowrap rounded-[10px] leading-tight transition-colors lg:hidden"
    >
      <span className="text-[10px] font-semibold uppercase tracking-wide sm:text-xs" style={{ color: SOKOBAN_COLORS.inkSoft }}>
        LV
      </span>
      <span className="inline-flex items-center gap-0.5 text-xs font-extrabold tabular-nums sm:text-sm" style={{ color: SOKOBAN_COLORS.inkDeep }}>
        <span>
          {state.levelIndex + 1}/{levelCount}
        </span>
        <ChevronDownIcon />
      </span>
    </button>
  )

  const headerActions = (
    <button
      type="button"
      data-testid="sokoban-mute-btn"
      onClick={(e) => {
        blurOnPointer(e)
        toggleMuted()
      }}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="btn-press sok-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
    >
      <SoundIcon muted={muted} />
    </button>
  )

  const stageFrameStyle: CSSProperties = {
    backgroundColor: chapter.stageBg,
    border: `3px solid ${SOKOBAN_COLORS.boardOuterBorder}`,
    boxShadow: `0 4px 0 ${SOKOBAN_COLORS.boardShadow}`,
  }

  const winOverlayVisible = solved && !solveSeen
  const controlsDisabled = solved || confirmRestartOpen || levelPickerOpen
  const canUndo = stacksRef.current.undo.length > 0 && !solved
  const canRedo = stacksRef.current.redo.length > 0 && !solved
  const atPar = solved && state.moves <= spec.par

  let pushedBox: { r: number; c: number } | null = null
  if (nudge) {
    const dv = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[nudge.dir]
    pushedBox = { r: state.player.row + dv[0], c: state.player.col + dv[1] }
  }

  const progressPct =
    targetCounts.total > 0 ? Math.round((targetCounts.placed / targetCounts.total) * 100) : 0

  return (
    <div ref={rootRef} data-sokoban-root data-level={state.levelIndex + 1} data-chapter={chapter.id} className="w-full">
      <style>{SCOPED_CSS}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[760px]"
        stats={stats}
        headerExtra={headerExtra}
        headerActions={headerActions}
        onNewGame={requestRestart}
        newGameLabel="Restart"
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={mobileHint}
      >
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,448px)_minmax(0,1fr)] lg:items-start lg:gap-5">
          {/* Left column: Mobile Status Strip + Single Tactile Garden Board Frame */}
          <div className="relative flex flex-col gap-1.5 lg:col-start-1">
            {/* Fixed 30px single-line status bar on mobile/tablet; hidden on desktop where sidebar owns level+boxes (deadlock banner floats cleanly on desktop with 0px shift). */}
            <div
              className={
                hasDeadlock
                  ? 'h-[30px] w-full lg:pointer-events-none lg:absolute lg:inset-x-3 lg:top-2 lg:z-20 lg:h-[30px]'
                  : 'h-[30px] w-full lg:hidden'
              }
            >
              {hasDeadlock ? (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="sokoban-deadlock-banner"
                  className="flex h-full items-center justify-between gap-2 rounded-lg border-2 px-2.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: SOKOBAN_COLORS.deadlockBannerBg,
                    borderColor: SOKOBAN_COLORS.deadlockBannerBorder,
                    color: SOKOBAN_COLORS.deadlockBannerInk,
                  }}
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                    <AlertIcon />
                    <span className="truncate sm:hidden">Box stuck — tap Undo</span>
                    <span className="hidden truncate sm:inline">Box stuck — press Undo</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {targetCounts.placed}/{targetCounts.total}
                  </span>
                </div>
              ) : (
                <div
                  data-testid="sokoban-status-bar"
                  className="flex h-full items-center justify-between gap-2 rounded-lg border px-2.5 text-xs font-bold"
                  style={{
                    backgroundColor: SOKOBAN_COLORS.panelBg,
                    borderColor: SOKOBAN_COLORS.panelBorder,
                    color: SOKOBAN_COLORS.inkDeep,
                  }}
                >
                  <span className="truncate">
                    Lv {state.levelIndex + 1} · {spec.name}
                  </span>
                  <span
                    data-testid="sokoban-target-count"
                    className="inline-flex shrink-0 items-center gap-1 font-extrabold tabular-nums"
                    style={{
                      color:
                        targetCounts.placed === targetCounts.total
                          ? SOKOBAN_COLORS.levelClearedInk
                          : SOKOBAN_COLORS.inkSoft,
                    }}
                  >
                    {targetCounts.placed === targetCounts.total && <CheckIcon size={12} />}
                    <span>
                      Boxes {targetCounts.placed}/{targetCounts.total}
                    </span>
                  </span>
                </div>
              )}
            </div>

            {/* Single Tactile Garden Paper Board Frame — fixed-height stage guarantees 0px board stretch */}
            <div
              data-testid="sokoban-stage"
              className="anim-board-in sok-stage relative flex h-[284px] w-full items-center justify-center overflow-hidden rounded-2xl p-2 sm:h-[348px] sm:p-2.5 lg:h-[432px] lg:p-3"
              style={stageFrameStyle}
            >
              <div
                ref={boardGridRef}
                data-testid="sokoban-board"
                data-width={state.width}
                data-height={state.height}
                data-chapter={chapter.id}
                data-bump={bump ? bump.dir : undefined}
                data-interactive={controlsDisabled ? 'false' : 'true'}
                onPointerDown={onBoardPointerDown}
                onPointerUp={onBoardPointerUp}
                onPointerCancel={onBoardPointerCancel}
                onClick={onBoardClick}
                className={`relative grid select-none overflow-hidden rounded-lg ${
                  controlsDisabled ? 'cursor-default' : 'cursor-pointer'
                }`}
                style={{
                  width: `min(100%, calc(var(--sok-stage-h) * ${state.width} / ${state.height}))`,
                  aspectRatio: `${state.width} / ${state.height}`,
                  gridTemplateColumns: `repeat(${state.width}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${state.height}, minmax(0, 1fr))`,
                  backgroundColor: chapter.floorLight,
                  boxShadow: `0 2px 8px ${SOKOBAN_COLORS.boardInnerShadow}`,
                }}
              >
                <PlayZone />
                {Array.from({ length: state.height }, (_, r) =>
                  Array.from({ length: state.width }, (_, c) => {
                    const kind = tileAt(state, r, c)
                    const cellKey = keyOf(r, c)
                    const isPlayerCell = kind === 'player' || kind === 'player-on-target'
                    const isBoxOnTarget = kind === 'box-on-target'
                    const isBoxCell = kind === 'box' || isBoxOnTarget
                    const isDeadlocked = isBoxCell && deadlock.boxes.has(cellKey)
                    const isPushedBox = isBoxCell && pushedBox?.r === r && pushedBox?.c === c
                    const hasTrail = walkTrail.has(cellKey) && !isPlayerCell && !isBoxCell && kind !== 'wall'

                    const playerAnim =
                      isPlayerCell && bump
                        ? bumpAnim(bump.dir)
                        : isPlayerCell && nudge
                          ? nudgeAnim(nudge.dir)
                          : ''

                    const boxAnim = isBoxOnTarget
                      ? 'sok-pop'
                      : isPushedBox && nudge
                        ? nudgeAnim(nudge.dir)
                        : ''

                    return (
                      <div
                        key={`${r}-${c}`}
                        data-testid="sokoban-cell"
                        data-row={r}
                        data-col={c}
                        data-kind={kind}
                        data-deadlocked={isDeadlocked ? 'true' : undefined}
                        className="relative flex aspect-square items-center justify-center"
                        style={{
                          backgroundColor:
                            kind === 'wall'
                              ? chapter.wallBody
                              : (r + c) % 2 === 0
                                ? chapter.floorLight
                                : chapter.floorAlt,
                          boxShadow:
                            kind === 'wall'
                              ? undefined
                              : `inset 0 0 0 0.5px ${chapter.floorBorder}`,
                        }}
                      >
                        {kind === 'wall' && <WallTile conn={wallNeighbors(state, r, c)} theme={chapter} />}

                        {(kind === 'target' || kind === 'player-on-target') && (
                          <TargetMarker underPlayer={kind === 'player-on-target'} />
                        )}

                        {hasTrail && (
                          <span
                            aria-hidden="true"
                            className="sok-trail pointer-events-none h-2 w-2 rounded-full"
                            style={{ backgroundColor: SOKOBAN_COLORS.trailDot }}
                          />
                        )}

                        {isBoxCell && (
                          <CratePiece
                            key={isPushedBox ? nudge?.key ?? 0 : undefined}
                            settled={isBoxOnTarget}
                            deadlocked={isDeadlocked}
                            animClass={boxAnim}
                          />
                        )}

                        {isPlayerCell && (
                          <GardenerPiece
                            key={bump ? `b-${bump.key}` : `n-${nudge?.key ?? 0}`}
                            facing={facing}
                            animClass={playerAnim}
                          />
                        )}
                      </div>
                    )
                  }),
                )}
              </div>

              {/* Show Result button when player chose View board after solving */}
              {solved && solveSeen && (
                <button
                  type="button"
                  data-testid="sokoban-show-result"
                  onClick={onShowResult}
                  className="btn-press sok-focus sok-primary-btn absolute bottom-2 right-2 z-20 inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold transition-colors sm:text-sm"
                >
                  Show result
                </button>
              )}

              {/* UX #8 Confirm Restart Modal (inside fixed stage -> 0px layout shift) */}
              {confirmRestartOpen && !solved && (
                <div
                  data-testid="sokoban-confirm-backdrop"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setConfirmRestartOpen(false)
                  }}
                  className="absolute inset-0 z-30 flex items-center justify-center p-3"
                  style={{ backgroundColor: SOKOBAN_COLORS.confirmScrim }}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="sokoban-confirm-title"
                    data-testid="sokoban-confirm-dialog"
                    className="w-full max-w-[276px] rounded-2xl border-[3px] px-4 py-3.5 text-center"
                    style={{
                      backgroundColor: SOKOBAN_COLORS.confirmBg,
                      borderColor: SOKOBAN_COLORS.confirmBorder,
                      color: SOKOBAN_COLORS.confirmInk,
                      boxShadow: `0 5px 0 ${SOKOBAN_COLORS.boardShadow}`,
                    }}
                  >
                    <p id="sokoban-confirm-title" className="text-sm font-extrabold tracking-tight sm:text-base">
                      Restart Level {state.levelIndex + 1}?
                    </p>
                    <p className="mt-1 text-xs font-semibold" style={{ color: SOKOBAN_COLORS.inkSoft }}>
                      Your {formatMoves(state.moves)} on this level will be reset.
                    </p>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="sokoban-confirm-cancel"
                        onClick={(e) => {
                          blurOnPointer(e)
                          setConfirmRestartOpen(false)
                        }}
                        className="btn-press sok-focus sok-secondary-btn min-h-11 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm"
                      >
                        Keep playing
                      </button>
                      <button
                        type="button"
                        data-testid="sokoban-confirm-yes"
                        onClick={(e) => {
                          blurOnPointer(e)
                          restartLevelNow()
                        }}
                        className="btn-press sok-focus sok-primary-btn min-h-11 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold transition-colors sm:text-sm"
                      >
                        Restart
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Win Overlay inside fixed stage (keepSeat + overflow-hidden => boardStretchPx === 0) */}
              <div
                data-overlay-shield={overlayShielded ? 'true' : undefined}
                className={winOverlayVisible ? 'absolute inset-0 z-20' : 'contents'}
              >
                <GameOverlay
                  show={winOverlayVisible}
                  variant="win"
                  tone="cozy"
                  compact
                  keepSeat
                  quietNext
                  title={isLastLevel ? 'All 18 levels cleared!' : 'Level cleared!'}
                  testId="sokoban-win"
                >
                  {(atPar || isNewBest || isLastLevel) && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {atPar && (
                        <span
                          data-testid="sokoban-at-par-badge"
                          className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                          style={{
                            backgroundColor: SOKOBAN_COLORS.badgeParBg,
                            color: SOKOBAN_COLORS.badgeParInk,
                          }}
                        >
                          At Par!
                        </span>
                      )}
                      {isNewBest && (
                        <span
                          data-testid="sokoban-new-best-badge"
                          className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                          style={{
                            backgroundColor: SOKOBAN_COLORS.badgeBestBg,
                            color: SOKOBAN_COLORS.badgeBestInk,
                          }}
                        >
                          New best!
                        </span>
                      )}
                      {isLastLevel && (
                        <span
                          data-testid="sokoban-all-clear-par"
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold tabular-nums"
                          style={{
                            backgroundColor: SOKOBAN_COLORS.levelAtParBg,
                            borderColor: SOKOBAN_COLORS.levelAtParBorder,
                            color: SOKOBAN_COLORS.levelAtParInk,
                          }}
                        >
                          <StarIcon size={11} />
                          <span>
                            {atParLevels.size}/{levelCount} At Par
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                  <p
                    data-testid="sokoban-solved-summary"
                    className="text-xs font-bold tabular-nums sm:text-sm"
                    style={{ color: SOKOBAN_COLORS.inkDeep }}
                  >
                    Solved in {formatMoves(state.moves)} · {formatPushes(pushes)} (Par {spec.par})
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <GameButton
                      onClick={onOverlayNext}
                      data-testid="sokoban-next-level"
                      className="sok-primary-btn sok-focus min-h-11 px-3.5 py-2 text-xs font-extrabold sm:text-sm"
                    >
                      {isLastLevel ? 'Play from Level 1' : 'Next Level'}
                    </GameButton>
                    <GameButton
                      variant="ghost"
                      onClick={onOverlayReplay}
                      data-testid="sokoban-replay-level"
                      className="sok-secondary-btn sok-focus min-h-11 px-3 py-2 text-xs font-bold sm:text-sm"
                    >
                      Replay
                    </GameButton>
                    <GameButton
                      variant="ghost"
                      onClick={onOverlayViewBoard}
                      data-testid="sokoban-view-board"
                      className="sok-secondary-btn sok-focus min-h-11 px-3 py-2 text-xs font-bold sm:text-sm"
                    >
                      View board
                    </GameButton>
                  </div>
                </GameOverlay>
              </div>
            </div>

            {/* Mobile Controls (hidden completely on desktop lg+): Undo + Redo + Pushes + 44x44px+ Touch D-pad */}
            <div className="mt-0.5 flex items-center justify-between gap-2 lg:hidden">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="sokoban-undo-mobile"
                    onClick={(e) => {
                      blurOnPointer(e)
                      undo()
                    }}
                    disabled={!canUndo}
                    aria-label="Undo last move"
                    className={`btn-press sok-focus sok-tool-btn inline-flex min-h-11 min-w-[68px] items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors ${
                      hasDeadlock && canUndo ? 'sok-undo-alert' : ''
                    }`}
                    style={
                      !canUndo
                        ? undefined
                        : hasDeadlock
                          ? {
                              backgroundColor: SOKOBAN_COLORS.undoAlertBg,
                              borderColor: SOKOBAN_COLORS.undoAlertBorder,
                              color: SOKOBAN_COLORS.undoAlertInk,
                            }
                          : {
                              backgroundColor: SOKOBAN_COLORS.btnBg,
                              borderColor: SOKOBAN_COLORS.btnBorder,
                              color: SOKOBAN_COLORS.btnInk,
                            }
                    }
                  >
                    <UndoIcon />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    data-testid="sokoban-redo-mobile"
                    onClick={(e) => {
                      blurOnPointer(e)
                      redo()
                    }}
                    disabled={!canRedo}
                    aria-label="Redo move"
                    className="btn-press sok-focus sok-tool-btn inline-flex min-h-11 min-w-[68px] items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors"
                    style={
                      !canRedo
                        ? undefined
                        : {
                            backgroundColor: SOKOBAN_COLORS.btnBg,
                            borderColor: SOKOBAN_COLORS.btnBorder,
                            color: SOKOBAN_COLORS.btnInk,
                          }
                    }
                  >
                    <RedoIcon />
                    <span>Redo</span>
                  </button>
                </div>
                <span
                  data-testid="sokoban-pushes-mobile"
                  className="text-center text-xs font-bold tabular-nums"
                  style={{ color: SOKOBAN_COLORS.inkSoft }}
                >
                  {formatPushes(pushes)}
                </span>
              </div>

              <div
                className="grid grid-cols-3 grid-rows-2 gap-1.5"
                role="group"
                aria-label="Direction pad"
                data-testid="sokoban-dpad"
              >
                <DpadButton
                  dir="up"
                  label="Move up"
                  disabled={controlsDisabled}
                  onPress={doMove}
                  className="col-start-2 row-start-1"
                />
                <DpadButton
                  dir="left"
                  label="Move left"
                  disabled={controlsDisabled}
                  onPress={doMove}
                  className="col-start-1 row-start-2"
                />
                <DpadButton
                  dir="down"
                  label="Move down"
                  disabled={controlsDisabled}
                  onPress={doMove}
                  className="col-start-2 row-start-2"
                />
                <DpadButton
                  dir="right"
                  label="Move right"
                  disabled={controlsDisabled}
                  onPress={doMove}
                  className="col-start-3 row-start-2"
                />
              </div>
            </div>
          </div>

          {/* Right column (Desktop lg+ only): Stats/Actions + Garden Levels 18-Grid + Keyboard Shortcuts */}
          <div className="hidden flex-col gap-2.5 lg:col-start-2 lg:flex">
            {/* Level Info, Chapter Tag, Progress & Undo/Redo/Restart Actions */}
            <div
              data-testid="sokoban-desktop-stats"
              className="flex flex-col gap-2 rounded-2xl border-2 p-3"
              style={{
                backgroundColor: SOKOBAN_COLORS.panelBg,
                borderColor: SOKOBAN_COLORS.panelBorder,
                color: SOKOBAN_COLORS.inkDeep,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  data-testid="sokoban-chapter-badge"
                  className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-extrabold leading-tight"
                  style={{
                    backgroundColor: chapter.badgeBg,
                    borderColor: chapter.badgeBorder,
                    color: chapter.badgeInk,
                  }}
                >
                  Ch {chapter.number} · {chapter.title}
                </span>
                <span
                  data-testid="sokoban-pushes-desktop"
                  className="text-xs font-bold tabular-nums"
                  style={{ color: SOKOBAN_COLORS.inkSoft }}
                >
                  {formatPushes(pushes)}
                </span>
              </div>

              <p className="text-sm font-extrabold leading-tight">
                Level {state.levelIndex + 1}: {spec.name}
              </p>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-bold">
                  <span style={{ color: SOKOBAN_COLORS.inkSoft }}>Boxes placed</span>
                  <span className="tabular-nums">
                    {targetCounts.placed} / {targetCounts.total}
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: SOKOBAN_COLORS.progressTrackBg }}
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: SOKOBAN_COLORS.progressFillBg,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="sokoban-undo-desktop"
                  title="Undo (Z)"
                  onClick={(e) => {
                    blurOnPointer(e)
                    undo()
                  }}
                  disabled={!canUndo}
                  aria-label="Undo last move (Z)"
                  className="btn-press sok-focus sok-tool-btn inline-flex min-h-11 flex-col items-center justify-center rounded-xl border-2 px-1.5 py-1 text-xs font-extrabold leading-tight transition-colors"
                  style={
                    !canUndo
                      ? undefined
                      : hasDeadlock
                        ? {
                            backgroundColor: SOKOBAN_COLORS.undoAlertBg,
                            borderColor: SOKOBAN_COLORS.undoAlertBorder,
                            color: SOKOBAN_COLORS.undoAlertInk,
                          }
                        : {
                            backgroundColor: SOKOBAN_COLORS.btnBg,
                            borderColor: SOKOBAN_COLORS.btnBorder,
                            color: SOKOBAN_COLORS.btnInk,
                          }
                  }
                >
                  <span className="inline-flex items-center gap-1">
                    <UndoIcon />
                    <span>Undo</span>
                  </span>
                  <span className="text-[10px] font-bold opacity-85">Z</span>
                </button>
                <button
                  type="button"
                  data-testid="sokoban-redo-desktop"
                  title="Redo (Y)"
                  onClick={(e) => {
                    blurOnPointer(e)
                    redo()
                  }}
                  disabled={!canRedo}
                  aria-label="Redo move (Y)"
                  className="btn-press sok-focus sok-tool-btn inline-flex min-h-11 flex-col items-center justify-center rounded-xl border-2 px-1.5 py-1 text-xs font-extrabold leading-tight transition-colors"
                  style={
                    !canRedo
                      ? undefined
                      : {
                          backgroundColor: SOKOBAN_COLORS.btnBg,
                          borderColor: SOKOBAN_COLORS.btnBorder,
                          color: SOKOBAN_COLORS.btnInk,
                        }
                  }
                >
                  <span className="inline-flex items-center gap-1">
                    <RedoIcon />
                    <span>Redo</span>
                  </span>
                  <span className="text-[10px] font-bold opacity-85">Y</span>
                </button>
                <button
                  type="button"
                  data-testid="sokoban-restart-desktop"
                  title="Restart (R)"
                  onClick={(e) => {
                    blurOnPointer(e)
                    requestRestart()
                  }}
                  aria-label="Restart level (R)"
                  className="btn-press sok-focus sok-secondary-btn inline-flex min-h-11 flex-col items-center justify-center rounded-xl px-1.5 py-1 text-xs font-bold leading-tight transition-colors"
                >
                  <span className="inline-flex items-center gap-1">
                    <RestartIcon />
                    <span>Restart</span>
                  </span>
                  <span className="text-[10px] font-bold opacity-85">R</span>
                </button>
              </div>
            </div>

            {/* 18-Level Garden Levels Selector Grid (Desktop) */}
            <div
              data-testid="sokoban-desktop-levels"
              className="flex flex-col gap-1.5 rounded-2xl border-2 p-3"
              style={{
                backgroundColor: SOKOBAN_COLORS.panelBg,
                borderColor: SOKOBAN_COLORS.panelBorder,
                color: SOKOBAN_COLORS.inkDeep,
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span>Garden Levels</span>
                <span className="tabular-nums font-bold" style={{ color: SOKOBAN_COLORS.inkSoft }}>
                  {clearedLevels.size}/{levelCount} cleared
                  {atParLevels.size > 0 ? ` · ${atParLevels.size}★` : ''}
                </span>
              </div>
              <div
                className="flex items-center gap-3 text-[11px] font-bold"
                style={{ color: SOKOBAN_COLORS.inkSoft }}
              >
                <span className="inline-flex items-center gap-1" style={{ color: SOKOBAN_COLORS.levelAtParInk }}>
                  <StarIcon size={11} />
                  <span>At Par</span>
                </span>
                <span className="inline-flex items-center gap-1" style={{ color: SOKOBAN_COLORS.levelClearedInk }}>
                  <CheckIcon size={11} />
                  <span>Cleared</span>
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1" role="group" aria-label="Garden Levels">
                {GARDEN_LEVELS.map((lv) => {
                  const active = lv.index === state.levelIndex
                  const status = levelClearStatus(lv.index, clearedLevels, atParLevels)
                  const ariaStatus =
                    status === 'at-par' ? ', cleared at par' : status === 'cleared' ? ', cleared' : ''
                  return (
                    <button
                      key={lv.id}
                      type="button"
                      title={`Level ${lv.index + 1}: ${lv.name} (Par ${lv.par})`}
                      data-testid={`sokoban-desk-lv-${lv.index + 1}`}
                      data-level-status={status}
                      onClick={(e) => {
                        blurOnPointer(e)
                        startLevel(lv.index)
                      }}
                      aria-label={`Level ${lv.index + 1}: ${lv.name}, par ${lv.par}${ariaStatus}`}
                      aria-current={active ? 'true' : undefined}
                      className="btn-press sok-focus inline-flex h-11 flex-col items-center justify-center rounded-lg border-2 px-0.5 leading-tight tabular-nums transition-colors"
                      style={
                        active
                          ? {
                              backgroundColor: SOKOBAN_COLORS.levelActiveBg,
                              borderColor: SOKOBAN_COLORS.primaryBtnShadow,
                              color: SOKOBAN_COLORS.levelActiveInk,
                            }
                          : status === 'at-par'
                            ? {
                                backgroundColor: SOKOBAN_COLORS.levelAtParBg,
                                borderColor: SOKOBAN_COLORS.levelAtParBorder,
                                color: SOKOBAN_COLORS.levelAtParInk,
                              }
                            : status === 'cleared'
                              ? {
                                  backgroundColor: SOKOBAN_COLORS.levelClearedBg,
                                  borderColor: SOKOBAN_COLORS.levelClearedBorder,
                                  color: SOKOBAN_COLORS.levelClearedInk,
                                }
                              : {
                                  backgroundColor: SOKOBAN_COLORS.levelIdleBg,
                                  borderColor: SOKOBAN_COLORS.levelIdleBorder,
                                  color: SOKOBAN_COLORS.levelIdleInk,
                                }
                      }
                    >
                      <span className="inline-flex items-center gap-0.5 text-xs font-extrabold leading-none">
                        <span>{lv.index + 1}</span>
                        {status === 'at-par' && <StarIcon size={10} />}
                        {status === 'cleared' && <CheckIcon size={10} />}
                      </span>
                      <span className="text-[10px] font-bold leading-none opacity-90">P{lv.par}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Desktop Controls & Shortcuts Card */}
            <div
              data-testid="sokoban-shortcuts-card"
              className="rounded-2xl border-2 px-3 py-2 text-xs leading-relaxed"
              style={{
                backgroundColor: SOKOBAN_COLORS.panelBg,
                borderColor: SOKOBAN_COLORS.panelBorder,
                color: SOKOBAN_COLORS.inkSoft,
              }}
            >
              <p className="font-extrabold" style={{ color: SOKOBAN_COLORS.inkDeep }}>
                Controls &amp; shortcuts
              </p>
              <p className="mt-0.5">{hintCopy.desktop}</p>
            </div>
          </div>
        </div>
      </GameShell>

      {/* Accessible Viewport Level Picker Modal (all 18 levels immediately visible, 48x48px touch targets, 0px scroll overflow) */}
      {levelPickerOpen && (
        <div
          data-testid="sokoban-picker-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLevelPickerOpen(false)
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
          style={{ backgroundColor: SOKOBAN_COLORS.confirmScrim }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sokoban-picker-title"
            data-testid="sokoban-level-picker"
            className="flex max-h-[92dvh] w-full max-w-[388px] flex-col gap-2 overflow-y-auto rounded-2xl border-[3px] p-2.5"
            style={{
              backgroundColor: SOKOBAN_COLORS.confirmBg,
              borderColor: SOKOBAN_COLORS.confirmBorder,
              color: SOKOBAN_COLORS.confirmInk,
              boxShadow: `0 6px 0 ${SOKOBAN_COLORS.boardShadow}`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p id="sokoban-picker-title" className="text-sm font-extrabold leading-tight">
                  Garden Levels ({clearedLevels.size}/{levelCount} cleared)
                </p>
                <div
                  className="mt-0.5 flex items-center gap-2.5 text-[11px] font-bold"
                  style={{ color: SOKOBAN_COLORS.inkSoft }}
                >
                  <span className="inline-flex items-center gap-1" style={{ color: SOKOBAN_COLORS.levelAtParInk }}>
                    <StarIcon size={11} />
                    <span>At Par ({atParLevels.size})</span>
                  </span>
                  <span className="inline-flex items-center gap-1" style={{ color: SOKOBAN_COLORS.levelClearedInk }}>
                    <CheckIcon size={11} />
                    <span>Cleared</span>
                  </span>
                </div>
              </div>
              <button
                ref={levelPickerCloseBtnRef}
                type="button"
                data-testid="sokoban-picker-close"
                onClick={(e) => {
                  blurOnPointer(e)
                  setLevelPickerOpen(false)
                }}
                className="btn-press sok-focus sok-secondary-btn inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold transition-colors"
              >
                Close
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {GARDEN_CHAPTERS.map((ch) => (
                <div key={ch.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between px-0.5 text-[11px] font-extrabold">
                    <span style={{ color: ch.badgeInk }}>
                      Ch {ch.number} · {ch.title}
                    </span>
                    <span className="tabular-nums" style={{ color: SOKOBAN_COLORS.inkSoft }}>
                      Lv {ch.rangeLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {GARDEN_LEVELS.slice(ch.startIndex, ch.endIndex + 1).map((lv) => {
                      const active = lv.index === state.levelIndex
                      const status = levelClearStatus(lv.index, clearedLevels, atParLevels)
                      const ariaStatus =
                        status === 'at-par'
                          ? ', cleared at par'
                          : status === 'cleared'
                            ? ', cleared'
                            : ''
                      return (
                        <button
                          key={lv.id}
                          type="button"
                          data-testid={`sokoban-pick-lv-${lv.index + 1}`}
                          data-level-status={status}
                          onClick={(e) => {
                            blurOnPointer(e)
                            startLevel(lv.index)
                          }}
                          aria-label={`Level ${lv.index + 1}: ${lv.name}, par ${lv.par}${ariaStatus}`}
                          aria-current={active ? 'true' : undefined}
                          className="btn-press sok-focus flex min-h-12 flex-col items-center justify-center rounded-xl border-2 px-0.5 py-1 leading-tight transition-colors"
                          style={
                            active
                              ? {
                                  backgroundColor: SOKOBAN_COLORS.levelActiveBg,
                                  borderColor: SOKOBAN_COLORS.primaryBtnShadow,
                                  color: SOKOBAN_COLORS.levelActiveInk,
                                }
                              : status === 'at-par'
                                ? {
                                    backgroundColor: SOKOBAN_COLORS.levelAtParBg,
                                    borderColor: SOKOBAN_COLORS.levelAtParBorder,
                                    color: SOKOBAN_COLORS.levelAtParInk,
                                  }
                                : status === 'cleared'
                                  ? {
                                      backgroundColor: SOKOBAN_COLORS.levelClearedBg,
                                      borderColor: SOKOBAN_COLORS.levelClearedBorder,
                                      color: SOKOBAN_COLORS.levelClearedInk,
                                    }
                                  : {
                                      backgroundColor: SOKOBAN_COLORS.levelIdleBg,
                                      borderColor: SOKOBAN_COLORS.levelIdleBorder,
                                      color: SOKOBAN_COLORS.levelIdleInk,
                                    }
                          }
                        >
                          <span className="inline-flex items-center gap-0.5 text-xs font-extrabold tabular-nums">
                            <span>{lv.index + 1}</span>
                            {status === 'at-par' && <StarIcon size={10} />}
                            {status === 'cleared' && <CheckIcon size={10} />}
                          </span>
                          <span className="text-[10px] font-bold tabular-nums opacity-95">
                            P{lv.par}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function DpadButton({
  dir,
  label,
  disabled = false,
  onPress,
  className,
}: {
  dir: Direction
  label: string
  disabled?: boolean
  onPress: (d: Direction) => void
  className: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={`sokoban-dpad-${dir}`}
      disabled={disabled}
      onClick={(e) => {
        if (disabled) return
        if (e.detail > 0) e.currentTarget.blur()
        onPress(dir)
      }}
      className={`btn-press sok-focus sok-tool-btn flex h-11 w-12 items-center justify-center rounded-xl border-2 transition-colors ${className}`}
      style={
        disabled
          ? undefined
          : {
              backgroundColor: SOKOBAN_COLORS.dpadBg,
              borderColor: SOKOBAN_COLORS.dpadBorder,
              color: SOKOBAN_COLORS.dpadInk,
              boxShadow: `0 2px 0 ${SOKOBAN_COLORS.btnShadow}`,
            }
      }
    >
      <ArrowIcon dir={dir} />
    </button>
  )
}

function nudgeAnim(dir: Direction): string {
  switch (dir) {
    case 'up':
      return 'sok-step-up'
    case 'down':
      return 'sok-step-down'
    case 'left':
      return 'sok-step-left'
    case 'right':
      return 'sok-step-right'
  }
}

function bumpAnim(dir: Direction): string {
  switch (dir) {
    case 'up':
      return 'sok-bump-up'
    case 'down':
      return 'sok-bump-down'
    case 'left':
      return 'sok-bump-left'
    case 'right':
      return 'sok-bump-right'
  }
}

// Component-scoped Garden Paper Board styling — zero globals.css edits, zero hardcoded hex/rgba.
const SCOPED_CSS = `
[data-sokoban-root] .sok-stage { --sok-stage-h: 262px; }
@media (min-width: 640px) {
  [data-sokoban-root] .sok-stage { --sok-stage-h: 322px; }
}
@media (min-width: 1024px) {
  [data-sokoban-root] .sok-stage { --sok-stage-h: 402px; }
}
main[data-world="garden"]:has([data-sokoban-root]) [data-testid="objective"] > span:first-child {
  display: inline-flex;
  align-items: center;
  line-height: 1;
}
main[data-world="garden"]:has([data-sokoban-root]) [data-testid="controls-glyph"] {
  display: inline-flex;
  align-items: center;
  line-height: 1;
  vertical-align: middle;
  letter-spacing: 0.04em;
}
[data-sokoban-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-sokoban-root] [data-testid="game-shell-stats"] {
  gap: 0.1875rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-sokoban-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.1875rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-sokoban-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-sokoban-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-sokoban-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-sokoban-root] [data-testid="game-shell-header"] button {
  border-color: ${SOKOBAN_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${SOKOBAN_COLORS.pillBg};
  color: ${SOKOBAN_COLORS.inkDeep};
}
[data-sokoban-root] [data-testid="game-shell-stats"] > .sok-level-trigger {
  order: -1;
  min-width: 58px;
  padding-inline: 5px;
  background-color: ${SOKOBAN_COLORS.pickerBtnBg};
  border-color: ${SOKOBAN_COLORS.pickerBtnBorder};
}
[data-sokoban-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 4px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-sokoban-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${SOKOBAN_COLORS.inkSoft};
}
[data-sokoban-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 44px; }
[data-sokoban-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 34px; }
[data-sokoban-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 38px; }
[data-sokoban-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 54px;
  height: 2.75rem;
  padding-inline: 6px;
  font-size: 0.6875rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-sokoban-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-sokoban-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-sokoban-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-sokoban-root] [data-testid="game-shell-stats"] > .sok-level-trigger {
    min-width: 84px;
    padding-inline: 10px;
  }
  [data-sokoban-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-sokoban-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.75rem;
  }
  [data-sokoban-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 66px; }
  [data-sokoban-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 54px; }
  [data-sokoban-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 60px; }
  [data-sokoban-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 74px;
    padding-inline: 12px;
    font-size: 0.875rem;
  }
}
@media (min-width: 1024px) {
  [data-sokoban-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    display: none;
  }
}
[data-sokoban-root] [data-testid="game-shell-header"] button:disabled,
[data-sokoban-root] .sok-tool-btn:disabled {
  opacity: 1;
  background-color: ${SOKOBAN_COLORS.btnDisabledBg};
  border-color: ${SOKOBAN_COLORS.btnDisabledBorder};
  border-width: 2px;
  border-style: solid;
  color: ${SOKOBAN_COLORS.btnDisabledInk};
  font-weight: 600;
  box-shadow: none;
  cursor: not-allowed;
}
[data-sokoban-root] .sok-focus:focus-visible,
[data-sokoban-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${SOKOBAN_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 4;
}
[data-sokoban-root] .sok-primary-btn {
  background-color: ${SOKOBAN_COLORS.primaryBtnBg};
  color: ${SOKOBAN_COLORS.primaryBtnInk};
  border: 2px solid ${SOKOBAN_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${SOKOBAN_COLORS.primaryBtnShadow};
}
[data-sokoban-root] .sok-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-sokoban-root] .sok-secondary-btn {
  border: 2px solid ${SOKOBAN_COLORS.btnBorder};
  background-color: ${SOKOBAN_COLORS.btnBg};
  color: ${SOKOBAN_COLORS.btnInk};
}
[data-sokoban-root] [data-overlay-shield="true"],
[data-sokoban-root] [data-overlay-shield="true"] * {
  pointer-events: none !important;
}
[data-sokoban-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${SOKOBAN_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-sokoban-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
}
[data-sokoban-root] [data-overlay-panel] > div {
  gap: 0.3125rem;
}
[data-sokoban-root] [data-testid="overlay-goal-hint"] {
  color: ${SOKOBAN_COLORS.overlayGoalInk};
}
[data-sokoban-root] > div > p {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${SOKOBAN_COLORS.inkSoft};
}
@media (min-width: 640px) {
  [data-sokoban-root] > div > p {
    display: none;
  }
}
.sok-step-up { animation: sok-step-up 120ms ease-out; }
.sok-step-down { animation: sok-step-down 120ms ease-out; }
.sok-step-left { animation: sok-step-left 120ms ease-out; }
.sok-step-right { animation: sok-step-right 120ms ease-out; }
.sok-bump-up { animation: sok-bump-up 150ms ease-out; }
.sok-bump-down { animation: sok-bump-down 150ms ease-out; }
.sok-bump-left { animation: sok-bump-left 150ms ease-out; }
.sok-bump-right { animation: sok-bump-right 150ms ease-out; }
.sok-pop { animation: sok-pop 200ms ease-out; }
.sok-trail { animation: sok-trail 220ms ease-out forwards; }
@keyframes sok-step-up { from { transform: translateY(30%); } to { transform: translateY(0); } }
@keyframes sok-step-down { from { transform: translateY(-30%); } to { transform: translateY(0); } }
@keyframes sok-step-left { from { transform: translateX(30%); } to { transform: translateX(0); } }
@keyframes sok-step-right { from { transform: translateX(-30%); } to { transform: translateX(0); } }
@keyframes sok-bump-up { 0%, 100% { transform: translateY(0); } 45% { transform: translateY(-16%); } }
@keyframes sok-bump-down { 0%, 100% { transform: translateY(0); } 45% { transform: translateY(16%); } }
@keyframes sok-bump-left { 0%, 100% { transform: translateX(0); } 45% { transform: translateX(-16%); } }
@keyframes sok-bump-right { 0%, 100% { transform: translateX(0); } 45% { transform: translateX(16%); } }
@keyframes sok-pop { 0% { transform: scale(1); } 45% { transform: scale(1.18); } 100% { transform: scale(1); } }
@keyframes sok-trail { from { opacity: 0.75; transform: scale(1); } to { opacity: 0; transform: scale(0.45); } }
@media (prefers-reduced-motion: reduce) {
  .sok-step-up,
  .sok-step-down,
  .sok-step-left,
  .sok-step-right,
  .sok-bump-up,
  .sok-bump-down,
  .sok-bump-left,
  .sok-bump-right,
  .sok-pop,
  .sok-trail,
  [data-sokoban-root] .anim-board-in,
  [data-sokoban-root] .anim-pulse {
    animation: none !important;
    transition: none !important;
  }
}
`
