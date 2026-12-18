'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  STARTING_LIVES,
  SYMBOL_BOUNDARY_UNITS,
  createGame,
  multiplierFor,
  reduce,
  type MorseEventTag,
  type MorseRelayAction,
  type MorseRelayState,
  type Symbol as MorseSymbol,
} from '@/lib/games/morse-relay/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound, type SoundName } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { loadPlayerName, savePlayerName } from '@/lib/leaderboard'
import {
  challengeUrl,
  clearChallengeParams,
  compareChallenge,
  parseChallenge,
  type Challenge,
} from '@/lib/challenge'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import { ChallengeShareRow, LeaderboardStrip, ResultNudge, ResultStrip } from './ResultStrip'
import { RESULT_DELAY_MS, deadLetterIndex } from './morseFeel'

// Small celebratory pause after a word completes before the next target
// appears — long enough to read the "word complete" flash, short enough to
// keep the endless-survival pace up.
const WORD_ADVANCE_DELAY_MS = 550

/** Every MorseEventTag maps to one of the repo's fixed SoundName values. */
const SOUND: Record<MorseEventTag, SoundName | null> = {
  none: null,
  symbolOk: 'flip',
  symbolMistake: 'error',
  letterComplete: 'match',
  letterMistake: 'mismatch',
  wordComplete: 'win',
  timeout: 'error',
  gameOver: 'lose',
}

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function loadBest(storageKey: string): number {
  try {
    const raw = Number(localStorage.getItem(storageKey))
    return Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0
  } catch {
    return 0
  }
}

function saveBest(storageKey: string, score: number): void {
  try {
    localStorage.setItem(storageKey, String(score))
  } catch {
    // ignore storage failures (private mode / quota)
  }
}

function symbolGlyph(s: MorseSymbol): string {
  return s === '.' ? '•' : '—'
}

function patternText(pattern: MorseSymbol[]): string {
  return pattern.length ? pattern.map(symbolGlyph).join(' ') : ' '
}

/** ♥/♡ readout — STARTING_LIVES starts full, drained one at a time. */
function LivesHearts({ lives }: { lives: number }) {
  return (
    <span
      className="rounded-lg border border-border bg-bg-2/60 px-2.5 py-1 text-sm leading-none"
      data-testid="lives"
      aria-label={`Lives: ${lives}`}
    >
      {'♥'.repeat(Math.max(0, lives))}
      {'♡'.repeat(Math.max(0, STARTING_LIVES - lives))}
    </span>
  )
}

/**
 * 카드 824: 콤보가 0이어도 자리를 비워 둔다(보이지 않게). 판 안 HUD 줄(고정 높이)에 있어서 콤보가 0↔1로 바뀌어도 아무것도 밀지 않는다.
 */
function ComboBadge({ combo }: { combo: number }) {
  const on = combo > 0
  return (
    <span
      data-testid={on ? 'combo' : undefined}
      aria-hidden={on ? undefined : true}
      className={`rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1 text-sm font-bold leading-none text-accent ${on ? '' : 'invisible'}`}
    >
      Combo {on ? combo : 0} · ×{multiplierFor(on ? combo : 0)}
    </span>
  )
}

type LetterStatus = 'clean' | 'correct' | 'mistake' | 'current' | 'upcoming'

const LETTER_STYLE: Record<LetterStatus, string> = {
  clean: 'border-neon-lime/70 bg-neon-lime/10 text-neon-lime',
  correct: 'border-neon-cyan/60 bg-neon-cyan/10 text-neon-cyan',
  mistake: 'border-neon-red/60 bg-neon-red/10 text-neon-red',
  current: 'border-accent bg-accent/15 text-accent',
  upcoming: 'border-border bg-bg-2/40 text-fg-muted',
}

function hintFor(state: MorseRelayState): string {
  if (state.lost) return 'Line went dead — press Try again (Rematch in a challenge) to relay another word.'
  if (state.unitMs === null) {
    return 'Hold to key dots/dashes, release for gaps — the game learns your speed from your first press.'
  }
  return 'Short hold = dot, long hold = dash. Short gap = next symbol, medium = next letter, long = next word.'
}

