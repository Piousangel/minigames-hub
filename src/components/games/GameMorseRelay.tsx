'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  STARTING_LIVES,
  SYMBOL_BOUNDARY_UNITS,
  createGame,
  multiplierFor,
  reduce,
  type MorseEventTag,
  type MorseRelayAction,
  type MorseRelayState,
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
import { GardenGlyph } from '@/components/icons/GardenGlyph'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import { ChallengeShareRow, LeaderboardStrip, ResultNudge, ResultStrip } from './ResultStrip'
import {
  DASH_CROSS_PITCH,
  FEEL_MS,
  KEY_SHAKE_PX,
  RESULT_DELAY_MS,
  appendRibbonStamp,
  deadLetterIndex,
  isDashZone,
  keyStatusLabel,
  letterPitch,
  nextLetterChain,
  resultGoalNote,
  type RibbonStamp,
} from './morseFeel'
import {
  CORAL_TEXT,
  CREAM,
  DESK_EDGE,
  DESK_PAPER,
  DESK_PAPER_EDGE,
  DESK_WOOD,
  GAUGE_DASH,
  GAUGE_DOT,
  GAUGE_TRACK,
  INK,
  INK_SOFT,
  LEAF_BG,
  LEAF_EDGE,
  LEAF_TEXT,
  MorsePatternGlyphs,
  NEON_ON_PAPER,
  NOTE_COLORS,
  PaperRibbon,
  TelegraphKeyArt,
  WAX_SEAL,
} from './morseArt'

// Small celebratory pause after a word completes before the next target
// appears — long enough to read the seed-envelope dispatch, short enough to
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

/** ♥/♡ readout — STARTING_LIVES starts full, drained one at a time. */
function LivesHearts({ lives }: { lives: number }) {
  return (
    <span
      className="rounded-lg border px-2.5 py-1 text-sm font-bold leading-none"
      style={{
        background: CREAM,
        borderColor: DESK_EDGE,
        color: CORAL_TEXT,
      }}
      data-testid="lives"
      aria-label={`Lives: ${lives}`}
    >
      {'♥'.repeat(Math.max(0, lives))}
      <span style={{ color: INK_SOFT }}>{'♡'.repeat(Math.max(0, STARTING_LIVES - lives))}</span>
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
      className={`rounded-lg border px-2.5 py-1 text-sm font-bold leading-none ${on ? '' : 'invisible'}`}
      style={{
        background: LEAF_BG,
        borderColor: LEAF_EDGE,
        color: LEAF_TEXT,
      }}
    >
      Combo {on ? combo : 0} · ×{multiplierFor(on ? combo : 0)}
    </span>
  )
}

