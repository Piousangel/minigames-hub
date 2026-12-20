'use client'

import { PlayZone, inPlayZone } from '@/components/game-shell/PlayZone'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  PACKS,
  dailySeed,
  generateDaily,
  goalSatisfaction,
  isWon,
  keyOf,
  levelCount,
  loadLevel,
  makeRng,
  preview,
  previewAll,
  starsFor,
  step,
  type Cell,
  type Direction,
  type GameState,
  type MirrorMode,
} from '@/lib/games/duplex/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { todayUTC as localISODate } from '@/lib/dailyDate'
import { bumpStreak, currentStreak, loadStreak, saveStreak } from '@/lib/dailyStreak'
import { DailyShareButton } from '@/components/DailyShareButton'
import { gradeFewer, barGlyph, resultSnippet } from '@/lib/dailyShare'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import { ResultNudge, ResultStrip } from './ResultStrip'
import {
  BLOOM_AT_MS,
  BUMP_PITCH,
  BUMP_REACH,
  FEEL_MS,
  GLIDE_EASE,
  GLIDE_MS,
  HOME_MS,
  PETALS_AT_MS,
  RESULT_DELAY_MS,
  RIPPLE_GAP_MS,
  cellTransform,
  echoFacing,
  facingAfter,
  moveFeel,
  reflectCss,
  sproutCount,
  type MoveFeel,
  type TokenFeel,
} from './duplexFeel'
import {
  ArriveFx,
  BoardArt,
  Bloom,
  BumpMark,
  CellBox,
  DpadGlyph,
  HOG,
  Hedgehog,
  LAWN,
  LawnDecor,
  MirrorKey,
  POND_EDGE,
  POND_SOFT,
  NEON_ON_PAPER,
  PetalBurst,
  PotBack,
  PotFront,
  Seed,
  SeedBurst,
  TokenShadow,
  type Who,
} from './duplexArt'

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

// 카드 826 2차: 칩 글자 앞 기호(⇄ 등) 대신 연못 선 그림(MirrorKey)이 축과 비친 방향을 보인다
const MODE_NAME: Record<MirrorMode, string> = {
  horizontal: 'Horizontal',
  vertical: 'Vertical',
  point: 'Point',
  diagonal: 'Diagonal',
  antidiagonal: 'Anti-Diagonal',
}

type CellKind = 'wall' | 'floor' | 'ice' | 'arrow' | 'you-goal' | 'echo-goal'

/** 정원 종이 판 위 작은 버튼(칩·레벨 이동·Ghosts) — 크림 면·잉크 윤곽 */
const PAPER_BTN =
  'btn-press rounded-lg border-2 border-garden-ink/60 bg-garden-cream text-garden-ink hover:border-garden-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text'

interface Snapshot {
  you: Cell
  echo: Cell
  youPellets: string[]
  echoPellets: string[]
  moves: number
}

const bestKey = (storageKey: string, level: number) => `${storageKey}:lvl${level}:moves`
const solvedKey = (storageKey: string) => `${storageKey}:solved`
const dailyKey = (storageKey: string, date: string) => `${storageKey}:daily:${date}`

function readNumber(key: string): number | null {
  if (typeof window === 'undefined') return null
  const raw = localStorage.getItem(key)
  if (raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

function readSolved(storageKey: string): Set<number> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(solvedKey(storageKey))
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as unknown
    if (Array.isArray(arr)) return new Set(arr.filter((n): n is number => Number.isFinite(n)))
  } catch {
    /* ignore malformed */
  }
  return new Set()
}

function packOf(levelIndex: number) {
  return PACKS.find((p) => levelIndex >= p.start && levelIndex <= p.end) ?? PACKS[0]
}

/** A pack `k` is unlocked once the last level of pack `k-1` is solved. */
function isPackUnlocked(packIdx: number, solved: Set<number>): boolean {
  if (packIdx <= 0) return true
  return solved.has(PACKS[packIdx - 1].end)
}

