'use client'

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { GameButton } from './GameButton'

export interface StatSpec {
  label: string
  /** 대부분 숫자. Mahjong의 Time("mm:ss"), Yahtzee의 Turn("5/13")처럼 포맷된 문자열도
   * 허용한다 — 그런 항목엔 float을 절대 지정하지 말 것(델타 연산이 숫자 전제). */
  value: number | string
  /** data-testid applied to the value span (e.g. "score"). */
  testId?: string
  /** Show a floating "+N" when the value increases. Number values only.
   * 'above' places the float cleanly above the stat pill (bottom-full) so it never overlaps the label/value (카드 776). */
  float?: boolean | 'above'
}

interface FloatItem {
  id: number
  delta: number
}

/** A single Score/Best-style stat that pulses on change and can float "+N".
 * compact: 라벨을 값 위 작은 글씨로 쌓아(고정 높이) 자릿수가 늘어도 헤더가 줄바꿈되지 않게 한다. */
function Stat({
  label,
  value,
  testId,
  float,
  compact = false,
  readableLabels = false,
}: StatSpec & { compact?: boolean; readableLabels?: boolean }) {
  const [pulseKey, setPulseKey] = useState(0)
  const [floats, setFloats] = useState<FloatItem[]>([])
  const prev = useRef(value)
  const seq = useRef(0)

  useEffect(() => {
    if (prev.current === value) return
    // 문자열 값은 델타 연산 대상이 아니다(포맷된 표시용) — pulse만 타고 float은 안 뜬다.
    const delta = typeof value === 'number' && typeof prev.current === 'number' ? value - prev.current : 0
    prev.current = value
    setPulseKey((k) => k + 1)
    const skipFloat =
      float === 'above' &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (float && delta > 0 && !skipFloat) {
      const id = ++seq.current
      setFloats((f) => [...f, { id, delta }])
    }
  }, [value, float])

  return (
    <div
      className={`relative rounded-lg border border-border bg-surface/80 shadow-[inset_0_0_10px_rgba(140,140,200,0.08)] ${
        compact ? 'flex min-w-14 flex-col items-center whitespace-nowrap px-2 py-0.5 leading-tight sm:px-3' : 'px-3 py-1.5'
      }`}
    >
      <span
        className={
          compact
            ? `${readableLabels ? 'text-[13px] leading-[1.15]' : 'text-xs'} font-semibold uppercase tracking-wide text-fg-muted`
            : 'text-fg-muted'
        }
      >
        {label}
      </span>
      {/* compact(flex-col)에서는 레이아웃에 영향 없음 — 접근성 이름 'Score 440' 유지 */}
      {' '}
      <span
        key={pulseKey}
        data-testid={testId}
        className={`neon-text inline-block font-bold text-accent ${compact ? 'tabular-nums' : ''} ${pulseKey > 0 ? 'anim-pulse' : ''}`}
      >
        {value}
      </span>
      {floats.map((f) => (
        <span
          key={f.id}
          aria-hidden="true"
          onAnimationEnd={() => setFloats((cur) => cur.filter((x) => x.id !== f.id))}
          className={`anim-float pointer-events-none absolute right-2 text-sm font-bold text-accent ${
            float === 'above' ? 'bottom-full mb-0.5' : compact ? '-top-4' : '-top-1'
          }`}
        >
          +{f.delta}
        </span>
      ))}
    </div>
  )
}

function MuteButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      title={muted ? 'Unmute' : 'Mute'}
      className="btn-press min-h-11 min-w-11 rounded-lg border border-border bg-surface/80 px-2.5 py-1.5 text-base hover:border-neon-cyan/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
    </button>
  )
}

function headerButton(e: MouseEvent<HTMLDivElement>): HTMLElement | null {
  const b = e.target instanceof Element ? e.target.closest('button') : null
  return b instanceof HTMLElement && e.currentTarget.contains(b) ? b : null
}

