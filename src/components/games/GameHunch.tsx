'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import {
  MAX_TESTS,
  PAR_TOTAL,
  STAGES,
  STREAK_TO_CLEAR,
  LIVES,
  canPlay,
  canPredict,
  cardName,
  createGame,
  currentRule,
  deckExhausted,
  reduce,
  type HunchAction,
  type HunchEvent,
  type HunchState,
  type Slot,
} from '@/lib/games/hunch/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { bumpStreak, currentStreak, loadStreak, saveStreak } from '@/lib/dailyStreak'
import { DailyShareButton } from '@/components/DailyShareButton'
import { todayUTC } from '@/lib/dailyDate'
import { gradeFewer, barGlyph, resultSnippet } from '@/lib/dailyShare'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { loadPlayerName, savePlayerName } from '@/lib/leaderboard'
import { challengeUrl, clearChallengeParams, compareChallenge, parseChallenge, type Challenge } from '@/lib/challenge'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, useEndReveal } from './endReveal'
import { ChallengeShareRow, ResultStrip } from './ResultStrip'
import {
  BUZZ,
  FEEL_MS,
  boardStamp,
  buzz,
  cardBits,
  feelKind,
  flyVector,
  hunchResultDelay,
  matchingLineUids,
  resultPeek,
  scatter,
  sealOf,
  stageClearDelay,
  streakPitch,
  waveDelay,
  type FeelKind,
  type FlyDelta,
  type RectLike,
} from './hunchFeel'
import {
  BackArrow,
  Bits,
  CardBack,
  CardFace,
  HN_BOARD_SHADOW,
  HN_KEYFRAMES,
  LINE_STYLE,
  LifeHeart,
  MatchBadge,
  Seal,
  StreakSprout,
} from './hunchArt'

type Mode = 'daily' | 'practice'
type SoundName = Parameters<ReturnType<typeof useGameSound>['play']>[0]

/**
 * 일일 연속 기록 전용 키. best 키(storageKey)에는 숫자만 넣는다 — 주간 리더보드가
 * 그 키를 Number()로 읽는다(모든 게임 공통 규약).
 */
const DAILY_KEY = 'hunch:daily'

const SOUND: Record<HunchEvent, SoundName | null> = {
  none: null,
  accept: 'match',
  reject: 'mismatch',
  predictMode: 'flip',
  correct: 'merge',
  wrong: 'error',
  cancel: 'flip',
  stageClear: 'win',
  nextStage: 'flip',
  win: 'win',
  lose: 'lose',
  illegal: 'error',
}

const STAGE_LABELS = ['Attribute', 'Sequence', 'Compound'] as const

/** First-look clue per stage — names the rule *family*, never the rule. */
const STAGE_CLUES = [
  'Tap a card twice to test it. Stage 1 rules judge the card alone — the START card is just a random opener.',
  'Stage 2 rules compare each card with the last accepted card on the line (rejects never count).',
  'Stage 3 rules combine two clues; some also compare with the last accepted card.',
] as const

/** 'YYYY-MM-DD' (UTC, from todayUTC()) → YYYYMMDD seed. */
function dailySeed(dateISO: string): number {
  return Number(dateISO.replace(/-/g, ''))
}

/** Event-handler / effect only — never during render (hydration). */
function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function loadBest(storageKey: string): number {
  try {
    const n = Number(localStorage.getItem(storageKey))
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
  } catch {
    return 0
  }
}

function saveBest(storageKey: string, score: number): void {
  try {
    localStorage.setItem(storageKey, String(score))
  } catch {
    // ignore storage failures
  }
}

const isEnded = (p: HunchState['phase']) => p === 'won' || p === 'lost'

type KeyLike = Pick<KeyboardEvent, 'key' | 'target' | 'preventDefault' | 'ctrlKey' | 'metaKey' | 'altKey'>

// 카드 798 2차: 카드·목숨·연속·도장 그림은 hunchArt(정원 손그림 SVG), 판정 순간 반응은 hunchFeel.

/** 판 위 반응 한 번(seq가 바뀌면 처음부터) — uid = 방금 줄에 붙은 카드 */
interface Feel {
  seq: number
  kind: FeelKind
  uid: number | null
}

// ---------------------------------------------------------------------------

