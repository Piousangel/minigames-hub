'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { OverlayScoreSubmit } from '@/components/game-shell/OverlayScoreSubmit'
import { ShareButtons } from '@/components/ShareButtons'
import { SlimeProto } from '@/components/SlimeProto'
import { todayLocal } from '@/lib/dailyDate'
import { sendHit, visitorId } from '@/lib/hit'
import {
  HINT_STAR_CAP,
  attemptsLeft,
  bestOf,
  clearedCount,
  currentStage,
  dailyNumber,
  dailyOver,
  dailyTotal,
  emptyProgress,
  parseProgress,
  planResetNotice,
  planResetSlot,
  progressForSave,
  progressShareText,
  recordAttempt,
  slimeDayKey,
  slimeSubmitBody,
  stageState,
  type Attempt,
  type DailyProgress,
} from '@/lib/games/slime/daily'
import { shownStars } from '@/lib/games/slime/guide'
import { PLAN_SIZE, planForDay } from '@/lib/games/slime/plan'
import { stageName } from '@/lib/games/slime/theme'
import { SlimeJourney } from '@/components/games/SlimeJourney'
import { EN } from '@/lib/games/slime/strings'
import { trackVisit, type VisitTrigger } from '@/lib/games/slime/visits'
import { DailyResultSheet } from '@/components/daily/DailyResultSheet'
import { recordDoneInBrowser, type DailyResult } from '@/lib/daily/result'

const SLUG = 'slime-slide'
const TOTAL = PLAN_SIZE // 칸 수는 날짜와 무관(plan.ts: 칸 단위 교체만). 그날 어떤 판인지는 planForDay(day)
type Mode = 'daily' | 'practice'
const NEXT_DELAY_MS = 3200 // 깬 뒤 다음 스테이지로 자동으로 넘어가기까지
/** 하루를 끝낸 착지 뒤 결과 시트까지(#380): SlimeProto 도착 연출(꽃 빛 1.6초·말랑이 통통)을 다 본 뒤에 올린다. */
const SHEET_DELAY_MS = 1800

const dayKey = slimeDayKey
function loadProgress(iso: string): { p: DailyProgress; resetFrom: number | null } {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(dayKey(iso))
  } catch {
    /* 저장소를 못 쓰면 새로 시작 */
  }
  const ids = planForDay(iso).map((s) => s.id)
  // 다른 판에서 한 칸 시도는 버리고 그 뒤 칸도 비운다(#382·#456, 옛 탭이 교체일에 남긴 값). 짧은 저장값(6단계 이전 5칸)은 이어 읽고, 긴 값은 앞 TOTAL칸만 읽는다(daily.ts)
  return { p: parseProgress(raw, TOTAL, ids), resetFrom: planResetSlot(raw, TOTAL, ids) }
}
function saveProgress(iso: string, p: DailyProgress) {
  try {
    // 기존 값이 더 길면(더 새 번들이 쓴 뒤 칸) 그 칸을 남긴다 — 키·형식은 그대로(#298)
    localStorage.setItem(dayKey(iso), JSON.stringify(progressForSave(localStorage.getItem(dayKey(iso)), p)))
    const total = dailyTotal(p)
    const prev = Number(localStorage.getItem(`best:${SLUG}`) ?? 0)
    if (total > prev) localStorage.setItem(`best:${SLUG}`, String(total)) // 리더보드 제출용(하루 합산 최고)
  } catch {
    /* 저장소를 못 써도 판은 계속된다 */
  }
}

/** 기기 단위 하루 1회 이벤트(시작·완료·재방문). 중복 방지는 visits.ts가 저장소로 한다. */
function fireVisit(iso: string, trigger: VisitTrigger) {
  try {
    for (const e of trackVisit(localStorage, iso, trigger)) sendHit(SLUG, e)
  } catch {
    /* 측정 실패가 판을 막지 않게 */
  }
}