export function GameDuplex({ storageKey }: { storageKey: string }) {
  const [state, setState] = useState<GameState | null>(null)
  const [isDaily, setIsDaily] = useState(false)
  const [streak, setStreak] = useState(0)
  const [dailyDate, setDailyDate] = useState('')
  const [best, setBest] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [solved, setSolved] = useState(false)
  const [solvedSeen, setSolvedSeen] = useState(false)
  const [showGhosts, setShowGhosts] = useState(true)
  const [hoverDir, setHoverDir] = useState<Direction | null>(null)
  // 카드 826 2차: 마지막 수의 연출 재료(미끄러짐·막힘·꽃씨·화분 도착) — 엔진 상태는 이미 commit됐고 이건 그림만 고른다
  const [fx, setFx] = useState<MoveFeel | null>(null)
  // 고슴도치가 보는 쪽(1 오른쪽, -1 왼쪽) — Echo는 이 그림을 거울 행렬로 비춘다
  const [facing, setFacing] = useState<1 | -1>(1)
  // 풀이 누름의 수 번호 — 꽃·꽃잎·물결·깡충은 그 누름이 그려진 다음 프레임에 붙인다(누름 → 첫 프레임을 가볍게, 애니메이션 지연이 있어 눈에는 같다)
  const [lateSeq, setLateSeq] = useState(-1)
  const [flipKey, setFlipKey] = useState(0)
  const [solvedSet, setSolvedSet] = useState<Set<number>>(() => new Set())
  const [, forceHistory] = useState(0)
  // 판 번호 — 같은 레벨을 다시 해도 결과 창 예약 키가 판마다 다르게(Replay·레벨 이동·Daily면 예약을 버린다)
  const [run, setRun] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  // 카드 826: 첫 입력 프레임이 AudioContext 생성으로 83~100ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  // Ambient echo-ghosts (touch): where Echo would land for each direction.
  const echoGhosts = useMemo(() => {
    const set = new Set<string>()
    if (!state || !showGhosts || hoverDir) return set
    const all = previewAll(state)
    for (const d of ['up', 'down', 'left', 'right'] as Direction[]) {
      const cell = all[d].echo
      if (cell.row === state.echo.row && cell.col === state.echo.col) continue
      set.add(keyOf(cell.row, cell.col))
    }
    return set
  }, [state, showGhosts, hoverDir])

  useEffect(() => {
    if (!fx?.won) return
    const seq = fx.seq
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setLateSeq(seq))
    })
    return () => cancelAnimationFrame(id)
  }, [fx])

  const stateRef = useRef<GameState | null>(null)
  const solvedRef = useRef(false)
  const historyRef = useRef<Snapshot[]>([])
  const feelSeq = useRef(0)
  // 판 시작 때 꽃씨 수(주인별) — 화분 새싹 = 주운 수
  const startPellets = useRef({ you: 0, echo: 0 })
  const isDailyRef = useRef(false)
  const dailyDateRef = useRef('')
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const refreshBest = useCallback(
    (s: GameState, daily: boolean, date: string) => {
      setBest(daily ? readNumber(dailyKey(storageKey, date)) : readNumber(bestKey(storageKey, s.levelIndex)))
    },
    [storageKey],
  )

  const startLevel = useCallback(
    (index: number) => {
      const s = loadLevel(index)
      startPellets.current = { you: s.youPellets.size, echo: s.echoPellets.size }
      historyRef.current = []
      solvedRef.current = false
      isDailyRef.current = false
      setIsDaily(false)
      setSolved(false)
      setSolvedSeen(false)
      setNewBest(false)
      setFx(null)
      setFacing(1)
      setHoverDir(null)
      setRun((r) => r + 1)
      if (LEVEL_INTRO(s.levelIndex)) setFlipKey((k) => k + 1)
      commit(s)
      refreshBest(s, false, '')
      forceHistory((n) => n + 1)
    },
    [commit, refreshBest],
  )

  const startDaily = useCallback(() => {
    const date = localISODate()
    const s = generateDaily(makeRng(dailySeed(date)))
    startPellets.current = { you: s.youPellets.size, echo: s.echoPellets.size }
    historyRef.current = []
    solvedRef.current = false
    isDailyRef.current = true
    dailyDateRef.current = date
    setIsDaily(true)
    setDailyDate(date)
    setStreak(currentStreak(loadStreak(`${storageKey}:streak`)))
    setSolved(false)
    setSolvedSeen(false)
    setNewBest(false)
    setFx(null)
    setFacing(1)
    setHoverDir(null)
    setRun((r) => r + 1)
    setFlipKey((k) => k + 1)
    commit(s)
    refreshBest(s, true, date)
    forceHistory((n) => n + 1)
  }, [commit, refreshBest, storageKey])

  // Initial mount (client only) — level 0.
  useEffect(() => {
    setSolvedSet(readSolved(storageKey))
    startLevel(0)
  }, [startLevel, storageKey])

  const persistSolved = useCallback(
    (levelIndex: number) => {
      const set = readSolved(storageKey)
      set.add(levelIndex)
      if (typeof window !== 'undefined') {
        localStorage.setItem(solvedKey(storageKey), JSON.stringify([...set].sort((a, b) => a - b)))
      }
      setSolvedSet(set)
    },
    [storageKey],
  )

  const doMove = useCallback(
    (dir: Direction) => {
      const s = stateRef.current
      if (!s || solvedRef.current) return
      const next = step(s, dir)
      // 카드 826 2차: 엔진 결과를 읽기만 해서 이번 수의 그림(미끄러짐·막힘·꽃씨·화분)을 고른다. 움직임 줄이기면 연출 없음.
      // 상태는 아래에서 바로 commit — 연타는 밀리지 않고 매번 반영되고, 그림만 지금 자리에서 새 칸으로 다시 미끄러진다.
      feelSeq.current += 1
      const feel = moveFeel(s, next, dir, feelSeq.current)
      setFx(reducedRef.current ? null : feel)
      setFacing((f) => facingAfter(f, dir))
      if (next === s) {
        // 둘 다 막힘: 두 고슴도치가 벽에 코를 박고 낮은 '쿵'(수는 그대로 — 판 전체 흔들림 대신)
        play('bump')
        return
      }
      historyRef.current.push({
        you: s.you,
        echo: s.echo,
        youPellets: [...s.youPellets],
        echoPellets: [...s.echoPellets],
        moves: s.moves,
      })
      commit(next)
      forceHistory((n) => n + 1)

      // 한쪽만 막혔으면 막힌 쪽 '톡'(움직인 쪽 소리와 함께)
      if (feel.you.kind === 'bump' || feel.echo.kind === 'bump') play('tick', { pitch: BUMP_PITCH })

      const before = goalSatisfaction(s)
      const after = goalSatisfaction(next)
      if (isWon(next)) {
        solvedRef.current = true
        setSolved(true)
        play('win')
        const daily = isDailyRef.current
        const prev = daily
          ? readNumber(dailyKey(storageKey, dailyDateRef.current))
          : readNumber(bestKey(storageKey, next.levelIndex))
        const improved = prev === null || next.moves < prev
        if (improved && typeof window !== 'undefined') {
          const key = daily ? dailyKey(storageKey, dailyDateRef.current) : bestKey(storageKey, next.levelIndex)
          localStorage.setItem(key, String(next.moves))
          setBest(next.moves)
        } else {
          setBest(prev)
        }
        setNewBest(improved)
        if (daily) {
          // 오늘의 데일리를 풀면 day-streak을 올린다(멱등 — 같은 날 재풀이는 안 셈).
          const streakKey = `${storageKey}:streak`
          const bumped = bumpStreak(loadStreak(streakKey))
          saveStreak(streakKey, bumped)
          setStreak(bumped.streak)
        } else {
          persistSolved(next.levelIndex)
        }
        recordResult(storageKey.replace(/^best:/, ''), { won: true })
      } else if (next.youPellets.size < s.youPellets.size || next.echoPellets.size < s.echoPellets.size) {
        play('eat')
      } else if ((after.you && !before.you) || (after.echo && !before.echo)) {
        play('match')
      } else if ((!after.you && before.you) || (!after.echo && before.echo)) {
        play('mismatch')
      } else {
        play('move')
      }
    },
    [commit, persistSolved, play, reducedRef, storageKey],
  )

  const undo = useCallback(() => {
    const s = stateRef.current
    const snap = historyRef.current.pop()
    if (!s || !snap) return
    solvedRef.current = false
    setSolved(false)
    setSolvedSeen(false)
    setFx(null)
    commit({
      ...s,
      you: snap.you,
      echo: snap.echo,
      youPellets: new Set(snap.youPellets),
      echoPellets: new Set(snap.echoPellets),
      moves: snap.moves,
    })
    forceHistory((n) => n + 1)
    play('flip')
  }, [commit, play])

  const restart = useCallback(() => {
    if (isDailyRef.current) startDaily()
    else {
      const s = stateRef.current
      if (s) startLevel(s.levelIndex)
    }
  }, [startDaily, startLevel])

  // No wrap-around, and no entering a pack that is still locked (◀ on Level 1
  // used to jump straight into the locked final pack).
  const canGoTo = useCallback(
    (index: number) =>
      index >= 0 && index < levelCount && isPackUnlocked(PACKS.indexOf(packOf(index)), solvedSet),
    [solvedSet],
  )

  const gotoLevel = useCallback(
    (index: number) => {
      if (!canGoTo(index)) return
      startLevel(index)
    },
    [canGoTo, startLevel],
  )

  const nextLevel = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    gotoLevel(s.levelIndex + 1)
  }, [gotoLevel])

  // Keyboard controls.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault()
        undo()
        return
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        restart()
        return
      }
      const dir = KEY_DIRS[e.key]
      if (dir) {
        e.preventDefault()
        warm()
        doMove(dir)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doMove, undo, restart, warm])

  // 카드 826: 두 토큰이 목표에 함께 앉은 판을 먼저 보이고 결과 창은 그 뒤(움직임 줄이기면 짧게). 다시 하기·레벨 이동이면 예약을 버린다.
  const reveal = useEndReveal(solved ? `solved:${run}` : null, resultDelay(RESULT_DELAY_MS, reduced))

  const onTouchStart = (e: React.TouchEvent) => {
    if (!inPlayZone(e)) {
      touchStart.current = null // 가장자리 스크롤 띠에서 시작한 터치는 게임 입력이 아니다
      return
    }
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current) return
    const dx = e.changedTouches[0].clientX - touchStart.current.x
    const dy = e.changedTouches[0].clientY - touchStart.current.y
    touchStart.current = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
  }

  // 목표를 먼저 말한다. 자체 창작 게임이라 방문자의 사전 지식이 0이고,
  // registry의 howToPlay는 첫 화면 밖(보드 아래 mt-12 섹션)에 있어 안 읽힌다.
  // 카드 826 2차: You = 갈색 고슴도치, Echo = 연못에 비친 물빛 고슴도치, 목표 = 같은 색 화분
  const hint =
    'Land both hedgehogs in their matching pots to clear the level. Arrows / WASD / swipe move BOTH at once — blue Echo mirrors you across the pond line. Use hedges to split them. ↩ Undo · R restart.'

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-100 select-none">
        <div className="aspect-square w-full rounded-xl bg-surface p-2" data-testid="duplex-board" />
        <PlayZone />
        <p className="mt-3 text-center text-sm text-fg-muted">{hint}</p>
      </div>
    )
  }

  const s = state
  const winOverlayVisible = solved && !solvedSeen && reveal.shown
  const isLastLevel = !isDaily && s.levelIndex === levelCount - 1
  const canUndo = historyRef.current.length > 0 && !solved
  const packIdx = PACKS.indexOf(packOf(s.levelIndex))
  const stars = starsFor(s.moves, s.par)

  // Ghost preview targets (hover/focus on a dpad direction).
  const hoverPreview = showGhosts && hoverDir ? preview(s, hoverDir) : null
  const sat = goalSatisfaction(s)
  // 끝 장면 꽃(풀이 누름이면 다음 프레임부터, 움직임 줄이기·연출 없는 풀림이면 바로)
  const bloomNow = solved && (reduced || !fx?.won || lateSeq === fx.seq)

  const levelStat = isDaily
    ? { label: 'Daily', value: Number(dailyDate.slice(-2)) }
    : { label: 'Level', value: s.levelIndex + 1 }

  return (
    // 카드 826 2차: 종이 판 위 공용 글자(결과 줄 넛지)의 네온 색을 크림에서 읽히는 정원 색으로(이 게임만)
    <div style={NEON_ON_PAPER as CSSProperties}>
    <GameShell
      stats={[
        levelStat,
        { label: 'Moves', value: s.moves, testId: 'moves' },
        { label: 'Par', value: s.par },
        { label: 'Best', value: best ?? 0 },
        // day-streak은 데일리 모드에서만.
        ...(isDaily ? [{ label: 'Streak', value: streak, testId: 'streak' }] : []),
      ]}
      headerExtra={
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-testid="duplex-mirror"
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-garden-ink px-2 py-1 text-sm font-semibold text-garden-ink"
            style={{ background: POND_SOFT }}
          >
            <MirrorKey mode={s.mode} />
            {MODE_NAME[s.mode]}
          </span>
          {!isDaily && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous level"
                onClick={() => gotoLevel(s.levelIndex - 1)}
                disabled={!canGoTo(s.levelIndex - 1)}
                className={`${PAPER_BTN} disabled:cursor-not-allowed disabled:opacity-40 px-2 py-1 text-sm`}
              >
                <span aria-hidden="true">◀</span>
              </button>
              <button
                type="button"
                aria-label="Next level"
                onClick={() => gotoLevel(s.levelIndex + 1)}
                disabled={!canGoTo(s.levelIndex + 1)}
                className={`${PAPER_BTN} disabled:cursor-not-allowed disabled:opacity-40 px-2 py-1 text-sm`}
              >
                <span aria-hidden="true">▶</span>
              </button>
            </div>
          )}
          <button
            type="button"
            aria-pressed={isDaily}
            onClick={startDaily}
            className={`${PAPER_BTN} px-2 py-1 text-sm font-semibold ${isDaily ? 'border-garden-ink bg-garden-sunflower' : ''}`}
          >
            Daily
          </button>
        </div>
      }
      onNewGame={restart}
      newGameLabel="Restart"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
    >
      <style>{keyframes}</style>
      {/* 3D 뒤집기 등장(dux-flip)이 원근 때문에 판보다 넓어져 390에서 잠깐 가로 스크롤이 생긴다(R7c 게이트) — 가로만 자른다 */}
      <div className="w-full overflow-x-clip">
      {/* 카드 826: 판 자리 최소 높이 = 결과 상자 + 여백. 결과 창이 떠도 판이 늘지 않고(예전 390 +100~+231px), 레벨마다 달랐던
          판 자리(129~358px)도 짧은 판끼리는 같은 높이라 방향 패드가 오르내리지 않는다. 판은 자리 가운데. */}
      <div
        key={flipKey}
        className={`anim-board-in relative flex min-h-[var(--dux-seat)] w-full flex-col justify-center rounded-xl p-2 shadow-[inset_0_0_0_2px_rgb(91_58_30/0.45)] [--dux-seat:17.5rem] ${
          !reduced ? 'dux-flip' : ''
        }`}
        style={{ background: `radial-gradient(circle at 20% 15%, rgb(255 255 255 / 0.35), transparent 40%), ${LAWN}` }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onPointerDownCapture={() => warm()}
        data-testid="duplex-board"
        data-end={solved ? '' : undefined}
      >
        {/* 카드 826 끝 장면: 판 테두리 빛남은 따로 얹은 띠에 건다 — 판 요소의 animation(dux-flip)을 바꾸면 빛남이 빠질 때
            (Replay·Undo) 같은 판이 처음부터 다시 뒤집힌다 */}
        {solved && !reduced && (
          <span aria-hidden="true" className="dux-solved pointer-events-none absolute inset-0 rounded-xl" />
        )}
        <LawnDecor />
        {/* 카드 826 2차: 거울 연못 정원 — 판 그림(흙길·생울타리·연못 선) 위에 칸 층(화분 뒤·꽃씨·미리보기), 고슴도치 층, 앞 층(화분 앞·꽃·연출) */}
        <div
          className="relative w-full"
          style={{ aspectRatio: `${s.width} / ${s.height}` }}
          data-testid="duplex-grid"
          data-mode={s.mode}
        >
          <BoardArt width={s.width} height={s.height} walls={s.walls} ice={s.ice} arrows={s.arrows} mode={s.mode} />
          <CellLayer s={s} hoverPreview={hoverPreview} echoGhosts={echoGhosts} solved={solved} />
          {/* 고슴도치 층: 칸 사이를 미끄러진다(순간이동 없음). 판마다 새로 그려 레벨 이동·다시 하기는 제자리에서 시작한다 */}
          <div key={run} className="pointer-events-none absolute inset-0 z-[2]">
            {(['you', 'echo'] as const).map((who) => {
              const at = who === 'you' ? s.you : s.echo
              const other = who === 'you' ? s.echo : s.you
              const kind = cellKind(s, at.row, at.col)
              return (
                <Token
                  key={who}
                  who={who}
                  at={at}
                  w={s.width}
                  h={s.height}
                  feel={fx ? fx[who] : null}
                  seq={fx?.seq ?? 0}
                  facing={facing}
                  mirror={reflectCss(s.mode)}
                  potFacing={echoFacing(s.mode, facing)}
                  inPot={kind === 'you-goal' || kind === 'echo-goal'}
                  shared={at.row === other.row && at.col === other.col}
                  home={bloomNow && !reduced}
                  reduced={reduced}
                />
              )
            })}
          </div>
          {/* 앞 층: 화분 앞(앉으면 아랫몸이 숨는다)·새싹·꽃·막힘·꽃씨·도착 연출 */}
          <div className="pointer-events-none absolute inset-0 z-[3]">
            {(['you', 'echo'] as const).map((who) => {
              const goal = who === 'you' ? s.youGoal : s.echoGoal
              if (!goal) return null
              const left = who === 'you' ? s.youPellets.size : s.echoPellets.size
              return (
                <CellBox
                  key={who}
                  row={goal.row}
                  col={goal.col}
                  w={s.width}
                  h={s.height}
                  data-testid={`duplex-pot-${who}`}
                  data-home={solved ? '' : undefined}
                >
                  <PotFront
                    who={who}
                    lit={sat[who]}
                    sprouts={sproutCount(startPellets.current[who], left)}
                    freshSprout={!!fx && fx.seeds[who].length > 0}
                  />
                  {bloomNow && <Bloom who={who} delayMs={BLOOM_AT_MS} animate={!reduced} />}
                  {bloomNow && !reduced && <PetalBurst who={who} delayMs={PETALS_AT_MS} />}
                  {fx && fx.arrived[who] && !fx.won && <ArriveFx key={fx.seq} />}
                </CellBox>
              )
            })}
            {fx &&
              (['you', 'echo'] as const).flatMap((who) => {
                const t = fx[who]
                const out = fx.seeds[who].map((c) => (
                  <CellBox key={`s${who}${fx.seq}-${c.row}-${c.col}`} row={c.row} col={c.col} w={s.width} h={s.height} data-fx="seed">
                    <SeedBurst who={who} />
                  </CellBox>
                ))
                if (t.kind !== 'bump') return out
                out.push(
                  <CellBox key={`b${who}${fx.seq}`} row={t.at.row} col={t.at.col} w={s.width} h={s.height} data-fx="bump" data-who={who}>
                    <BumpMark dir={t.dir} />
                  </CellBox>,
                )
                if (t.blocker !== 'edge')
                  out.push(
                    <CellBox key={`w${who}${fx.seq}`} row={t.into.row} col={t.into.col} w={s.width} h={s.height} data-fx="wall">
                      <span className="dux-rustle absolute inset-[4%] rounded-[22%]" />
                    </CellBox>,
                  )
                return out
              })}
            {bloomNow && !reduced && (
              <svg
                viewBox={`0 0 ${s.width} ${s.height}`}
                className="absolute inset-0 h-full w-full overflow-visible"
                aria-hidden="true"
                data-fx="ripple"
              >
                {[0, 1].map((k) => (
                  <circle
                    key={k}
                    cx={s.width / 2}
                    cy={s.height / 2}
                    r="0.55"
                    fill="none"
                    stroke={POND_EDGE}
                    strokeWidth="0.05"
                    style={{
                      transformBox: 'fill-box',
                      transformOrigin: 'center',
                      opacity: 0,
                      animation: `dux-ripple ${FEEL_MS.ripple}ms ease-out ${PETALS_AT_MS + k * RIPPLE_GAP_MS}ms both`,
                    }}
                  />
                ))}
              </svg>
            )}
          </div>
        </div>

        {/* 카드 826: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. 상자는 판 자리(--dux-seat) 안에 든다 —
            넛지는 판 아래 줄로(minimal). */}
        <div {...armGuard(reveal.armed)}>
        <GameOverlay
          show={winOverlayVisible}
          variant="win"
          title={isLastLevel ? 'Final level cleared!' : 'Solved!'}
          testId="duplex-win"
          tone="cozy"
          peek="8px"
          compact
          minimal
        >
          <p className="text-sm text-fg-muted">
            Solved in <span className="font-bold text-accent">{s.moves}</span> moves (par {s.par})
            {newBest ? ' — new best!' : ''}
          </p>
          <p className="text-2xl tracking-widest" aria-label={`${stars} of 3 stars`}>
            {'★★★'.slice(0, stars)}
            <span className="text-fg-muted/40">{'★★★'.slice(stars)}</span>
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {!isLastLevel && !isDaily && (
              <GameButton onClick={nextLevel} className="px-4 py-2">
                Next Level
              </GameButton>
            )}
            {isDaily && (
              <DailyShareButton
                payload={() => {
                  const used = s.moves
                  const par = s.par
                  const grade = gradeFewer(used, par)
                  const glyph = barGlyph(used, par, `${used} MOVES · PAR ${par}`)
                  return {
                    gameName: 'Duplex',
                    dateISO: localISODate(),
                    accent: '#4d7cff',
                    lines: [],
                    streak,
                    url: `${window.location.origin}/duplex`,
                    isDaily: true,
                    grade,
                    scoreLine: `${used} / ${par} MOVES`,
                    glyph,
                    textSnippet: resultSnippet('Duplex', localISODate(), true, grade, glyph.cells, par, `solved in ${used} moves (par ${par})`),
                  }
                }}
              />
            )}
            <GameButton variant="ghost" onClick={restart} className="px-4 py-2">
              Replay
            </GameButton>
          </div>
        </GameOverlay>
        </div>
      </div>
      </div>

      {/* 카드 826: 결과 창이 뜨면(푼 판이라 이동·되돌리기는 어차피 막힘) 조작 줄 자리에 넛지 줄 */}
      {winOverlayVisible ? (
        <ResultStrip armed={reveal.armed}>
          <ResultNudge show={winOverlayVisible} />
        </ResultStrip>
      ) : (
      <div className="mt-3 flex items-center justify-between gap-3" onPointerDownCapture={() => warm()}>
        <div className="flex items-center gap-2">
          <GameButton
            variant="ghost"
            onClick={undo}
            disabled={!canUndo}
            className="px-3 py-2"
            aria-label="Undo last move"
          >
            ↩ Undo
          </GameButton>
          <button
            type="button"
            aria-pressed={showGhosts}
            onClick={() => setShowGhosts((v) => !v)}
            className={`${PAPER_BTN} hit-44 px-3 py-2 text-sm font-semibold`}
            style={showGhosts ? { borderColor: HOG.echo.edge, background: HOG.echo.face, color: HOG.echo.edge } : undefined}
          >
            Ghosts {showGhosts ? 'on' : 'off'}
          </button>
        </div>

        <div
          className="grid grid-cols-3 grid-rows-2 gap-1.5"
          role="group"
          aria-label="Direction pad"
          data-testid="duplex-dpad"
        >
          <DpadButton dir="up" mode={s.mode} label="Move up" onPress={doMove} onHover={setHoverDir} className="col-start-2 row-start-1" />
          <DpadButton dir="left" mode={s.mode} label="Move left" onPress={doMove} onHover={setHoverDir} className="col-start-1 row-start-2" />
          <DpadButton dir="down" mode={s.mode} label="Move down" onPress={doMove} onHover={setHoverDir} className="col-start-2 row-start-2" />
          <DpadButton dir="right" mode={s.mode} label="Move right" onPress={doMove} onHover={setHoverDir} className="col-start-3 row-start-2" />
        </div>
      </div>
      )}

      {/* Pack progress strip */}
      {/* 카드 826 2차: 판 안 13px 미만 글자 0 — 팩 칩 12px → 13px, 정원 종이 색 */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[13px]">
        {PACKS.map((p, i) => {
          const unlocked = isPackUnlocked(i, solvedSet)
          const current = i === packIdx && !isDaily
          return (
            <span
              key={p.name}
              className={`rounded-md border px-2 py-1 ${
                current
                  ? 'border-2 border-garden-ink bg-garden-clover font-semibold text-garden-ink'
                  : unlocked
                    ? 'border-garden-ink/40 bg-garden-cream text-garden-ink'
                    : 'border-garden-ink/25 bg-garden-cream text-garden-ink-soft'
              }`}
              title={unlocked ? p.name : `Clear the last ${PACKS[i - 1]?.name} level to unlock`}
            >
              {unlocked ? '' : '🔒 '}
              {p.name}
            </span>
          )
        })}
      </div>
    </GameShell>
    </div>
  )
}

