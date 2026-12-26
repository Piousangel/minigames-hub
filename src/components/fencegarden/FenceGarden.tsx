'use client'

/**
 * 꽃담 정원 — 공개 게임 /fence-garden(#289). slice-1(#281) 프로토에 12판 세트를 잇는다.
 * 흐름: 시범 1/2(뛰기) → 시범 2/2(울타리) → 'Try it' 1턴 판(HOP_PROTO_PUZZLES[0]) → 'Garden N of 12'(FENCE_SET_SEEDS 순).
 * 저장(storageKey가 있을 때만): `${storageKey}:sets`(v2, 시드에 묶임 — 옛 `:set`은 읽기만, #372 이관은 progress.ts). 연 판이 있으면 시범을 건너뛴다.
 * /tools/fence-garden(비공개·noindex)은 storageKey 없이 같은 화면 — 저장 없음(오늘의 정원 버튼도 없음).
 * 오늘의 정원(#322): 진행 띠 오른쪽 'Today' → 날짜(UTC)로 정해진 하루 한 판. 새 키 `${storageKey}:daily`(그날 최소 턴)·`:streak`(공용 연속).
 *   EPOCH(UTC 12-10) 전에는 칩이 '여는 날·남은 시간'만 보이고 열리지 않는다(isDailyOpen — 기록·연속·승수 0).
 *   `?daily=1` 링크(홈 '오늘의 퍼즐' #643 · Play next 관례)로 오면 오늘의 정원을 연다: 돌아온 사람은 바로, 처음 온 사람은 시범을 보거나 Skip한 뒤 한 번.
 *   오늘의 정원 한 판이 끝나면(풀었거나 턴을 다 써 못 풂 — 결과 무관) 공용 완료 기록 `garden:done:<그 판 날짜>:fence-garden`(daily/result.ts R5,
 *   뿅·도토리·Sprout Sums·Tetris와 같은 규칙)을 남긴다. 홈 오늘 호 카드가 이걸 보고 정원 다음 칸으로 넘어간다(#643). Today ✓(완료 표시)는 그대로 풀었을 때만.
 * 입력: 한 번 누름 = 한 동작(스펙 13장 G3-3). 판정은 엔진 garden.ts 순수 함수.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import Link from 'next/link'
import { CelebrationBurst } from '@/components/CelebrationBurst'
import { useGameNav } from '@/components/GameNav'
import { copyText } from '@/lib/clipboard'
import { dailySetSummary, stripTodayPrefix } from '@/lib/daily/habitSet'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { useTodayLead } from '@/lib/home/useTodayLead'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useFenceAudio, type FenceAudio } from '@/lib/sound/useFenceAudio'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { DONE_PREFIX, readDone, recordDoneInBrowser } from '@/lib/daily/result'
import { todayUTC } from '@/lib/dailyDate'
import { siteConfig } from '@/lib/siteConfig'
import { currentStreak, loadStreak, recordDailyStreak, saveStreak, type DailyStreak } from '@/lib/dailyStreak'
import { wantsDailyFromUrl } from '@/lib/games/dailyFirst'
import { DAILY_EPOCH, bestOn, daysSinceEpoch, dailyGarden, dailyKey, isDailyOpen, dailyPuzzle, mergeDailyBest, nextDailyLeft, parseDailyRecord, streakKey, type DailyRecord } from '@/lib/games/fencegarden/daily'
import { dailyFirstHint, dailyHintShareLine } from '@/lib/games/fencegarden/dailyHints'
import { DailyHintButton, DailyHintStatus } from './DailyHintBar'
import {
  HOP_PROTO_PUZZLES,
  applyMove,
  cellSides,
  hopGoal,
  initialState,
  legalMoves,
  reachable,
  regions,
  type Cell,
  type EdgeId,
  type HopPuzzle,
  type HopState,
} from '@/lib/games/fencegarden/engine'
import {
  GARDEN_SET,
  cutReport,
  failCopy,
  fencePressMove,
  fencePressStart,
  gardenPuzzleAt,
  hopPressMove,
  hopPressRelease,
  hopPressStart,
  leakPaths,
  resultLine,
  type FencePress,
  type HopPress,
  type Side,
} from '@/lib/games/fencegarden/garden'
import { NEW_SET_NOTE, clearGarden, emptyProgress, isOpen, isReturning, loadSetProgress, openGarden, saveSetProgress, seeNotice, type GardenProgress } from '@/lib/games/fencegarden/progress'
import { B, C, F, GardenBoard, N, cellCx, cellCy, sideMid, type BoardView } from './GardenBoard'
import { FEEL, bloomWave, finaleCues, hopMotion, runCues, scheduleSheet, sheetDelayMs } from './fenceFeel'

export const GOAL_LINE = 'Fence Mallang the jelly in with every flower — burrs stay out'
const SIDE_NAMES = ['top', 'right', 'bottom', 'left'] as const
/** 변 점을 눌렀다고 보는 반경(화면 px). 점 r 7 + 손가락 여유. */
const DOT_HIT_PX = 22

const BTN =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border-[2.5px] border-garden-ink bg-garden-cream px-4 text-base font-black text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'
const BTN_MAIN = `${BTN} bg-garden-sun`
/**
 * 판 크기 — 폰: 폭 100%, 다만 낮은 화면에서는 판·Restart가 첫 화면 안에 들도록 화면 높이로 줄인다(최소 280px). 444 = 머리·진행 띠(Daily 버튼 줄)·턴 줄(소리 버튼, 카드 768 +12)·안내·Restart 높이.
 * (390×844는 폭이 먼저 닿아 358px 그대로, 360×740만 308 → 296px.)
 * md 이상(카드 768 D5): 안내·턴·Restart가 오른쪽 칸이라 판 위에는 머리(제목·진행 띠)만 있다 → 화면 높이에서 300px(사이트 머리·쪽 제목·판 머리)만 뺀다.
 * 1366×768에서 판 = 왼쪽 칸 폭(424px, 전 336px), 아래끝은 첫 화면 안.
 */
const BOARD_FIT = 'mx-auto block h-auto w-full max-w-[max(280px,min(100%,calc(100svh-444px)))] md:max-w-[max(320px,min(100%,calc(100svh-300px)))]'
/**
 * md 이상 두 칸(카드 768 D4·D5, D-1202-12 ⑤를 처음부터): 머리는 두 칸 전체, 그 아래 판 | 오른쪽 칸(턴 → 안내 → Restart → 끝나면 결과 카드).
 * 판이 끝나는 순간에도 칸 구성·바깥 폭이 그대로라 판이 움직이지 않는다(전에는 끝날 때 두 칸으로 바뀌며 화면이 통째로 뛰었다).
 * 줄 5개: 1 머리 · 2 턴 · 3 안내/상태 · 4 Restart · 5 결과(남는 높이). 판은 2~5줄에 걸친다. 폰은 DOM 순서대로 한 줄씩(그대로).
 */
const PLAY_GRID = 'md:grid md:grid-cols-[minmax(0,1fr)_296px] md:grid-rows-[auto_auto_auto_auto_1fr] md:gap-x-4'
const AT_HEAD = 'md:col-span-2'
const AT_BOARD = 'md:col-start-1 md:row-span-4 md:row-start-2 md:mt-1'
const AT_TURNS = 'md:col-start-2 md:row-start-2'
const AT_GUIDE = 'md:col-start-2 md:row-start-3'
const AT_RESTART = 'md:col-start-2 md:row-start-4'
const AT_RESULT = 'md:col-start-2 md:row-start-5'
const PILL =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream px-3 text-sm font-extrabold text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'

type Screen = 'demo1' | 'demo2' | 'trial' | 'play' | 'daily'

/** 소리(카드 768): 공용 음소거(minigames:muted — 새 저장 키 0)와 효과음. 화면 하나(FenceGarden)에 하나 — 판들이 같은 음소거를 본다. */
export type PlaySound = { muted: boolean; onMute: () => void; sfx: FenceAudio }

const SLUG = 'fence-garden'

function loadProgress(storageKey: string | undefined): GardenProgress {
  if (!storageKey) return emptyProgress()
  try {
    return loadSetProgress(localStorage, storageKey)
  } catch {
    return emptyProgress()
  }
}

function saveProgress(storageKey: string | undefined, p: GardenProgress) {
  if (!storageKey) return
  try {
    saveSetProgress(localStorage, storageKey, p)
  } catch {
    // 저장 불가(사파리 비공개 등) — 이번 방문 안에서는 그대로 이어진다
  }
}