export function GameHunch({ storageKey }: { storageKey: string }) {
  // SSR safety: build the run only on the client.
  const [state, setState] = useState<HunchState | null>(null)
  const [mode, setMode] = useState<Mode>('daily')
  const [best, setBest] = useState(0)
  const [streak, setStreak] = useState(0)
  const [focus, setFocus] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [verdictSeq, setVerdictSeq] = useState(0)
  // 1:1 도전(?vs=...) — 있으면 모든 판(재시작 포함)을 도전자와 같은 시드로 시작한다.
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const challengeRef = useRef<Challenge | null>(null)
  const [name, setName] = useState('')
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  // 판 번호 — 같은 시드로 다시 해도(Replay Daily·Rematch) 결과 창 예약 키가 판마다 다르게
  const [run, setRun] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced } = useReducedMotion()
  // 카드 798 2차: 판정·예측·규칙 깸 순간의 판 위 반응(카드 도장·알갱이·물결). 진동은 소리와 같이 음소거를 따른다.
  const [feel, setFeel] = useState<Feel | null>(null)
  const [fly, setFly] = useState<{
    seq: number
    uid: number
    cardId: number
    accepted: boolean
    left: number
    top: number
    hasCoords: boolean
    delta: FlyDelta
  } | null>(null)
  const feelSeqRef = useRef(0)
  const mutedRef = useRef(muted)
  useEffect(() => {
    mutedRef.current = muted
  }, [muted])
  // 카드 798: 첫 탭이 AudioContext 생성으로 133ms(CPU 4배 92ms) 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<HunchState | null>(null)
  const modeRef = useRef<Mode>('daily')
  // UTC date of the daily board on the table (null = not a daily board). A tab left open
  // past UTC midnight still holds yesterday's board — it must not bump today's streak.
  const dailyDateRef = useRef<string | null>(null)
  const [dailyDate, setDailyDate] = useState<string | null>(null)
  const prevPhaseRef = useRef<HunchState['phase']>('test')
  const interactedRef = useRef(false)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const lineRef = useRef<HTMLDivElement | null>(null)
  const probeElRef = useRef<HTMLDivElement | null>(null)
  const probeOriginRef = useRef<{ uid: number; rect: RectLike } | null>(null)
  const stageClearShownRef = useRef(false)
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([])
  const acceptRef = useRef<HTMLButtonElement | null>(null)
  const nextRef = useRef<HTMLButtonElement | null>(null)

  const slug = storageKey.replace(/^best:/, '')

  const commit = useCallback((next: HunchState) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Init run + hydrate save (client only).
  useEffect(() => {
    setBest(loadBest(storageKey))
    setStreak(currentStreak(loadStreak(DAILY_KEY)))
    const incoming = parseChallenge(window.location.search)
    challengeRef.current = incoming
    setChallenge(incoming)
    setName(loadPlayerName())
    if (incoming) {
      // 도전 판은 데일리가 아니다 — 스트릭·데일리 공유와 분리.
      modeRef.current = 'practice'
      setMode('practice')
    }
    const today = incoming ? null : todayUTC()
    dailyDateRef.current = today
    setDailyDate(today)
    const g = createGame(today ? dailySeed(today) : incoming!.seed)
    prevPhaseRef.current = g.phase
    commit(g)
  }, [storageKey, commit])

  /** Runs exactly once per run, on the first transition into won/lost. */
  const finish = useCallback(
    (next: HunchState) => {
      const won = next.phase === 'won' // 패배를 승리로 기록하지 않도록 반드시 phase로 계산
      // 도전 판은 같은 시드를 무한 Rematch할 수 있어(규칙 암기) 최고기록·스트릭에 넣지 않는다.
      if (!challengeRef.current) {
        const nextBest = Math.max(loadBest(storageKey), next.score)
        saveBest(storageKey, nextBest)
        setBest(nextBest)
        if (won && modeRef.current === 'daily' && dailyDateRef.current === todayUTC()) {
          const bumped = bumpStreak(loadStreak(DAILY_KEY))
          saveStreak(DAILY_KEY, bumped)
          setStreak(bumped.streak)
        }
      }
      recordResult(slug, { won })
      if (challengeRef.current) sendHit(slug, 'challenge-done')
    },
    [storageKey, slug],
  )

  const dispatch = useCallback(
    (action: HunchAction) => {
      const prev = stateRef.current
      if (!prev) return
      interactedRef.current = true
      warm()
      // 카드 798: 예측 맞힘 시 예측 카드 자리에서 줄 제자리로 날아갈 시작 좌표를 판정 직전에 기록
      if (action.type === 'answer' && prev.phase === 'predict' && prev.probe) {
        const r = probeElRef.current?.getBoundingClientRect()
        probeOriginRef.current = r
          ? { uid: prev.probe.uid, rect: { left: r.left, top: r.top, width: r.width, height: r.height } }
          : { uid: prev.probe.uid, rect: { left: 0, top: 0, width: 0, height: 0 } }
      }
      const next = reduce(prev, action)
      commit(next)

      const sound = SOUND[next.lastEvent]
      // 카드 798 2차: 연속으로 맞힐수록 '맞힘' 음이 한 단계씩 오른다(소리는 사건당 하나 그대로)
      if (sound) {
        if (next.lastEvent === 'correct') play(sound, { pitch: streakPitch(next.streak) })
        else play(sound)
      }

      const kind = next === prev ? null : feelKind(next.lastEvent)
      if (kind) {
        feelSeqRef.current += 1
        setFeel({ seq: feelSeqRef.current, kind, uid: next.lastVerdict?.uid ?? null })
        if (!mutedRef.current) buzz(BUZZ[kind])
      } else if (action.type === 'reset' || action.type === 'new' || next.lastEvent === 'nextStage') {
        setFeel(null)
        setFly(null)
        probeOriginRef.current = null
      }

      if (next.lastVerdict && next.lastVerdict !== prev.lastVerdict) setVerdictSeq((n) => n + 1)
      if (next.lastEvent === 'accept' || next.lastEvent === 'reject' || next.lastEvent === 'nextStage') {
        setSelected(null)
      }
      if (action.type === 'reset' || action.type === 'new' || next.lastEvent === 'nextStage') {
        setFocus(0)
        setSelected(null)
        setFly(null)
        probeOriginRef.current = null
      }
      if (next.hand.length > 0) setFocus((f) => Math.min(f, next.hand.length - 1))

      if (isEnded(next.phase) && !isEnded(prevPhaseRef.current)) finish(next)
      prevPhaseRef.current = next.phase
    },
    [commit, play, finish, warm],
  )

  const startRun = useCallback(
    (nextMode: Mode) => {
      modeRef.current = nextMode
      const today = !challengeRef.current && nextMode === 'daily' ? todayUTC() : null
      dailyDateRef.current = today
      setDailyDate(today)
      const seed = challengeRef.current?.seed ?? (today ? dailySeed(today) : freshSeed())
      const g = createGame(seed)
      prevPhaseRef.current = g.phase
      setFocus(0)
      setSelected(null)
      setFeel(null)
      setFly(null)
      probeOriginRef.current = null
      setShareStatus('idle')
      setRun((r) => r + 1)
      commit(g)
    },
    [commit],
  )

  const onNewGame = useCallback(() => {
    setShareStatus('idle')
    setRun((r) => r + 1)
    // 도전 판은 같은 시드로 재시작(reset = 같은 규칙·덱·프로브).
    // 데일리는 항상 "오늘" 시드로 새로 연다 — UTC 자정을 넘긴 탭에서 reset하면 어제 판이 된다.
    if (challengeRef.current) dispatch({ type: 'reset' })
    else if (modeRef.current === 'daily') startRun('daily')
    else dispatch({ type: 'new', seed: freshSeed() })
  }, [dispatch, startRun])

  const leaveChallenge = useCallback(() => {
    challengeRef.current = null
    setChallenge(null)
    clearChallengeParams()
    setMode('practice')
    startRun('practice')
  }, [startRun])

  // 결과 화면의 "친구에게 도전장": 방금 판의 시드+점수만 링크로 — 규칙 이름은 절대 넣지 않는다.
  const shareChallenge = useCallback(
    async (seed: number, score: number) => {
      const trimmed = name.trim()
      if (trimmed) savePlayerName(trimmed)
      const url = challengeUrl(window.location.origin, slug, { seed, score, name: trimmed })
      const text = `I scored ${score} in Hunch. Same hidden rules, same deck — can you crack them better? 🃏`
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Hunch challenge', text, url })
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
    [name, slug],
  )

  const switchMode = useCallback(
    (m: Mode) => {
      setMode(m)
      startRun(m)
    },
    [startRun],
  )

  const playCard = useCallback(
    (i: number) => {
      const s = stateRef.current
      if (!s || i < 0 || i >= s.hand.length) return
      dispatch({ type: 'play', index: i })
    },
    [dispatch],
  )

  const onCardClick = useCallback(
    (i: number) => {
      interactedRef.current = true
      warm() // 첫 탭(고르기)에서 깨워 두면 두 번째 탭(시험)의 첫 소리가 바로 난다
      setFocus(i)
      if (selected === i) playCard(i)
      else setSelected(i)
    },
    [selected, playCard, warm],
  )

  const handleKey = useCallback(
    (e: KeyLike) => {
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      const s = stateRef.current
      if (!s) return
      interactedRef.current = true
      warm()
      const n = s.hand.length
      const t = e.target as HTMLElement
      const onOtherButton = t.tagName === 'BUTTON' && t.dataset.testid !== 'hunch-card'
      const k = e.key
      if (s.phase === 'test' && n > 0 && (k === 'ArrowLeft' || k === 'ArrowRight')) {
        e.preventDefault()
        setFocus((f) => (k === 'ArrowLeft' ? (f - 1 + n) % n : (f + 1) % n))
        return
      }
      if (/^[1-8]$/.test(k)) {
        const i = Number(k) - 1
        if (s.phase === 'test' && i < n) {
          e.preventDefault()
          setFocus(i)
          setSelected(i)
        }
        return
      }
      switch (k) {
        case 'Enter':
        case ' ':
          if (onOtherButton) return // let the focused button activate natively
          if (s.phase === 'stageClear') {
            if (k === 'Enter' && stageClearShownRef.current) {
              e.preventDefault()
              dispatch({ type: 'nextStage' })
            }
          } else if (s.phase === 'test') {
            e.preventDefault()
            playCard(focus)
          }
          break
        case 'p':
        case 'P':
          if (s.phase === 'test') {
            e.preventDefault()
            dispatch({ type: 'predict' })
          }
          break
        case 'a':
        case 'A':
        case 'y':
        case 'Y':
          if (s.phase === 'predict') {
            e.preventDefault()
            dispatch({ type: 'answer', accept: true })
          }
          break
        case 'x':
        case 'X':
        case 'n':
        case 'N':
          if (s.phase === 'predict') {
            e.preventDefault()
            dispatch({ type: 'answer', accept: false })
          }
          break
        case 'Escape':
          if (s.phase === 'predict') {
            e.preventDefault()
            dispatch({ type: 'cancelPredict' })
          } else setSelected(null)
          break
      }
    },
    [dispatch, focus, playCard, warm],
  )

  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => handleKey(e), [handleKey])

  // Nothing focused yet (fresh page load / after clicking empty space): route keys
  // to the board so 1–8, Enter, P, A/X work without tabbing in first. Keys that
  // land inside the board are handled by its own onKeyDown — never twice.
  useEffect(() => {
    const onWindowKey = (e: KeyboardEvent) => {
      if (e.target !== document.body && e.target !== document.documentElement) return
      handleKey(e)
    }
    window.addEventListener('keydown', onWindowKey)
    return () => window.removeEventListener('keydown', onWindowKey)
  }, [handleKey])

  // 카드 798: 5번째 맞힘 시 수락 카드 반짝임과 규칙 도장이 먼저 찍힌 뒤 클리어 상자가 뜬다(움직임 줄이기면 0ms 즉시).
  const stageClearKey = state?.phase === 'stageClear' ? `${state.stageIndex}:${run}` : null
  const stageClearMs = stageClearDelay(reduced)
  const [stageClearShownKey, setStageClearShownKey] = useState<string | null>(null)
  useEffect(() => {
    if (stageClearKey === null) {
      setStageClearShownKey(null)
      return
    }
    if (stageClearMs === 0) {
      setStageClearShownKey(stageClearKey)
      return
    }
    const t = setTimeout(() => setStageClearShownKey(stageClearKey), stageClearMs)
    return () => clearTimeout(t)
  }, [stageClearKey, stageClearMs])
  const stageClearShown = stageClearKey !== null && (stageClearMs === 0 || stageClearShownKey === stageClearKey)
  stageClearShownRef.current = stageClearShown

  // Keep DOM focus in sync with the roving index / phase, but only after the
  // player has interacted (never steal focus on page load).
  const phase = state?.phase
  useEffect(() => {
    if (!interactedRef.current || !phase) return
    const active = typeof document !== 'undefined' ? document.activeElement : null
    const board = boardRef.current
    const lostFocus = !active || active === document.body || (board && !board.contains(active))
    if (phase === 'test') {
      const inHand = active instanceof HTMLElement && active.dataset.testid === 'hunch-card'
      if (inHand || lostFocus || active === board) cardRefs.current[focus]?.focus({ preventScroll: true })
    } else if (phase === 'predict') {
      if (lostFocus || active === board || (active instanceof HTMLElement && active.dataset.testid === 'hunch-card'))
        acceptRef.current?.focus({ preventScroll: true })
    } else if (phase === 'stageClear' && stageClearShown) {
      nextRef.current?.focus({ preventScroll: true })
    }
  }, [focus, phase, state?.hand, stageClearShown])

  // 카드 798: 예측 맞힘 시 예측 카드 자리에서 줄의 제자리로 날아붙는 FLIP 궤적 계산(움직임 줄이기면 생략).
  useLayoutEffect(() => {
    const verdict = stateRef.current?.lastVerdict
    if (reduced || !verdict || verdict.via !== 'predict' || !verdict.correct) {
      setFly(null)
      return
    }
    const origin = probeOriginRef.current?.uid === verdict.uid ? probeOriginRef.current.rect : null
    const lineEl = lineRef.current
    if (lineEl) lineEl.scrollLeft = lineEl.scrollWidth
    const targetEl = lineEl?.querySelector<HTMLElement>(`[data-uid="${verdict.uid}"]`) ?? null
    const tr = targetEl?.getBoundingClientRect()
    const br = boardRef.current?.getBoundingClientRect()
    const toRect: RectLike | null = tr ? { left: tr.left, top: tr.top, width: tr.width, height: tr.height } : null
    const hasCoords = !!tr && !!br && tr.width > 0 && br.width > 0
    setFly({
      seq: verdictSeq,
      uid: verdict.uid,
      cardId: verdict.id,
      accepted: verdict.accepted,
      left: hasCoords ? Math.round(tr.left - br.left) : 0,
      top: hasCoords ? Math.round(tr.top - br.top) : 0,
      hasCoords,
      delta: flyVector(origin, toRect),
    })
  }, [verdictSeq, reduced])

  // Auto-scroll the main line to its newest entry.
  const lineLen = state ? state.line.length + state.line[state.line.length - 1].rejects.length : 0
  useEffect(() => {
    const el = lineRef.current
    if (!el) return
    if (typeof el.scrollTo === 'function') el.scrollTo({ left: el.scrollWidth, behavior: reduced ? 'auto' : 'smooth' })
    else el.scrollLeft = el.scrollWidth
  }, [lineLen, state?.stageIndex, reduced])

  // 카드 798: 규칙을 깬 순간(줄 위 도장)을 먼저 보이고 결과 창은 그 뒤. 움직임 줄이기에서는 결과 창 지연도 0.
  const endPhase = state && isEnded(state.phase) ? state.phase : null
  const reveal = useEndReveal(endPhase ? `${endPhase}:${run}` : null, hunchResultDelay(reduced))

  // 카드 798 2차: 결과 상자(정원 크림, 공용 peek)는 줄·규칙 도장 아래부터 — 판 안에 들어가는 만큼만 내린다(resultPeek).
  // 그리기 전(layout effect)에 재고, 상자·판 크기가 바뀌면(넛지 줄이 늦게 붙는 등) 다시 잰다.
  const lineWrapRef = useRef<HTMLDivElement | null>(null)
  const [peek, setPeek] = useState('8px')
  const resultOpen = endPhase !== null && (reduced || reveal.shown)
  useLayoutEffect(() => {
    const board = boardRef.current
    const wrap = lineWrapRef.current
    const panel = board?.querySelector<HTMLElement>('[data-hunch-result] [data-overlay-panel]')
    if (!resultOpen || !board || !wrap || !panel) return
    const fit = () => setPeek(`${resultPeek(wrap.offsetTop + wrap.offsetHeight, board.clientHeight, panel.offsetHeight)}px`)
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(panel)
    return () => ro?.disconnect()
  }, [resultOpen, run])

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-160 select-none">
        <div
          className="flex min-h-80 items-center justify-center gap-2 rounded-xl bg-surface p-4"
          data-testid="hunch-board"
        >
          <CardBack />
          <CardBack />
          <CardBack />
        </div>
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const rule = currentRule(state)
  const ended = isEnded(state.phase)
  const budgetSpent = state.phase === 'test' && state.tests >= MAX_TESTS
  const playable = canPlay(state)
  const predictable = canPredict(state)
  const lv = state.lastVerdict
  const stageBonusEarned = state.stageScores[state.stageIndex] ?? 0

  const exhausted = deckExhausted(state)
  const hint =
    state.phase === 'won'
      ? 'All three rules cracked!'
      : state.phase === 'lost'
        ? exhausted
          ? 'The deck ran dry — the rule is revealed below.'
          : 'Out of lives — the rule is revealed below.'
        : state.phase === 'stageClear'
          ? 'Rule cracked! On to the next one.'
          : state.phase === 'predict'
            ? 'Accept or reject? Judge it against the last card on the line. 5 correct in a row cracks the rule.'
            : budgetSpent
              ? 'Test budget spent — predict!'
              : state.tests === 0
                ? STAGE_CLUES[state.stageIndex]
                : 'Accepted cards join the line, rejects hang below it. Press Predict (P) once you can call 5 in a row.'

  const outcome = challenge && ended ? compareChallenge(state.score, challenge.score) : null
  const challengeTitle = !outcome
    ? null
    : outcome.kind === 'win'
      ? `You beat ${challenge!.name}!`
      : outcome.kind === 'tie'
        ? `Dead even with ${challenge!.name}`
        : `${challenge!.name} still leads`
  const challengeFooter = (
    <>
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
    </>
  )
  const shown = resultOpen
  // 카드 798 2차: 단계 클리어도 같은 도장을 잠깐(brief) — 움직임 줄이기면 끝난 판만
  const stamp = boardStamp(state.phase, rule.name, exhausted, reduced)
  // 방금 판정된 카드의 반응(움직임 줄이기면 도장·알갱이 없음 — 소리·진동은 그대로)
  const cardFeel = feel && !reduced && feel.uid !== null ? feel : null
  const cracking = !reduced && (state.phase === 'stageClear' || state.phase === 'won')
  // 카드 798: 규칙 깸(반짝임 물결)·패배(규칙에 맞는 카드 강조)에 쓰는 줄의 규칙 일치 카드 집합
  const matchingUids = cracking || state.phase === 'lost' ? matchingLineUids(state.line, rule) : null
  const shimmerOrder = new Map<number, number>()
  if (cracking && matchingUids) {
    let idx = 0
    for (const entry of state.line) {
      if (matchingUids.has(entry.slot.uid)) {
        shimmerOrder.set(entry.slot.uid, idx)
        idx += 1
      }
    }
  }
  // 카드 798: 결과 상자는 판 안에 들게 — 도전 링크는 판 아래 줄로
  const resultStrip = ended && shown && state.score > 0 && (
    <ResultStrip armed={reveal.armed}>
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
    </ResultStrip>
  )

  const liveText =
    (lv
      ? `${cardName(lv.id)} ${lv.accepted ? 'accepted' : 'rejected'}${
          lv.via === 'predict' ? (lv.correct ? '. Correct prediction' : '. Wrong prediction') : ''
        }`
      : '') + (state.reshuffled ? `${lv ? '. ' : ''}Deck reshuffled from the cancelled probes.` : '')

  const headerExtra = (
    <>
      {/* 카드 798 2차: 좁은 화면 머리 칸 줄바꿈을 고정하는 표시(hunchArt HN_KEYFRAMES) — 보이지 않는다 */}
      <span data-hn-hud="" hidden />
      {!challenge && (
        <div className="flex overflow-hidden rounded-lg border border-border max-sm:order-1">
          <button
            onClick={() => switchMode('daily')}
            aria-pressed={mode === 'daily'}
            className={`min-h-11 px-2.5 py-1.5 text-sm font-semibold ${mode === 'daily' ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'}`}
          >
            Daily
          </button>
          <button
            onClick={() => switchMode('practice')}
            aria-pressed={mode === 'practice'}
            className={`min-h-11 px-2.5 py-1.5 text-sm font-semibold ${mode === 'practice' ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'}`}
          >
            Practice
          </button>
        </div>
      )}
      {mode === 'daily' && !challenge && (
        <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
          Streak <span className="font-bold text-accent">{streak}</span>
        </span>
      )}
    </>
  )

  const anim = (name: string): CSSProperties | undefined => (reduced ? undefined : { animation: name })

  return (
    <GameShell
      stats={[
        { label: 'Score', value: state.score, testId: 'score', float: true },
        { label: 'Tests', value: state.tests, testId: 'tests' },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      headerExtra={headerExtra}
      onNewGame={onNewGame}
      newGameLabel={
        challenge ? (ended ? 'Rematch' : 'Restart') : ended ? 'Play again' : mode === 'daily' ? 'Replay Daily' : 'New Rule Set'
      }
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-160"
    >
      {challenge && (
        <div
          data-testid="challenge-banner"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2 text-sm"
        >
          <span>
            ⚔️ <span className="font-bold">{challenge.name}</span> scored{' '}
            <span className="font-bold text-accent">{challenge.score}</span> on this exact run. Beat it!
            <span className="block text-[13px] text-fg-muted">Challenge runs don&apos;t count toward your best.</span>
          </span>
          {/* 진행 중인 판에선 숨긴다 — 오탭 한 번에 판이 날아간다. */}
          {((state.stageIndex === 0 && state.totalTests === 0 && state.phase === 'test') || ended) && (
            <button
              type="button"
              onClick={leaveChallenge}
              className="min-h-11 text-[13px] text-fg-muted underline hover:text-fg"
              data-testid="challenge-leave"
            >
              Play solo
            </button>
          )}
        </div>
      )}
      <div
        ref={boardRef}
        role="group"
        aria-label="Hunch board"
        tabIndex={-1}
        onPointerDown={() => warm()}
        onKeyDown={onKeyDown}
        className={`relative rounded-xl bg-surface p-4 focus:outline-none ${HN_BOARD_SHADOW}`}
        style={anim('hn-board-in .3s ease-out both')}
        data-testid="hunch-board"
      >
        {/* 1. Status bar — 카드 798 2차: 단계 팻말(지난 = 클로버 ✓, 지금 = 해바라기, 다음 = 점선), 딸기 하트 목숨, 씨앗 → 새싹 연속 칸 */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <ol className="flex flex-wrap gap-1.5" aria-label="Stages">
            {Array.from({ length: STAGES }, (_, i) => {
              const cleared = i < state.stageIndex || (i === state.stageIndex && (state.phase === 'stageClear' || state.phase === 'won'))
              const current = i === state.stageIndex && !cleared
              return (
                <li
                  key={i}
                  aria-current={current ? 'step' : undefined}
                  className="rounded-full px-2.5 py-1 text-[13px] font-semibold leading-tight"
                  style={
                    cleared
                      ? {
                          color: 'var(--garden-ink)',
                          background: 'color-mix(in srgb, var(--garden-clover) 45%, var(--garden-cream))',
                          border: '1.5px solid var(--garden-leaf-text)',
                        }
                      : current
                        ? {
                            color: 'var(--garden-ink)',
                            background: 'var(--garden-sunflower)',
                            border: '1.5px solid var(--garden-ink)',
                            boxShadow: '0 2px 0 color-mix(in srgb, var(--garden-ink-deep) 30%, transparent)',
                          }
                        : {
                            color: 'var(--garden-ink-soft)',
                            border: '1.5px dashed color-mix(in srgb, var(--garden-ink) 35%, transparent)',
                          }
                  }
                >
                  {i + 1} {STAGE_LABELS[i]}
                  {cleared ? ' ✓' : ''}
                </li>
              )
            })}
          </ol>
          <div className="flex items-center gap-3">
            <span
              key={`lives-${state.wrong}`}
              data-testid="hunch-lives"
              aria-label={`${state.lives} of ${LIVES} lives left`}
              className="flex gap-0.5 leading-none"
              style={
                state.wrong > 0 && (state.lastEvent === 'wrong' || state.lastEvent === 'lose')
                  ? anim('hn-shake .3s ease-in-out both')
                  : undefined
              }
            >
              {Array.from({ length: LIVES }, (_, i) => (
                <LifeHeart
                  key={i}
                  alive={i < state.lives}
                  breaking={!reduced && i === state.lives && (state.lastEvent === 'wrong' || state.lastEvent === 'lose')}
                />
              ))}
            </span>
            <span
              data-testid="hunch-streak"
              aria-label={`Prediction streak ${state.streak} of ${STREAK_TO_CLEAR}`}
              className="flex items-end gap-0.5"
            >
              {Array.from({ length: STREAK_TO_CLEAR }, (_, i) => {
                const filled = i < state.streak
                const fresh = !reduced && filled && i === state.streak - 1 && state.lastEvent !== 'none'
                return <StreakSprout key={`${i}-${filled ? state.streak : 0}`} filled={filled} fresh={fresh} />
              })}
            </span>
          </div>
        </div>

        {/* 2. Main line (the lab notebook) — 카드 798 2차: 괘선 크림 공책. 판정된 카드는 뒤집히며 붙고 도장이 쿵, 잎·먼지가 튄다. */}
        <div ref={lineWrapRef} className="relative">
          <div
            ref={lineRef}
            data-testid="hunch-line"
            aria-label="Main line: accepted cards on top, rejected cards hang below"
            className="flex min-h-36 items-start gap-2 overflow-x-auto rounded-lg p-2 pb-3 pt-3"
            style={{
              ...LINE_STYLE,
              ...(stamp && !reduced ? { animation: `hn-thump .3s ease-out ${FEEL_MS.thud}ms` } : undefined),
            }}
          >
            {state.line.map((entry) => {
              const uid = entry.slot.uid
              const isCorrectPredict = lv?.uid === uid && lv.via === 'predict' && lv.correct === true
              const isFlying = !reduced && fly !== null && fly.uid === uid
              const fresh = lv?.uid === uid && lv.accepted && !isCorrectPredict
              const here = cardFeel && cardFeel.uid === uid ? cardFeel : null
              const seal = here && lv ? sealOf(here.kind, lv) : null
              const shimmerIdx = shimmerOrder.get(uid)
              const isShimmer = shimmerIdx !== undefined
              const isRuleMatch = state.phase === 'lost' && !!matchingUids?.has(uid)
              // 카드 798: 규칙 깸 시 줄의 수락 카드가 차례로 반짝이며 뛴다(예측 맞힘이면 예측 카드 자리에서 날아와 붙는다)
              const flyAnim = isFlying
                ? fly.hasCoords
                  ? 'hn-fly-slot .34s ease-out both'
                  : 'hn-fly-land .38s cubic-bezier(.2,.88,.25,1) both'
                : null
              const land = !flyAnim && fresh ? 'hn-land .34s ease-out both' : null
              const hop = isShimmer ? `hn-hop .5s ease-out ${waveDelay(shimmerIdx)}ms` : null
              const matchAnim = isRuleMatch && !reduced ? 'hn-match-reveal .35s ease-out both' : null
              const motion = [flyAnim, land, hop, matchAnim].filter(Boolean).join(', ')
              const flyVars: CSSProperties | undefined = isFlying
                ? ({
                    '--fly-x': `${fly.delta.dx}px`,
                    '--fly-y': `${fly.delta.dy}px`,
                    '--fly-s': String(fly.delta.scale),
                  } as CSSProperties)
                : undefined
              return (
                <div key={uid} className="flex shrink-0 flex-col items-center">
                  <div
                    className={`relative ${isRuleMatch ? 'hn-rule-match' : ''}`}
                    data-uid={uid}
                    data-hn-fly={isFlying ? '1' : undefined}
                    data-hn-shimmer={isShimmer ? '1' : undefined}
                    data-rule-match={isRuleMatch ? 'true' : undefined}
                    style={{
                      ...flyVars,
                      ...(motion ? anim(motion) : undefined),
                    }}
                  >
                    <CardFace
                      id={entry.slot.id}
                      tone="line"
                      style={isShimmer ? anim(`hn-shimmer-ring .55s ease-out ${waveDelay(shimmerIdx)}ms`) : undefined}
                    />
                    {isShimmer && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-[2] overflow-hidden rounded-[8px]"
                      >
                        <span
                          className="absolute inset-y-0 left-0 w-1/2"
                          style={{
                            background:
                              'linear-gradient(90deg, transparent, color-mix(in srgb, var(--garden-sunflower) 75%, white), transparent)',
                            animation: `hn-shimmer .52s ease-out ${waveDelay(shimmerIdx)}ms both`,
                          }}
                        />
                      </span>
                    )}
                    {entry.starter && (
                      <span
                        className="absolute -top-2.5 left-1/2 z-[3] -translate-x-1/2 rounded px-1 text-[13px] font-bold leading-none tracking-wide"
                        style={{
                          color: 'var(--garden-ink)',
                          background: 'var(--garden-sunflower)',
                          border: '1px solid var(--garden-ink)',
                        }}
                      >
                        START
                      </span>
                    )}
                    {isRuleMatch && (
                      <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-[3]">
                        <MatchBadge />
                      </span>
                    )}
                    {here && seal && (
                      <span key={here.seq} className="pointer-events-none absolute -right-1.5 -top-1.5 z-[4]" style={{ animation: 'hn-seal 1.1s ease-out both' }}>
                        <Seal kind={seal} />
                      </span>
                    )}
                    {here && <Bits key={`b${here.seq}`} kind={cardBits(here.kind)} bits={scatter(here.seq, cardBits(here.kind))} left="50%" top="50%" />}
                  </div>
                  {entry.rejects.length > 0 && (
                    <div className="mt-1 flex flex-col items-center">
                      {entry.rejects.map((r, j) => {
                        const rIsCorrectPredict = lv?.uid === r.uid && lv.via === 'predict' && lv.correct === true
                        const rFlying = !reduced && fly !== null && fly.uid === r.uid
                        const freshRej = lv?.uid === r.uid && !lv.accepted && !rIsCorrectPredict
                        const rHere = cardFeel && cardFeel.uid === r.uid ? cardFeel : null
                        const rSeal = rHere && lv ? sealOf(rHere.kind, lv) : null
                        const rFlyVars: CSSProperties | undefined = rFlying
                          ? ({
                              '--fly-x': `${fly.delta.dx}px`,
                              '--fly-y': `${fly.delta.dy}px`,
                              '--fly-s': String(fly.delta.scale),
                            } as CSSProperties)
                          : undefined
                        return (
                          <div
                            key={r.uid}
                            className="relative"
                            data-uid={r.uid}
                            data-hn-fly={rFlying ? '1' : undefined}
                            style={{
                              marginTop: j === 0 ? 0 : -28,
                              opacity: state.phase === 'lost' ? 0.52 : undefined,
                              ...rFlyVars,
                              ...(rFlying
                                ? anim(
                                    fly.hasCoords
                                      ? 'hn-fly-slot .34s ease-out both'
                                      : 'hn-fly-land .38s cubic-bezier(.2,.88,.25,1) both',
                                  )
                                : freshRej
                                  ? anim('hn-reject .36s ease-out both')
                                  : undefined),
                            }}
                          >
                            <CardFace id={r.id} scale={0.75} tone="reject" />
                            {rHere && rSeal && (
                              <span key={rHere.seq} className="pointer-events-none absolute -right-1.5 -top-1.5 z-[4]" style={{ animation: 'hn-seal 1.1s ease-out both' }}>
                                <Seal kind={rSeal} size={24} />
                              </span>
                            )}
                            {rHere && (
                              <Bits
                                key={`b${rHere.seq}`}
                                kind={cardBits(rHere.kind)}
                                bits={scatter(rHere.seq, cardBits(rHere.kind))}
                                left="50%"
                                top="50%"
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* 3a. Recycle notice: cancelled probes were shuffled back into the pile */}
          {state.reshuffled && (
            <span
              key={`reshuffle-${state.recycles}`}
              data-testid="hunch-reshuffled"
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-2 rounded-full border-[1.5px] px-3 py-1 text-[13px] font-bold tracking-wide"
              style={{
                color: 'var(--garden-ink-soft)',
                borderColor: 'var(--garden-ink-soft)',
                background: 'var(--garden-cream)',
                ...anim('hn-badge .9s ease-out both'),
              }}
            >
              ↻ Deck reshuffled
            </span>
          )}

          {/* 3. Verdict badge */}
          {lv && (
            <span
              key={verdictSeq}
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-2 z-[6] rounded-full border-[1.5px] px-3 py-1 text-[13px] font-bold tracking-wide"
              style={{
                color: lv.accepted ? 'var(--garden-leaf-text)' : 'var(--garden-coral-text)',
                borderColor: 'currentColor',
                background: 'var(--garden-cream)',
                boxShadow: '0 2px 0 color-mix(in srgb, var(--garden-ink-deep) 25%, transparent)',
                ...anim('hn-badge .9s ease-out both'),
              }}
            >
              {lv.accepted ? 'ACCEPTED' : 'REJECTED'}
              {lv.via === 'predict' && (lv.correct ? ' · ✓ Correct' : ' · ✗ Wrong')}
            </span>
          )}
          <p className="sr-only" aria-live="polite">
            {liveText}
          </p>

          {/* 카드 798 끝 장면: 줄 위에 규칙 이름 도장 — 깬 규칙(잎색) 또는 놓친 규칙(산호). 결과 창은 그 뒤.
              2차: 단계 클리어도 잠깐 찍혔다 흐려진다(brief). 도장이 닿는 순간 줄이 눌리고 꽃잎(깸)·먼지(놓침)가 터진다. */}
          {stamp && (
            <div className="pointer-events-none absolute inset-0 z-[7] flex items-center justify-center" aria-hidden="true">
              {!reduced && (
                <Bits
                  key={`crack-${feel?.seq ?? 0}`}
                  kind={stamp.tone === 'win' ? 'crack' : 'miss'}
                  bits={scatter(feel?.seq ?? 0, stamp.tone === 'win' ? 'crack' : 'miss')}
                  left="50%"
                  top="50%"
                  delay={FEEL_MS.thud}
                />
              )}
              <div
                data-testid="hunch-end-stamp"
                data-tone={stamp.tone}
                data-brief={stamp.brief ? '' : undefined}
                className="flex flex-col items-center rounded-xl border-[3px] px-4 py-2 text-center"
                style={{
                  color: stamp.tone === 'win' ? 'var(--garden-leaf-text)' : 'var(--garden-coral-text)',
                  borderColor: 'currentColor',
                  outline: '1.5px dashed currentColor',
                  outlineOffset: '-7px',
                  background: 'var(--garden-paper)',
                  boxShadow: '0 4px 0 color-mix(in srgb, var(--garden-ink-deep) 28%, transparent)',
                  rotate: '-4deg',
                  ...anim(
                    stamp.brief
                      ? `hn-stamp-brief ${FEEL_MS.brief / 1000}s cubic-bezier(.2,1.4,.4,1) both`
                      : 'hn-stamp .35s cubic-bezier(.2,1.4,.4,1) both',
                  ),
                }}
              >
                <span className="text-[13px] font-bold uppercase tracking-widest">{stamp.kicker}</span>
                <span className="text-xl font-extrabold text-fg">{stamp.name}</span>
              </div>
            </div>
          )}
        </div>

        {/* 4. Bottom zone — 카드 798: 시험·예측·끝·클리어 연출 대기 모두 같은 높이의 버튼 줄(h-14)이라 예측에 들어가도 판이 늘지 않는다(예전 +60px).
            좁고 낮은 화면(360×740 등)에서는 버튼 줄을 손패 위로 올려 Test card·Predict가 첫 화면 안에 든다. */}
        <div className="mt-4">
          {(state.phase === 'test' || state.phase === 'predict' || ended || (state.phase === 'stageClear' && !stageClearShown)) && (
            <div className="flex flex-col gap-4">
              <div className="relative">
                <div
                  className="grid grid-cols-4 justify-items-center gap-2 pt-2 sm:grid-cols-8"
                  inert={state.phase !== 'test'}
                  style={{ opacity: state.phase === 'test' ? 1 : 0.35 }}
                  aria-label="Your hand"
                >
                  {state.hand.map((slot: Slot, i) => {
                    const isSel = selected === i
                    return (
                      <button
                        key={slot.uid}
                        ref={(el) => {
                          cardRefs.current[i] = el
                        }}
                        type="button"
                        data-testid="hunch-card"
                        aria-label={`Test ${cardName(slot.id)}`}
                        aria-pressed={isSel}
                        tabIndex={i === focus ? 0 : -1}
                        disabled={!playable}
                        onFocus={() => setFocus(i)}
                        onClick={() => onCardClick(i)}
                        className={`hn-hand relative min-h-11 min-w-11 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
                          isSel ? 'hn-selected' : ''
                        } ${reduced ? '' : 'hn-hand-motion'}`}
                      >
                        <CardFace id={slot.id} />
                        <span
                          className="absolute -bottom-1.5 -right-1.5 rounded px-1 text-[13px] font-semibold leading-tight"
                          style={{
                            color: 'var(--garden-ink-soft)',
                            background: 'var(--garden-cream-2)',
                            border: '1px solid color-mix(in srgb, var(--garden-ink) 30%, transparent)',
                          }}
                        >
                          {i + 1}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {state.phase === 'predict' && state.probe && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-surface/70 py-2 backdrop-blur-[2px]">
                    <div style={{ transform: 'perspective(600px)' }}>
                      <div ref={probeElRef} key={state.probe.uid} data-testid="hunch-probe" style={anim('hn-flip .3s ease-out both')}>
                        <CardFace id={state.probe.id} scale={1.4} tone="probe" className="hn-probe" />
                      </div>
                    </div>
                    <span className="sr-only" aria-live="polite">
                      Probe card: {cardName(state.probe.id)}. Accept or reject?
                    </span>
                  </div>
                )}
              </div>

              <div
                data-testid="hunch-actions"
                className="flex h-14 items-center justify-center gap-2 max-sm:[@media(max-height:800px)]:order-first"
              >
                {state.phase === 'test' && (
                  <>
                    <GameButton
                      variant="ghost"
                      className="min-h-11"
                      disabled={selected === null || !playable}
                      onClick={() => selected !== null && playCard(selected)}
                    >
                      Test card
                    </GameButton>
                    <GameButton
                      className="min-h-11"
                      data-testid="hunch-predict"
                      disabled={!predictable}
                      onClick={() => dispatch({ type: 'predict' })}
                    >
                      Predict (P)
                    </GameButton>
                  </>
                )}
                {state.phase === 'predict' && state.probe && (
                  <>
                    {/* 카드 798 2차: 클로버 ✓ / 살구 ✗ 정원 단추 — 글자·기호·자리로도 갈린다 */}
                    <button
                      ref={acceptRef}
                      type="button"
                      data-testid="hunch-accept"
                      onClick={() => dispatch({ type: 'answer', accept: true })}
                      className="btn-press h-14 min-w-0 flex-1 rounded-xl border-2 text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:max-w-44"
                      style={{
                        color: 'var(--garden-ink)',
                        borderColor: 'var(--garden-ink)',
                        background: 'var(--garden-clover)',
                        boxShadow: 'var(--garden-shadow-button)',
                      }}
                    >
                      ✓ Accept<span className="max-[380px]:hidden"> (A)</span>
                    </button>
                    <button
                      type="button"
                      data-testid="hunch-reject"
                      onClick={() => dispatch({ type: 'answer', accept: false })}
                      className="btn-press h-14 min-w-0 flex-1 rounded-xl border-2 text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:max-w-44"
                      style={{
                        color: 'var(--garden-ink)',
                        borderColor: 'var(--garden-ink)',
                        background: 'var(--garden-apricot)',
                        boxShadow: 'var(--garden-shadow-button)',
                      }}
                    >
                      ✗ Reject<span className="max-[380px]:hidden"> (X)</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Back to testing (Esc)"
                      title="Back to testing (Esc)"
                      onClick={() => dispatch({ type: 'cancelPredict' })}
                      className="flex h-14 shrink-0 flex-col items-center justify-center rounded-xl px-2 text-sm leading-tight text-fg-muted underline-offset-4 hover:text-fg hover:underline"
                    >
                      <span aria-hidden="true" className="inline-flex items-center gap-1">
                        <BackArrow />
                        Back
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {state.phase === 'stageClear' && stageClearShown && (
            <div
              data-testid="hunch-stage-clear"
              className="flex flex-col items-center gap-2 rounded-xl border-2 p-4 text-center"
              style={{
                borderColor: 'var(--garden-leaf-text)',
                background: 'color-mix(in srgb, var(--garden-clover) 22%, var(--garden-cream))',
                boxShadow: '0 3px 0 color-mix(in srgb, var(--garden-ink-deep) 22%, transparent)',
                ...anim('hn-board-in .28s ease-out both'),
              }}
            >
              <p className="text-[13px] font-bold tracking-widest" style={{ color: 'var(--garden-leaf-text)' }}>
                STAGE {state.stageIndex + 1} CLEAR
              </p>
              <p className="text-lg font-bold">Rule cracked: {rule.name}</p>
              <p className="text-sm text-fg-muted">{rule.text}</p>
              <p className="text-sm">
                Tests used <span className="font-bold text-accent">{state.tests}</span>
                <span className="mx-2 text-fg-muted">·</span>
                <span className="font-bold" style={{ color: 'var(--garden-leaf-text)' }}>
                  +{stageBonusEarned}
                </span>
              </p>
              <button
                ref={nextRef}
                type="button"
                onClick={() => dispatch({ type: 'nextStage' })}
                className="btn-press mt-1 min-h-11 rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                Next rule (Enter)
              </button>
            </div>
          )}
        </div>

        {/* 6. Overlays — 카드 798: 끝 장면(도장) 뒤에만 뜨고, 뜬 뒤 잠깐은 누름을 삼킨다. 상자는 판 안에 든다(compact).
            2차: 종이 판이라 정원 크림 상자(cozy) + 옅은 크림 덮개(peek) — 기본 상자의 밝은 --neon-* 글자는 크림 위에서 안 읽힌다. */}
        <div data-hunch-result="" {...armGuard(reveal.armed)}>
          <GameOverlay
            show={state.phase === 'won' && shown}
            variant="win"
            title={challengeTitle ?? 'Rules cracked!'}
            testId="you-win"
            compact
            tone="cozy"
            peek={peek}
          >
            <div className="flex flex-col items-center gap-0.5 text-sm tabular-nums">
              <p>
                Score <span className="font-bold text-accent">{state.score}</span> · Tests{' '}
                <span className="font-bold text-accent">{state.totalTests}</span> / Par{' '}
                <span className="font-bold text-accent">{PAR_TOTAL}</span>
              </p>
              <p>
                Lives left <span className="font-bold text-accent">{state.lives}</span>
                {mode === 'daily' && !challenge && (
                  <>
                    {' '}
                    · Streak <span className="font-bold text-accent">{streak}</span>
                  </>
                )}
              </p>
            </div>
            {challengeFooter}
            <div className="flex flex-wrap justify-center gap-2">
              {mode === 'daily' && !challenge && (
                <DailyShareButton
                  payload={() => {
                    const used = state.totalTests
                    const par = PAR_TOTAL
                    const grade = gradeFewer(used, par)
                    const glyph = barGlyph(used, par, `${used} TESTS · PAR ${par}`)
                    return {
                      gameName: 'Hunch',
                      dateISO: dailyDate ?? todayUTC(),
                      accent: '#a855f7',
                      lines: [],
                      streak,
                      url: `${window.location.origin}/${slug}`,
                      isDaily: true,
                      grade,
                      scoreLine: `${state.score} PTS`,
                      glyph,
                      textSnippet: resultSnippet(
                        'Hunch',
                        dailyDate ?? todayUTC(),
                        true,
                        grade,
                        glyph.cells,
                        par,
                        `cracked 3 rules in ${used} test cards`,
                      ),
                    }
                  }}
                />
              )}
              <GameButton className="min-h-11" onClick={onNewGame}>
                {challenge ? 'Rematch' : 'Play again'}
              </GameButton>
            </div>
          </GameOverlay>

          <GameOverlay
            show={state.phase === 'lost' && shown}
            variant={outcome?.kind === 'win' ? 'win' : 'lose'}
            title={challengeTitle ?? (exhausted ? 'Deck ran dry' : 'Out of lives')}
            testId="game-over"
            compact
            tone="cozy"
            peek={peek}
          >
            <div className="flex max-w-xs flex-col items-center gap-0.5 text-center text-sm">
              <p className="text-fg-muted">
                The rule was <span className="text-base font-bold text-garden-ink">{rule.name}</span>
              </p>
              <p className="text-fg-muted">{rule.text}</p>
              <p>
                Score <span className="font-bold text-accent">{state.score}</span>
              </p>
            </div>
            {challengeFooter}
            <GameButton className="min-h-11" onClick={onNewGame}>
              {challenge ? 'Rematch' : 'Play again'}
            </GameButton>
          </GameOverlay>
        </div>

        {/* 카드 798: 예측 맞힘 비행 카드 — 공책 줄 overflow에 잘리지 않게 판 레이어에서 제자리로 날아간다 */}
        {fly && fly.hasCoords && !reduced && (
          <div
            key={`fly-${fly.seq}`}
            aria-hidden="true"
            data-hn-fly-ghost="1"
            className="pointer-events-none absolute z-[8]"
            style={
              {
                left: fly.left,
                top: fly.top,
                '--fly-x': `${fly.delta.dx}px`,
                '--fly-y': `${fly.delta.dy}px`,
                '--fly-s': String(fly.delta.scale),
                animation: 'hn-fly-ghost .34s cubic-bezier(.2,.88,.25,1) forwards',
              } as CSSProperties
            }
          >
            <CardFace id={fly.cardId} scale={fly.accepted ? 1 : 0.75} tone={fly.accepted ? 'line' : 'reject'} />
          </div>
        )}

        <style>{HN_KEYFRAMES}</style>
      </div>
      {resultStrip}
    </GameShell>
  )
}
