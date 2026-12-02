'use client'

/**
 * Sprout Sums — 말랑이의 화단(화분 10개, 3-4-3 벌집)에서 맞닿은 화분 3개를 덩굴로 이어 오늘의 꽃 수를 만든다(#383·#388).
 * 규칙·엔진: src/lib/games/sproutsums/. 진행·저장 형식·/tools 날짜 지정: play.ts.
 * 입력: 화분 탭 3번 또는 누른 채 화분 위로 끌기. 고른 화분을 다시 누르면 취소.
 * 1판 범위(D-1202-19 4): 데일리만(연습 없음). 게임 화면 안 광고 없음.
 * 결과 시트는 이 게임 전용이다(공용 DailyResultSheet는 홈 '오늘의 정원' 3칸을 보여 줘 이 게임 결과와 모순 — 혹평 1차 3명 공통 [상]).
 * 공용 모듈은 그대로 쓴다: 연속(dailyStreak)·완료 기록(daily/result)·카운트다운(daily/countdown)·공유 태그(share).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ADJ, CELLS, MAX_WILTS, VINES, applyTag, isAdjacent, opSymbol, parseBoard, solve, type SproutBoard, type Tag, type Verdict } from '@/lib/games/sproutsums/engine'
import { DAILY_EPOCH, dailyBoard, dailyDifficulty, dailyIndex, dailyK, dailyNumber, dateAt, daysSinceEpoch, isDailyOpen, kAt, weekdayAt } from '@/lib/games/sproutsums/daily'
import {
  DAILY_KEY,
  STREAK_KEY,
  TRIAL_BOARDS,
  TUTORIAL_BOARD,
  TUTORIAL_KEY,
  TUTORIAL_RIGHT,
  TUTORIAL_WRONG,
  formatTime,
  freshProgress,
  mergeRecord,
  parseRecord,
  playVine,
  progressOn,
  storedIsAhead,
  resolveDay,
  shareText,
  wiltsOf,
  type DailyRecord,
  type DayChoice,
  type Progress,
  type Try,
} from '@/lib/games/sproutsums/play'
import { recordDoneInBrowser } from '@/lib/daily/result'
import { TOKENS, pathColor, potVisual, type VisualState } from './visual'
import { formatHMS, nextEditionLabel } from '@/lib/daily/countdown'
import { currentStreak, loadStreak, recordDailyStreak, saveStreak } from '@/lib/dailyStreak'
import { todayUTC } from '@/lib/dailyDate'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { tagShareUrl } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'

const SLUG = 'sprout-sums'
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const TUTORIAL = parseBoard(TUTORIAL_BOARD)
const EPOCH_MS = Date.parse(`${DAILY_EPOCH}T00:00:00Z`)

// 색(이 게임 한 곳). 흙 윤곽 · 크림 종이 · 테라코타 · 잎 · 꽃분홍. 틸·크림 #fff3dc 넓은 면 없음(D-1202-16).
const INK = '#5b3a1e'
const INK_DEEP = '#3a2410'
const INK_SOFT = '#7a5636'
const PAPER = '#fffaf0'
const BED = '#f6ead2'
const LEAF = '#7cc26a'
const BLOOM = INK_DEEP
const WRONG = '#b5452b'
const WRONG_TEXT = '#9a4a24'
const MISS_LETTERS = ['A', 'B', 'C', 'D'] as const

/** 화단 기하(판 너비 = 100 단위). 가운데 줄 4칸이 너비를 채운다. 벌집 세로 간격 = √3/2 × 칸 너비. */
const W = 25
const ROW_STEP = W * 0.866
const HEX_W = W * 0.92
const HEX_H = HEX_W * 1.1547
const BED_H = 2 * ROW_STEP + HEX_H + 2
export const potCenter = (k: number) => {
  const { row, col } = CELLS[k]
  return { x: row === 1 ? (col + 0.5) * W : (col + 1) * W, y: 1 + HEX_H / 2 + row * ROW_STEP }
}

type Flash = { kind: 'good' | 'bad' | 'info'; text: string } | null
type PotState = 'idle' | 'picked' | 'wrong' | 'wrongFound' | 'right' | 'found'
type Ending = { streak: number }

/** 고른 화분(1~3개)을 읽기 순서로 계산한 중간값들. ÷가 안 나눠지면 거기서 끊긴다. */
export function partialSteps(start: number, tags: readonly Tag[], cells: readonly number[]): { cells: number[]; steps: number[] } {
  const sorted = [...cells].sort((a, b) => a - b)
  const steps: number[] = []
  let acc = start
  for (const c of sorted) {
    const next = applyTag(acc, tags[c])
    if (next === null) break
    acc = next
    steps.push(acc)
  }
  return { cells: sorted, steps }
}

/** 남은 시간: 하루 이상이면 '1d 21h', 아니면 hh:mm:ss. */
function untilLabel(ms: number): string {
  const s = Math.max(0, ms / 1000)
  return s >= 86_400 ? `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h` : formatHMS(s)
}

/** 놓친 덩굴 수에 맞춘 안내(6조: 2개인데 'A, B or C'). */
export function missedHint(n: number): string {
  if (n <= 1) return 'The vine you missed is shown on the bed.'
  const letters = MISS_LETTERS.slice(0, n)
  return `Tap ${letters.slice(0, -1).join(', ')} or ${letters[letters.length - 1]} to see each vine you missed.`
}

function kDifficulty(k: number): 'Easy' | 'Medium' | 'Hard' {
  return k <= 2 ? 'Easy' : k === 3 ? 'Medium' : 'Hard'
}

function tagText(t: Tag) {
  return `${opSymbol(t.op)}${t.n}`
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 저장 불가 — 판은 그대로 진행 */
  }
}

/** 열리기 전(EPOCH 이전) /tools에서 써 볼 날짜 — K=4·2·3 판을 고루(D-1202-19 3). */
const TEST_DAYS = [7, 2, 4].map((i) => dateAt(i)) // 리뷰 ① 지적 4: 출시일 #1 판(0번)은 열지 않는다 — K=4 표본은 다음 토요일(7번)

/**
 * allowDayOverride: /tools 비공개 경로만 true — `?day=YYYY-MM-DD`(그날 판)·`?trial`(풀 밖 시범 판).
 * 날짜 지정·시범 판은 저장·연속·분석 이벤트를 하지 않는다.
 */