function loadDaily(storageKey: string | undefined): DailyRecord | null {
  if (!storageKey) return null
  try {
    return parseDailyRecord(localStorage.getItem(dailyKey(storageKey)))
  } catch {
    return null
  }
}

function saveDaily(storageKey: string, rec: DailyRecord) {
  try {
    localStorage.setItem(dailyKey(storageKey), JSON.stringify(rec))
  } catch {
    // 저장 불가 — 이번 방문 안에서는 그대로
  }
}

/** 오늘 판 기록(`:daily` 또는 결과 무관 완료 기록 `garden:done:*:fence-garden`)이 있는가(읽기 전용, 카드 657). */
function hasDailyRecord(storageKey: string | undefined): boolean {
  if (!storageKey) return false
  if (loadDaily(storageKey) !== null) return true
  try {
    const suffix = `:${SLUG}`
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k || !k.startsWith(DONE_PREFIX) || !k.endsWith(suffix)) continue
      const day = k.slice(DONE_PREFIX.length, k.length - suffix.length)
      if (readDone(localStorage, day, SLUG) !== null) return true
    }
    return readDone(localStorage, todayUTC(), SLUG) !== null
  } catch {
    return false
  }
}

/**
 * 분 단위 시계(D-1202-04 ③): 60초마다, 그리고 탭으로 돌아올 때(visibilitychange) 지금 시각을 다시 읽는다.
 * 백그라운드 탭은 setInterval이 늦어지므로 복귀 때 다시 재야 남은 시간·'오늘'이 맞는다. 값이 바뀌면 다시 그려 todayUTC()도 새로 읽힌다.
 */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 60_000)
    const onVis = () => {
      if (document.visibilityState !== 'hidden') tick()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
  return now
}

/** 판을 끝냈을 때 결과 시트가 보여 줄 '이전 최고'(오늘의 정원이면 연속 일수도). */
export type ClearInfo = { newBest: boolean; prevBest: number | null; streak?: number }