/**
 * Header controls must not keep focus after a mouse/touch click: games listen for
 * Space/Enter on window, and a focused New Game/Mute would swallow the next press
 * (re-activating the button instead of starting/resuming the run).
 * - mousedown preventDefault stops the click from moving focus at all (mouse, and touch's
 *   compat mousedown), so focus stays wherever the game had it;
 * - a pointer-initiated click (detail > 0) still blurs the button as a fallback for
 *   browsers that focus anyway. Keyboard activation (detail === 0) keeps focus, so
 *   Tab + Enter/Space work exactly as before.
 */
function preventPointerFocus(e: MouseEvent<HTMLDivElement>) {
  if (e.button === 0 && headerButton(e)) e.preventDefault()
}

function blurAfterPointerClick(e: MouseEvent<HTMLDivElement>) {
  if (e.detail > 0) headerButton(e)?.blur()
}

/**
 * Reusable game shell: standardized Score/Best header, mute toggle, New Game
 * button, hint line, and a board slot (`children`). Each game only fills the
 * board and passes its stats/handlers — the juice is inherited.
 */
export function GameShell({
  stats,
  headerExtra,
  headerActions,
  onNewGame,
  newGameLabel = 'New Game',
  newGameDisabled = false,
  newGameVariant = 'accent',
  muted,
  onToggleMute,
  hint,
  children,
  maxWidthClassName = 'max-w-100',
  compactHeader = false,
  readableLabels = false,
}: {
  stats: StatSpec[]
  headerExtra?: ReactNode
  /** 음소거 앞에 놓는 버튼(예: 일시정지). 헤더 버튼 포커스 규칙(preventPointerFocus)을 그대로 받는다. */
  headerActions?: ReactNode
  onNewGame: () => void
  newGameLabel?: string
  newGameDisabled?: boolean
  /** opt-in: 'ghost' separates destructive New Game from primary in-board CTAs (e.g. ROLL in Yacht Dice, #480). Default 'accent' unchanged. */
  newGameVariant?: 'accent' | 'ghost'
  muted: boolean
  onToggleMute: () => void
  hint?: ReactNode
  children: ReactNode
  /** Override the container width (default matches the square boards). */
  maxWidthClassName?: string
  /** opt-in: 좁은 화면에서도 헤더를 한 줄·고정 높이로 유지(줄바꿈 없음, 라벨을 값 위에 쌓은 stat, tabular-nums).
   * 점수 자릿수가 늘 때 헤더가 접혀 판이 튀는 게임(2048)용. 기본 false = 기존 동작 그대로. */
  compactHeader?: boolean
  /** opt-in: compactHeader stat 라벨을 12px(text-xs) 대신 13px로 올린다(카드 769 D5). 기본 false = 기존 동작 그대로. */
  readableLabels?: boolean
}) {
  return (
    <div className={`mx-auto w-full ${maxWidthClassName} select-none`}>
      <div
        data-testid="game-shell-header"
        className={`mb-3 flex items-center justify-between gap-2 ${compactHeader ? 'min-h-11 flex-nowrap' : ''}`}
        onMouseDown={preventPointerFocus}
        onClick={blurAfterPointerClick}
      >
        <div
          data-testid="game-shell-stats"
          className={`flex items-center text-sm ${compactHeader ? 'min-w-0 flex-nowrap gap-1.5 sm:gap-2' : 'flex-wrap gap-2'}`}
        >
          {stats.map((s) => (
            <Stat key={s.label} {...s} compact={compactHeader} readableLabels={readableLabels} />
          ))}
          {headerExtra}
        </div>
        <div className={`flex items-center ${compactHeader ? 'shrink-0 gap-1.5 sm:gap-2' : 'gap-2'}`}>
          {headerActions}
          <MuteButton muted={muted} onToggle={onToggleMute} />
          <GameButton
            variant={newGameVariant}
            onClick={onNewGame}
            disabled={newGameDisabled}
            className={
              compactHeader
                ? newGameVariant === 'ghost'
                  ? 'min-h-11 whitespace-nowrap px-2.5 sm:px-3'
                  : 'min-h-11 whitespace-nowrap'
                : 'min-h-11'
            }
          >
            {newGameLabel}
          </GameButton>
        </div>
      </div>
      {children}
      {hint && <p className="mt-3 text-center text-sm text-fg-muted">{hint}</p>}
    </div>
  )
}
