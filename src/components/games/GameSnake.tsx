'use client'

import { PlayZone, inPlayZone } from '@/components/game-shell/PlayZone'
import { useCallback, useEffect, useRef, useState } from 'react'
import { changeDir, GRID, newSnakeGame, tick, type Dir, type SnakeState } from '@/lib/games/snake/engine'
import { eatPitch, growGarden, newGarden, type Garden } from '@/lib/games/snake/garden'
import { GardenMap, SnakeApple, SnakeBud } from './SnakeGardenArt'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import {
  applyDailyFood,
  bestOn,
  DAILY_FLOWERS,
  dailyNumber,
  dailyShareText,
  dailyStartGame,
  flowersFor,
  mergeDailyBest,
  parseDailyRecord,
  recordDailyStreak,
} from '@/lib/games/snake/daily'
import { todayUTC } from '@/lib/dailyDate'
import { currentStreak, formatCountdown, loadStreak, msUntilNextUTCDay, saveStreak } from '@/lib/dailyStreak'
import { sendHit } from '@/lib/hit'
import { siteConfig } from '@/lib/siteConfig'
import { tagShareUrl } from '@/lib/share'
import { FlowerIcon } from '@/components/site-chrome/GardenIcons'
import { GardenGlyph } from '@/components/icons/GardenGlyph'
import { wantsDailyFromUrl } from '@/lib/games/dailyFirst'

const KEY_DIRS: Record<string, Dir> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

const TICK_MS = 130
/** 죽은 칸을 보여 줄 시간 — 이 뒤에 결과 오버레이(reduced-motion이면 즉시). */
export const DEATH_REVEAL_MS = 600

/** 판 한 변: 가로폭(100%)과 남는 세로 높이 중 작은 쪽. 430px = 판 위(사이트 헤더·제목·GOAL·점수줄 ≈ 280) + 판 아래 D-pad 묶음(≈ 114)
 * + 여유(≈ 36, GOAL 문구가 폰트 차이로 한 줄 더 접혀도 D-pad가 첫 화면 안). 390×844·1440은 100%/400px가 더 작아 그대로,
 * 360×740만 328→310px로 줄어든다(CI 우분투 폰트에서 D-pad가 화면 밖으로 밀리던 #277 수정). 200px 바닥은 가로 모드 등 극단값 방지. */
// 판 크기는 globals.css `.snake-board`: 모바일(D-pad 있음)만 남는 세로 높이에 맞추고, sm 이상은 컨테이너 폭 그대로(리뷰 ② #277)

const STEP: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}
// 머리 눈 2점 — 진행 방향 쪽으로 쏠린다(칸 크기 대비 %).
const EYES: Record<Dir, { left: string; top: string }[]> = {
  right: [{ left: '56%', top: '16%' }, { left: '56%', top: '62%' }],
  left: [{ left: '22%', top: '16%' }, { left: '22%', top: '62%' }],
  up: [{ left: '16%', top: '22%' }, { left: '62%', top: '22%' }],
  down: [{ left: '16%', top: '56%' }, { left: '62%', top: '56%' }],
}

// #311 오늘의 사과: Classic(무작위 사과, best:snake)과 Daily(날짜로 정해진 사과 순서). Daily는 기존 best:snake를
// 읽지도 쓰지도 않고 새 키 두 개(<storageKey>:daily · <storageKey>:streak)만 쓴다.
type Mode = 'classic' | 'daily'

function readDailyBest(key: string, date: string): number | null {
  try {
    return bestOn(parseDailyRecord(localStorage.getItem(key)), date)
  } catch {
    return null
  }
}

/** '다음 사과까지 HH:MM:SS' — active일 때만 1초마다. */
function useCountdown(active: boolean): string {
  const [cd, setCd] = useState('')
  useEffect(() => {
    if (!active) return
    const t = () => setCd(formatCountdown(msUntilNextUTCDay(Date.now())))
    t()
    const id = window.setInterval(t, 1000)
    return () => window.clearInterval(id)
  }, [active])
  return cd
}