export function GameMorseRelay({ storageKey }: { storageKey: string }) {
  // SSR safety: build the run only on the client (repo-wide template pattern).
  const [state, setState] = useState<MorseRelayState | null>(null)
  const [best, setBest] = useState(0)
  // 1:1 도전(?vs=...) — 있으면 모든 판을 도전자와 같은 시드로 시작한다(공정한 비교).
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const challengeRef = useRef<Challenge | null>(null)
  const [name, setName] = useState('')
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  // 판 번호 — 같은 시드로 다시 해도(도전 Rematch) 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced } = useReducedMotion()
  // 카드 824: 첫 누름 프레임이 AudioContext 생성으로 75~100ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<MorseRelayState | null>(null)
  const bestRef = useRef(0)
  const mountTimeRef = useRef(0)
  const rafRef = useRef(0)
  const lastFrameTRef = useRef(0)
  const wordAdvanceTimerRef = useRef<number | null>(null)
  const overPersistedRef = useRef(false)
  // Latest-ref pattern: `frame` below has a stable identity (never recreated),
  // so it always reaches the current dispatch through this ref rather than a
  // stale closure.
  const dispatchRef = useRef<(action: MorseRelayAction) => void>(() => {})

  const commit = useCallback((next: MorseRelayState) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Component-owned monotonic clock: elapsed ms since mount. The engine
  // itself never touches a clock — it only diffs two `t` values we hand it.
  const elapsedMs = useCallback(() => performance.now() - mountTimeRef.current, [])

  const persist = useCallback(
    (finalState: MorseRelayState) => {
      // 도전 판은 같은 시드를 무한 Rematch할 수 있어(단어 순서 암기) 최고기록·주간 리더보드에
      // 넣지 않는다 — 넣으면 아무 시드로 링크를 만들어 보드를 파밍할 수 있다.
      if (!challengeRef.current) {
        if (finalState.score > bestRef.current) {
          bestRef.current = finalState.score
          setBest(finalState.score)
        }
        saveBest(storageKey, Math.max(bestRef.current, finalState.score))
      }
      recordFinish(storageKey.replace(/^best:/, ''))
      if (challengeRef.current) sendHit(storageKey.replace(/^best:/, ''), 'challenge-done')
    },
    [storageKey],
  )

  const dispatchAction = useCallback(
    (action: MorseRelayAction) => {
      const prev = stateRef.current
      if (!prev) return
      const next = reduce(prev, action)
      commit(next)

      const sound = SOUND[next.lastEvent]
      if (sound) play(sound)

      // Winning a word requires an explicit 'nextWord' dispatch (engine never
      // auto-advances) — schedule it after a short celebratory beat.
      if (next.lastEvent === 'wordComplete') {
        if (wordAdvanceTimerRef.current !== null) window.clearTimeout(wordAdvanceTimerRef.current)
        wordAdvanceTimerRef.current = window.setTimeout(() => {
          wordAdvanceTimerRef.current = null
          dispatchRef.current({ type: 'nextWord', t: performance.now() - mountTimeRef.current })
        }, WORD_ADVANCE_DELAY_MS)
      }

      if (next.lost && !overPersistedRef.current) {
        overPersistedRef.current = true
        persist(next)
      }
    },
    [commit, play, persist],
  )

  useEffect(() => {
    dispatchRef.current = dispatchAction
  }, [dispatchAction])

  // rAF loop: keeps dispatching 'tick' so ABANDON_MS-based timeouts fire on
  // their own (without waiting for another key press). Stable identity —
  // reaches the latest dispatch via dispatchRef, not a closure. Pauses
  // itself once the run is lost; resetGame() restarts it.
  const frame = useCallback(() => {
    const prev = stateRef.current
    if (!prev || prev.lost) {
      rafRef.current = 0
      return
    }
    const t = elapsedMs()
    lastFrameTRef.current = t
    dispatchRef.current({ type: 'tick', t })
    rafRef.current = requestAnimationFrame(frame)
  }, [elapsedMs])

  const startLoop = useCallback(() => {
    if (rafRef.current === 0) rafRef.current = requestAnimationFrame(frame)
  }, [frame])

  const resetGame = useCallback(() => {
    if (wordAdvanceTimerRef.current !== null) {
      window.clearTimeout(wordAdvanceTimerRef.current)
      wordAdvanceTimerRef.current = null
    }
    overPersistedRef.current = false
    lastFrameTRef.current = elapsedMs()
    setShareStatus('idle')
    setRun((r) => r + 1)
    commit(createGame(challengeRef.current?.seed ?? freshSeed()))
    startLoop()
  }, [commit, elapsedMs, startLoop])

  // Init (client only, SSR-safe).
  useEffect(() => {
    mountTimeRef.current = performance.now()
    const stored = loadBest(storageKey)
    bestRef.current = stored
    setBest(stored)
    const incoming = parseChallenge(window.location.search)
    challengeRef.current = incoming
    setChallenge(incoming)
    setName(loadPlayerName())
    resetGame()
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
      if (wordAdvanceTimerRef.current !== null) window.clearTimeout(wordAdvanceTimerRef.current)
    }
    // Mount once. resetGame is a stable useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const leaveChallenge = useCallback(() => {
    challengeRef.current = null
    setChallenge(null)
    clearChallengeParams()
    resetGame()
  }, [resetGame])

  // 결과 화면의 "친구에게 도전장": 방금 판의 시드+점수를 링크로. 받은 사람은 같은 판을 한다.
  const shareChallenge = useCallback(
    async (seed: number, score: number) => {
      const slug = storageKey.replace(/^best:/, '')
      const trimmed = name.trim()
      if (trimmed) savePlayerName(trimmed)
      const url = challengeUrl(window.location.origin, slug, { seed, score, name: trimmed })
      const text = `I scored ${score} in Morse Relay. Same words, same run — can you beat me? 📡`
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Morse Relay challenge', text, url })
        } else {
          await navigator.clipboard.writeText(`${text} ${url}`)
          setShareStatus('copied')
        }
        // 공유 시트 취소·클립보드 실패는 위에서 throw → 'sent'로 세지 않는다.
        sendHit(slug, 'challenge-sent')
      } catch {
        // 취소/불가 무시
      }
    },
    [name, storageKey],
  )

  const onDown = useCallback(() => {
    dispatchAction({ type: 'down', t: elapsedMs() })
  }, [dispatchAction, elapsedMs])

  const onUp = useCallback(() => {
    dispatchAction({ type: 'up', t: elapsedMs() })
  }, [dispatchAction, elapsedMs])

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      warm()
      onDown()
    },
    [onDown, warm],
  )

  // Keyboard: Spacebar is the shared telegraph key, guarded against typing
  // targets and OS key-repeat so held-down keydown storms don't re-fire.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Spacebar') return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (e.repeat) return
      warm()
      onDown()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Spacebar') return
      e.preventDefault()
      onUp()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [onDown, onUp, warm])

  // 카드 824: 마지막 글자(빨강)·꺼진 키를 판 위에 먼저 보이고 결과 창은 그 뒤(움직임 줄이기면 짧게). 다시 하기면 예약을 버린다.
  // 결과 창이 마지막 누름보다 한참 뒤에 뜨므로, 그 탭의 click이 막 뜬 'Try again'에 떨어지던 390 유령 클릭이 없어진다.
  const reveal = useEndReveal(state?.lost ? `lost:${run}` : null, resultDelay(RESULT_DELAY_MS, reduced))

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-125 select-none">
        <div className="rounded-xl bg-surface p-6" data-testid="morse-relay-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const holding = state.pendingDownT !== null
  const holdMs = holding ? Math.max(0, lastFrameTRef.current - (state.pendingDownT as number)) : 0
  const maxBarMs = state.unitMs !== null ? state.unitMs * 6 : 1200
  const holdRatio = Math.min(1, holdMs / maxBarMs)
  const dotDashBoundaryRatio =
    state.unitMs !== null ? Math.min(1, (SYMBOL_BOUNDARY_UNITS * state.unitMs) / maxBarMs) : null

  const outcome = challenge && state.lost ? compareChallenge(state.score, challenge.score) : null
  const shown = state.lost && reveal.shown
  const deadIdx = deadLetterIndex(state)
  const overlayTitle = !outcome
    ? 'Line went dead'
    : outcome.kind === 'win'
      ? `You beat ${challenge!.name}!`
      : outcome.kind === 'tie'
        ? `Dead even with ${challenge!.name}`
        : `${challenge!.name} holds the line`

  return (
    <GameShell
      // 카드 824: 머리 줄은 점수·WPM·최고만(공용 compactHeader — 한 줄·고정 높이). 예전엔 목숨·콤보까지 머리 줄에 있어, 첫 누름에
      // 점수·WPM 자릿수가 늘거나 콤보가 0↔1로 바뀌면 줄이 접혔다 펴지며 판과 전신 키가 손가락 밑에서 42px(1366 32px) 움직였다.
      // 목숨·콤보는 판 안 HUD 줄(고정 높이)로 옮겼다.
      stats={[
        { label: 'Score', value: state.score, testId: 'score', float: true },
        { label: 'WPM', value: state.wpm, testId: 'wpm' },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      compactHeader
      onNewGame={resetGame}
      newGameLabel={state.lost ? 'Play again' : 'New Game'}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hintFor(state)}
      maxWidthClassName="max-w-125"
    >
      {challenge && (
        <div
          data-testid="challenge-banner"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2 text-sm"
        >
          <span>
            ⚔️ <span className="font-bold">{challenge.name}</span> scored{' '}
            <span className="font-bold text-accent">{challenge.score}</span> on this exact run. Beat it!
            <span className="block text-xs text-fg-muted">Challenge runs don&apos;t count toward your best.</span>
          </span>
          {/* 진행 중인 판에선 숨긴다 — 보드 바로 위라 모바일 오탭 한 번에 판이 날아간다. */}
          {(state.score === 0 || state.lost) && (
            <button
              type="button"
              onClick={leaveChallenge}
              className="text-xs text-fg-muted underline hover:text-fg"
              data-testid="challenge-leave"
            >
              Play solo
            </button>
          )}
        </div>
      )}
      <div className="relative rounded-xl bg-surface p-4" data-testid="morse-relay-board">
        <div className="mb-2 flex h-7 items-center justify-between gap-2" data-testid="morse-hud">
          <LivesHearts lives={state.lives} />
          <ComboBadge combo={state.combo} />
        </div>
        <div className="mb-3 flex items-center justify-center gap-2 text-xs text-fg-muted">
          <span data-testid="level">Level {state.level}</span>
          <span aria-hidden="true">·</span>
          <span data-testid="target-label">Transmit &ldquo;{state.targetLabel}&rdquo;</span>
        </div>

        {/* 카드 824: 글자 줄 높이 고정 — 좁은 화면(sm 미만)은 두 줄(9자 단어가 접힌다), 넓은 화면은 한 줄. 글자 칸마다 입력 줄 자리도
            늘 잡아 둬서, 단어 길이·진행(지금 글자가 몇째 줄인지)·단어 끝과 상관없이 전신 키 y가 같다(예전 4자↔9자 113px). */}
        <div
          role="group"
          aria-label={`Target word ${state.targetLabel}`}
          className="mb-4 flex min-h-[178px] flex-wrap content-center items-start justify-center gap-x-2 gap-y-3 sm:min-h-[83px]"
          data-testid="target-word"
        >
          {state.target.map((letter, i) => {
            const result = state.results[i]
            const isCurrent = i === state.letterIndex
            const dead = i === deadIdx
            const status: LetterStatus = dead
              ? 'mistake'
              : result
                ? !result.correct
                  ? 'mistake'
                  : result.clean
                    ? 'clean'
                    : 'correct'
                : isCurrent
                  ? 'current'
                  : 'upcoming'
            return (
              <div
                key={i}
                className="flex flex-col items-center gap-1"
                style={{ marginRight: letter.wordBreakAfter ? '0.75rem' : undefined }}
              >
                <div
                  data-testid="target-letter"
                  data-status={status}
                  data-dead={dead ? '' : undefined}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border text-lg font-extrabold transition-colors ${LETTER_STYLE[status]}`}
                  style={
                    reduced
                      ? undefined
                      : dead
                        ? { animation: 'mr-dead .5s ease-out both' }
                        : status === 'current'
                          ? { animation: 'mr-current-pulse 1.1s ease-in-out infinite' }
                          : undefined
                  }
                >
                  {letter.char}
                </div>
                <span className="font-mono text-[10px] text-fg-muted">{patternText(letter.pattern)}</span>
                {isCurrent ? (
                  <span className="min-h-[1em] font-mono text-sm text-accent" data-testid="entered-pattern">
                    {patternText(state.enteredPattern)}
                  </span>
                ) : (
                  // 입력 줄 자리만(보이지 않음) — 지금 글자가 다른 줄로 넘어가도 줄 높이가 같게
                  <span aria-hidden="true" className="invisible min-h-[1em] font-mono text-sm">
                    {'\u00a0'}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          data-testid="telegraph-key"
          aria-label={holding ? 'Telegraph key, transmitting — release to end' : 'Telegraph key — hold to key, release for a gap'}
          onPointerDown={onPointerDown}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={onUp}
          disabled={state.lost}
          className="btn-press relative flex h-24 w-full select-none items-center justify-center overflow-hidden rounded-lg border-2 border-border bg-bg-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50"
          style={{ touchAction: 'none' }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-full origin-left bg-accent/30"
            style={{ transform: `scaleX(${holdRatio})` }}
          />
          {dotDashBoundaryRatio !== null && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-px bg-fg-muted/50"
              style={{ left: `${dotDashBoundaryRatio * 100}%` }}
            />
          )}
          <span className="relative z-10 text-sm font-bold uppercase tracking-widest text-fg-muted">
            {holding ? 'Transmitting…' : 'Hold to key'}
          </span>
        </button>

        {/* 카드 824 끝 장면: 꺼진 키 위에 이름표(키와 같은 자리 — 판 p-4 맨 아래 h-24) */}
        {deadIdx !== null && (
          <div
            data-testid="morse-end-mark"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-4 flex h-24 items-center justify-center"
          >
            <span
              className="rounded-lg border-2 px-3 py-1 text-sm font-extrabold uppercase tracking-widest"
              style={{
                color: 'var(--neon-red)',
                borderColor: 'var(--neon-red)',
                background: 'rgba(10,10,20,.88)',
                animation: reduced ? undefined : 'mr-dead-label .35s ease-out .1s both',
              }}
            >
              Line went dead
            </span>
          </div>
        )}

        {/* 카드 824: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. 상자는 판 안에 든다 —
            도전 링크·넛지·리더보드는 판 아래 줄로 옮겨 판이 늘지 않는다(예전 390 255 → 582px). */}
        <div {...armGuard(reveal.armed)}>
        <GameOverlay
          show={shown}
          variant={outcome?.kind === 'win' ? 'win' : 'lose'}
          title={overlayTitle}
          testId="game-over"
          compact
          minimal
        >
          {outcome && (
            <p data-testid="challenge-result" className="text-base font-bold">
              {outcome.kind === 'win' && <>🏆 +{outcome.diff} over {challenge!.name}&apos;s {challenge!.score}</>}
              {outcome.kind === 'tie' && <>Both scored {challenge!.score} — break the tie</>}
              {outcome.kind === 'lose' && (
                <>
                  {outcome.diff} short of {challenge!.score} ({outcome.pct}%) — one more?
                </>
              )}
            </p>
          )}
          {/* 같은 네 줄을 두 칸씩 — 상자 높이를 줄여 판 안에 든다 */}
          <div className="flex max-w-[18rem] flex-wrap justify-center gap-x-3 gap-y-0.5 text-sm">
            <p>
              Score <span className="font-bold text-accent">{state.score}</span>
            </p>
            <p>
              Words relayed <span className="font-bold text-accent">{state.wordsCompleted}</span>
            </p>
            <p>
              Best WPM <span className="font-bold text-accent">{state.bestWpm}</span>
            </p>
            <p>
              Max combo <span className="font-bold text-accent">{state.maxCombo}</span>
            </p>
          </div>
          <GameButton onClick={resetGame}>{challenge ? 'Rematch' : 'Try again'}</GameButton>
        </GameOverlay>
        </div>

        <style>{`
          @keyframes mr-current-pulse {
            0%, 100% { box-shadow: 0 0 0 rgba(0,0,0,0); }
            50% { box-shadow: 0 0 12px var(--accent); }
          }
          @keyframes mr-dead {
            0% { transform: scale(1); box-shadow: 0 0 0 rgba(0,0,0,0); }
            35% { transform: scale(1.22); box-shadow: 0 0 16px var(--neon-red); }
            100% { transform: scale(1); box-shadow: 0 0 8px var(--neon-red); }
          }
          @keyframes mr-dead-label { from { opacity: 0; transform: scale(1.2); } to { opacity: 1; transform: scale(1); } }
        `}</style>
      </div>

      {/* 카드 824: 결과 창이 뜨면 판 아래에 도전 링크·넛지·주간 리더보드 줄(예전 결과 상자 안 줄과 같은 부품·문구·testid·조건) */}
      {shown && (
        <ResultStrip armed={reveal.armed}>
          {state.score > 0 && (
            <ChallengeShareRow
              name={name}
              onName={setName}
              onShare={() => void shareChallenge(state.seed, state.score)}
              label={
                shareStatus === 'copied'
                  ? 'Link copied!'
                  : outcome?.kind === 'win'
                    ? `Send it back to ${challenge!.name}`
                    : 'Challenge a friend'
              }
            />
          )}
          <ResultNudge show={shown} />
          <LeaderboardStrip show={shown} />
        </ResultStrip>
      )}
    </GameShell>
  )
}