/** 저장된 시도에서 끝에서부터 이어진 실패 횟수(깨면 0). */
/** 그 스테이지를 깬 시도 중 최고점의 선(고스트용). 구 데이터에는 선이 없다. */
const clearedLine = (list: Attempt[]): number[][] | null => {
  const won = list.filter((a) => a.outcome === 'nest' && a.line)
  return won.length ? (won.reduce((b, a) => (a.score > b.score ? a : b)).line ?? null) : null
}

/** 마지막 시도가 실패면 그 선(1차 힌트의 ✕ 복원용). */
const lastFailLineOf = (list: Attempt[]): number[][] | null => {
  const a = list[list.length - 1]
  return a && a.outcome !== 'nest' ? (a.line ?? null) : null
}

const failStreakOf = (list: Attempt[]): number => {
  let n = 0
  for (let i = list.length - 1; i >= 0 && list[i].outcome !== 'nest'; i--) n++
  return n
}

/** 오늘 끝낸 하루의 결과(R5 DailyResult 입력). 일일 규칙·점수는 daily.ts 그대로 — 여기선 숫자만 옮긴다. */
const doneInput = (day: string, p: DailyProgress) => ({
  slug: SLUG,
  day, // 말랑의 '오늘' = 현지 날짜(todayLocal) — 완료 키도 같은 날짜(src/lib/daily/result.ts)
  primary: { label: 'points', value: dailyTotal(p) },
  secondary: { label: 'stages', value: `${clearedCount(p)}/${TOTAL}` },
})