/** Whether a level index is the first of its pack (plays the flip intro). */
function LEVEL_INTRO(levelIndex: number): boolean {
  return PACKS.some((p) => p.start === levelIndex)
}

/**
 * 고슴도치 하나(카드 826 2차). 바깥 상자 = 한 칸 크기, transform으로 칸에 놓이고 transition으로 미끄러진다
 * (연타: 상태는 이미 새 칸 — 그림이 지금 있는 자리에서 새 칸으로 다시 미끄러질 뿐, 입력이 밀리거나 쌓이지 않는다).
 * 안쪽 층: 화분에 앉으면 살짝 위·작게(seat) → 푼 판이면 깡충(happy) → 이번 수 동작(hop·slide·bump, 수마다 새로) → 그림.
 * Echo 그림은 You 그림(보는 쪽 포함)을 그 판의 거울 행렬로 비춘다.
 */
const Token = memo(function Token({
  who,
  at,
  w,
  h,
  feel,
  seq,
  facing,
  mirror,
  potFacing,
  inPot,
  shared,
  home,
  reduced,
}: {
  who: Who
  at: Cell
  w: number
  h: number
  feel: TokenFeel | null
  seq: number
  facing: 1 | -1
  mirror: string
  /** 화분에 앉은 Echo가 보는 쪽(바로 선 그림) */
  potFacing: 1 | -1
  inPot: boolean
  shared: boolean
  home: boolean
  reduced: boolean
}) {
  const glide = feel && feel.kind === 'move' ? feel.ms : GLIDE_MS
  const anim = reduced || !feel ? '' : feel.kind === 'move' ? (feel.cells > 1 ? 'dux-slide' : 'dux-hop') : `dux-bump-${feel.dir}`
  const animMs = feel && feel.kind === 'move' ? feel.ms : FEEL_MS.bump
  // 수마다 같은 동작을 처음부터: 층을 새로 만들지 않고(고슴도치 그림을 다시 그리지 않게) 같은 모양의 a·b 이름을 번갈아 건다
  const animName = anim ? `${anim}-${seq % 2 ? 'a' : 'b'}` : ''
  const animStyle: CSSProperties | undefined = animName
    ? {
        animationName: animName,
        animationDuration: `${animMs}ms`,
        animationTimingFunction: feel?.kind === 'bump' ? 'cubic-bezier(.3,.7,.4,1)' : 'ease-out',
        animationFillMode: 'both',
      }
    : undefined
  const seat = `${inPot ? 'translateY(-11%) scale(0.9)' : ''} ${shared ? `translateX(${who === 'you' ? -17 : 17}%) scale(0.78)` : ''}`.trim() || 'none'
  return (
    <div
      data-testid={who === 'you' ? 'duplex-you' : 'duplex-echo'}
      data-row={at.row}
      data-col={at.col}
      data-glide={reduced ? 0 : glide}
      className="absolute left-0 top-0"
      style={{
        width: `${100 / w}%`,
        height: `${100 / h}%`,
        transform: cellTransform(at),
        transition: reduced ? 'none' : `transform ${glide}ms ${GLIDE_EASE}`,
      }}
    >
      <div className="absolute inset-0" style={{ transform: seat, transition: reduced ? 'none' : 'transform 180ms ease-out' }}>
        <div className={`absolute inset-0 ${home ? 'dux-happy' : ''}`}>
          <div className={`absolute inset-0 ${anim}`} data-anim={animName || undefined} style={animStyle}>
            <TokenShadow who={who} />
            <div
              className="absolute inset-[5%]"
              style={{
                transform: who === 'you' ? `scaleX(${facing})` : inPot ? `scaleX(${potFacing})` : `${mirror} scaleX(${facing})`,
                transition: reduced ? 'none' : 'transform 200ms ease-out',
              }}
            >
              <Hedgehog who={who} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
})

/** 칸 층(화분 뒤·꽃씨·미리보기) — 막힌 누름(엔진 상태 그대로)에는 다시 그리지 않는다 */
const CellLayer = memo(function CellLayer({
  s,
  hoverPreview,
  echoGhosts,
  solved,
}: {
  s: GameState
  hoverPreview: { you: Cell; echo: Cell } | null
  echoGhosts: Set<string>
  solved: boolean
}) {
  return (
    <div
      className="absolute inset-0 grid"
      style={{
        gridTemplateColumns: `repeat(${s.width}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${s.height}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: s.height }, (_, r) =>
        Array.from({ length: s.width }, (_, c) => {
          const kind = cellKind(s, r, c)
          const arrow = s.arrows[r][c]
          const k = keyOf(r, c)
          const youHere = s.you.row === r && s.you.col === c
          const echoHere = s.echo.row === r && s.echo.col === c
          const youGhost =
            (hoverPreview && hoverPreview.you.row === r && hoverPreview.you.col === c) || false
          const echoGhost =
            (hoverPreview && hoverPreview.echo.row === r && hoverPreview.echo.col === c) ||
            echoGhosts.has(k)
          return (
            <div key={k} data-testid="duplex-cell" data-kind={kind} data-arrow={arrow ?? undefined} className="relative">
              {kind === 'you-goal' && <PotBack who="you" />}
              {kind === 'echo-goal' && <PotBack who="echo" />}
              {s.youPellets.has(k) && <Seed who="you" />}
              {s.echoPellets.has(k) && <Seed who="echo" />}
              {youGhost && !youHere && <GhostRing who="you" />}
              {echoGhost && !echoHere && !solved && <GhostRing who="echo" />}
            </div>
          )
        }),
      )}
    </div>
  )
})

/** 미리보기(Ghosts): 이 칸에 간다 — You 갈색·Echo 물빛 점선 고리 */
function GhostRing({ who }: { who: Who }) {
  return (
    <span
      aria-hidden="true"
      data-ghost={who}
      className="dux-ghost pointer-events-none absolute inset-[24%] rounded-full border-[2.5px] border-dashed"
      style={{ borderColor: HOG[who].spine }}
    />
  )
}

function DpadButton({
  dir,
  mode,
  label,
  onPress,
  onHover,
  className,
}: {
  dir: Direction
  mode: MirrorMode
  label: string
  onPress: (d: Direction) => void
  onHover: (d: Direction | null) => void
  className: string
}) {
  // 카드 826: 40px → 44px. 그림 = 큰 갈색 화살표(You) + 작은 물빛 화살표(같은 누름에 Echo가 가는 쪽)
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => onPress(dir)}
      onMouseEnter={() => onHover(dir)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(dir)}
      onBlur={() => onHover(null)}
      className={`${PAPER_BTN} flex h-11 w-11 items-center justify-center ${className}`}
    >
      <DpadGlyph dir={dir} mode={mode} />
    </button>
  )
}

function cellKind(s: GameState, r: number, c: number): CellKind {
  if (s.walls[r][c]) return 'wall'
  if (s.youGoal && s.youGoal.row === r && s.youGoal.col === c) return 'you-goal'
  if (s.echoGoal && s.echoGoal.row === r && s.echoGoal.col === c) return 'echo-goal'
  if (s.ice[r][c]) return 'ice'
  if (s.arrows[r][c]) return 'arrow'
  return 'floor'
}

/** 고슴도치 이번 수 동작(hop·slide·bump) — 같은 모양을 -a·-b 두 이름으로(번갈아 걸어 처음부터 다시) */
const TOKEN_MOTION: Record<string, string> = {
  'dux-hop': '0% { transform: none; } 40% { transform: translateY(-13%) scale(1.03, 0.97); } 78% { transform: translateY(0) scale(1.08, 0.9); } 100% { transform: none; }',
  'dux-slide': '0% { transform: scale(1.1, 0.9); } 85% { transform: scale(1.1, 0.9); } 100% { transform: none; }',
  'dux-bump-up': `0% { transform: none; } 40% { transform: translateY(-${BUMP_REACH * 100}%) scale(1.08, 0.88); } 72% { transform: translateY(3%); } 100% { transform: none; }`,
  'dux-bump-down': `0% { transform: none; } 40% { transform: translateY(${BUMP_REACH * 100}%) scale(1.08, 0.88); } 72% { transform: translateY(-3%); } 100% { transform: none; }`,
  'dux-bump-left': `0% { transform: none; } 40% { transform: translateX(-${BUMP_REACH * 100}%) scale(0.88, 1.08); } 72% { transform: translateX(3%); } 100% { transform: none; }`,
  'dux-bump-right': `0% { transform: none; } 40% { transform: translateX(${BUMP_REACH * 100}%) scale(0.88, 1.08); } 72% { transform: translateX(-3%); } 100% { transform: none; }`,
}
const TOKEN_KEYFRAMES = Object.entries(TOKEN_MOTION)
  .flatMap(([name, body]) => [`@keyframes ${name}-a { ${body} }`, `@keyframes ${name}-b { ${body} }`])
  .join('\n')

// Component-scoped keyframes — no shared globals touched. 길이는 duplexFeel(FEEL_MS·GLIDE) 값과 같다.
const keyframes = `
.dux-happy { animation: dux-happy 520ms ease-out ${BLOOM_AT_MS}ms both; }
.dux-flip { animation: dux-flip 480ms ease-out; }
.dux-ghost { animation: dux-ghost 1.6s ease-in-out infinite; }
.dux-solved { animation: dux-solved ${HOME_MS}ms ease-out both; }
.dux-poof { animation: dux-poof 300ms ease-out 70ms both; }
.dux-rustle { background: #c9ef9f; animation: dux-rustle ${FEEL_MS.wall}ms ease-out both; }
.dux-seed-ring { animation: dux-seed-ring ${FEEL_MS.seed}ms ease-out both; }
.dux-seed-leaf { animation: dux-seed-leaf ${FEEL_MS.seed}ms cubic-bezier(.2,.7,.3,1) both; }
.dux-arrive { animation: dux-arrive ${FEEL_MS.sprout}ms ease-out both; }
.dux-twinkle { animation: dux-twinkle ${FEEL_MS.sprout}ms ease-out both; }
${TOKEN_KEYFRAMES}
@keyframes dux-happy { 0%, 100% { transform: none; } 30% { transform: translateY(-16%); } 55% { transform: none; } 76% { transform: translateY(-7%); } }
@keyframes dux-flip { 0% { transform: perspective(600px) rotateX(88deg); opacity: 0.2; } 60% { transform: perspective(600px) rotateX(-8deg); opacity: 1; } 100% { transform: perspective(600px) rotateX(0deg); } }
@keyframes dux-ghost { 0%,100% { opacity: 0.45; transform: scale(0.88); } 50% { opacity: 0.95; transform: scale(1.04); } }
@keyframes dux-solved { 0% { box-shadow: 0 0 0 0 transparent; } 30% { box-shadow: 0 0 0 3px #ffc933, 0 0 22px #ffd966; } 100% { box-shadow: 0 0 0 2px rgb(255 201 51 / 0.6); } }
@keyframes dux-poof { 0% { opacity: 0; transform: scale(0.4); } 25% { opacity: 1; transform: scale(1.1); } 100% { opacity: 0; transform: scale(1.2); } }
@keyframes dux-rustle { 0% { opacity: 0; transform: none; } 30% { opacity: 0.6; transform: scale(1.05) rotate(-3deg); } 62% { opacity: 0.35; transform: rotate(3deg); } 100% { opacity: 0; transform: none; } }
@keyframes dux-seed-ring { 0% { opacity: 1; transform: scale(0.5); } 100% { opacity: 0; transform: scale(1.8); } }
@keyframes dux-seed-leaf { 0% { opacity: 0; transform: scale(0.3); } 25% { opacity: 1; } 100% { opacity: 0; transform: scale(1.5); } }
@keyframes dux-arrive { 0% { opacity: 1; transform: scale(0.55); } 100% { opacity: 0; transform: scale(1.35); } }
@keyframes dux-twinkle { 0% { opacity: 0; transform: scale(0.2) rotate(0deg); } 40% { opacity: 1; transform: scale(1.2) rotate(30deg); } 100% { opacity: 0; transform: scale(0.6) rotate(60deg); } }
@keyframes dux-sprout { 0% { transform: scale(0); } 100% { transform: scale(1); } }
@keyframes dux-bloom { 0% { opacity: 0; transform: scale(0) rotate(-14deg); } 55% { opacity: 1; } 100% { opacity: 1; transform: none; } }
@keyframes dux-petal { 0% { opacity: 0; transform: translate(0, 0) scale(0.4); } 20% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) rotate(160deg) scale(1); } }
@keyframes dux-ripple { 0% { opacity: 0.9; transform: scale(0.3); } 100% { opacity: 0; transform: scale(3.4); } }
@media (prefers-reduced-motion: reduce) {
  [data-anim] { animation: none !important; }
  .dux-happy, .dux-flip, .dux-ghost, .dux-solved, .dux-poof, .dux-rustle, .dux-seed-ring, .dux-seed-leaf, .dux-arrive, .dux-twinkle { animation: none; }
}
`