export function SproutSums({ allowDayOverride = false }: { allowDayOverride?: boolean }) {
  const [choice, setChoice] = useState<DayChoice | null>(null)
  const [progress, setProgress] = useState<Progress>(freshProgress)
  const [startMs, setStartMs] = useState<number | null>(null)
  const [endMs, setEndMs] = useState<number | null>(null)
  const [sel, setSelState] = useState<number[]>([])
  const selRef = useRef<number[]>([])
  const setSel = (next: number[]) => {
    selRef.current = next
    setSelState(next)
  }
  const [locked, setLocked] = useState(false)
  const [last, setLast] = useState<Verdict | null>(null)
  const [flash, setFlash] = useState<Flash>(null)
  const [shake, setShake] = useState(0)
  const [tutorial, setTutorial] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [ending, setEnding] = useState<Ending | null>(null)
  const [clock, setClock] = useState('')
  const [newDay, setNewDay] = useState(false) // 리뷰 ② 지적 3: 결과 시트를 연 채 자정이 지남
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const [focusMiss, setFocusMiss] = useState<number | null>(0)
  const [trialIdx, setTrialIdx] = useState(0)
  const orderTold = useRef(false)
  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()
  const dragging = useRef(false)
  const busy = useRef(false)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const today = todayUTC()
    const c = resolveDay(window.location.search, today, allowDayOverride)
    setChoice(c)
    if (readStorage(TUTORIAL_KEY) !== '1') setTutorial(true)
    const rec = c.override ? null : progressOn(parseRecord(readStorage(DAILY_KEY)), today)
    if (rec && isDailyOpen(today)) {
      setProgress({ found: rec.found, tries: rec.tries, done: rec.done, won: rec.won })
      setStartMs(rec.startMs)
      setEndMs(rec.endMs)
      if (rec.done) {
        setEnding({ streak: currentStreak(loadStreak(STREAK_KEY), today) })
        setSheet(true)
      }
    }
    const t = timers.current
    return () => t.forEach((id) => window.clearTimeout(id))
  }, [allowDayOverride])

  const date = choice?.date ?? null
  const real = choice !== null && !choice.override // 실제 오늘 판(저장·연속·이벤트)
  const open = date !== null && (choice?.trial || choice?.override || isDailyOpen(date))
  const game = useMemo(() => {
    if (!choice || !date) return null
    if (choice.trial) {
      const t = TRIAL_BOARDS[trialIdx % TRIAL_BOARDS.length]
      return { board: parseBoard(t.board), k: t.k, label: `Sprout Sums · practice ${(trialIdx % TRIAL_BOARDS.length) + 1}/${TRIAL_BOARDS.length}`, difficulty: t.level ?? kDifficulty(t.k) }
    }
    return {
      board: dailyBoard(date),
      k: dailyK(date),
      label: `Sprout Sums · #${dailyNumber(date)} · ${WEEKDAYS[weekdayAt(dailyIndex(date))]}${choice.override ? ' · test day' : ''}`,
      difficulty: dailyDifficulty(date),
    }
  }, [choice, date, trialIdx])
  const solutions = useMemo(() => (game ? solve(game.board) : []), [game])

  // 카운트다운: 열리기 전 화면 · 결과 시트
  useEffect(() => {
    if (!choice || (open && !sheet)) return
    const tick = () => {
      const now = Date.now()
      setClock(now < EPOCH_MS ? untilLabel(EPOCH_MS - now) : nextEditionLabel(now))
      setNewDay(real && date !== null && new Date(now).toISOString().slice(0, 10) !== date)
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [choice, open, sheet, real, date])

  // 리뷰 ② 지적 1: 다른 탭이 저장하면(storage 이벤트) 이 탭 화면도 앞선 기록으로 맞춘다
  useEffect(() => {
    if (!real || !date) return
    const onStorage = (e: StorageEvent) => {
      if (e.key !== DAILY_KEY) return
      const stored = progressOn(parseRecord(e.newValue), date)
      setProgress((p) => {
        if (!stored || !storedIsAhead(stored, p)) return p
        setStartMs(stored.startMs)
        setEndMs(stored.endMs)
        if (stored.done) {
          setEnding({ streak: currentStreak(loadStreak(STREAK_KEY), todayUTC()) })
          setSheet(true)
        }
        return { found: stored.found, tries: stored.tries, done: stored.done, won: stored.won }
      })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [real, date])

  // 결과 시트 열림 = result_sheet(실제 오늘 판만)
  useEffect(() => {
    if (sheet && real) sendHit(SLUG, 'result_sheet')
  }, [sheet, real])

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, reducedRef.current ? Math.min(ms, 150) : ms))
  }

  /** 오늘 기록 저장: 다른 탭 기록을 다시 읽어 병합(덜 진행한 쪽이 덮지 못함). */
  const persist = useCallback(
    (p: Progress, s: number, e: number | null) => {
      if (!real || !date || !isDailyOpen(date)) return
      const next: DailyRecord = { date, ...p, startMs: s, endMs: e }
      const stored = parseRecord(readStorage(DAILY_KEY))
      const merged = mergeRecord(stored, next, todayUTC())
      if (merged && merged !== stored) writeStorage(DAILY_KEY, JSON.stringify(merged))
    },
    [real, date],
  )

  const finish = useCallback(
    (p: Progress) => {
      if (!date) return
      let streak = 0
      if (real) {
        const prev = loadStreak(STREAK_KEY)
        const bumped = recordDailyStreak(prev, date, todayUTC())
        if (bumped && bumped !== prev) saveStreak(STREAK_KEY, bumped)
        streak = bumped && bumped !== prev ? bumped.streak : currentStreak(prev, todayUTC())
        recordResult(SLUG, { won: p.won, bucket: p.won ? wiltsOf(p) : 'X' })
        recordDoneInBrowser({ slug: SLUG, day: date, primary: { label: 'vines found', value: p.found.length }, secondary: { label: 'wilts', value: `${wiltsOf(p)}/${MAX_WILTS}` } })
      }
      setEnding({ streak })
      play(p.won ? 'win' : 'lose')
      later(() => setSheet(true), p.won ? 1100 : 1600)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [date, real, play],
  )

  const submit = useCallback(
    (cells: number[]) => {
      if (!game || progress.done) return
      // 리뷰 ① 지적 1: 판정 직전 저장소를 다시 읽는다 — 다른 탭이 이미 더 진행했거나 끝냈으면 그 기록을 따르고 이 판정은 버린다.
      if (real && date) {
        const stored = progressOn(parseRecord(readStorage(DAILY_KEY)), date)
        if (stored && storedIsAhead(stored, progress)) {
          setProgress({ found: stored.found, tries: stored.tries, done: stored.done, won: stored.won })
          setStartMs(stored.startMs)
          setEndMs(stored.endMs)
          setSel([])
          setFlash({ kind: 'info', text: 'Updated from another tab.' })
          if (stored.done) {
            setEnding({ streak: currentStreak(loadStreak(STREAK_KEY), todayUTC()) })
            setSheet(true)
          }
          return
        }
      }
      const { progress: next, verdict } = playVine(game.board, game.k, progress, cells)
      busy.current = true
      setLocked(true)
      setLast(verdict)
      if (verdict.kind === 'not-vine') {
        play('error')
        setFlash({ kind: 'info', text: 'Those pots don’t touch — pick 3 neighbours.' })
        setShake((n) => n + 1)
      } else if (verdict.kind === 'again') {
        play('flip')
        setFlash({ kind: 'info', text: 'Already found — try another vine.' })
      } else if (verdict.kind === 'found') {
        play('match')
        const left = game.k - next.found.length
        setFlash({ kind: 'good', text: left ? `It sprouts! ${left} more to find.` : 'Every vine found!' })
        if (real) sendHit(SLUG, 'sprout_found')
      } else {
        play('mismatch')
        const w = wiltsOf(next)
        const why =
          verdict.kind === 'no-divide'
            ? 'That doesn’t divide evenly.'
            : verdict.diff < 0
              ? `${verdict.eval.value} — ${-verdict.diff} short.`
              : `${verdict.eval.value} — ${verdict.diff} over.`
        setFlash({ kind: 'bad', text: `${why} A leaf wilts — ${MAX_WILTS - w} ${MAX_WILTS - w === 1 ? 'leaf' : 'leaves'} left.` })
        setShake((n) => n + 1)
        if (real) sendHit(SLUG, 'sprout_wilt')
      }
      if (verdict.kind !== 'not-vine' && verdict.kind !== 'again') {
        const s = startMs ?? Date.now()
        if (startMs === null) {
          setStartMs(s)
          if (real) sendHit(SLUG, 'sprout_start')
        }
        const e = next.done ? Date.now() : null
        if (e) setEndMs(e)
        setProgress(next)
        persist(next, s, e)
        if (next.done) finish(next)
      }
      later(
        () => {
          setSel([])
          setLast(null)
          if (next.done) setFlash(null) // 끝난 판: 마지막 판정 문구 대신 끝 안내
          busy.current = false
          setLocked(false)
        },
        verdict.kind === 'found' ? 700 : 1100,
      )
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, progress, startMs, real, persist, finish, play],
  )

  const addPot = useCallback(
    (k: number, toggle: boolean) => {
      if (busy.current || !game || progress.done) return
      const cur = selRef.current
      if (cur.includes(k)) {
        if (toggle) setSel(cur.filter((c) => c !== k))
        return
      }
      if (cur.length >= 3) return
      const next = [...cur, k]
      setSel(next)
      setFlash(null)
      // 계산 순서 안내(e5a1ccd, 4조): 위·왼쪽 화분을 나중에 고르면 배지 번호가 바뀐다는 것을 한 번 말해 준다
      if (next.length < 3 && cur.length > 0 && k < Math.max(...cur) && !orderTold.current) {
        orderTold.current = true
        setFlash({ kind: 'info', text: 'Numbers = water order: top pots first.' })
      }
      // 리뷰 ② 지적 2: ÷가 나누어떨어지지 않는 길이면 잎을 깎기 전에(3번째 화분 전) 알려 준다
      if (next.length < 3) {
        const ps = partialSteps(game.board.start, game.board.tags, next)
        if (ps.steps.length < ps.cells.length) setFlash({ kind: 'info', text: '÷ only works when it divides evenly — this vine would wilt a leaf.' })
      }
      play('move', { pitch: 1 + next.length * 0.18 })
      if (next.length === 3) submit(next)
    },
    [game, progress.done, play, submit],
  )

  const onBedMove = (e: ReactPointerEvent) => {
    if (!dragging.current) return
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pot]')
    if (el) addPot(Number(el.getAttribute('data-pot')), false)
  }
  const endDrag = () => {
    dragging.current = false
  }

  const closeTutorial = () => {
    writeStorage(TUTORIAL_KEY, '1')
    setTutorial(false)
  }

  const replayTrial = () => {
    setTrialIdx((i) => i + 1) // 다음 연습 판(같은 판 반복 금지)
    setFocusMiss(0)
    setProgress(freshProgress())
    setStartMs(null)
    setEndMs(null)
    setEnding(null)
    setSheet(false)
    setFlash(null)
    setSel([])
  }

  if (!choice || !game || !date) {
    return <div className="mx-auto aspect-[3/4] w-full max-w-[440px] rounded-[28px] sm:max-w-[520px]" style={{ background: BED }} data-testid="sprout-loading" />
  }

  if (!open) {
    return (
      <Frame>
        <div className="flex flex-col items-center gap-3 px-2 py-8 text-center" data-testid="sprout-closed">
          { }
          <span className="flex items-end gap-1" aria-hidden="true">
            {['sprout-pot-base', 'sprout-pot-found', 'sprout-pot-base'].map((n, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={`${ART}${n}.webp`} alt="" width={64} height={64} className={i === 1 ? 'h-20 w-20' : 'h-16 w-16'} />
            ))}
          </span>
          <p className="text-2xl font-black">Sprout Sums</p>
          <p className="text-lg font-black">The first garden opens soon</p>
          <p className="text-sm font-bold" style={{ color: INK_SOFT }}>
            Opens Dec 5 · 00:00 UTC ({new Date(EPOCH_MS).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })} your time)
          </p>
          <p className="text-3xl font-black tabular-nums" data-testid="sprout-opens-in">
            {clock}
          </p>
          {allowDayOverride && (
            <div className="mt-3 w-full rounded-[16px] border-2 border-dashed p-3" style={{ borderColor: '#a07a52' }} data-testid="sprout-test-days">
              <p className="mb-2 text-[12px] font-extrabold uppercase tracking-wide" style={{ color: INK_SOFT }}>
                Internal test page only
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {TEST_DAYS.map((d) => (
                  <a key={d} className={PILL} href={`?day=${d}`}>
                    {d.slice(5)} · {dailyDifficulty(d)}
                  </a>
                ))}
                <a className={PILL} href="?trial">
                  Trial garden
                </a>
              </div>
            </div>
          )}
        </div>
      </Frame>
    )
  }

  const { board, k } = game
  const wilts = wiltsOf(progress)
  const left = k - progress.found.length
  const missing = progress.done && !progress.won ? solutions.filter((v) => !progress.found.includes(v)) : []
  const calc = partialSteps(board.start, board.tags, sel)
  const judged = sel.length === 3 && last ? (last.kind === 'found' ? 'right' : last.kind === 'not-vine' || last.kind === 'again' ? 'picked' : 'wrong') : 'picked'
  const potState = (i: number): PotState => {
    if (sel.includes(i)) return judged
    if (progress.found.some((v) => VINES[v].includes(i))) return 'found'
    return 'idle'
  }
  const ms = startMs !== null && endMs !== null ? endMs - startMs : null
  const mode: 'daily' | 'trial' | 'test' = choice.trial ? 'trial' : choice.override ? 'test' : 'daily'

  const share = async () => {
    const text = shareText({ number: dailyNumber(date), k, tries: progress.tries, won: progress.won, found: progress.found.length, ms, streak: ending?.streak ?? 0 })
    const url = tagShareUrl(`${siteConfig.url}/${SLUG}`, 'native')
    let msg = 'Copied — paste it anywhere.'
    try {
      if (typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches) {
        await navigator.share({ text, url })
        msg = 'Shared. See you tomorrow!'
        sendHit(SLUG, 'share_native')
      } else {
        await navigator.clipboard.writeText(`${text}\n${url}`)
        sendHit(SLUG, 'share_copy')
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      msg = 'Could not share — try again.'
    }
    setShareMsg(msg)
    later(() => setShareMsg(null), 2500)
  }

  // 튜토리얼은 실제 판 위 덮개가 아니라 카드 자리에 띄운다(뒤 판의 다른 숫자와 헷갈리지 않게, 5조 지적)
  if (tutorial)
    return (
      <Frame>
        <Tutorial onClose={closeTutorial} />
      </Frame>
    )

  return (
    <Frame>
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="min-w-0 truncate text-[13px] font-extrabold uppercase tracking-wide" style={{ color: INK_SOFT }} data-testid="sprout-label">
          {game.label}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" className={PILL} onClick={() => setTutorial(true)} aria-label="How to play">
            ?
          </button>
          <button type="button" className={PILL} onClick={toggleMuted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted} data-testid="sprout-mute">
            <SpeakerIcon muted={muted} />
          </button>
        </div>
      </div>

      {/* 시작 수 → 오늘의 꽃 수 */}
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-1 rounded-[22px] border-2 px-3 py-2" style={{ borderColor: INK, background: PAPER, boxShadow: `0 3px 0 ${INK}` }}>
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${ART}sprout-can.webp`} alt="" width={44} height={44} className="h-11 w-11" />
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: INK_SOFT }}>
              Start
            </p>
            <p className="text-[38px] leading-none font-black tabular-nums" data-testid="sprout-start">
              {board.start}
            </p>
          </div>
        </div>
        <span className="text-2xl font-black text-[#a07a52]" aria-hidden="true">
          →
        </span>
        <div className="flex items-center justify-end gap-2">
          <div className="text-right">
            <p className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: INK_SOFT }}>
              Bloom
            </p>
            <p className="text-[38px] leading-none font-black tabular-nums" style={{ color: BLOOM }} data-testid="sprout-target">
              {board.target}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${ART}sprout-bloom.webp`} alt="" width={44} height={44} className="h-11 w-11" />
        </div>
      </div>

      {/* 난도 · 남은 답(○K) · 잎 3장 */}
      <div className="mt-2 flex items-center justify-between gap-2 px-1" aria-live="polite">
        <div className="flex shrink-0 items-center gap-0.5" data-testid="sprout-found" aria-label={`${game.difficulty} · ${k} to find · ${left} left`}>
          <span className="mr-1 whitespace-nowrap text-[13px] font-extrabold" data-testid="sprout-difficulty">
            {game.difficulty} · find {k}
          </span>
          <span className="sr-only">Vines</span>
          {Array.from({ length: k }, (_, i) => (
            <span
              key={i}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full"
              style={{ background: i < progress.found.length ? '#cfe8b8' : 'transparent', opacity: i < progress.found.length ? 1 : 0.5, filter: i < progress.found.length ? undefined : 'grayscale(1)', outline: i < progress.found.length ? undefined : `1.5px dashed ${INK}`, outlineOffset: -2 }}
              aria-hidden="true"
            >
              <FlowerIcon size={i < progress.found.length ? 22 : 20} />
            </span>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-0.5" data-testid="sprout-wilts" aria-label={`${wilts} of ${MAX_WILTS} leaves wilted`}>
          <span className="mr-0.5 text-[13px] font-extrabold tabular-nums" aria-hidden="true">
            Leaves {MAX_WILTS - wilts}/{MAX_WILTS}
          </span>
          {Array.from({ length: MAX_WILTS }, (_, i) => (
            <LeafIcon key={i} wilted={i >= MAX_WILTS - wilts} size={18} />
          ))}
        </div>
      </div>

      {/* 화단 */}
      <div
        className={`mt-2 select-none touch-none ${shake && !reducedRef.current ? 'sprout-shake' : ''}`}
        key={`bed-${shake}`}
        onPointerMove={onBedMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        data-testid="sprout-bed"
        data-garden-board
      >
        <div className="mx-auto w-full px-1 sm:max-w-[440px]">
        <Bed
          board={board}
          sel={sel}
          selTone={judged}
          found={progress.found}
          missing={missing}
          focus={focusMiss}
          potState={potState}
          potProps={(i) => ({
            'data-pot': i,
            'data-testid': `sprout-pot-${i}`,
            'aria-label': `Pot ${i + 1}: ${board.tags[i].op === 'x' ? 'times' : board.tags[i].op === '/' ? 'divide by' : board.tags[i].op === '-' ? 'minus' : 'plus'} ${board.tags[i].n}`,
            'aria-pressed': sel.includes(i),
            disabled: progress.done,
            onPointerDown: (e: ReactPointerEvent) => {
              e.preventDefault()
              dragging.current = true
              addPot(i, true)
            },
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                addPot(i, true)
              }
            },
          })}
        />
        </div>
      </div>

      {/* 리뷰 ② 지적 4: 끝난 판은 결과 버튼을 놓친 덩굴 목록 위에(1366×768 첫 화면 안) */}
      {progress.done && !sheet && ending && missing.length > 0 && (
        <div className="mt-2 flex justify-center">
          <button type="button" className={BTN_MAIN} onClick={() => setSheet(true)} data-testid="sprout-show-result">
            See my result
          </button>
        </div>
      )}
      {/* 계산 줄(물이 읽기 순서로 흐른다) — 끝난 판에서는 놓친 덩굴 목록 */}
      {missing.length > 0 ? (
        <MissedList board={board} missing={missing} focus={focusMiss} onFocus={(i) => setFocusMiss(i)} />
      ) : (
        <CalcLine start={board.start} target={board.target} tags={board.tags} cells={calc.cells} steps={calc.steps} tone={judged} done={progress.done} />
      )}
      <p
        className="mt-1 min-h-[1.5rem] text-center text-[16px] font-extrabold"
        style={{ color: flash?.kind === 'good' ? '#2f6b4f' : flash?.kind === 'bad' ? WRONG_TEXT : INK_SOFT }}
        role="status"
        data-testid="sprout-flash"
      >
        {flash?.text ??
          (progress.done
            ? progress.won
              ? wilts === 0
                ? 'Full bloom — every vine, no leaves lost!'
                : 'Every vine found!'
              : `${mode === 'daily' ? 'The garden rests today.' : 'Out of leaves.'} ${missedHint(missing.length)}`
            : progress.found.length === 0
              ? `Find ${k} ${k === 1 ? 'vine' : 'vines'} that make ${board.target}.`
              : `${left} more ${left === 1 ? 'vine' : 'vines'} to find.`)}
      </p>
      <div className="mt-1 flex min-h-11 flex-wrap justify-center gap-2">
        {!progress.done && (
          <button type="button" className={`${PILL} ${sel.length > 0 && !locked ? '' : 'invisible'}`} onClick={() => setSel([])} tabIndex={sel.length > 0 && !locked ? 0 : -1}>
            Clear
          </button>
        )}
        {progress.done && !sheet && ending && missing.length === 0 && (
          <button type="button" className={BTN_MAIN} onClick={() => setSheet(true)} data-testid="sprout-show-result">
            See my result
          </button>
        )}
      </div>

      {sheet && ending && (
        <ResultSheet
          mode={mode}
          number={dailyNumber(date)}
          won={progress.won}
          k={k}
          found={progress.found.length}
          tries={progress.tries}
          ms={ms}
          streak={ending.streak}
          clock={clock}
          beforeEpoch={Date.now() < EPOCH_MS}
          tomorrow={tomorrowLine(mode, date)}
          newDay={newDay}
          shareMsg={shareMsg}
          onShare={share}
          onReplay={mode === 'trial' ? replayTrial : undefined}
          onClose={() => setSheet(false)}
        />
      )}
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 조각
// ---------------------------------------------------------------------------

const BTN_BASE =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border-[2.5px] border-[#5b3a1e] px-4 text-base font-black text-[#5b3a1e] shadow-[0_4px_0_#5b3a1e] active:translate-y-[3px] active:shadow-none'
const BTN_MAIN = `${BTN_BASE} bg-[#e8b04a]`
const PILL =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#5b3a1e] bg-[#fffaf0] px-3 text-sm font-extrabold text-[#5b3a1e] shadow-[0_3px_0_#5b3a1e] active:translate-y-[2px] active:shadow-none'

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      className="relative mx-auto w-full max-w-[440px] rounded-[28px] border-[3px] p-3 sm:max-w-[520px] sm:p-5"
      style={{ borderColor: INK, background: BED, color: INK, boxShadow: `0 6px 0 ${INK}` }}
      data-testid="sprout-sums"
    >
      <style>{`
        @keyframes sprout-shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-5px)} 75%{transform:translateX(5px)} }
        .sprout-shake { animation: sprout-shake 200ms ease 2; }
        @keyframes sprout-pop { 0%{transform:scale(.6);opacity:0} 100%{transform:scale(1);opacity:1} }
        .sprout-pop { animation: sprout-pop 320ms cubic-bezier(.3,1.6,.5,1) both; }
        @keyframes sprout-guide { 0%,100%{filter:drop-shadow(0 0 3px #e0a43a) drop-shadow(0 0 1px #e0a43a)} 50%{filter:drop-shadow(0 0 7px #e0a43a) drop-shadow(0 0 2px #e0a43a)} }
        .sprout-guide { animation: sprout-guide 1.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .sprout-shake, .sprout-pop, .sprout-guide { animation: none } .sprout-guide { filter: drop-shadow(0 0 3px #f2c14e) } }
      `}</style>
      {children}
    </div>
  )
}

/** 화분 스프라이트(#402 생성, 시안 A 화풍 — 글자 0, 배경 투명). 고름·놓친 덩굴 강조는 코드(들어 올림·외곽선). */
const ART = '/art/sprout-sums/'
const outline = (c: string, w: number) => `drop-shadow(0 ${w}px 0 ${c}) drop-shadow(0 -${w}px 0 ${c}) drop-shadow(${w}px 0 0 ${c}) drop-shadow(-${w}px 0 0 ${c})`

/** 화분 하나 — 모양·색은 potVisual(state) 한 곳에서만 정한다(visual.ts 범례 표). 배지는 Bed가 맨 위 층에 그린다. */
function Pot({ tag, vs, small }: { tag: Tag; vs: VisualState; small?: boolean }) {
  const v = potVisual(vs)
  const w = small ? 2 : (v.ring?.width ?? 0)
  const filter = [v.gray ? 'grayscale(.7) brightness(1.05)' : '', v.ring ? outline(v.ring.color, small ? Math.min(2, w) : w) : '', v.outer ? outline(TOKENS.ink, 1.5) : ''].filter(Boolean).join(' ')
  return (
    <span
      className={`relative block h-full w-full transition-[transform,opacity] ${v.lift ? '-translate-y-[6px]' : ''}`}
      style={{ opacity: v.faded ? 0.72 : 1 }}
      data-visual={vs}
    >
      {!small && <span className="absolute bottom-[3%] left-1/2 h-[12%] w-[70%] -translate-x-1/2 rounded-[50%]" style={{ background: INK, opacity: 0.18 }} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${ART}${v.sprite}.webp`}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-x-0 top-[2%] h-[92%] w-full select-none object-contain"
        style={filter ? { filter } : undefined}
      />
      <span
        data-tag
        className={`absolute inset-x-[20%] top-[50%] flex h-[33%] -rotate-2 items-center justify-center rounded-[9px] border-2 font-black leading-none tabular-nums ${small ? 'text-[13px] border-[1.5px]' : 'text-[clamp(23px,6.6vw,28px)]'}`}
        style={{ borderColor: INK, background: PAPER, color: INK_DEEP }}
      >
        {tagText(tag)}
      </span>
    </span>
  )
}

/** 찾은 덩굴: 맞닿은 두 화분 사이마다 잎 덩굴 그림(화분 위 층, 두 화분 경계 위 — 꼬리표 밖). 점프 구간은 그리지 않는다. */
function VineSprites({ cells }: { cells: readonly number[] }) {
  const pts = [...cells].sort((a, b) => a - b)
  const out = []
  for (let i = 0; i + 1 < pts.length; i++) {
    if (!isAdjacent(pts[i], pts[i + 1])) continue
    const p = potCenter(pts[i])
    const q = potCenter(pts[i + 1])
    const ang = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI
    out.push(
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={i}
        src={`${ART}sprout-vine-leaf.webp`}
        alt=""
        draggable={false}
        className="pointer-events-none absolute select-none"
        style={{
          left: `${(p.x + q.x) / 2}%`,
          top: `${(((p.y + q.y) / 2) / BED_H) * 100}%`,
          width: `${W * 0.44}%`,
          transform: `translate(-50%,-50%) rotate(${ang}deg)`,
        }}
      />,
    )
  }
  return <>{out}</>
}

/** 고른 화분을 읽기 순서로 잇는 덩굴: 화분 사이 틈에만 그린다(꼬리표 글자를 가리지 않게). 점프 구간·놓친 덩굴은 점선. */
function VinePath({ cells, color, width, dashed, gapOnly, arrows }: { cells: readonly number[]; color: string; width: number; dashed?: boolean; gapOnly?: boolean; arrows?: boolean }) {
  const pts = [...cells].sort((a, b) => a - b)
  const segs = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = potCenter(pts[i])
    const q = potCenter(pts[i + 1])
    const jump = !isAdjacent(pts[i], pts[i + 1])
    // gapOnly: 화분 위 층에 그릴 때 — 맞닿은 두 화분 사이 틈만(꼬리표를 가리지 않게). 점프 구간은 그리지 않는다.
    // 점프 구간(읽기 순서로 이웃이 아님)은 위 층에서도 점선으로 가늘게 — 물이 건너뛰는 길
    if (gapOnly && jump) {
      segs.push(
        <line key={`j${i}`} x1={p.x + (q.x - p.x) * 0.3} y1={p.y + (q.y - p.y) * 0.3} x2={p.x + (q.x - p.x) * 0.7} y2={p.y + (q.y - p.y) * 0.7} stroke={color} strokeWidth={width * 0.6} strokeLinecap="round" strokeDasharray="0.1 2.2" opacity={0.9} />,
      )
      continue
    }
    const [t0, t1] = gapOnly ? [0.38, 0.62] : jump || dashed ? [0.22, 0.78] : [0.33, 0.67]
    segs.push(
      <line
        key={i}
        x1={p.x + (q.x - p.x) * t0}
        y1={p.y + (q.y - p.y) * t0}
        x2={p.x + (q.x - p.x) * t1}
        y2={p.y + (q.y - p.y) * t1}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={dashed || jump ? '0.1 2.6' : undefined}
        markerEnd={arrows ? 'url(#sprout-arrow)' : undefined}
      />,
    )
  }
  return <g>{segs}</g>
}

/** 화단(화분 10개 + 덩굴). 화분 모양은 potVisual(visual.ts) 한 곳. small = 튜토리얼 미니 화단. */
function Bed({
  board,
  sel,
  selTone,
  found,
  missing,
  focus = null,
  potState,
  small,
  potProps,
  guide = [],
  onTap,
}: {
  board: SproutBoard
  sel: number[]
  selTone: string
  found: readonly number[]
  missing: readonly number[]
  focus?: number | null
  potState: (i: number) => PotState
  small?: boolean
  potProps?: (i: number) => Record<string, unknown>
  /** 튜토리얼: 눌러야 할 화분(금빛 숨쉬기) */
  guide?: readonly number[]
  /** 튜토리얼: 작은 화단을 누를 수 있게 */
  onTap?: (i: number) => void
}) {
  const order = [...sel].sort((a, b) => a - b)
  // 이웃 힌트: 1~2개 고른 동안, 고른 화분과 맞닿은 칸만 밝히고 나머지는 살짝 흐리게
  const selecting = !small && sel.length > 0 && sel.length < 3
  const near = new Set(selecting ? sel.flatMap((k) => ADJ[k]).filter((k) => !sel.includes(k)) : [])
  const missVine = focus !== null && missing[focus] !== undefined ? VINES[missing[focus]] : null
  const vsOf = (i: number): VisualState => {
    const st = potState(i)
    if (st === 'picked' || st === 'right' || st === 'wrong') return st
    if (st === 'wrongFound') return 'wrong'
    if (missVine?.includes(i)) return 'missed'
    if (st === 'found') return 'found'
    if (small) return guide.includes(i) ? 'reachable' : 'idle'
    if (selecting) return near.has(i) ? 'reachable' : 'faded'
    return 'idle'
  }
  const selPath = selTone === 'right' ? 'right' : selTone === 'wrong' ? 'wrong' : 'picked'
  return (
    <div className="relative w-full" style={{ aspectRatio: `100 / ${BED_H}` }}>
      {board.tags.map((t, i) => {
        const c = potCenter(i)
        const style = { left: `${c.x}%`, top: `${(c.y / BED_H) * 100}%`, width: `${HEX_W}%`, aspectRatio: '1 / 1.1547' }
        return small ? (
          <button
            key={i}
            type="button"
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-[30%] outline-none focus-visible:ring-2 focus-visible:ring-[#3f7d30]"
            style={style}
            onClick={onTap ? () => onTap(i) : undefined}
            tabIndex={onTap ? 0 : -1}
            aria-label={`Example pot ${tagText(t)}`}
            data-testid={`sprout-tut-pot-${i}`}
          >
            <span className={`block h-full w-full ${guide.includes(i) ? 'sprout-guide' : ''}`}>
              <Pot tag={t} vs={vsOf(i)} small />
            </span>
          </button>
        ) : (
          <button key={i} type="button" className="absolute -translate-x-1/2 -translate-y-1/2 rounded-[30%] outline-none focus-visible:ring-4 focus-visible:ring-[#3f7d30]" style={style} {...potProps?.(i)}>
            <Pot tag={t} vs={vsOf(i)} />
          </button>
        )
      })}
      {!small && found.map((v) => <VineSprites key={`vs${v}`} cells={VINES[v]} />)}
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${BED_H}`} aria-hidden="true">
        <defs>
          <marker id="sprout-arrow" viewBox="0 0 6 6" refX="1" refY="3" markerWidth="2.6" markerHeight="2.6" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M0,0 L6,3 L0,6 z" fill={TOKENS.ink} />
          </marker>
        </defs>
        {sel.length >= 2 && <VinePath cells={sel} color={pathColor(selPath)} width={small ? 4 : 3.2} gapOnly arrows />}
        {missVine && <VinePath cells={missVine} color={pathColor('missed')} width={4} gapOnly arrows />}
      </svg>
      {/* 배지 = 모양 부호(맨 위 층, 자기 화분 흙 위 왼쪽 — 자기·이웃 꼬리표 숫자와 겹치지 않게, 캡처 검사): 고름 1·2·3(물 순서) · 맞힘 ✓ · 틀림 ✕ · 놓친 덩굴 A·B·C */}
      {board.tags.map((_, i) => {
        const vs = vsOf(i)
        const look = potVisual(vs).badge
        if (!look) return null
        const text = look.shape === 'number' ? String(order.indexOf(i) + 1) : look.shape === 'check' ? '✓' : look.shape === 'cross' ? '✕' : MISS_LETTERS[(focus ?? 0) % MISS_LETTERS.length]
        const c = potCenter(i)
        return (
          <span
            key={`b${i}`}
            data-badge
            className={`pointer-events-none absolute grid place-items-center rounded-full border-2 font-black shadow-[0_0_0_2px_#fffaf0] ${small ? 'h-[16px] w-[16px] text-[9px]' : 'h-[23px] w-[23px] text-[12px]'}`}
            style={{ left: `${c.x - HEX_W * 0.2}%`, top: `${((c.y - HEX_H * 0.26) / BED_H) * 100}%`, transform: 'translate(-50%,-50%)', background: look.bg, color: look.fg, borderColor: TOKENS.ink }}
            aria-hidden="true"
          >
            {text}
          </span>
        )
      })}
    </div>
  )
}

function CalcLine({ start, target, tags, cells, steps, tone, done }: { start: number; target: number; tags: readonly Tag[]; cells: number[]; steps: number[]; tone: string; done: boolean }) {
  const full = cells.length === 3
  const ok = full && steps.length === 3 && steps[2] === target
  return (
    <div
      className="mt-3 flex min-h-[76px] flex-wrap content-center items-center justify-center gap-x-1.5 gap-y-1 rounded-[16px] px-2 py-1.5 text-[17px] font-black tabular-nums"
      style={{ background: '#efe2c8' }}
      data-testid="sprout-calc"
      aria-label="Calculation"
    >
      <span className="flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: INK, color: PAPER }}>
        <DropIcon /> {start}
      </span>
      {cells.length === 0 && !done && (
        <span className="flex flex-col text-left text-[14px] font-bold leading-snug" style={{ color: INK_SOFT }} data-testid="sprout-calc-help">
          <span>
            Tap <b style={{ color: INK }}>3 pots that touch</b> (sides meet)
          </span>
          <span>
            Water runs <b style={{ color: INK }}>top ↓ bottom</b>, left → right
          </span>
          <span>
            <b style={{ color: INK }}>÷</b> only works when it divides evenly
          </span>
        </span>
      )}
      {cells.map((c, i) => {
        const v = steps[i]
        const color = v === undefined ? WRONG : i === 2 && full ? (ok ? '#2f6b4f' : tone === 'wrong' ? WRONG : INK) : INK
        return (
          <span key={`${c}-${i}`} className="flex items-center gap-1 whitespace-nowrap">
            <span style={{ color: '#a07a52' }}>→</span>
            <span>{tagText(tags[c])}</span>
            <span style={{ color: '#a07a52' }}>=</span>
            <span style={{ color }}>{v === undefined ? '✗' : v}</span>
            {i === cells.length - 1 && full && <span className="ml-0.5">{ok ? <FlowerIcon size={22} /> : <LeafIcon wilted size={22} />}</span>}
          </span>
        )
      })}
    </div>
  )
}

/** 끝난 판(실수 3): 놓친 덩굴마다 번호·색과 계산 줄. */
function MissedList({ board, missing, focus, onFocus }: { board: SproutBoard; missing: readonly number[]; focus: number | null; onFocus: (i: number) => void }) {
  return (
    <ul className="mt-3 space-y-1 rounded-[16px] px-2 py-2 text-[15px] font-black tabular-nums" style={{ background: '#efe2c8' }} data-testid="sprout-missed">
      {missing.map((v, i) => {
        const { cells, steps } = partialSteps(board.start, board.tags, VINES[v])
        return (
          <li key={v}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-x-1 whitespace-nowrap rounded-[10px] px-1 text-left text-[14px]"
              style={{ background: focus === i ? PAPER : 'transparent', opacity: focus === null || focus === i ? 1 : 0.8 }}
              aria-pressed={focus === i}
              onClick={() => onFocus(i)}
            >
              <span className="order-last ml-auto pl-1 text-[13px] font-extrabold" style={{ color: INK_SOFT }} aria-hidden="true">
                {focus === i ? '▾' : '▸'}
              </span>
            <span className="grid h-[22px] w-[22px] place-items-center rounded-full border-2 text-[12px] text-white" style={{ background: TOKENS.ink, borderColor: INK }}>
              {MISS_LETTERS[i % MISS_LETTERS.length]}
            </span>
            <span className="ml-1">{board.start}</span>
            {cells.map((c, j) => (
              <span key={c}>
                <span style={{ color: '#a07a52' }}> → </span>
                {tagText(board.tags[c])} = {steps[j]}
              </span>
            ))}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function FlowerIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="20" cy="11" rx="6" ry="8" fill="#f2a7b5" stroke={INK} strokeWidth="2.2" transform={`rotate(${a} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="5" fill="#f6c445" stroke={INK} strokeWidth="2.2" />
    </svg>
  )
}

function LeafIcon({ wilted, size = 26 }: { wilted?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={wilted ? 'M5 20c1-8 6-12 14-13-1 7-5 12-14 13z' : 'M4 20C5 11 10 5 20 4c0 9-6 15-16 16z'}
        fill={wilted ? '#c98a4b' : LEAF}
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
        transform={wilted ? 'rotate(18 12 12)' : undefined}
      />
      <path d={wilted ? 'M6 19c4-4 7-7 11-10' : 'M5 19c4-5 8-9 13-13'} fill="none" stroke={wilted ? '#8a5a3a' : '#4f8a3c'} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function DropIcon() {
  return (
    <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
      <path d="M6 1C4 5 1 8 1 11a5 5 0 0 0 10 0c0-3-3-6-5-10z" fill="#8fd0f0" stroke={PAPER} strokeWidth="1.4" />
    </svg>
  )
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 8h3l4-3v10l-4-3H3z" fill={INK} />
      {muted ? <path d="M13 7l5 6M18 7l-5 6" stroke={INK} strokeWidth="2" strokeLinecap="round" /> : <path d="M13 7c1.5 1.5 1.5 4.5 0 6M15.5 5c3 3 3 7 0 10" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />}
    </svg>
  )
}

function TriesLine({ tries, size = 26 }: { tries: readonly Try[]; size?: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Your vines in order: ${tries.map((t) => (t === 'f' ? 'found' : 'missed')).join(', ')}`} data-testid="sprout-result-tries">
      {tries.map((t, i) => (t === 'f' ? <FlowerIcon key={i} size={size} /> : <LeafIcon key={i} wilted size={size} />))}
    </span>
  )
}

function Sheet({ children, onClose, label, testId }: { children: ReactNode; onClose: () => void; label: string; testId?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(91,58,30,.32)] p-3" role="dialog" aria-modal="true" aria-label={label} data-testid={testId}>
      <div className="sprout-pop max-h-[92dvh] w-full max-w-[400px] overflow-y-auto rounded-[24px] border-[3px] p-4" style={{ borderColor: INK, background: PAPER, color: INK, boxShadow: `0 6px 0 ${INK}` }}>
        {children}
      </div>
    </div>
  )
}

/** 첫 방문 튜토리얼 — 예시 판(데일리·연습 판과 다른 판)에서 실제로 정답 1·오답 1을 손으로 그어 본다(4조 지적: 규칙 직관성). */
function Tutorial({ onClose }: { onClose: () => void }) {
  const t = TUTORIAL
  const [step, setStep] = useState(0) // 0 정답 덩굴 · 1 오답 덩굴 · 2 요약
  const [picked, setPicked] = useState<number[]>([])
  const [nudge, setNudge] = useState(false)
  const target = step === 0 ? TUTORIAL_RIGHT : step === 1 ? TUTORIAL_WRONG : []
  const doneStep = picked.length === 3
  const calc = partialSteps(t.start, t.tags, picked)
  const rightIdx = VINES.findIndex((v) => v.join() === [...TUTORIAL_RIGHT].join())
  const tap = (i: number) => {
    if (step > 1 || doneStep) return
    if (!target.includes(i)) {
      setNudge(true)
      return
    }
    setNudge(false)
    if (!picked.includes(i)) setPicked([...picked, i])
  }
  const next = () => {
    setStep(step + 1)
    setPicked([])
    setNudge(false)
  }
  const diff = (calc.steps[2] ?? 0) - t.target
  return (
    <section aria-label="How to play" className="px-1 py-1">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${ART}sprout-pot-found.webp`} alt="" width={48} height={48} className="h-12 w-12" />
        <div>
          <p className="text-xl font-black leading-tight">Let’s grow a practice vine</p>
          <p className="text-[13px] font-extrabold" style={{ color: INK_SOFT }}>
            Start {t.start} → Bloom {t.target} · step {Math.min(step + 1, 3)} of 3
          </p>
        </div>
      </div>
      <div className="mx-auto mt-2 w-full max-w-[250px]" data-testid="sprout-tutorial-bed">
        <Bed
          board={t}
          sel={step <= 1 ? picked : []}
          selTone={step === 1 && doneStep ? 'wrong' : step === 0 && doneStep ? 'right' : 'picked'}
          found={step >= 1 ? [rightIdx] : []}
          missing={[]}
          potState={(i) => (picked.includes(i) && step <= 1 ? (doneStep ? (step === 0 ? 'right' : 'wrong') : 'picked') : step >= 1 && TUTORIAL_RIGHT.includes(i) ? 'found' : 'idle')}
          guide={doneStep ? [] : target.filter((i) => !picked.includes(i))}
          onTap={tap}
          small
        />
      </div>
      <div className="mt-2 min-h-[64px] rounded-[12px] px-2 py-1.5 text-center text-[14px] font-bold leading-snug" style={{ background: BED }} data-testid="sprout-tutorial">
        {step === 0 && !doneStep && (
          <p>
            <b>Tap the 3 glowing pots.</b> They touch each other, so together they make a <b>vine</b>.
          </p>
        )}
        {step === 1 && !doneStep && (
          <p>
            <b>Now a wrong one — tap these 3.</b> Whatever order you tap, the water runs <b>top to bottom, left to right</b> (follow the numbers).
          </p>
        )}
        {step <= 1 && picked.length > 0 && (
          <p className="mt-1 font-black tabular-nums">
            {t.start} {calc.cells.map((c, j) => `→ ${tagText(t.tags[c])} = ${calc.steps[j]}`).join(' ')}
            {doneStep && (step === 0 ? <span style={{ color: '#2f6b4f' }}> ✓ makes {t.target}!</span> : <span style={{ color: WRONG_TEXT }}> — {diff > 0 ? `${diff} over` : `${-diff} short`}. A leaf wilts.</span>)}
          </p>
        )}
        {nudge && <p style={{ color: WRONG_TEXT }}>Try the glowing pots.</p>}
        {step === 2 && (
          <ul className="space-y-1 text-left">
            <li>🌱 Find <b>every</b> vine that makes Bloom — vines can share pots.</li>
            <li>➗ A ÷ tag only works when the number divides evenly — otherwise the vine wilts a leaf.</li>
            <li>🍂 A wrong vine wilts one of your <b>3 leaves</b>. Lose all 3 and today’s daily garden is over.</li>
            <li>📅 A new garden every day — Mon/Tue easy, weekends hardest.</li>
          </ul>
        )}
      </div>
      {step <= 1 ? (
        <div className="mt-3 flex items-center gap-2">
          <button type="button" className="min-h-11 px-2 text-[14px] font-extrabold underline underline-offset-4" style={{ color: INK_SOFT }} onClick={onClose} data-testid="sprout-tutorial-skip">
            Skip
          </button>
          <button type="button" className={`${BTN_MAIN} flex-1 ${doneStep ? '' : 'opacity-40'}`} disabled={!doneStep} onClick={next} data-testid="sprout-tutorial-next">
            Next
          </button>
        </div>
      ) : (
        <button type="button" className={`${BTN_MAIN} mt-3 w-full`} onClick={onClose} data-testid="sprout-tutorial-ok">
          Start planting
        </button>
      )}
    </section>
  )
}

/** 재방문 예고: 내일(또는 첫 데일리) 판의 난도와 찾을 수. */
function tomorrowLine(mode: 'daily' | 'trial' | 'test', date: string): string {
  if (mode === 'trial' && Date.now() < EPOCH_MS) return `First daily garden: ${WEEKDAYS[weekdayAt(0)]} · ${kDifficulty(kAt(0))} (weekends are hardest, Mondays easiest) · find ${kAt(0)}`
  const next = dateAt(daysSinceEpoch(date) + 1)
  const i = dailyIndex(next)
  return `Tomorrow: ${WEEKDAYS[weekdayAt(i)]} · ${kDifficulty(kAt(i))} · find ${kAt(i)}`
}

function ResultSheet(p: {
  mode: 'daily' | 'trial' | 'test'
  number: number
  won: boolean
  k: number
  found: number
  tries: readonly Try[]
  ms: number | null
  streak: number
  clock: string
  beforeEpoch: boolean
  tomorrow: string
  newDay: boolean
  shareMsg: string | null
  onShare: () => void
  onReplay?: () => void
  onClose: () => void
}) {
  const daily = p.mode === 'daily'
  const wilts = p.tries.filter((t) => t === 'w').length
  const kicker = daily ? `Sprout Sums · Garden #${p.number}` : p.mode === 'trial' ? 'Sprout Sums · Practice garden (not counted)' : `Sprout Sums · Test of #${p.number} (not counted)`
  return (
    <Sheet onClose={p.onClose} label="Result" testId="sprout-result">
      <div className="flex flex-col items-center text-center">
        <p className="text-[12px] font-extrabold uppercase tracking-wide" style={{ color: INK_SOFT }}>
          {kicker}
        </p>
        <p className="mt-1 text-[26px] font-black leading-tight" data-testid="sprout-result-title">
          {p.won ? (wilts === 0 ? 'Full bloom!' : 'Garden in bloom') : daily ? 'The garden rests today' : 'Out of leaves'}
        </p>
        {/* 보상 장면: 오늘 찾은 덩굴 수만큼 싹 튼 화분 한 줄 */}
        <div className="mt-2 flex items-end justify-center gap-0.5 rounded-[18px] px-3 pt-2" style={{ background: BED }} aria-label={`${p.found} of ${p.k} vines found`}>
          {Array.from({ length: p.k }, (_, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={`${ART}${i < p.found ? 'sprout-pot-found' : 'sprout-pot-base'}.webp`} alt="" width={64} height={64} className="h-16 w-16" style={i < p.found ? undefined : { filter: 'grayscale(.5)', opacity: 0.7 }} />
          ))}
        </div>
        <p className="mt-1.5 text-[16px] font-extrabold" data-testid="sprout-result-vines">
          {p.found} of {p.k} vines · {wilts === 0 ? 'no leaves lost' : `${wilts} ${wilts === 1 ? 'leaf' : 'leaves'} lost`}
          {daily && p.ms !== null ? ` · ${formatTime(p.ms)}` : ''}
        </p>
        <p className="mt-1 flex flex-wrap items-center justify-center gap-1 text-[13px] font-bold" style={{ color: INK_SOFT }} data-testid="sprout-result-wilts">
          Your tries in order: <TriesLine tries={p.tries} size={20} /> <span>(🌸 vine · 🍂 miss)</span>
        </p>
        {daily && (
          <dl className="mt-3 w-full">
            <Stat label="days in a row" value={String(p.streak)} testId="sprout-result-streak" />
          </dl>
        )}
        {!p.won && <p className="mt-1 text-sm font-bold" style={{ color: INK_SOFT }}>The vines you missed are lettered on the bed.</p>}
        <div className="mt-3 flex w-full flex-col gap-2">
          {daily && (
            <button type="button" className={BTN_MAIN} onClick={p.onShare} data-testid="sprout-share">
              Share result
            </button>
          )}
          {p.onReplay && (
            <button type="button" className={BTN_MAIN} onClick={p.onReplay} data-testid="sprout-replay">
              Play another practice garden
            </button>
          )}
          <button type="button" className="min-h-11 text-[15px] font-extrabold underline underline-offset-4" style={{ color: INK }} onClick={p.onClose}>
            Back to the garden
          </button>
        </div>
        <p className="mt-1 min-h-4 text-[12px] font-bold" style={{ color: INK_SOFT }} aria-live="polite">
          {p.shareMsg ?? ''}
        </p>
        {p.mode === 'trial' && (
          <p className="mt-1 text-sm font-bold" style={{ color: INK_SOFT }}>
            Practice gardens don’t count. Daily gardens start Dec 5 — one a day, with streaks and sharing.
          </p>
        )}
        <p className="mt-2 rounded-full px-3 py-1 text-[14px] font-extrabold" style={{ background: BED, color: INK }} data-testid="sprout-tomorrow">
          {p.tomorrow}
        </p>
        {p.newDay && (
          <p className="mt-1 text-sm font-extrabold" style={{ color: INK }} data-testid="sprout-new-day">
            A new garden is ready —{' '}
            <button type="button" className="underline underline-offset-4" onClick={() => window.location.reload()}>
              reload
            </button>
          </p>
        )}
        <p className={`mt-1 text-sm font-bold ${p.newDay ? 'hidden' : ''}`} style={{ color: INK_SOFT }} data-testid="sprout-next">
          {p.beforeEpoch ? 'The first daily garden opens in' : 'Next garden in'}{' '}
          <span className="font-black tabular-nums" style={{ color: INK }}>
            {p.clock}
          </span>
        </p>
      </div>
    </Sheet>
  )
}

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="flex flex-col-reverse rounded-[14px] border-2 py-1.5" style={{ borderColor: INK, background: BED }}>
      <dt className="text-[11px] font-extrabold" style={{ color: INK_SOFT }}>
        {label}
      </dt>
      <dd className="text-xl font-black tabular-nums" data-testid={testId}>
        {value}
      </dd>
    </div>
  )
}