/** 말랑 미끄럼길: 일일(1스테이지를 깨면 다음이 열린다, 스테이지당 3번, 하루 점수는 스테이지별 최고점 합) / 연습. */
export function GameSlimeSlide({ storageKey: _storageKey }: { storageKey?: string }) {
  void _storageKey
  const [day, setDay] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('daily')
  const [progress, setProgress] = useState<DailyProgress>(() => emptyProgress(TOTAL))
  const [view, setView] = useState(0) // 지금 보드에 올라간 스테이지
  const [settled, setSettled] = useState(true) // 보드의 재생이 끝났는가(끝나기 전에는 다음 스테이지로 넘기지 않는다)
  const [practiceIdx, setPracticeIdx] = useState(0) // 연습 = 해금된 스테이지 중 하나(점수 반영 없음)
  const [daily, setDaily] = useState<DailyResult | null>(null) // 오늘 끝냈으면 결과(시트·완료 기록)
  const [sheetOpen, setSheetOpen] = useState(false)
  // 그날 판(#382): 서버 검증과 같은 planForDay(day). 날짜가 바뀌면(탭을 연 채 자정) 판도 같이 바뀐다
  const plan = useMemo(() => planForDay(day ?? ''), [day])
  const finishedNow = useRef(false) // 이번 방문에 마지막 시도로 하루를 끝냈다(그때만 시트를 자동으로 올린다)
  const [resetFrom, setResetFrom] = useState<number | null>(null) // 판이 바뀌어 저장 시도를 버린 첫 칸(#456 ② — 중립 안내 한 줄)
  const [hudSlot, setHudSlot] = useState<HTMLSpanElement | null>(null) // 보드의 잉크 %·소리 버튼이 들어올 자리(단계 막대 줄 끝, 카드 760)

  useEffect(() => {
    const d = todayLocal()
    const { p, resetFrom: rf } = loadProgress(d)
    setDay(d)
    setProgress(p)
    setResetFrom(rf)
    setView(currentStage(p) ?? 0)
    // 이미 끝낸 날(배포 전에 끝냈거나 다시 연 경우): 완료 기록을 채우고 결과만 준비한다(시트는 자동으로 올리지 않는다)
    if (dailyOver(p)) setDaily(recordDoneInBrowser(doneInput(d, p)))
    sendHit(SLUG, 'view')
    // 탭을 열어 둔 채 UTC 자정을 넘기면 어제 기록이 오늘 보드로 올라가지 않게, 다시 보일 때 날짜를 확인한다(엔지니어 검수)
    const onVis = () => {
      if (document.hidden) return
      const now = todayLocal()
      setDay((prev) => {
        if (prev === null || prev === now) return prev
        const { p: np, resetFrom: nrf } = loadProgress(now)
        setProgress(np)
        setResetFrom(nrf)
        setView(currentStage(np) ?? 0)
        setDaily(dailyOver(np) ? recordDoneInBrowser(doneInput(now, np)) : null)
        setSheetOpen(false)
        return now
      })
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const onAttempt = useCallback(
    (a: { stageId: string; outcome: Attempt['outcome']; stars: number; score: number; hint: boolean; line: number[][] }) => {
      if (mode !== 'daily' || !day) return
      setSettled(false)
      setProgress((prev) => {
        const next = recordAttempt(prev, view, { outcome: a.outcome, stars: a.stars, score: a.score, hint: a.hint, line: a.line, sid: plan[view]?.id }) // sid = 이 칸의 그날 판 id(#382)
        if (next !== prev) {
          saveProgress(day, next)
          fireVisit(day, 'start')
          if (dailyOver(next)) {
            fireVisit(day, 'complete') // 기록된 시도로 하루가 끝났다(이미 끝난 날은 recordAttempt가 prev를 돌려준다)
            finishedNow.current = true
          }
        }
        return next
      })
    },
    [mode, day, view, plan],
  )

  // 깨면 3.2초 뒤 열린 다음 스테이지로 자동 이동
  const cur = currentStage(progress)
  useEffect(() => {
    if (mode !== 'daily' || !settled || cur === null || cur === view) return
    const id = window.setTimeout(() => {
      sendHit(SLUG, `unlock_s${cur + 1}`)
      setView(cur)
    }, NEXT_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [mode, cur, view, settled])

  const over = dailyOver(progress)
  // 화면에 보이는 결과(#318): 저장·시도 차감은 놓는 순간(progress), 단계 점 ✓·시도 수·점수·완료 문구는 착지 연출이 끝난 뒤(settled)에 바뀐다.
  // 재생 중에는 직전에 공개한 값을 그대로 보여 준다(말랑이가 미끄러지는 중에 결과가 먼저 뜨던 문제)
  const [shown, setShown] = useState<DailyProgress>(progress)
  useEffect(() => {
    if (settled) setShown(progress)
  }, [settled, progress])
  const seen = settled ? progress : shown // settled로 바뀐 첫 렌더에서 한 프레임 늦지 않게

  // 하루를 끝낸 마지막 시도의 재생이 끝나면(settled): 완료 기록(R5)은 바로, 결과 시트는 착지 연출(꽃 빛·통통 튀기 1.6초)을 본 뒤(#380 —
  // 예전엔 착지하는 순간 시트가 6단계 도착 장면을 덮었다)
  const [sheetDue, setSheetDue] = useState(false)
  useEffect(() => {
    if (mode !== 'daily') finishedNow.current = false // 재생 중 연습으로 바꿨다가 돌아와도 시트가 갑자기 뜨지 않게(버튼으로 연다)
    if (mode !== 'daily' || !day || !over || !settled || !finishedNow.current) return
    finishedNow.current = false
    setDaily(recordDoneInBrowser(doneInput(day, progress)))
    setSheetDue(true)
  }, [mode, day, over, settled, progress])
  useEffect(() => {
    if (!sheetDue) return
    if (mode !== 'daily') {
      setSheetDue(false)
      return
    }
    const id = window.setTimeout(() => {
      setSheetDue(false)
      setSheetOpen(true)
    }, SHEET_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [sheetDue, mode])
  const state = stageState(progress, view)
  const locked = mode === 'daily' && state !== 'open'
  const total = dailyTotal(progress)
  const shownLeft = attemptsLeft(seen[view] ?? [])
  const share = day ? progressShareText(day, progress, '') : '' // 링크는 ShareButtons가 붙인다
  // 카드 760: 데일리 단계 클리어 시 오늘 누적 합계 칩(표시 전용 — 점수·저장 규칙 무관, 판 하단 오버레이라 360/1024 HUD 영향 0)
  const todayStars = seen.reduce((sum, list) => {
    const best = bestOf(list.filter((a) => a.outcome === 'nest'))
    return sum + (best ? shownStars(best.stars, best.hint, HINT_STAR_CAP) : 0)
  }, 0)
  const resetNotice = planResetNotice(resetFrom, currentStage(seen))
  const todayChip =
    mode === 'daily' && settled && stageState(seen, view) === 'cleared' && !sheetOpen
      ? `Today · ${clearedCount(seen)}/${TOTAL} · ★ ${todayStars}/${TOTAL * 3} · ${dailyTotal(seen)} pts`
      : null

  if (!day) return <div className="mx-auto h-[560px] w-full max-w-[480px]" aria-busy="true" />
  // 리더보드 검증 제출(서버 재생) — 진행 중 칸과 결과 시트가 같은 설정을 쓴다
  const submit = {
    score: total,
    key: `${SLUG}:${day}`,
    request: (name: string) => {
      const body = slimeSubmitBody(day, progress, name, visitorId(), plan.map((s) => s.id))
      return body ? { url: '/api/slime/submit', body } : null
    },
  }

  // 판 위 크롬(카드 760): 폰 = 2줄(모드 탭 / 단계 막대·시도 수·잉크 %·소리), lg = 판 양옆(왼쪽 모드 탭, 오른쪽 단계·시도·잉크·소리)이라 판이 탭 줄 높이에서 바로 시작한다.
  // 진단(12-17): 390에서 4줄(탭·단계·잉크 %·잉크 막대)이라 판이 y 306, 1366 판 307px. 잉크 막대는 판 윗변 안쪽 띠로 옮겼다(SlimeProto)
  const tries =
    mode === 'daily' &&
    (dailyOver(seen)
      ? clearedCount(seen) === TOTAL
        ? 'All stages cleared!'
        : 'Done for today'
      : // 깬 단계에 남은 시도 수를 보여 주면 '다음 단계도 1번 남았다'로 읽힌다(#338 지적) → 깼다고만 말한다. 다음 단계는 3번으로 새로 시작
        stageState(seen, view) === 'cleared'
        ? `Stage ${view + 1} cleared ✓`
        : `${shownLeft} ${shownLeft === 1 ? 'try' : 'tries'} left`)
  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      <div className="mb-2 flex flex-wrap items-center gap-y-2 lg:mb-0">
        <div role="tablist" aria-label="Mode" className="flex gap-1 lg:absolute lg:right-full lg:top-0 lg:mr-4 lg:w-32 lg:flex-col">
          {(['daily', 'practice'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                sendHit(SLUG, `mode_${m}`)
                setSettled(true) // 탭을 바꾸면 보드가 새로 올라가 재생이 끝난 것과 같다(결과 공개·자동 이동이 멈춰 있지 않게)
                if (m === 'practice') {
                  const open = Math.min(TOTAL, progress.filter((_, i) => stageState(progress, i) !== 'locked').length || 1)
                  setPracticeIdx(Math.floor(Math.random() * open))
                }
                setMode(m)
              }}
              className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${mode === m ? 'border-accent bg-accent/15 text-accent' : 'border-white/15 text-fg-muted'}`}
            >
              {m === 'daily' ? `Daily #${dailyNumber(day)}` : 'Practice'}
            </button>
          ))}
        </div>
        <div data-testid="slime-hud" className="flex h-8 w-full min-w-0 items-center gap-2 text-xs text-fg-muted lg:absolute lg:left-full lg:top-0 lg:ml-4 lg:h-auto lg:w-36 lg:flex-col lg:items-start lg:gap-3">
          {mode === 'daily' ? (
            <SlimeJourney states={plan.map((_, i) => stageState(seen, i))} current={view} names={plan.map((s, i) => stageName(i, s.id))} />
          ) : (
            <span className="min-w-0 flex-1 truncate font-semibold">Practice · Stage {practiceIdx + 1}</span>
          )}
          {tries && (
            // 400px 미만은 5rem: 360 '다 깬 날'(All stages cleared!)에 단계 막대 여유가 0.1px뿐이라 글꼴이 조금만 넓어도 마디가 이 글자 상자로 들어갔다 → 8px 여유(카드 760 후속, e2e slime-guide)
            <p className="max-w-[5rem] shrink-0 text-right leading-tight min-[400px]:max-w-[6.5rem] lg:max-w-none lg:text-left lg:text-sm" aria-live="polite">
              {tries}
            </p>
          )}
          <span ref={setHudSlot} className="flex shrink-0 items-center gap-2 lg:text-sm" />
        </div>
      </div>

      {mode === 'daily' && resetNotice && (
        // ✗가 아니라 중립 안내(카드 471): 판이 바뀐 칸의 옛 시도는 세지 않으며 이어 할 칸 번호는 실제 열린 칸(currentStage) 기준
        <p className="mb-2 text-center text-xs text-fg-muted" role="note" data-testid="slime-plan-reset">
          {resetNotice}
        </p>
      )}

      <SlimeProto
        key={mode === 'daily' ? `daily-${day}-${view}` : `practice-${day}-${practiceIdx}`}
        text={EN}
        slug={SLUG}
        plan={plan}
        fixedStage={mode === 'daily' ? view : practiceIdx}
        attemptsLocked={locked}
        onAttempt={onAttempt}
        onRunEnd={() => setSettled(true)}
        memoryLine={mode === 'daily' && view > 0 ? clearedLine(progress[view - 1] ?? []) : null}
        initialFailStreak={mode === 'daily' ? failStreakOf(progress[view] ?? []) : 0}
        lastFailLine={mode === 'daily' ? lastFailLineOf(progress[view] ?? []) : null}
        devTools={false}
        hudSlot={hudSlot}
        chaseStars={mode === 'practice'}
        todayChip={todayChip}
      />

      {mode === 'daily' && (
        <section className="mt-4 rounded-xl border border-white/15 bg-surface p-3 text-center" aria-label="Today's result">
          <p className="text-sm font-semibold">
            {clearedCount(seen)}/{TOTAL} stages · {dailyTotal(seen)} pts
          </p>
          {stageState(seen, view) === 'cleared' && cur !== null && cur !== view && <p className="mt-1 text-xs text-fg-muted">Stage {cur + 1} unlocks in a moment…</p>}
          {over && daily ? (
            // 하루를 끝냈다: 공유·리더보드 제출은 결과 시트 안(R5). 여기선 다시 여는 버튼만
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              data-testid="open-result-sheet"
              className="mt-2 min-h-11 rounded-full border-2 border-[#5b3a1e] bg-[#fff3dc] px-4 text-sm font-bold text-[#5b3a1e]"
            >
              Today’s result
            </button>
          ) : (
            <>
              {dailyTotal(seen) > 0 && (
                <div className="mt-2">
                  <ShareButtons slug={SLUG} title="Slime Slide" text={share} />
                </div>
              )}
              <OverlayScoreSubmit slug={SLUG} show={dailyTotal(seen) > 0} verified={submit} />
            </>
          )}
        </section>
      )}
      {daily && (
        <DailyResultSheet open={sheetOpen} onClose={() => setSheetOpen(false)} slug={SLUG} gameTitle="Slime Slide" result={daily} shareText={share} leaderboard>
          <OverlayScoreSubmit slug={SLUG} show={sheetOpen && total > 0} verified={submit} tone="garden" />
        </DailyResultSheet>
      )}
    </div>
  )
}