const smallBtn =
  'btn-press inline-flex h-11 items-center justify-center rounded-full border-[3px] border-garden-ink px-4 text-sm font-bold text-garden-ink shadow-garden-button focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text focus-visible:ring-offset-2'

export function GameSnake({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  // 게임 상태 + 이번 판 정원(먹은 자리·연속 먹기 음 단계)을 한 상태로 — 한 틱에 같이 진행한다(메모리만, 저장 0).
  const [run, setRun] = useState<{ game: SnakeState; garden: Garden } | null>(null)
  const state = run?.game ?? null
  const garden = run?.garden ?? null
  const [running, setRunning] = useState(false)
  const [best, setBest] = useState(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const { play, muted, toggleMuted } = useGameSound()
  const prevScore = useRef(0)
  const prevOver = useRef(false)
  // 죽는 순간에 score와 best를 비교하면 안 된다 — best는 그전에 이미 갱신돼 같아진다.
  // 경신이 실제로 일어나는 지점에서 플래그를 세운다(GameTowerStack과 같은 방식).
  const newBestRef = useRef(false)
  const [newBest, setNewBest] = useState(false)
  const { reduced, reducedRef } = useReducedMotion()
  // 죽는 순간 판을 바로 덮지 않는다: 충돌 칸이 깜빡이는 동안(DEATH_REVEAL_MS) 오버레이를 미룬다.
  const [overlayShown, setOverlayShown] = useState(false)
  const overlayTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // 먹은 직후 머리 칸 펄스 — 먹은 그 칸 좌표. 다음 틱에 머리가 옮겨 가면 자연히 꺼진다.
  const [gulpAt, setGulpAt] = useState<string | null>(null)

  // #311 오늘의 사과
  const dailyKey = `${storageKey}:daily`
  const streakKey = `${storageKey}:streak`
  const [mode, setMode] = useState<Mode>('classic')
  const modeRef = useRef<Mode>('classic')
  const dailyDateRef = useRef('') // 지금 판(Daily)의 UTC 날짜 — 자정을 넘겨도 판이 끝날 때까지 그 날짜
  const [dailyDate, setDailyDate] = useState('')
  const [dailyBest, setDailyBest] = useState<number | null>(null)
  const [streak, setStreak] = useState(0)
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (shareTimer.current) clearTimeout(shareTimer.current)
  }, [])

  const syncDaily = useCallback(
    (date: string) => {
      setDailyBest(readDailyBest(dailyKey, date))
      setStreak(currentStreak(loadStreak(streakKey), todayUTC()))
    },
    [dailyKey, streakKey],
  )

  const clearOverlayTimer = () => {
    if (overlayTimer.current) clearTimeout(overlayTimer.current)
    overlayTimer.current = null
  }
  useEffect(() => clearOverlayTimer, [])

  const restart = useCallback(() => {
    clearOverlayTimer()
    setOverlayShown(false)
    setGulpAt(null)
    setShareMsg(null)
    let game: SnakeState
    if (modeRef.current === 'daily') {
      const d = todayUTC()
      dailyDateRef.current = d
      setDailyDate(d)
      // #314 자정을 넘긴 뒤 Try again이면 머리 Today·연속이 전날 값으로 남지 않게 새 날짜로 다시 읽는다
      syncDaily(d)
      game = dailyStartGame(d)
    } else {
      game = newSnakeGame(Math.random)
    }
    setRun({ game, garden: newGarden() })
    setRunning(false)
    prevScore.current = 0
    prevOver.current = false
    newBestRef.current = false
    setNewBest(false)
  }, [syncDaily])

  const urlDailyRef = useRef(false)
  useEffect(() => {
    // #392 Play next '오늘 판' 링크(?daily=1)면 Daily(오늘의 사과)로 연다 — 첫 마운트만, 저장과 무관
    if (!urlDailyRef.current && wantsDailyFromUrl(window.location.search)) {
      urlDailyRef.current = true
      modeRef.current = 'daily'
      setMode('daily')
    }
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) ? stored : 0)
    const d = todayUTC()
    setDailyDate(d)
    syncDaily(d)
  }, [restart, storageKey, syncDaily])

  /** Classic ↔ Daily. 진행 중인 판은 버리고 새 판. */
  const switchMode = useCallback(() => {
    const next: Mode = modeRef.current === 'daily' ? 'classic' : 'daily'
    modeRef.current = next
    setMode(next)
    restart()
    syncDaily(todayUTC())
    if (next === 'daily') sendHit('snake', 'mode_daily')
  }, [restart, syncDaily])

  const over = state?.over ?? false

  useEffect(() => {
    if (!running || over) return
    const id = setInterval(
      () =>
        setRun((r) => {
          if (!r || r.game.over) return r
          const ticked = tick(r.game, Math.random)
          // Daily: 먹은 틱이면 엔진의 무작위 사과를 그날 다음 순번 사과로 바꿔 끼운다(엔진 불변)
          const game = modeRef.current === 'daily' ? applyDailyFood(r.game, ticked, dailyDateRef.current) : ticked
          return { game, garden: growGarden(r.garden, r.game, game) }
        }),
      TICK_MS,
    )
    return () => clearInterval(id)
  }, [running, over])

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setRunning(false)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    // Classic만 best:snake를 올린다 — Daily 점수는 오늘 기록(best:snake:daily)에만(점수 체계 불변)
    if (state && modeRef.current === 'classic' && state.score > best) {
      setBest(state.score)
      localStorage.setItem(storageKey, String(state.score))
      newBestRef.current = true
    }
  }, [state, best, storageKey])

  // Sound cues driven off state transitions.
  useEffect(() => {
    if (!state || !garden) return
    if (state.score > prevScore.current) {
      // 연달아 먹으면 한 음씩 오른다(끊기면 처음 음). 음소거면 play가 아무것도 안 낸다.
      play('eat', { pitch: eatPitch(garden.step) })
      setGulpAt(`${state.snake[0].x},${state.snake[0].y}`)
    } else {
      // 펄스는 먹은 그 틱에만. 남겨 두면 나중에 같은 칸을 지날 때 다시 재생된다.
      setGulpAt((g) => (g === null ? g : null))
    }
    prevScore.current = state.score
    if (state.over && !prevOver.current) {
      if (modeRef.current === 'daily') {
        // 오늘의 사과 한 판 끝 = 오늘 기록·연속 갱신. 날짜는 판을 받은 날짜, today는 지금 시계.
        const d = dailyDateRef.current
        const today = todayUTC()
        let prevBest: number | null = null
        try {
          const stored = parseDailyRecord(localStorage.getItem(dailyKey))
          prevBest = bestOn(stored, d)
          const rec = mergeDailyBest(stored, d, state.score, today)
          if (rec && rec !== stored) localStorage.setItem(dailyKey, JSON.stringify(rec))
          setDailyBest(bestOn(rec, d) ?? state.score)
        } catch {
          setDailyBest((b) => (b == null || state.score > b ? state.score : b))
        }
        const prevStreak = loadStreak(streakKey)
        const bumped = recordDailyStreak(prevStreak, d, today)
        if (bumped && bumped !== prevStreak) saveStreak(streakKey, bumped)
        setStreak(bumped && bumped !== prevStreak ? bumped.streak : currentStreak(prevStreak, today))
        newBestRef.current = state.score > 0 && (prevBest == null || state.score > prevBest)
        sendHit('snake', 'daily_done')
      }
      // 이 effect는 위의 best 갱신 effect보다 뒤에 선언돼 있어 플래그가 이미 서 있다.
      setNewBest(newBestRef.current)
      play(newBestRef.current ? 'win' : 'lose')
      recordFinish(storageKey.replace(/^best:/, ''))
      if (!muted) {
        try {
          navigator.vibrate?.(60)
        } catch {
          /* 진동 미지원·차단 — 무시 */
        }
      }
      clearOverlayTimer()
      if (reducedRef.current) setOverlayShown(true)
      else overlayTimer.current = setTimeout(() => setOverlayShown(true), DEATH_REVEAL_MS)
    }
    prevOver.current = state.over
  }, [state, garden, play, storageKey, muted, reducedRef, dailyKey, streakKey])

  const steer = useCallback((dir: Dir) => {
    setRunning(true)
    setRun((r) => (r && !r.game.over ? { ...r, game: changeDir(r.game, dir) } : r))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return // 리더보드 이름 입력 등
      if (e.key === 'Enter' || e.key === ' ') {
        // 게임오버 결과가 떠 있을 때만 재시작. 버튼·링크에 포커스가 있으면 그쪽 기본 동작
        // (Try again 클릭, Next 링크 이동)에 맡긴다 — 이중 재시작·링크 가로채기 방지.
        if (e.target instanceof Element && e.target.closest('button, a')) return
        // 플레이 중·죽음 연출 중 Space가 페이지를 스크롤하지 않게 막는다(판이 화면 밖으로 밀림).
        if (e.key === ' ' && (running || over)) e.preventDefault()
        if (!over || !overlayShown) return
        e.preventDefault()
        restart()
        return
      }
      const dir = KEY_DIRS[e.key]
      if (dir) {
        e.preventDefault()
        steer(dir)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [steer, restart, over, overlayShown, running])

  const onTouchStart = (e: React.TouchEvent) => {
    if (!inPlayZone(e)) {
      touchStart.current = null // 가장자리 스크롤 띠에서 시작한 터치는 게임 입력이 아니다
      return
    }
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  // touchmove로 손을 떼기 전에 반응한다(실시간 게임이라 지연이 치명적). null 리셋은
  // 반드시 임계 통과 분기 안에서 — 앞에 두면 임계 미달 첫 이벤트가 시작점을 지워
  // 이후 touchmove가 전부 죽는다(1스와이프=1턴은 이 리셋 위치로 보장).
  const onTouchMove = (e: React.TouchEvent) => {
    if (!touchStart.current) return
    const dx = e.touches[0].clientX - touchStart.current.x
    const dy = e.touches[0].clientY - touchStart.current.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    touchStart.current = null
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
  }

  /** 결과 공유: 번호·점수·꽃·연속 글만(사과 자리 없음). 주소는 기존 /snake 그대로 + 유입 태그 ?ref=share-<채널>(#344). */
  const shareDaily = useCallback(async () => {
    if (!state) return
    const text = dailyShareText(dailyDateRef.current, state.score, streak)
    const url = `${siteConfig.url}/snake`
    let msg = 'Copied!'
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text, url: tagShareUrl(url, 'native') })
        msg = 'Shared!'
      } else {
        await navigator.clipboard.writeText(`${text}\n${tagShareUrl(url, 'copy')}`)
      }
      sendHit('snake', 'share_copy')
    } catch {
      msg = 'Could not share'
    }
    setShareMsg(msg)
    if (shareTimer.current) clearTimeout(shareTimer.current)
    shareTimer.current = setTimeout(() => setShareMsg(null), 2000)
  }, [state, streak])

  const isDaily = mode === 'daily'
  const countdown = useCountdown(isDaily && over)

  const dailyToggle = (
    <button
      type="button"
      onClick={switchMode}
      aria-pressed={isDaily}
      aria-label={isDaily ? 'Daily mode on — tap for classic Snake' : 'Play today’s daily apples'}
      title={isDaily ? 'Back to classic' : 'Today’s apples'}
      data-testid="daily-toggle"
      className={`btn-press relative min-h-11 shrink-0 rounded-lg border-2 border-[#3a2410] px-2 py-1.5 text-sm font-semibold sm:px-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isDaily ? 'bg-[#f3d9aa] text-[#3a2410] shadow-[inset_0_2px_0_rgb(58_36_16/0.35)]' : 'bg-[#fff3dc] text-[#3a2410]'
      }`}
    >
      {isDaily ? 'Daily ✓' : 'Daily'}
      {!isDaily && dailyBest == null && (
        <span aria-hidden="true" data-testid="daily-dot" className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#3a2410] bg-[#e0533d]" />
      )}
    </button>
  )

  const dailyLine = (
    <span data-testid="snake-daily-line">
      <span className="font-semibold text-fg">Daily #{dailyNumber(dailyDate)}</span> · same apples for everyone · streak{' '}
      <span className="font-bold text-accent" data-testid="streak">
        {streak}
      </span>
    </span>
  )

  const hint = isDaily ? (
    dailyLine
  ) : running && !over ? (
      'Eat the food to grow — avoid the walls and your own tail.'
    ) : (
      <>
        {/* D-pad는 sm 미만에만 있다 */}
        <span className="sm:hidden">Swipe, use the D-pad, or press an arrow key to start.</span>
        <span className="hidden sm:inline">Press an arrow key to start.</span>
      </>
    )

  if (!state) {
    return (
      <GameShell
        stats={[
          { label: 'Score', value: 0, testId: 'score', float: true },
          { label: 'Best', value: best },
        ]}
        headerActions={dailyToggle}
        compactHeader
        onNewGame={restart}
        newGameDisabled
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="snake-board mx-auto aspect-square rounded-xl bg-garden-cream-shade" data-testid="snake-loading" />
      </GameShell>
    )
  }

  const occupied = new Map<string, 'head' | 'body'>()
  state.snake.forEach((p, i) => occupied.set(`${p.x},${p.y}`, i === 0 ? 'head' : 'body'))
  const head = state.snake[0]
  // 충돌 칸: 머리가 가려던 칸. 판 안이면 부딪힌 몸통, 밖이면 벽(머리만 깜빡).
  const crash = { x: head.x + STEP[state.dir].x, y: head.y + STEP[state.dir].y }
  const crashKey = state.over && crash.x >= 0 && crash.x < GRID && crash.y >= 0 && crash.y < GRID ? `${crash.x},${crash.y}` : null
  const dying = state.over && !overlayShown
  const shortBy = best - state.score
  // 먹은 자리 → 꽃 번호(같은 칸을 두 번 먹으면 나중 것). 뱀이 지나가는 동안은 몸에 가려졌다가 꼬리가 비키면 피어난다.
  const blooms = garden?.blooms ?? []
  const bloomAt = new Map<string, number>()
  blooms.forEach((p, i) => bloomAt.set(`${p.x},${p.y}`, i))
  const lawn = (x: number, y: number) => ((x + y) % 2 === 0 ? 'bg-[#eef5d6]' : 'bg-[#e6f0cc]')
  // 몸통 셀 셰이딩: 아래 그늘 + 위 하이라이트(정원 틀의 2톤 면)
  const shaded = 'shadow-[inset_0_-2px_0_rgb(58_36_16/0.28),inset_0_1.5px_0_rgb(255_250_240/0.35)]'

  return (
    <GameShell
      stats={[
        { label: 'Score', value: state.score, testId: 'score', float: true },
        isDaily ? { label: 'Today', value: dailyBest ?? '–', testId: 'daily-best' } : { label: 'Best', value: best },
      ]}
      headerActions={dailyToggle}
      compactHeader
      onNewGame={restart}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
    >
      {/* 폭 고정(.snake-board): 결과 패널이 판보다 길면 GameOverlay가 판 min-height를 늘린다 — 폭이 정해져 있지 않으면 aspect-square가
          그 높이를 폭으로 옮겨 390에서 판이 418px로 넓어지고 페이지가 가로로 밀렸다(리마스터 전부터, #272에서 고침). */}
      <div
        className="snake-board anim-board-in relative mx-auto grid aspect-square gap-px rounded-xl border-[3px] border-garden-ink bg-[#d9e8bd] p-1.5 shadow-garden-island"
        style={{ gridTemplateColumns: `repeat(${GRID}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${GRID}, minmax(0, 1fr))` }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        data-testid="snake-board"
      >
        <PlayZone />
        {Array.from({ length: GRID * GRID }, (_, i) => {
          const x = i % GRID
          const y = Math.floor(i / GRID)
          const key = `${x},${y}`
          const kind = occupied.get(key)
          const isFood = state.food.x === x && state.food.y === y
          if (kind === 'head') {
            return (
              <div
                key={i}
                data-testid="snake-head"
                data-dir={state.dir}
                className={`relative z-[1] rounded-[4px] ${shaded} ${state.over ? 'bg-garden-danger-text' : 'bg-garden-leaf-text'} ${
                  dying ? 'anim-snake-blink' : !state.over && gulpAt === key ? 'anim-snake-gulp' : ''
                }`}
              >
                {state.over ? (
                  // 죽은 머리: 색만으로 구분하지 않도록 눈 대신 × (모션 줄이기에서도 보인다)
                  <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[0.7rem] font-black leading-none text-garden-cream">
                    ×
                  </span>
                ) : (
                  EYES[state.dir].map((p, j) => (
                    <span key={j} aria-hidden="true" className="absolute h-[24%] w-[24%] rounded-full bg-garden-cream" style={p} />
                  ))
                )}
              </div>
            )
          }
          const crashed = key === crashKey
          if (kind === 'body') {
            return (
              <div
                key={i}
                data-testid={crashed ? 'snake-crash' : undefined}
                className={`rounded-[3px] bg-garden-leaf-deep ${shaded} ${crashed ? `ring-[3px] ring-inset ring-garden-ink ${dying ? 'anim-snake-blink' : ''}` : ''}`}
              />
            )
          }
          if (isFood) {
            return (
              <div key={i} data-testid="snake-food" className={`anim-pop relative z-[1] rounded-[2px] ${lawn(x, y)}`}>
                <span className="absolute -inset-[12%]">
                  <SnakeApple />
                </span>
              </div>
            )
          }
          const b = bloomAt.get(key)
          return (
            <div key={i} className={`flex items-center justify-center rounded-[2px] ${lawn(x, y)}`}>
              {b !== undefined && <SnakeBud palette={b} fresh={!reduced} testId="snake-bud" />}
            </div>
          )
        })}
        <GameOverlay
          show={state.over && overlayShown}
          variant={newBest ? 'win' : 'lose'}
          title={isDaily ? (streak >= 2 ? `${streak}-day streak!` : newBest ? 'Today’s best!' : `Daily #${dailyNumber(dailyDate)} done`) : newBest ? 'New best!' : 'Game over'}
          testId="game-over"
          tone="cozy"
          compact
          minimal={isDaily}
        >
          {isDaily ? (
            <div className="flex flex-col items-center gap-2" data-testid="snake-daily-result">
              <div className="flex items-center gap-3 text-left">
                <GardenMap blooms={blooms} trail={state.snake} animate={!reduced} size={88} />
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-sm font-bold uppercase tracking-wide text-garden-ink-soft">Daily #{dailyNumber(dailyDate)}</p>
                  <p className="text-lg font-bold leading-tight tabular-nums">
                    {state.score} {state.score === 1 ? 'apple' : 'apples'}
                    {dailyBest != null && dailyBest > state.score && (
                      <span className="block text-sm font-semibold text-garden-ink-soft">best today {dailyBest}</span>
                    )}
                  </p>
                  {/* 꽃 3자리: 받은 만큼 꽃, 나머지는 점선 빈 자리. 문턱 8·16·25를 밑에 적는다(새싹 3개 = 0송이 오해 #311 혹평) */}
                  <div role="img" aria-label={`${flowersFor(state.score)} of 3 flowers`} data-testid="snake-daily-flowers" data-flowers={flowersFor(state.score)}>
                    <span className="flex gap-1">
                      {DAILY_FLOWERS.map((t, i) => (
                        <span key={t} className="flex w-8 flex-col items-center">
                          {i < flowersFor(state.score) ? (
                            <FlowerIcon className="h-7 w-7" />
                          ) : (
                            <span aria-hidden="true" className="block h-7 w-7 rounded-full border-2 border-dashed border-garden-ink/40" />
                          )}
                          <span className="text-[0.65rem] font-bold tabular-nums text-garden-ink-soft">{t}</span>
                        </span>
                      ))}
                    </span>
                  </div>
                </div>
              </div>
              <p className="flex items-center gap-1.5 text-base font-bold text-garden-coral-text">
                <GardenGlyph name="flame" className="h-6 w-6" />
                <span>
                  {flowersFor(state.score) < 3
                    ? `${DAILY_FLOWERS[flowersFor(state.score)] - state.score} more for the next flower`
                    : 'Full bloom today!'}
                  <span className="sr-only">
                    {' '}
                    · streak <span data-testid="daily-streak">{streak}</span>
                  </span>
                </span>
              </p>
              <p className="text-sm font-semibold tabular-nums text-garden-ink" data-testid="daily-countdown">
                Tomorrow’s apples in {countdown || '—'}
              </p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={shareDaily} autoFocus className={`${smallBtn} bg-garden-sun`} data-testid="daily-share">
                  {shareMsg ?? 'Share result'}
                </button>
                <button type="button" onClick={restart} className={`${smallBtn} bg-garden-cream`}>
                  Try again
                </button>
              </div>
            </div>
          ) : (
          <>
          {/* 정원 지도: 이번 판 먹은 자리마다 꽃. 점수 줄과 한 줄(가로)로 묶어 390 판(≈358px) 안에 든다. */}
          <div className="flex items-center gap-3 text-left">
            <GardenMap blooms={blooms} trail={state.snake} animate={!reduced} size={112} />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm font-bold text-garden-leaf-text" data-testid="snake-garden-caption">
                {blooms.length === 0 ? 'Eat to plant a flower' : `Your garden · ${blooms.length} ${blooms.length === 1 ? 'flower' : 'flowers'}`}
              </p>
              <p className="font-semibold tabular-nums">
                Score: {state.score} · Best: {best}
                {!newBest && shortBy > 0 && (
                  <span data-testid="snake-short-of-best" className="block text-sm font-bold text-garden-coral-text">
                    {shortBy} short of your best
                  </span>
                )}
                {!newBest && shortBy === 0 && state.score > 0 && (
                  <span data-testid="snake-short-of-best" className="block text-sm font-bold text-garden-coral-text">
                    Tied your best!
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={restart}
            autoFocus
            className="btn-press inline-flex h-11 items-center justify-center rounded-full border-[3px] border-garden-ink bg-garden-sun px-5 text-sm font-bold text-garden-ink shadow-garden-button focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text focus-visible:ring-offset-2"
          >
            Try again
          </button>
          <p className="hidden text-xs text-garden-ink-soft sm:block">or press Enter</p>
          </>
          )}
        </GameOverlay>
      </div>

      {/* 모바일 D-pad — 스와이프의 대체 조작(엄지 도달 범위) */}
      <div className="mt-4 flex justify-center sm:hidden">
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Direction pad">
          <span />
          <GameButton variant="ghost" aria-label="Steer up" onClick={() => steer('up')} className="px-4 py-3 text-lg">
            ↑
          </GameButton>
          <span />
          <GameButton variant="ghost" aria-label="Steer left" onClick={() => steer('left')} className="px-4 py-3 text-lg">
            ←
          </GameButton>
          <GameButton variant="ghost" aria-label="Steer down" onClick={() => steer('down')} className="px-4 py-3 text-lg">
            ↓
          </GameButton>
          <GameButton variant="ghost" aria-label="Steer right" onClick={() => steer('right')} className="px-4 py-3 text-lg">
            →
          </GameButton>
        </div>
      </div>
    </GameShell>
  )
}