export function FenceGarden({ storageKey }: { storageKey?: string } = {}) {
  const [prog, setProg] = useState<GardenProgress>(() => loadProgress(storageKey))
  /** 깬 판·연 판(v1 이관 포함) 또는 오늘 판 기록(`:daily`·`garden:done:*:fence-garden`)이 있으면 돌아온 사람 — 시범 없이 판부터(카드 657). */
  const [hasDaily] = useState(() => hasDailyRecord(storageKey))
  const returning = isReturning(prog) || hasDaily
  /** `?daily=1`로 왔고 오늘의 정원이 열려 있으면 그 날짜(#643). 저장 키가 있을 때만(/tools 제외), EPOCH 전은 null(#333 가드). */
  const [linkDaily] = useState<string | null>(() => {
    if (!storageKey || typeof window === 'undefined') return null
    const date = todayUTC()
    return wantsDailyFromUrl(window.location.search) && isDailyOpen(date) ? date : null
  })
  /** 링크로 온 사람이 규칙을 아는가(세트를 깼거나 오늘의 정원 기록이 있음) — 그러면 시범 없이 바로 오늘의 정원. */
  const [linkDirect] = useState(() => linkDaily !== null && returning)
  const [screen, setScreen] = useState<Screen>(linkDirect ? 'daily' : returning ? 'play' : 'demo1')
  /** 판을 한 번이라도 열었는지 — '?'로 시범을 다시 봐도 판 진행은 그대로 둔다. */
  const [playOpened, setPlayOpened] = useState(returning || linkDirect)
  /** 처음 온 사람의 '시범 뒤 오늘의 정원'(한 번만) — toPlay가 쓰고 지운다. */
  const dailyAfterDemo = useRef(linkDaily !== null && !linkDirect)
  /** 오늘의 정원에서 '?' 시범을 열었으면 끝/Skip 뒤 다시 오늘의 정원으로 돌아간다(카드 657). */
  const returnToDaily = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const prevScreen = useRef<Screen>(screen)
  useEffect(() => {
    if (prevScreen.current === screen) return
    prevScreen.current = screen
    const root = rootRef.current
    if (!root || typeof document === 'undefined') return
    // 화면 전환으로 버튼이 사라지며 포커스가 body로 떨어졌을 때만 새 화면 section으로 옮긴다(초기 마운트·스크롤 무영향, 카드 657).
    if (document.activeElement && document.activeElement !== document.body && root.contains(document.activeElement)) return
    root.querySelector<HTMLElement>(`[data-testid="fg-${screen}"]`)?.focus({ preventScroll: true })
  }, [screen])
  const i = prog.cur
  const garden = GARDEN_SET[i]
  const puzzle = useMemo(() => gardenPuzzleAt(i), [i])
  const commit = (next: GardenProgress) => {
    setProg(next)
    saveProgress(storageKey, next)
  }
  const [note] = useState(prog.notice) // '새 정원 12판'(#372): 이번 방문의 세트 화면에만 — 처음 보일 때 v2 값 안의 표시를 끈다(새로고침 뒤 0회)
  useEffect(() => { if (screen === 'play' && prog.notice) commit(seeNotice(prog)) })
  const toPlay = () => {
    setPlayOpened(true)
    if (returnToDaily.current) {
      returnToDaily.current = false
      if (dailyDate) {
        setScreen('daily')
        return
      }
    }
    if (dailyAfterDemo.current) {
      dailyAfterDemo.current = false
      if (openDaily()) return
    }
    setScreen('play')
  }
  const toSet = () => {
    returnToDaily.current = false
    setPlayOpened(true)
    setScreen('play')
  }
  const showHelp = () => {
    returnToDaily.current = screen === 'daily'
    setScreen('demo1')
  }
  const onSolved = (turns: number): ClearInfo => {
    const r = clearGarden(prog, i, turns)
    commit(r.next)
    if (storageKey) recordResult(SLUG, { won: true, bucket: Math.min(2, turns - garden.min) })
    return { newBest: r.newBest, prevBest: r.prevBest }
  }
  const onFailed = () => {
    if (storageKey) recordResult(SLUG, { won: false })
  }
  /** 오늘의 정원 한 판 끝(결과 무관) → 공용 완료 기록(R5). 값 = 풀었으면 1, 못 풀었으면 0(같은 날 더 높을 때만 덮어씀 — 실패가 풀이를 지우지 않는다). */
  const recordDailyEnd = (date: string, turns: number | null) => {
    if (storageKey) recordDoneInBrowser({ slug: SLUG, day: date, primary: { label: 'gardens fenced', value: turns === null ? 0 : 1 }, ...(turns === null ? {} : { secondary: { label: 'turns', value: String(turns) } }) })
  }
  const [dailyLosses, setDailyLosses] = useState<{ date: string; count: number }>({ date: '', count: 0 })
  const onDailyFailed = () => {
    if (dailyDate && isDailyOpen(dailyDate)) {
      onFailed()
      recordDailyEnd(dailyDate, null)
      setDailyLosses((prev) => (prev.date === dailyDate ? { date: dailyDate, count: prev.count + 1 } : { date: dailyDate, count: 1 }))
    }
  }
  const pick = (j: number) => commit(openGarden(prog, j))

  // 오늘의 정원 — storageKey가 있을 때만(비공개 /tools는 세트만)
  const [dailyRec, setDailyRec] = useState<DailyRecord | null>(() => loadDaily(storageKey))
  const [streak, setStreak] = useState<DailyStreak | undefined>(() => (storageKey ? loadStreak(streakKey(storageKey)) : undefined))
  /** 연 판의 날짜 — 자정을 넘겨 끝내도 받은 날 판으로 기록한다(공용 가장자리 규칙). */
  const [dailyDate, setDailyDate] = useState<string | null>(linkDirect ? linkDaily : null)
  // 같은 날엔 같은 객체 — 분 시계로 다시 그려질 때마다 새 판 객체가 가면 판 끝 연출(소리·시트 예약)이 다시 걸린다(카드 768)
  const dailyP = useMemo(() => (dailyDate ? dailyPuzzle(dailyDate) : null), [dailyDate])
  const now = useMinuteClock()
  const today = new Date(now).toISOString().slice(0, 10) // todayUTC()와 같은 경계, 분 시계로 다시 그려짐
  const doneToday = bestOn(dailyRec, today) !== null
  const dailyOpen = isDailyOpen(today)
  /** 오늘의 정원을 연다. 열었으면 true(EPOCH 전이면 false — toPlay가 세트로 보낸다). */
  const openDaily = (): boolean => {
    const date = todayUTC()
    if (!isDailyOpen(date)) return false // EPOCH 전 — 다른 판이 #1로 보이지 않게(#333 리뷰 ①·②)
    setDailyDate(date)
    setPlayOpened(true)
    setScreen('daily')
    return true
  }
  const onDailySolved = (turns: number): ClearInfo => {
    const date = dailyDate ?? todayUTC()
    const now = todayUTC()
    if (!isDailyOpen(date)) return { newBest: false, prevBest: null } // 열리기 전 날짜는 기록·연속·승수 0(openDaily가 막아 오지 않지만 한 번 더)
    // 풀 때 저장소를 다시 읽는다 — 다른 탭이 그사이 더 좋은 기록·더 늦은 연속을 저장했을 수 있다(#302 선례, #333 리뷰 ②).
    const freshRec = storageKey ? loadDaily(storageKey) : dailyRec
    const freshStreak = storageKey ? loadStreak(streakKey(storageKey)) : streak
    const prevBest = bestOn(freshRec, date)
    if (storageKey) {
      const rec = mergeDailyBest(freshRec, date, turns, now)
      if (rec && rec !== freshRec) saveDaily(storageKey, rec)
      setDailyRec(rec ?? freshRec)
      const st = recordDailyStreak(freshStreak, date, now)
      setStreak(st ?? freshStreak)
      if (st !== freshStreak && st) {
        setStreak(st)
        saveStreak(streakKey(storageKey), st)
      }
      recordResult(SLUG, { won: true, bucket: Math.min(2, turns - dailyGarden(date).min) })
      recordDailyEnd(date, turns)
      return { newBest: prevBest === null || turns < prevBest, prevBest, streak: currentStreak(st, now) }
    }
    return { newBest: prevBest === null || turns < prevBest, prevBest }
  }
  // 소리(카드 768): 음소거는 공용 useGameSound(다른 게임과 같은 값), 효과음은 이 게임 것 — 첫 누름 전에는 소리를 내지 않는다
  const { muted, toggleMuted } = useGameSound()
  const sfx = useFenceAudio(muted)
  const { reduced } = useReducedMotion()
  // 소리 장치 만들기가 첫 누름 프레임을 멈췄다(audioContext.ts). 화면을 여는 동안 쉬는 틈에 소리 없이 미리 만들고, 첫 누름의 unlock이 깨운다
  useIdleWarm(sfx.warm, !muted)
  const onMute = useCallback(() => {
    const unmuting = muted
    toggleMuted()
    if (unmuting) sfx.confirmUnmute()
  }, [muted, toggleMuted, sfx])
  const sound = useMemo<PlaySound>(() => ({ muted, onMute, sfx }), [muted, onMute, sfx])
  const streakDays = storageKey ? currentStreak(streak, today) : 0
  // 열리기 전: 하루 전(UTC 12-09)이면 'Opens in 8h 53m', 그보다 이르면 'Opens Dec 10'
  const opens = dailyOpen ? undefined : daysSinceEpoch(today) === -1 ? `in ${nextDailyLeft(now)}` : shortDate(DAILY_EPOCH)
  const dailyChip = storageKey ? <TodayChip done={doneToday} next={nextDailyLeft(now)} streak={streakDays} opens={opens} onClick={openDaily} /> : undefined
  const trialToDaily = dailyAfterDemo.current || returnToDaily.current
  return (
    // 소리 장치는 쉬는 틈(warm) 또는 이 게임 안의 첫 누름(시범 버튼 포함)에서 연다 — 만드는 데 드는 한 프레임이 판 위 첫 뛰기와 겹치지 않게(카드 768 성능)
    <div ref={rootRef} className="mx-auto w-full max-w-[440px] text-garden-ink md:max-w-[736px]" data-testid="fence-garden" onPointerDownCapture={sfx.unlock}>
      {(screen === 'demo1' || screen === 'demo2') && (
        <DemoStep
          step={screen === 'demo1' ? 1 : 2}
          calm={reduced}
          onSkip={toPlay}
          onNext={() => setScreen(screen === 'demo1' ? 'demo2' : 'trial')}
        />
      )}
      {screen === 'trial' && <GardenPlay puzzle={HOP_PROTO_PUZZLES[0]} mode="trial" toDaily={trialToDaily} onHelp={showHelp} onDone={toPlay} sound={sound} />}
      {playOpened && (
        <div hidden={screen !== 'play'}>
          <GardenPlay
            key={i}
            puzzle={puzzle}
            mode="play"
            active={screen === 'play'}
            no={garden.no}
            prog={prog}
            onHelp={showHelp}
            onSolved={onSolved}
            onFailed={onFailed}
            onPick={pick}
            extra={dailyChip}
            sound={sound}
            note={note && screen === 'play' ? NEW_SET_NOTE : undefined}
          />
        </div>
      )}
      {screen === 'daily' && dailyDate && dailyP && (
        <GardenPlay
          key={`daily-${dailyDate}`}
          puzzle={dailyP}
          mode="daily"
          no={dailyGarden(dailyDate).no}
          daily={{ date: dailyDate, best: bestOn(dailyRec, dailyDate), losses: dailyLosses.date === dailyDate ? dailyLosses.count : 0 }}
          onHelp={showHelp}
          onDone={toSet}
          onSolved={onDailySolved}
          onFailed={onDailyFailed}
          sound={sound}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 머리·안내 줄·턴 점
// ---------------------------------------------------------------------------

function TopBar({ title, sub, right, strip, onTitle }: { title: string; sub: string; right?: React.ReactNode; strip?: React.ReactNode; onTitle?: () => void }) {
  return (
    <div className={`pb-0.5 pt-0.5 ${AT_HEAD}`}>
      <div className="flex min-h-11 items-start justify-between gap-2">
        <div className="min-w-0">
        {onTitle ? (
          <h2 className="text-[22px] font-black leading-tight">
            <button type="button" onClick={onTitle} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-left underline decoration-2 decoration-dotted underline-offset-4" aria-haspopup="dialog">
              {title}
              <span aria-hidden className="text-base">▾</span>
            </button>
          </h2>
        ) : (
          <h2 className="text-[22px] font-black leading-tight">{title}</h2>
        )}
        </div>
        <div className="flex shrink-0 gap-1.5 sm:gap-2">{right}</div>
      </div>
      {/* 목표·상태 줄: 폰 13px 한 줄 가독성 확보(좁은 360px에서도 넘침 없이 유지), md 이상 14px */}
      <p className="text-[13px] font-bold leading-snug tracking-[-0.01em] text-garden-ink-soft md:text-sm md:tracking-normal" data-testid="fg-goal">
        {sub}
      </p>
      {strip}
    </div>
  )
}

function Guide({ n, text, sub, inline }: { n: 1 | 2; text: string; sub?: string; inline?: string }) {
  return (
    <div className={`my-2 flex min-h-10 items-center gap-2 ${AT_GUIDE}`} data-testid="fg-guide">
      <span
        aria-hidden
        className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full border-2 border-garden-ink text-[13px] font-extrabold ${n === 1 ? 'bg-[#cfeeff]' : 'bg-garden-sun'}`}
      >
        {n}
      </span>
      <p className="text-[15px] font-extrabold leading-tight">
        {text}
        {inline && <span className="text-[13px] font-bold text-garden-ink-soft"> · {inline}</span>}
        {sub && <span className="block text-[13px] font-bold text-garden-ink-soft">{sub}</span>}
      </p>
    </div>
  )
}

/** 턴 점: 쓴 턴 = 채움(최소 안 잎색, 최소 넘김 살구색) · 남은 턴 = 빈 점 · 점선 = 최소를 넘는 턴. 소리 버튼은 TopBar 우측 44px PILL로 분리(카드 768). */
function TurnDots({ used, limit, min, label }: { used: number; limit: number; min: number; label: string }) {
  return (
    <div className={`mt-2 md:mt-0 ${AT_TURNS}`}>
      {/* 폰·데스크톱 모두 깔끔한 1줄(1366 데일리 6턴 포함) */}
      <div className="flex flex-nowrap items-center gap-1 min-[400px]:gap-[5px] md:gap-1">
        {Array.from({ length: limit }, (_, i) => {
          const on = i < used
          const over = i >= min
          return (
            <span
              key={i}
              aria-hidden
              className={`h-4 w-4 shrink-0 rounded-full border-2 border-garden-ink min-[400px]:h-[18px] min-[400px]:w-[18px] ${on ? (over ? 'bg-garden-apricot' : 'bg-garden-leaf') : 'bg-garden-cream'} ${!on && over ? 'border-dashed' : ''}`}
            />
          )
        })}
        <span className="ml-1.5 min-w-0 truncate text-sm font-extrabold" data-testid="fg-turns">
          {label}
        </span>
      </div>
    </div>
  )
}

/** 소리 버튼(TopBar 우측 PILL 그룹, 44×44px 터치 타겟). 음소거면 진동도 0. */
function SoundToggle({ muted, onClick }: { muted: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      data-testid="fg-sound"
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none"
    >
      <svg aria-hidden viewBox="0 0 24 24" width={19} height={19} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M16 8.8a4.6 4.6 0 0 1 0 6.4M18.6 6.4a8 8 0 0 1 0 11.2" />}
      </svg>
    </button>
  )
}

// ---------------------------------------------------------------------------
// 시범 2장(그림 — 입력 없음). 판 = HOP_PROTO_PUZZLES[0](p1-split), 하늘색 칸 = reachable.
// ---------------------------------------------------------------------------

const TRIAL = HOP_PROTO_PUZZLES[0]

/** 시범 1/2(뛰기) · 2/2(울타리)를 같은 GardenBoard 트리에서 전환해 WebP 이미지 1프레임 깜빡임을 방지한다. */
function DemoStep({ step, calm, onSkip, onNext }: { step: 1 | 2; calm: boolean; onSkip: () => void; onNext: () => void }) {
  const s = initialState(TRIAL)
  const isHop = step === 1
  const view: BoardView = isHop
    ? {
        puzzle: TRIAL,
        pos: s.pos,
        fences: s.fences,
        reach: reachable(TRIAL, s),
        finger: { x: cellCx(s.pos) + 6, y: cellCy(s.pos) + 8, rings: true },
        fx: { calm },
      }
    : (() => {
        // 1턴 해 = 제자리 + 오른 변(가운데 담의 빈 칸). 맨 아래 줄에서 → 수평 끌기 그림.
        const done = applyMove(s, { to: s.pos, fence: cellSides(N, s.pos)[1]! })
        const reg = regions(N, done.fences)
        const mine = Array.from({ length: N * N }, (_, c) => c).filter((c) => reg[c] === reg[s.pos])
        return {
          puzzle: TRIAL,
          pos: s.pos,
          fences: s.fences,
          mine,
          open: openSides(TRIAL, s, s.pos),
          preview: 1 as Side,
          finger: { x: cellCx(21) - 10, y: cellCy(21), drag: [56, 0] as [number, number] },
          fx: { calm },
        }
      })()
  return (
    <section
      tabIndex={-1}
      aria-label={isHop ? 'How to play 1 of 2' : 'How to play 2 of 2'}
      data-testid={isHop ? 'fg-demo1' : 'fg-demo2'}
      className={`${PLAY_GRID} focus:outline-none`}
    >
      <TopBar title={isHop ? 'How to play · 1 of 2' : 'How to play · 2 of 2'} sub={GOAL_LINE} />
      {isHop ? (
        <Guide n={1} text="Tap a blue tile — or Mallang to stay" sub="Mallang hops up to 2 tiles, then builds one fence." />
      ) : (
        <Guide n={2} text="Drag toward a side, let go to build" sub="Press anywhere — the drag direction picks the side. Slide back to where you pressed to cancel." />
      )}
      <GardenBoard view={view} label={isHop ? 'Demo garden: hop step' : 'Demo garden: fence step'} className={`${BOARD_FIT} ${AT_BOARD}`} />
      <div className={AT_RESTART}>
        <p className="mx-2 mt-2 text-center text-[17px] font-black md:mx-0 md:text-left">
          {isHop ? 'This garden: stay here, then fence.' : 'Drag → = right side. Gap closed: flowers in, burrs out.'}
        </p>
        <div className="mt-3 flex justify-center gap-2.5 md:justify-start">
          <button type="button" className={`${BTN} min-w-[110px]`} onClick={onSkip}>
            Skip
          </button>
          <button type="button" className={`${BTN_MAIN} min-w-[160px]`} onClick={onNext}>
            {isHop ? 'Next: fence →' : 'Try it (1 turn)'}
          </button>
        </div>
      </div>
    </section>
  )
}

/** 말랑이 칸의 열린 변(판 테두리·이미 막힌 변 제외). */
function openSides(p: HopPuzzle, s: HopState, pos: Cell): Side[] {
  const out: Side[] = []
  cellSides(p.n, pos).forEach((e, k) => {
    if (e !== null && !s.fences.has(e)) out.push(k as Side)
  })
  return out
}

// ---------------------------------------------------------------------------
// 실제 판(시범 1턴 판 · 1번 판 공용)
// ---------------------------------------------------------------------------

type Press =
  | { kind: 'hop'; id: number; x0: number; y0: number; cell: Cell; st: HopPress }
  | { kind: 'fence'; id: number; x0: number; y0: number; st: FencePress }

type PlayProps = {
  puzzle: HopPuzzle
  mode: 'trial' | 'play' | 'daily'
  /** 숨겨진 화면(hidden play)에서는 전역 키보드 단축키를 끄기 위한 플래그 */
  active?: boolean
  no?: number
  prog?: GardenProgress
  onHelp: () => void
  onDone?: () => void
  /** 목표에 닿은 수 직후 1번(쓴 턴 수) — 저장하고 '이전 최고'를 돌려준다. */
  onSolved?: (turns: number) => ClearInfo
  onFailed?: () => void
  onPick?: (i: number) => void
  /** 진행 띠 오른쪽(세트 판의 'Today' 버튼). */
  extra?: React.ReactNode
  /** 오늘의 정원: 지금 연속 일수·오늘 최소 턴(없으면 null)·같은 날 패배 횟수(React 상태만, 카드 565). */
  daily?: { date: string; best: number | null; losses?: number }
  /** 소리(없으면 조용히) */
  sound?: PlaySound
  note?: string // 머리 부제 자리 안내(#372 새 세트, 이번 방문 한 번)
  /** Try it 완료 뒤 오늘의 정원으로 갈 때 버튼 문구를 단수형으로 맞춘다(카드 657). */
  toDaily?: boolean
}

/** 연출 상태(카드 768) — 엔진 상태(hist·pending)와 따로 둔다. '어떻게 보여 줄지'만 담고, 판정·기록은 이 값을 읽지 않는다. */
type Feel = { hop?: { from: Cell; key: number }; grow?: { edge: EdgeId; key: number }; bump?: { side: Side; key: number } }

function GardenPlay({ puzzle: p, mode, active = true, no, prog, onHelp, onDone, onSolved, onFailed, onPick, extra, daily, sound, note, toDaily }: PlayProps) {
  const start = useMemo(() => initialState(p), [p])
  const [hist, setHist] = useState<HopState[]>([start])
  /** 뛰었지만 아직 울타리를 안 친 칸(② 단계). */
  const [pending, setPending] = useState<Cell | null>(null)
  const [preview, setPreview] = useState<Side | null>(null)
  const [blocked, setBlocked] = useState<Side | null>(null)
  const [copied, setCopied] = useState(false)
  const [clear, setClear] = useState<ClearInfo | null>(null)
  const [picker, setPicker] = useState(false)
  const [hintShown, setHintShown] = useState(false)
  const [hintUsed, setHintUsed] = useState(false)
  const press = useRef<Press | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const { reduced, reducedRef } = useReducedMotion()
  const sfx = sound?.sfx
  const [feel, setFeel] = useState<Feel>({})
  const feelKey = useRef(0)
  /** 결과 시트를 띄웠는가 — 판이 끝나면 연출 뒤(sheetDelayMs)에 켜지고, 판이 다시 열리면(Restart·Undo) 꺼진다. */
  const [sheet, setSheet] = useState(false)

  const s = hist[hist.length - 1]
  const used = hist.length - 1
  const min = p.min ?? 1
  const won = hopGoal(p, s) && used > 0
  const outOfTurns = !won && used >= p.turns
  const stuck = !won && !outOfTurns && pending === null && legalMoves(p, s).length === 0
  const lost = outOfTurns || stuck
  const over = won || lost
  const dailyHint = mode === 'daily' && daily ? dailyFirstHint(daily.date) : null
  const activeHint = hintShown && !over && used === 0 ? dailyHint : null
  const fewest = won && used <= min
  /** 성공 물결: 말랑이 칸에서 울타리를 넘지 않고 번지는 순서(= 노란 영역). 화면 연출만. */
  const wave = useMemo(() => (won ? bloomWave(p.n, s.fences, s.pos) : undefined), [won, p, s])
  // 판 끝(카드 768 D3): 기록은 끝난 수에서 바로(onUp), 소리·결과 시트는 연출 시간표대로. 판이 다시 열리거나(Restart·Undo) 이 판이 사라지면 남은 예약을 버린다.
  useEffect(() => {
    if (!over) {
      setSheet(false)
      return
    }
    const kind = won ? 'win' : 'lose'
    const calm = reducedRef.current
    const stopCues = runCues(finaleCues(kind, { wave, flowers: p.flowers, fewest, reduced: calm }), (c) => {
      sfx?.play(c.sfx, { step: c.step })
      if (c.buzz) sfx?.buzz(c.buzz)
    })
    const stopSheet = scheduleSheet(() => setSheet(true), sheetDelayMs(kind, calm))
    return () => {
      stopCues()
      stopSheet()
    }
  }, [over, won, fewest, wave, p.flowers, sfx, reducedRef])
  const showSheet = over && sheet
  const phase: 'hop' | 'fence' = pending === null ? 'hop' : 'fence'
  const pos = pending ?? s.pos
  const reach = useMemo(() => (phase === 'hop' && !over ? reachable(p, s) : []), [p, s, phase, over])
  const open = phase === 'fence' ? openSides(p, s, pos) : []

  const reset = () => {
    setHist([start])
    setPending(null)
    setPreview(null)
    setBlocked(null)
    setCopied(false)
    setClear(null)
    setFeel({})
    setHintShown(false)
    setHintUsed(false)
    press.current = null
  }
  const undo = () => {
    setPreview(null)
    setBlocked(null)
    setFeel({})
    sfx?.play('undo')
    if (pending !== null) setPending(null)
    else if (hist.length > 1) setHist((h) => h.slice(0, -1))
  }

  /** 화면 좌표 → viewBox 좌표와 배율(viewBox 단위 / 화면 px). */
  const toBoard = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect()
    const k = B / r.width
    return { x: (clientX - r.left) * k, y: (clientY - r.top) * k, k }
  }
  const cellAt = (x: number, y: number): Cell | null => {
    const c = Math.floor((x - F) / C)
    const r = Math.floor((y - F) / C)
    return c < 0 || r < 0 || c >= N || r >= N ? null : r * N + c
  }

  const showSide = (side: Side | null) => {
    if (side !== null && !open.includes(side)) {
      if (side !== blocked) {
        // 막힌 변으로 끌었다: 말랑이 그쪽으로 부딪히고 변이 빨갛게 번쩍, 둔한 쿵(카드 768 D1·D2)
        setFeel((f) => ({ ...f, bump: { side, key: ++feelKey.current } }))
        sfx?.play('blocked')
        sfx?.buzz(20)
      }
      setPreview(null)
      setBlocked(side)
    } else {
      if (side !== null && side !== preview) sfx?.play('aim')
      setFeel((f) => (f.bump ? { ...f, bump: undefined } : f))
      setPreview(side)
      setBlocked(null)
    }
  }

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (over || press.current !== null) return
    sfx?.unlock() // 첫 누름에서 소리 장치를 연다(자동재생 정책)
    const b = toBoard(e.clientX, e.clientY)
    if (phase === 'hop') {
      const cell = cellAt(b.x, b.y)
      if (cell === null || !reach.includes(cell)) return // 그 밖의 탭 = 아무 일 없음
      e.currentTarget.setPointerCapture?.(e.pointerId)
      press.current = { kind: 'hop', id: e.pointerId, x0: e.clientX, y0: e.clientY, cell, st: hopPressStart() }
      return
    }
    // ② 울타리: 판 어디서 눌러도 된다. 열린 변 점을 누르면 그 변 미리보기.
    let dot: Side | null = null
    for (const side of open) {
      const [mx, my] = sideMid(pos, side)
      if (Math.hypot(mx - b.x, my - b.y) / b.k <= DOT_HIT_PX) dot = side
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const st = fencePressStart(dot)
    press.current = { kind: 'fence', id: e.pointerId, x0: e.clientX, y0: e.clientY, st }
    showSide(st.side)
  }
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'hop') {
      pr.st = hopPressMove(pr.st, dx, dy)
      return
    }
    pr.st = fencePressMove(pr.st, dx, dy)
    showSide(pr.st.side)
  }
  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    press.current = null
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'hop') {
      if (hopPressRelease(pr.st, dx, dy) === 'tap') {
        setPending(pr.cell)
        if (dailyHint && pr.cell !== dailyHint.to) setHintShown(false)
        // 뛰기(화면만): 출발 칸 → 고른 칸 포물선, 착지 찌그러짐. 소리는 뜰 때 뿅 + 내려앉는 시각에 퐁
        setFeel({ hop: { from: s.pos, key: ++feelKey.current } })
        sfx?.unlock()
        sfx?.play('hop', { landAt: reducedRef.current ? 0 : (FEEL.squashMs + hopMotion(s.pos, pr.cell).flightMs) / 1000 })
        sfx?.buzz(10)
      }
      return
    }
    const side = fencePressMove(pr.st, dx, dy).side
    setPreview(null)
    setBlocked(null)
    if (side === null || !open.includes(side) || pending === null) return // 취소·막힌 변
    const fence = cellSides(p.n, pending)[side]!
    const next = applyMove(s, { to: pending, fence })
    const turns = hist.length
    setHist([...hist, next])
    setPending(null)
    setHintShown(false)
    // 울타리(화면만): 말뚝이 떨어지고 통나무·덩굴이 자라며 흙먼지, 톡
    setFeel((f) => ({ hop: f.hop, grow: { edge: fence, key: ++feelKey.current } }))
    sfx?.unlock()
    sfx?.play('fence')
    sfx?.buzz(15)
    if (hopGoal(p, next)) setClear(onSolved?.(turns) ?? null)
    else if (turns >= p.turns || legalMoves(p, next).length === 0) onFailed?.()
  }
  const onCancel = () => {
    press.current = null
    setPreview(null)
    setBlocked(null)
  }

  // 실패 화면: 목표까지 더 필요한 울타리(최소 절단)·새는 길
  const report = useMemo(() => (lost ? cutReport(p, s) : null), [lost, p, s])
  const cut = report?.cut ?? null
  const leaks = useMemo(() => (lost ? leakPaths(p, s) : []), [lost, p, s])
  const fail = report ? failCopy(report, stuck, leaks.length) : null
  const mine = useMemo(() => {
    if (!won) return []
    const reg = regions(p.n, s.fences)
    return Array.from({ length: p.n * p.n }, (_, c) => c).filter((c) => reg[c] === reg[s.pos])
  }, [won, p, s])

  const view: BoardView = {
    puzzle: p,
    pos,
    fences: s.fences,
    face: won ? 'happy' : lost ? 'sad' : 'wave',
    reach,
    mine,
    // 미리보기 중에는 고른 변 하나만(다른 열린 변 점이 함께 보이면 두 변이 서는 것처럼 읽힌다 — #289 혹평 6)
    open: over || preview !== null ? [] : open,
    preview,
    bad: lost ? p.weeds.filter((w) => leaks.some((l) => l[0] === w)) : [],
    leaks,
    cut: cut ?? [],
    hint: activeHint,
    fx: {
      calm: reduced,
      hop: feel.hop,
      grow: feel.grow,
      bump: feel.bump,
      finale: over ? { kind: won ? 'win' : 'lose', fewest, wave } : undefined,
    },
  }

  const title = mode === 'trial' ? 'Try it · 1 turn' : mode === 'daily' ? `Daily garden #${no}` : `Garden ${no} of ${GARDEN_SET.length}`
  const sub = won ? 'Solved' : lost ? 'Out of turns' : (note ?? GOAL_LINE)
  const idx = (no ?? 1) - 1
  const last = idx === GARDEN_SET.length - 1
  const turnLabel = won ? `${used} ${used === 1 ? 'turn' : 'turns'}` : lost ? `${used} of ${p.turns} turns used` : `Turn ${used + 1} of ${p.turns} · fewest ${min}`
  const canUndo = !won && (pending !== null || hist.length > 1)
  // 데스크톱 키보드 단축키(비침투형): 입력 필드 포커스 무시, 모달/피커 열림 시 Escape만 처리.
  const keyActions = useRef({ undo, reset, sound, canUndo, lost, over, picker, showSheet })
  keyActions.current = { undo, reset, sound, canUndo, lost, over, picker, showSheet }
  useEffect(() => {
    if (!active || typeof window === 'undefined') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      const a = keyActions.current
      if (a.picker) {
        if (e.key === 'Escape') {
          e.preventDefault()
          setPicker(false)
        }
        return
      }
      if (a.showSheet || document.querySelector('[aria-modal="true"]')) return
      if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
        if (a.canUndo && !a.lost) {
          e.preventDefault()
          a.sound?.sfx.unlock()
          a.undo()
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (!a.over) {
          e.preventDefault()
          a.reset()
        }
      } else if (e.key === 'm' || e.key === 'M') {
        if (a.sound) {
          e.preventDefault()
          a.sound.onMute()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active])
  const share = no === undefined ? '' : mode === 'daily' ? dailyHintShareLine(no, used, min, hintUsed) : resultLine(no, used, min)
  let strip: React.ReactNode
  if (mode === 'play' && prog) strip = <GardenStrip prog={prog} cur={idx} extra={extra} />
  else if (mode === 'daily' && daily && onDone) strip = <DailyStrip date={daily.date} best={over ? null : daily.best} onBack={onDone} />

  // 판이 끝난 순간 안내 줄 자리에 한 줄 상태(같은 높이 — 폰에서 판이 위로 뛰지 않게). 화면 읽기 프로그램엔 시트를 기다리지 않고 바로 알린다.
  const status = won
    ? fewest
      ? `Fewest possible — ${used} ${used === 1 ? 'turn' : 'turns'}!`
      : `Fenced in ${used} turns · fewest is ${min}`
    : cut === null // 실패 시트 제목(failCopy)과 같은 갈래 — 상태 줄과 시트가 다른 까닭을 말하지 않게(카드 621)
      ? stuck
        ? 'Mallang is boxed in — no hop left'
        : report?.reason === 'overCap'
          ? leaks.length > 1
            ? 'Burrs still reach Mallang'
            : 'A burr still reaches Mallang'
          : 'A flower is fenced off'
      : cut.length === 1
        ? 'So close — a burr gets through'
        : `${cut.length} fences short — burrs get through`

  return (
    <section tabIndex={-1} className={`scroll-mt-20 ${PLAY_GRID} focus:outline-none`} data-over={over ? 'true' : undefined} aria-label={mode === 'play' ? `Fence Garden #${no}` : title} data-testid={mode === 'trial' ? 'fg-trial' : mode === 'daily' ? 'fg-daily' : 'fg-play'}>
      <TopBar
        title={title}
        sub={sub}
        strip={strip}
        onTitle={mode === 'play' && onPick ? () => setPicker(true) : undefined}
        right={
          <>
            {canUndo && !lost && (
              <button type="button" className={PILL} onClick={undo}>
                ↶ Undo
              </button>
            )}
            {sound && <SoundToggle muted={sound.muted} onClick={sound.onMute} />}
            <button type="button" className={PILL} onClick={onHelp} aria-label="How to play">
              ?
            </button>
          </>
        }
      />
      <TurnDots used={used} limit={p.turns} min={min} label={turnLabel} />
      {!over &&
        (activeHint ? (
          <DailyHintStatus hint={activeHint} start={p.start} className={AT_GUIDE} />
        ) : phase === 'hop' ? (
          <Guide n={1} text="Tap a blue tile to hop" inline="or Mallang to stay" />
        ) : (
          <Guide
            n={2}
            text="Drag toward a side, let go to build"
            sub={blocked !== null ? `The ${SIDE_NAMES[blocked]} side is already closed.` : preview !== null ? `Let go to fence the ${SIDE_NAMES[preview]} side · slide back to cancel` : 'Slide back to where you pressed to cancel.'}
          />
        ))}
      {over && (
        <p role="status" data-testid="fg-status" data-result={won ? (fewest ? 'fewest' : 'win') : 'lose'} className={`my-2 flex min-h-10 items-center gap-2 text-[15px] font-extrabold leading-tight ${AT_GUIDE}`}>
          {/* 아이콘은 글자(✿·✕) 대신 그림 — 웹 글꼴에 없는 글자는 판 끝 순간에 대체 글꼴 찾기로 한 프레임을 길게 만든다(카드 768 성능) */}
          <span aria-hidden className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full border-2 border-garden-ink ${won ? 'bg-garden-sun' : 'bg-garden-apricot'}`}>
            <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
              {won ? (
                <>
                  {[0, 72, 144, 216, 288].map((r) => (
                    <ellipse key={r} cx={8} cy={4.2} rx={2.6} ry={3.4} fill="currentColor" stroke="none" transform={`rotate(${r} 8 8)`} />
                  ))}
                  <circle cx={8} cy={8} r={2.2} fill="#fff6d6" stroke="none" />
                </>
              ) : (
                <path d="M4 4 L12 12 M12 4 L4 12" />
              )}
            </svg>
          </span>
          {status}
        </p>
      )}
      <GardenBoard
        ref={svgRef}
        view={view}
        label={mode === 'trial' ? 'Try-it garden' : mode === 'daily' ? `Daily garden #${no} board` : `Fence Garden #${no} board`}
        className={`${BOARD_FIT} ${AT_BOARD} touch-none select-none`}
        style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
        data-phase={over ? 'over' : phase}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onLostPointerCapture={(e) => {
          // 떼기(onUp) 뒤에도 불린다 — 아직 누름이 남아 있을 때만 취소
          if (press.current?.id === e.pointerId) onCancel()
        }}
      />
      {!over && (
        <div className={`mt-3 flex flex-wrap justify-center gap-2.5 md:mt-1 md:justify-start ${AT_RESTART}`}>
          <button type="button" className={`${BTN} min-w-[120px]`} onClick={reset}>
            ↺ Restart
          </button>
          {mode === 'daily' && (daily?.losses ?? 0) >= 2 && used === 0 && (
            <DailyHintButton shown={hintShown} onShow={() => { setHintShown(true); setHintUsed(true) }} />
          )}
        </div>
      )}

      {/* 결과·실패 시트는 연출(sheetDelayMs) 뒤에 뜬다. 판 고르기를 여는 동안은 그 시트만(둘 다 같은 자리). */}
      {won && showSheet && !picker && (
        <Sheet label="Result" board={svgRef} calm={reduced}>
          {mode === 'trial' ? (
            <>
              <h3 className="text-2xl font-black">That&apos;s the whole game</h3>
              <p className="mt-1 text-[15px] font-bold">Flowers in, burrs out — in {used} turn{used === 1 ? '' : 's'}.</p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <button type="button" className={`${BTN} flex-1`} onClick={reset}>
                  Again
                </button>
                <button type="button" className={`${BTN_MAIN} flex-[2] md:order-first md:basis-full`} onClick={onDone}>
                  {toDaily ? "To today's garden →" : 'To the gardens →'}
                </button>
              </div>
            </>
          ) : mode === 'daily' ? (
            <DailyResult no={no ?? 1} date={daily?.date ?? ''} used={used} min={min} clear={clear} share={share} onAgain={reset} onBack={onDone} />
          ) : (
            <>
              <div className="flex items-end justify-between gap-2 md:flex-col md:items-start md:gap-1">
                <div>
                  <h3 className="text-2xl font-black">Garden #{no} fenced</h3>
                  <p className="text-sm font-bold text-garden-leaf-text">{used <= min ? 'Same as the fewest possible' : `Fewest is ${min} — can you match it?`}</p>
                  {clear?.prevBest != null && (
                    <p className="text-sm font-bold text-garden-ink-soft" data-testid="fg-best">
                      {clear.newBest ? `New best · was ${clear.prevBest}` : `Your best: ${clear.prevBest} turns`}
                    </p>
                  )}
                </div>
                <p className={`text-[44px] font-black leading-none ${used <= min ? 'text-garden-leaf-text' : 'text-garden-coral'}`}>
                  {used}
                  <span className="text-lg text-garden-ink"> {used === 1 ? 'turn' : 'turns'}</span>
                </p>
              </div>
              <p className="my-2.5 rounded-xl border-2 border-garden-ink bg-garden-paper px-3 py-2 font-mono text-sm font-bold" data-testid="fg-share">
                {share}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  className={`${BTN} flex-1 px-2`}
                  onClick={async () => {
                    const ok = await copyText(share)
                    setCopied(ok)
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
                  {copied ? 'Result copied to clipboard.' : ''}
                </span>
                <button type="button" className={`${BTN} flex-1 px-2`} onClick={reset}>
                  Again
                </button>
                {last ? (
                  <button type="button" className={`${BTN_MAIN} flex-[1.6] px-2 md:order-first md:basis-full`} onClick={() => setPicker(true)}>
                    All gardens
                  </button>
                ) : (
                  <button type="button" className={`${BTN_MAIN} flex-[1.6] px-2 md:order-first md:basis-full`} onClick={() => onPick?.(idx + 1)}>
                    Next garden
                  </button>
                )}
              </div>
              {last && <p className="mt-3 text-center text-[15px] font-black text-garden-leaf-text">All 12 gardens fenced. Try to match the fewest in each one.</p>}
            </>
          )}
        </Sheet>
      )}
      {lost && showSheet && (
        <Sheet label="Out of turns" board={svgRef} calm={reduced}>
          <h3 className="text-2xl font-black">{fail?.title}</h3>
          <p className="mt-1 text-[15px] font-bold">{fail?.body}</p>
          <p className="mb-3 mt-1 text-sm font-bold text-garden-ink-soft">Fewest here: {min} turns.</p>
          <div className="flex gap-2.5">
            {hist.length > 1 && (
              <button type="button" className={`${BTN} flex-1 whitespace-nowrap`} onClick={undo}>
                ↶ Undo 1
              </button>
            )}
            <button type="button" className={`${BTN_MAIN} flex-[2]`} onClick={reset}>
              Try again
            </button>
          </div>
          {mode === 'trial' && (
            <button type="button" className="mt-1 -mb-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl text-center text-[13px] font-bold text-garden-ink-soft underline" onClick={onDone}>
              {toDaily ? "Skip to today's garden" : 'Skip to the gardens'}
            </button>
          )}
        </Sheet>
      )}
      {picker && prog && onPick && (
        <GardenPicker
          prog={prog}
          cur={idx}
          onClose={() => setPicker(false)}
          onPick={(j) => {
            setPicker(false)
            if (j !== idx) onPick(j)
          }}
        />
      )}
    </section>
  )
}

/**
 * 12판 진행 띠(턴 원과 모양을 다르게 — 짧은 막대): 깬 판 = 잎색, 지금 판 = 해바라기, 열린 판 = 크림, 잠긴 판 = 흐린 막대. extra = 오른쪽 'Today'.
 * 좁은 폰에서 Today 칩(연속·남은 시간)이 길어지면 칩은 그대로 두고 막대가 줄어든다(최소 6px — 가로 넘침 0).
 */
function GardenStrip({ prog, cur, extra }: { prog: GardenProgress; cur: number; extra?: React.ReactNode }) {
  const done = prog.best.filter((b) => b !== null).length
  const bars = (
    <span className="flex min-w-0 items-center gap-1" data-testid="fg-strip" aria-label={`${done} of ${GARDEN_SET.length} gardens fenced`} role="img">
      {GARDEN_SET.map((g, j) => (
        <span
          key={g.no}
          data-garden-dot={j}
          data-state={j === cur ? 'current' : prog.best[j] !== null ? 'done' : isOpen(prog, j) ? 'open' : 'locked'}
          className={`h-[7px] w-[14px] min-w-[6px] shrink rounded-full min-[400px]:w-[18px] ${
            j === cur ? 'h-[9px] border-2 border-garden-ink bg-garden-sun' : prog.best[j] !== null ? 'border-2 border-garden-ink bg-garden-leaf' : isOpen(prog, j) ? 'border-2 border-garden-ink bg-garden-cream' : 'bg-garden-ink/20'
          }`}
        />
      ))}
    </span>
  )
  return (
    <div className="mt-1 flex min-h-11 md:min-h-9 items-center justify-between gap-2">
      {bars}
      {extra}
    </div>
  )
}

/**
 * 오늘의 정원 버튼('Today' — 사이트 머리의 'Daily puzzles'와 이름을 나눔): 안 깼으면 해바라기 칩 + 점, 깼으면 'Today ✓ · 9h 37m'(다음 판까지).
 * 연속이 2일 이상이면 칩 앞에 '☀3d'(D-1202-12 ⑥ — 진입 화면의 연속 한 곳, 결과 띠와 합쳐 최대 2곳).
 */
function TodayChip({ done, next, streak, opens, onClick }: { done: boolean; next: string; streak: number; opens?: string; onClick: () => void }) {
  if (opens !== undefined) {
    // EPOCH 전: 누를 수 없는 안내 칩(여는 날·남은 시간). 연속·완료 표시 없음.
    return (
      <button
        type="button"
        disabled
        data-testid="fg-today"
        data-open="false"
        aria-label={`Daily garden opens ${shortDate(DAILY_EPOCH)} at 00:00 UTC${opens.startsWith('in ') ? ` — ${opens}` : ''}.`}
        className="inline-flex min-h-11 md:min-h-9 shrink-0 items-center rounded-full border-2 border-dashed border-garden-ink/60 bg-garden-cream px-3 text-[13px] font-extrabold tabular-nums text-garden-ink/80"
      >
        Opens {opens}
      </button>
    )
  }
  const showStreak = streak >= 2
  const streakText = showStreak ? ` ${streak}-day streak${done ? '' : ' — play today to keep it'}.` : ''
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="fg-today"
      data-done={done ? 'true' : 'false'}
      data-open="true"
      aria-label={(done ? `Today’s garden solved — next garden in ${next}. Play again.` : 'Today’s garden — new.') + streakText}
      className={`relative inline-flex min-h-11 md:min-h-9 shrink-0 items-center gap-1 rounded-full border-2 border-garden-ink px-3 text-[13px] font-extrabold tabular-nums text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none ${done ? 'bg-garden-clover' : 'bg-garden-sun'}`}
    >
      {showStreak && (
        <span data-testid="fg-chip-streak" className="-ml-1 rounded-full bg-garden-cream/80 px-1.5">
          ☀{streak}d
        </span>
      )}
      {done ? `Today ✓ · ${next}` : 'Today'}
      {!done && <span aria-hidden className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-garden-ink bg-garden-coral" />}
    </button>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
/** 'YYYY-MM-DD' → 'Dec 2'. */
function shortDate(date: string): string {
  const m = Number(date.slice(5, 7))
  return `${MONTHS[m - 1] ?? ''} ${Number(date.slice(8, 10))}`
}

/** 오늘의 정원 머리 띠(D-1202-04 ⑥): 'Daily · Dec 3' 리본으로 세트 판과 구분 + 세트로 돌아가기. 연속은 여기 두지 않는다(①). */
function DailyStrip({ date, best, onBack }: { date: string; best: number | null; onBack: () => void }) {
  return (
    <div className="mt-1 flex min-h-11 md:min-h-9 items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2 text-[13px] font-extrabold">
        <span
          data-testid="fg-daily-ribbon"
          className="shrink-0 rounded-l-md border-y-2 border-l-2 border-garden-ink bg-garden-sun py-0.5 pl-2.5 pr-4 [clip-path:polygon(0_0,100%_0,calc(100%-9px)_50%,100%_100%,0_100%)]"
        >
          Daily · {shortDate(date)}
        </span>
        {best !== null && <span className="truncate text-garden-ink-soft">best {best}</span>}
      </span>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 md:min-h-9 shrink-0 items-center rounded-full border-2 border-garden-ink bg-garden-cream px-3 text-[13px] font-extrabold text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none"
      >
        ← 12 gardens
      </button>
    </div>
  )
}

/** 오늘의 정원 결과: 턴·최소, 연속(이 띠 한 곳만), 공유 한 줄, 다음 판까지(분 시계로 실제 감소, 자정 넘으면 새 판 안내). */
/** 공유 글 둘째 줄 — 게임 주소(기존 공유 URL 그대로, 쿼리 없음). */
const SHARE_URL = `${siteConfig.url}/${SLUG}`

function DailyResult({ no, date, used, min, clear, share, onAgain, onBack }: { no: number; date: string; used: number; min: number; clear: ClearInfo | null; share: string; onAgain: () => void; onBack?: () => void }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const now = useMinuteClock()
  const nav = useGameNav()
  const { garden, leadDone } = useTodayLead()
  const dailySet = dailySetSummary(garden, leadDone)
  const rolled = new Date(now).toISOString().slice(0, 10) !== date
  const next = rolled ? 'New garden ready' : `next garden in ${nextDailyLeft(now)}`
  const streak = clear?.streak ?? 0
  return (
    <div className="relative">
      <CelebrationBurst active count={48} />
      <div className="flex items-end justify-between gap-2 md:flex-col md:items-start md:gap-1">
        <div>
          <h3 className="text-2xl font-black">Daily #{no} fenced</h3>
          <p className="text-sm font-bold text-garden-leaf-text">{used <= min ? 'Perfect — the fewest possible' : `Fewest is ${min} — can you match it?`}</p>
          {clear?.prevBest != null && (
            <p className="text-sm font-bold text-garden-ink-soft" data-testid="fg-best">
              {clear.newBest ? `New best today · was ${clear.prevBest}` : `Today’s best: ${clear.prevBest} turns`}
            </p>
          )}
        </div>
        <p className={`text-[44px] font-black leading-none ${used <= min ? 'text-garden-leaf-text' : 'text-garden-coral'}`}>
          {used}
          <span className="text-lg text-garden-ink"> {used === 1 ? 'turn' : 'turns'}</span>
        </p>
      </div>
      {streak > 0 && (
        <p className="mt-2 flex items-center gap-2 rounded-xl bg-garden-sun/40 px-3 py-1.5 text-[15px] font-black" data-testid="fg-streak">
          <span aria-hidden>☀</span>
          {streak}-day streak
          <span className="ml-auto text-[13px] font-bold tabular-nums text-garden-ink-soft" data-testid="fg-next">{next}</span>
        </p>
      )}
      <div className="my-3 rounded-xl border-2 border-garden-ink bg-garden-paper px-3 py-2.5 text-[15px] font-extrabold leading-snug md:my-2">
        <p data-testid="fg-share">{share}</p>
        <p className="text-[13px] font-bold text-garden-ink-soft">{SHARE_URL.replace(/^https:\/\//, '')}</p>
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          className={`${BTN_MAIN} flex-[1.6] px-2`}
          onClick={async () => {
            const ok = await copyText(`${share}\n${SHARE_URL}`)
            setCopyState(ok ? 'copied' : 'failed')
          }}
        >
          {copyState === 'copied' ? 'Copied ✓' : copyState === 'failed' ? 'Copy failed — retry' : 'Copy result'}
        </button>
        <button type="button" className={`${BTN} flex-1 px-2`} onClick={onBack}>
          12 gardens
        </button>
      </div>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="fg-share-status">
        {copyState === 'copied' ? 'Daily result copied to clipboard.' : copyState === 'failed' ? 'Clipboard blocked. Please select and copy above.' : ''}
      </span>
      {nav.slug && (
        <div className="mt-2.5 rounded-xl border-2 border-garden-ink/80 bg-garden-paper px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-extrabold text-garden-ink-soft" data-testid="fg-daily-set">
            <span>Today’s Daily Set: {dailySet.completed}/{dailySet.total}</span>
            <span className="flex items-center gap-1" aria-hidden="true">
              {dailySet.slots.map((slot) => (
                <span
                  key={slot.slug}
                  className={`block h-2.5 w-2.5 rounded-full border border-garden-ink ${slot.done ? 'bg-garden-leaf' : 'bg-garden-cream-2'}`}
                />
              ))}
            </span>
          </div>
          {nav.picks.today && nav.nextHref && nav.nextTitle ? (
            <Link
              href={nav.nextHref}
              onClick={() => sendHit(SLUG, 'next_ovl')}
              data-testid="fg-next-daily"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-garden-ink bg-garden-cream px-3 text-sm font-black text-garden-ink shadow-garden-button active:translate-y-[2px] active:shadow-none"
            >
              Next Daily: {stripTodayPrefix(nav.nextTitle)} →
            </Link>
          ) : (
            <>
              <p data-testid="fg-all-dailies-done" className="mb-1.5 text-center text-xs font-extrabold text-garden-leaf-text">
                All dailies complete — see you tomorrow!
              </p>
              <Link
                href="/daily"
                data-testid="fg-next-daily"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-garden-ink bg-garden-cream px-3 text-sm font-black text-garden-ink shadow-garden-button active:translate-y-[2px] active:shadow-none"
              >
                More daily puzzles →
              </Link>
            </>
          )}
        </div>
      )}
      <button type="button" className="mt-1 -mb-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl text-center text-[13px] font-bold text-garden-ink-soft underline" onClick={onAgain}>
        Practice again (today’s best stays)
      </button>
    </div>
  )
}

/** 판 고르기: 열린 판만 누를 수 있다. 칸에 판 번호와 최고 턴(없으면 최소). */
function GardenPicker({ prog, cur, onClose, onPick }: { prog: GardenProgress; cur: number; onClose: () => void; onPick: (j: number) => void }) {
  return (
    <Sheet label="Gardens">
      <div className="flex items-center justify-between">
        <h3 className="text-2xl font-black">Gardens</h3>
        <button type="button" className={PILL} onClick={onClose} aria-label="Close garden list">
          ✕
        </button>
      </div>
      <p className="mt-1 text-sm font-bold text-garden-ink-soft">Solve a garden to open the next one.</p>
      <ol className="mt-3 grid grid-cols-4 gap-2" data-testid="fg-picker">
        {GARDEN_SET.map((g, j) => {
          const open = isOpen(prog, j)
          const best = prog.best[j]
          return (
            <li key={g.no}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onPick(j)}
                aria-current={j === cur ? 'true' : undefined}
                aria-label={open ? `Garden ${g.no}${best !== null ? `, best ${best} turns` : ''}` : `Garden ${g.no}, locked`}
                className={`flex min-h-14 w-full flex-col items-center justify-center rounded-xl border-2 text-garden-ink ${
                  !open ? 'border-garden-ink/30 bg-garden-cream-2 text-garden-ink-soft' : `border-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none ${j === cur ? 'bg-garden-sun' : best !== null ? 'bg-garden-clover' : 'bg-garden-cream'}`
                }`}
              >
                <span className="text-lg font-black leading-none">{g.no}</span>
                <span className="text-[13px] font-bold leading-tight">{!open ? <span aria-hidden>🔒</span> : best !== null ? `best ${best}` : `fewest ${g.min}`}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </Sheet>
  )
}

/** 사이트 머리(폰 56px) + 여유 — 시트를 피해 판을 올릴 때 판 위가 이 밑으로 들어가지 않게. */
const HEAD_PX = 64
/** md 이상: 판 묶음(section) 위끝이 사이트 머리 밑으로 들어가지 않는 선 — 예전 section scroll-mt-20(80px)과 같다(D-1202-04 ⑤). */
const MD_HEAD_PX = 80
/** 판 아래끝과 시트 위끝 사이 */
const SHEET_GAP = 8

/**
 * 결과·실패·판 고르기 시트. 폰은 아래에서 올라오는 시트, md 이상은 오른쪽 칸 맨 아래(줄 5)의 카드.
 * 폰(카드 768 D4): 시트가 방금 끝낸 판의 아랫줄을 덮지 않게, 판 아래끝이 시트 위끝보다 아래면 그만큼 문서를 올린다
 * (판 위가 사이트 머리 밑으로 들어가지 않는 만큼까지 — 390×844·360×740 모두 판 전체가 시트 위에 남는다).
 * md 이상: 판과 나란히 서서 보통 스크롤 0(끝나는 순간 판 이동 0, 전에는 판 묶음 맨 위로 스크롤해 화면이 뛰었다). 낮은 화면에서 카드 아래가 잘리면
 * 잘린 만큼 올리되 판 묶음 위끝은 MD_HEAD_PX 밑으로 안 넣는다.
 */
function Sheet({ label, children, board, calm = false }: { label: string; children: React.ReactNode; board?: RefObject<SVGSVGElement | null>; calm?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof window === 'undefined') return
    const behavior: ScrollBehavior = calm ? 'auto' : 'smooth'
    if (window.matchMedia?.('(min-width: 768px)').matches) {
      // 낮은 화면에서 카드 아래가 잘리면 잘린 만큼만 올리되, 판 묶음 머리(제목·진행 띠)가 사이트 머리 밑으로 들어가지 않게
      const section = el.closest('section')?.getBoundingClientRect().top ?? 0
      const by = Math.min(el.getBoundingClientRect().bottom + SHEET_GAP - window.innerHeight, section - MD_HEAD_PX)
      if (by > 0) window.scrollBy?.({ top: by, behavior })
      return
    }
    const b = board?.current?.getBoundingClientRect()
    if (!b || !el.offsetHeight) return
    // 시트는 fixed bottom-0 — 올라오는 중(transform)에도 위끝 = 화면 높이 − 시트 높이
    const by = Math.min(b.bottom + SHEET_GAP - (window.innerHeight - el.offsetHeight), b.top - HEAD_PX)
    if (by > 0) window.scrollBy?.({ top: by, behavior })
  }, [board, calm])
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className={`fg-sheet-in fixed inset-x-0 bottom-0 z-[44] mx-auto w-full max-w-[440px] rounded-t-3xl border-t-[3px] border-garden-ink bg-garden-cream px-4 pb-4 pt-3.5 shadow-garden-sheet md:static md:mt-2 md:self-start md:rounded-3xl md:border-[3px] md:pb-4 md:shadow-garden-island ${AT_RESULT}`}
    >
      {children}
    </div>
  )
}