type LetterStatus = 'clean' | 'correct' | 'mistake' | 'current' | 'upcoming'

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
  const [lostPrevBest, setLostPrevBest] = useState(0)
  // 1:1 도전(?vs=...) — 있으면 모든 판을 도전자와 같은 시드로 시작한다(공정한 비교).
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const challengeRef = useRef<Challenge | null>(null)
  const [name, setName] = useState('')
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  // 판 번호 — 같은 시드로 다시 해도(도전 Rematch) 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)
  // 카드 824 2차: 종이 리본 도장·틀림 얼룩/키 흔들림·단어 완성 씨앗 봉투 연출 상태(화면 전용)
  const [ribbonStamps, setRibbonStamps] = useState<RibbonStamp[]>([])
  const [mistakeFx, setMistakeFx] = useState<{ seq: number; shaking: boolean } | null>(null)
  const [sentWord, setSentWord] = useState<{ seq: number; word: string } | null>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  // 카드 824: 첫 누름 프레임이 AudioContext 생성으로 75~100ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<MorseRelayState | null>(null)
  const bestRef = useRef(0)
  const mountTimeRef = useRef(0)
  const rafRef = useRef(0)
  const lastFrameTRef = useRef(0)
  const wordAdvanceTimerRef = useRef<number | null>(null)
  const mistakeTimerRef = useRef<number | null>(null)
  const overPersistedRef = useRef(false)
  const letterChainRef = useRef(0)
  const dashCrossedRef = useRef(false)
  const fxSeqRef = useRef(0)
  const stampIdRef = useRef(0)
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

  const triggerMistakeFx = useCallback(
    (keepBlot: boolean) => {
      fxSeqRef.current += 1
      const seq = fxSeqRef.current
      const shaking = !reducedRef.current
      setMistakeFx({ seq, shaking })
      if (mistakeTimerRef.current !== null) window.clearTimeout(mistakeTimerRef.current)
      if (!keepBlot) {
        mistakeTimerRef.current = window.setTimeout(() => {
          mistakeTimerRef.current = null
          setMistakeFx((cur) => (cur?.seq === seq ? null : cur))
        }, FEEL_MS.inkBlot)
      }
    },
    [reducedRef],
  )

  const dispatchAction = useCallback(
    (action: MorseRelayAction) => {
      const prev = stateRef.current
      if (!prev) return
      const next = reduce(prev, action)
      commit(next)

      if (action.type === 'down' || action.type === 'up' || next.lost) {
        dashCrossedRef.current = false
      }

      // 카드 824 2차: 종이 리본에 방금 친 기호(씨앗/새싹 줄기) 도장 찍기
      if (action.type === 'up' && next.enteredPattern.length > prev.enteredPattern.length) {
        const sym = next.enteredPattern[next.enteredPattern.length - 1]
        const isErr = next.lastEvent === 'symbolMistake' || next.lastEvent === 'gameOver'
        stampIdRef.current += 1
        const stamp: RibbonStamp = { id: stampIdRef.current, symbol: sym, kind: isErr ? 'mistake' : 'ok' }
        setRibbonStamps((cur) => appendRibbonStamp(cur, stamp))
      } else if (action.type === 'nextWord' && next.letterIndex === 0 && prev.letterIndex === prev.target.length) {
        setRibbonStamps([])
        setSentWord(null)
      }

      // 카드 824 2차: 바른 글자마다 공용 chainPitch로 음 한 단계 상승, 틀리면 처음 음으로 복귀
      const lastLetter = next.results[next.results.length - 1]
      const nextChain = nextLetterChain(letterChainRef.current, next.lastEvent, lastLetter?.correct ?? true)
      letterChainRef.current = nextChain

      const sound = SOUND[next.lastEvent]
      if (sound) {
        if (next.lastEvent === 'letterComplete') {
          play(sound, { pitch: letterPitch(nextChain) })
        } else {
          play(sound)
        }
      }

      // 카드 824 2차: 틀림(기호/글자/시간 초과/끝) 시 잉크 얼룩 + 키 4px 흔들림
      if (
        next.lastEvent === 'symbolMistake' ||
        next.lastEvent === 'letterMistake' ||
        next.lastEvent === 'timeout' ||
        next.lastEvent === 'gameOver'
      ) {
        triggerMistakeFx(next.lost)
      }

      // Winning a word requires an explicit 'nextWord' dispatch (engine never
      // auto-advances) — schedule it after a short celebratory beat (씨앗 봉투 날아감).
      if (next.lastEvent === 'wordComplete') {
        fxSeqRef.current += 1
        setSentWord({ seq: fxSeqRef.current, word: prev.targetLabel })
        if (wordAdvanceTimerRef.current !== null) window.clearTimeout(wordAdvanceTimerRef.current)
        wordAdvanceTimerRef.current = window.setTimeout(() => {
          wordAdvanceTimerRef.current = null
          dispatchRef.current({ type: 'nextWord', t: performance.now() - mountTimeRef.current })
        }, WORD_ADVANCE_DELAY_MS)
      }

      if (next.lost && !overPersistedRef.current) {
        overPersistedRef.current = true
        setLostPrevBest(bestRef.current)
        persist(next)
      }
    },
    [commit, play, persist, triggerMistakeFx],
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
    // 카드 824 2차: 누르는 동안 점/대시 경계를 넘는 순간 딱 한 번 '똑' 소리('지금 떼면 대시')
    if (prev.pendingDownT !== null && !dashCrossedRef.current) {
      const held = Math.max(0, t - prev.pendingDownT)
      if (isDashZone(held, prev.unitMs)) {
        dashCrossedRef.current = true
        play('tick', { pitch: DASH_CROSS_PITCH })
      }
    }
    dispatchRef.current({ type: 'tick', t })
    rafRef.current = requestAnimationFrame(frame)
  }, [elapsedMs, play])

  const startLoop = useCallback(() => {
    if (rafRef.current === 0) rafRef.current = requestAnimationFrame(frame)
  }, [frame])

  const resetGame = useCallback(() => {
    if (wordAdvanceTimerRef.current !== null) {
      window.clearTimeout(wordAdvanceTimerRef.current)
      wordAdvanceTimerRef.current = null
    }
    if (mistakeTimerRef.current !== null) {
      window.clearTimeout(mistakeTimerRef.current)
      mistakeTimerRef.current = null
    }
    overPersistedRef.current = false
    letterChainRef.current = 0
    dashCrossedRef.current = false
    lastFrameTRef.current = elapsedMs()
    setShareStatus('idle')
    setRibbonStamps([])
    setMistakeFx(null)
    setSentWord(null)
    setLostPrevBest(bestRef.current)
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
      if (mistakeTimerRef.current !== null) window.clearTimeout(mistakeTimerRef.current)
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
    const t = elapsedMs()
    lastFrameTRef.current = t
    dispatchAction({ type: 'down', t })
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
  const dashZone = holding && isDashZone(holdMs, state.unitMs)

  const outcome = challenge && state.lost ? compareChallenge(state.score, challenge.score) : null
  const shown = state.lost && reveal.shown
  const deadIdx = deadLetterIndex(state)
  const goalNote = !challenge && state.lost ? resultGoalNote(state.score, lostPrevBest) : null
  const overlayTitle = !outcome
    ? 'Line went dead'
    : outcome.kind === 'win'
      ? `You beat ${challenge!.name}!`
      : outcome.kind === 'tie'
        ? `Dead even with ${challenge!.name}`
        : `${challenge!.name} holds the line`

  const keyShakeParity = (mistakeFx?.seq ?? 0) % 2 ? 'a' : 'b'
  const keyShaking = !reduced && Boolean(mistakeFx?.shaking)
  const keyLabel = keyStatusLabel(holding, dashZone, state.unitMs !== null, state.lost)

  return (
    <div style={NEON_ON_PAPER as CSSProperties}>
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
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-4 py-2 text-sm"
            style={{
              background: CREAM,
              borderColor: DESK_EDGE,
              color: INK,
            }}
          >
            <span>
              <GardenGlyph name="star" className="mr-1.5 inline-block h-[1.1em] w-[1.1em] align-[-0.18em]" />
              <span className="font-bold">{challenge.name}</span> scored{' '}
              <span className="font-bold" style={{ color: CORAL_TEXT }}>
                {challenge.score}
              </span>{' '}
              on this exact run. Beat it!
              <span className="block text-[13px]" style={{ color: INK_SOFT }}>
                Challenge runs don&apos;t count toward your best.
              </span>
            </span>
            {/* 진행 중인 판에선 숨긴다 — 보드 바로 위라 모바일 오탭 한 번에 판이 날아간다. */}
            {(state.score === 0 || state.lost) && (
              <button
                type="button"
                onClick={leaveChallenge}
                className="min-h-11 px-2 text-sm underline hover:opacity-80"
                style={{ color: INK_SOFT }}
                data-testid="challenge-leave"
              >
                Play solo
              </button>
            )}
          </div>
        )}

        {/* 카드 824 2차: 정원 우편 송신대(호두나무 테두리 + 크림 편지지 바탕) */}
        <div
          className="relative rounded-xl border-2 p-4"
          style={{
            background: DESK_PAPER,
            borderColor: DESK_EDGE,
            boxShadow: `inset 0 0 0 3px ${DESK_WOOD}, inset 0 0 0 4px ${DESK_PAPER_EDGE}, 0 3px 0 ${DESK_EDGE}`,
          }}
          data-testid="morse-relay-board"
          data-end={state.lost ? '' : undefined}
          onPointerDownCapture={() => warm()}
        >
          <div className="mb-2 flex h-7 items-center justify-between gap-2" data-testid="morse-hud">
            <LivesHearts lives={state.lives} />
            <ComboBadge combo={state.combo} />
          </div>

          <div
            className="mb-2.5 flex items-center justify-center gap-2 text-sm font-semibold"
            style={{ color: INK_SOFT }}
          >
            <span data-testid="level">Level {state.level}</span>
            <span aria-hidden="true">·</span>
            <span data-testid="target-label">Transmit &ldquo;{state.targetLabel}&rdquo;</span>
          </div>

          {/* 카드 824: 글자 줄 높이 고정 — 좁은 화면(sm 미만)은 두 줄(8글자 단어가 접힌다), 넓은 화면은 한 줄. 글자 칸마다 입력 줄 자리도
              늘 잡아 둬서, 단어 길이·진행(지금 글자가 몇째 줄인지)·단어 끝과 상관없이 전신 키 y가 같다(예전 4자↔9자 113px). */}
          <div
            role="group"
            aria-label={`Target word ${state.targetLabel}`}
            className="mb-3 flex min-h-[178px] flex-wrap content-center items-start justify-center gap-x-1.5 gap-y-3 sm:min-h-[88px]"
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
              const note = NOTE_COLORS[status]
              return (
                <div
                  key={i}
                  className="flex w-[46px] flex-col items-center gap-1"
                  style={{ marginRight: letter.wordBreakAfter ? '0.625rem' : undefined }}
                >
                  <div
                    data-testid="target-letter"
                    data-status={status}
                    data-dead={dead ? '' : undefined}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border-2 text-lg font-extrabold transition-colors"
                    style={{
                      background: note.bg,
                      borderColor: note.border,
                      color: note.text,
                      boxShadow: status === 'current' ? `0 2px 0 ${DESK_EDGE}` : undefined,
                      animation: reduced
                        ? undefined
                        : dead
                          ? 'mr-dead .5s ease-out both'
                          : status === 'current'
                            ? 'mr-current-pulse 1.1s ease-in-out infinite'
                            : undefined,
                    }}
                  >
                    {letter.char}
                  </div>
                  <MorsePatternGlyphs pattern={letter.pattern} />
                  {isCurrent ? (
                    <MorsePatternGlyphs
                      pattern={state.enteredPattern}
                      variant="entered"
                      testId="entered-pattern"
                    />
                  ) : (
                    // 입력 줄 자리만(보이지 않음) — 지금 글자가 다른 줄로 넘어가도 줄 높이가 같게
                    <span aria-hidden="true" className="invisible h-4 text-[13px] leading-none">
                      {'\u00a0'}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          {/* 카드 824 2차: 고정 높이 종이 리본 — 친 기호 씨앗/새싹 도장, 틀림 잉크 얼룩, 단어 완성 씨앗 봉투 */}
          <PaperRibbon
            stamps={ribbonStamps}
            holding={holding}
            dashZone={dashZone}
            mistakeFxSeq={mistakeFx?.seq ?? null}
            sentWord={sentWord}
            reduced={reduced}
          />

          {/* 카드 824 2차: 나무 받침 + 놋쇠 종 모양 전신 키(고정 높이 h-24) */}
          <button
            type="button"
            data-testid="telegraph-key"
            data-fx={keyShaking ? 'key-shake' : undefined}
            aria-label={
              holding
                ? dashZone
                  ? 'Telegraph key, dash ready — release now'
                  : 'Telegraph key, transmitting — release for dot or hold for dash'
                : 'Telegraph key — hold to key, release for a gap'
            }
            onPointerDown={onPointerDown}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerLeave={onUp}
            disabled={state.lost}
            className="relative flex h-24 w-full select-none items-center justify-center rounded-lg border-2 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
            style={{
              touchAction: 'none',
              borderColor: DESK_EDGE,
              background: DESK_WOOD,
            }}
          >
            <div
              className="relative h-full w-full"
              style={
                keyShaking
                  ? { animation: `mr-key-shake-${keyShakeParity} ${FEEL_MS.keyShake}ms ease-out both` }
                  : undefined
              }
            >
              <TelegraphKeyArt
                holding={holding}
                dashZone={dashZone}
                label={keyLabel}
                lost={state.lost}
                reduced={reduced}
              />
              {/* 키 안 왼쪽→오른쪽 채움 막대 + 점/대시 경계선 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 bottom-2 h-3 overflow-hidden rounded-full border"
                style={{
                  background: GAUGE_TRACK,
                  borderColor: DESK_EDGE,
                }}
              >
                <span
                  className="pointer-events-none absolute inset-y-0 left-0 w-full origin-left"
                  style={{
                    transform: `scaleX(${holdRatio})`,
                    background: dashZone ? GAUGE_DASH : GAUGE_DOT,
                  }}
                />
                {dotDashBoundaryRatio !== null && (
                  <span
                    data-part="dash-boundary"
                    className="pointer-events-none absolute inset-y-0 w-0.5"
                    style={{
                      left: `${dotDashBoundaryRatio * 100}%`,
                      background: DESK_EDGE,
                    }}
                  />
                )}
              </div>
            </div>
          </button>

          {/* 카드 824 끝 장면: 꺼진 키 위에 우편 소인 이름표(키와 같은 자리 — 판 p-4 맨 아래 h-24) */}
          {deadIdx !== null && (
            <div
              data-testid="morse-end-mark"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-4 flex h-24 items-center justify-center"
            >
              <span
                className="rounded-lg border-2 px-3.5 py-1.5 text-sm font-extrabold uppercase tracking-wider"
                style={{
                  color: NOTE_COLORS.mistake.text,
                  borderColor: WAX_SEAL,
                  background: CREAM,
                  boxShadow: `0 2px 0 ${DESK_EDGE}`,
                  animation: reduced ? undefined : 'mr-dead-label .35s ease-out .1s both',
                }}
              >
                Line went dead
              </span>
            </div>
          )}

          {/* 카드 824: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다.
              2차: 종이 판 위라 cozy + peek + keepSeat — 결과 때 판 높이 변화 0, 도전/리더보드는 판 아래 ResultStrip으로. */}
          <div {...armGuard(reveal.armed)}>
            <GameOverlay
              show={shown}
              variant={outcome?.kind === 'win' ? 'win' : 'lose'}
              title={overlayTitle}
              testId="game-over"
              tone="cozy"
              peek="8px"
              keepSeat
              compact
              minimal
            >
              {outcome && (
                <p data-testid="challenge-result" className="text-sm font-bold">
                  {outcome.kind === 'win' && (
                    <>
                      <GardenGlyph name="trophy" className="mr-1 inline-block h-[1.1em] w-[1.1em] align-[-0.18em]" />
                      +{outcome.diff} over {challenge!.name}&apos;s {challenge!.score}
                    </>
                  )}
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
                  Score <span className="font-bold text-garden-coral-text">{state.score}</span>
                </p>
                <p>
                  Words relayed <span className="font-bold text-garden-coral-text">{state.wordsCompleted}</span>
                </p>
                <p>
                  Best WPM <span className="font-bold text-garden-coral-text">{state.bestWpm}</span>
                </p>
                <p>
                  Max combo <span className="font-bold text-garden-coral-text">{state.maxCombo}</span>
                </p>
              </div>
              {goalNote && (
                <p
                  data-testid="morse-goal-note"
                  className={`text-sm font-semibold ${goalNote.kind === 'new-best' ? 'text-garden-leaf-text' : 'text-garden-ink-soft'}`}
                >
                  {goalNote.text}
                </p>
              )}
              <GameButton onClick={resetGame} className="px-4 py-2">
                {challenge ? 'Rematch' : 'Try again'}
              </GameButton>
            </GameOverlay>
          </div>

          <style>{`
            @keyframes mr-current-pulse {
              0%, 100% { box-shadow: 0 2px 0 ${DESK_EDGE}, 0 0 0 0 transparent; }
              50% { box-shadow: 0 2px 0 ${DESK_EDGE}, 0 0 0 3px ${WAX_SEAL}; }
            }
            @keyframes mr-dead {
              0% { transform: scale(1); }
              35% { transform: scale(1.18); }
              100% { transform: scale(1); }
            }
            @keyframes mr-dead-label {
              from { opacity: 0; transform: scale(1.15); }
              to { opacity: 1; transform: scale(1); }
            }
            @keyframes mr-stamp-in {
              0% { opacity: 0; transform: scale(1.35) translateY(-3px); }
              65% { opacity: 1; transform: scale(0.95) translateY(0); }
              100% { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes mr-dash-cross {
              0% { opacity: 0.95; transform: scale(0.85); }
              100% { opacity: 0; transform: scale(1.22); }
            }
            @keyframes mr-ink-blot {
              0% { opacity: 0; transform: scale(0.45) rotate(-8deg); }
              40% { opacity: 1; transform: scale(1.06) rotate(2deg); }
              100% { opacity: 0.9; transform: scale(1) rotate(0deg); }
            }
            @keyframes mr-envelope-fly {
              0% { opacity: 0; transform: scale(0.75) translate(0, 4px); }
              22% { opacity: 1; transform: scale(1.04) translate(0, 0); }
              65% { opacity: 1; transform: scale(1) translate(16px, -4px); }
              100% { opacity: 0; transform: scale(0.9) translate(90px, -18px); }
            }
            @keyframes mr-key-shake-a {
              0%, 100% { transform: translateX(0); }
              20% { transform: translateX(-${KEY_SHAKE_PX}px); }
              45% { transform: translateX(${KEY_SHAKE_PX}px); }
              70% { transform: translateX(-${Math.round(KEY_SHAKE_PX / 2)}px); }
            }
            @keyframes mr-key-shake-b {
              0%, 100% { transform: translateX(0); }
              20% { transform: translateX(-${KEY_SHAKE_PX}px); }
              45% { transform: translateX(${KEY_SHAKE_PX}px); }
              70% { transform: translateX(-${Math.round(KEY_SHAKE_PX / 2)}px); }
            }
          `}</style>
        </div>

        {/* 카드 824: 결과 창이 뜨면 판 아래에 도전 링크·넛지·주간 리더보드 줄(종이 판 tone="garden") */}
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
            <LeaderboardStrip show={shown} tone="garden" />
          </ResultStrip>
        )}
      </GameShell>
    </div>
  )
}
