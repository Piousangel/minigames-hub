/**
 * Falling Blocks 오늘의 화단(Daily, #422 · D-1203-11) — 같은 UTC 날짜면 모두 같은 조각 순서.
 *
 * 순수 모듈: `Date.now()`·`Math.random` 없음. 엔진(engine.ts)은 건드리지 않는다(diff 0) — 엔진의 7-bag `shuffle(arr, rng)`에
 * 넘기는 rng만 날짜 시드 rng로 바꾼다(Snake #311처럼 엔진 밖에서 주입).
 *
 * 왜 입력과 무관한가: 엔진은 rng를 **새 가방을 채울 때만**(조각 고정 → 다음 조각 스폰) 7번 미만 부른다. 회전·이동·드롭은
 * rng를 부르지 않는다. 그래서 k번째 조각은 (날짜, k)만으로 정해진다 — 단, rng를 **그 판 전용**으로 쥐고 다른 곳(효과음·연출)과
 * 나눠 쓰지 않아야 한다. 컴포넌트는 판마다 `dailyRng(date)`를 새로 만들어 엔진 호출에만 넘긴다.
 *
 * 저장: 새 키 0. 끝낸 기록은 공용 `garden:done:<UTC>:tetris`·`garden:streak:tetris`(daily/result.ts recordDone)만 쓴다.
 * 기존 `best:tetris`(Classic 최고 점수)는 Daily 판에서 읽지도 쓰지도 않는다 — 점수 체계 불변.
 */
import type { Rng } from './engine'

/** #1 날짜 = 출시 칸(12-17 목, D-1203-11). 이 날짜(UTC) 전에는 공개 경로에서 Daily를 열지 않는다(미리보기는 /tools·비운영 빌드만, 기록 0). */
export const DAILY_EPOCH = '2026-12-17'
export const DAILY_SLUG = 'tetris'
/** Play next 첫 칸·게임 안 토글에 쓰는 이름(Sprout Sums 'Today’s flower bed'와 겹치지 않게). */
export const DAILY_LABEL = 'Today’s blocks'

const DAY_MS = 86_400_000
const ISO = /^\d{4}-\d{2}-\d{2}$/

export function validDate(date: string): boolean {
  return ISO.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date)
}

/** 'Daily #n' 번호(EPOCH = #1). 이전·잘못된 날짜는 1. */
export function dailyNumber(date: string): number {
  if (!validDate(date)) return 1
  return Math.max(1, Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${DAILY_EPOCH}T00:00:00Z`)) / DAY_MS) + 1)
}

/** 오늘(UTC) Daily가 열렸나 — 출시일 전이면 false. */
export function dailyOpen(today: string): boolean {
  return validDate(today) && today >= DAILY_EPOCH
}

/** FNV-1a 32비트. */
function fnv1a(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32 — 판 전용 rng. 같은 seed면 같은 수열. */
function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 그날의 rng(새 판마다 새로 만든다). 날짜 문자열만 시드 — 시각·시간대와 무관. */
export function dailyRng(date: string): Rng {
  return mulberry32(fnv1a(`tetris:daily:${date}`))
}

/** 화면 이벤트 이름(20자 이하, AE blob 규칙). */
export const DAILY_EVENTS = { start: 'blocks_daily_start', done: 'blocks_daily_done' } as const

/** 줄 수 → 꽃 0..3(결과 시트·공유 글). 문턱은 첫 주 관찰 뒤 조정(점수 체계와 무관한 표시용). */
export const DAILY_FLOWERS = [5, 15, 30] as const
export function flowersFor(lines: number): number {
  return DAILY_FLOWERS.filter((t) => lines >= t).length
}

/** 공유 글(판 그림 없음). 주소는 호출부가 기존 /tetris를 붙인다. */
export function dailyShareText(date: string, lines: number, score: number, streak: number): string {
  const f = flowersFor(lines)
  const bloom = '🌸'.repeat(f) + '🌱'.repeat(3 - f)
  const streakPart = streak > 1 ? ` · ${streak}-day streak` : ''
  return `Falling Blocks Daily #${dailyNumber(date)}\n${bloom} ${lines} ${lines === 1 ? 'line' : 'lines'} · ${score} pts${streakPart}`
}


/**
 * 결과 시트 전용 문구(#422 B1, D-1209-06 ②(a)) — 공용 DailyResultSheet의 opt-in `own`으로 넘긴다.
 * Falling Blocks는 홈 '오늘의 정원' 3칸(GARDEN_SLUGS) 밖이라 '0 of 3 bloomed'·'Today's garden 0/3'이 늘 어긋났다.
 * 정원 3칸 대신 이번 판 줄 수·가장 긴 Bloom 사슬을 쓴다('n of 3 flowers' 표시는 하지 않음 — 3칸 언어 겹침, D-1209-06 ③).
 * 공유 꼬리는 `Today's blocks · No. <오늘 호>`(호 번호는 시트가 붙인다).
 */
export function dailySheetCopy(date: string, lines: number, longest: number) {
  return {
    kicker: `Falling Blocks · Daily #${dailyNumber(date)}`,
    titleLead: 'Today’s blocks',
    titleTail: 'are planted.',
    meta: `${lines} ${lines === 1 ? 'line' : 'lines'} cleared · Longest bloom ×${longest}`,
    shareLine: `Falling Blocks · ${lines} ${lines === 1 ? 'line' : 'lines'}`,
    shareTail: "Today's blocks",
    shareLabel: 'Share today’s blocks',
  }
}

/**
 * 출시 게이트(순수) — Daily 토글을 보일지, 첫 화면을 Daily로 열지, 기록·이벤트·공유를 남길지.
 * - 공개 경로(운영 빌드): 출시일(UTC) 전엔 셋 다 false(화면·기록에 Daily 흔적 0). `?daily=1`·`?daily=preview` 모두 무시 → Classic.
 *   출시일부터 토글 보임, `?daily=1`(Play next 링크)이면 Daily로 연다, 기록 O.
 * - 미리보기(리뷰 ① 지적 1): 내부 경로 `/tools/tetris-daily`(internal)이거나 비운영 빌드(dev)의 `?daily=preview`만.
 *   날짜와 무관하게 Daily로 열지만 **체험 판** — 기록·이벤트·공유·#번호 0(Sprout Sums /tools와 같은 원칙).
 */
export type DailyAccess = {
  toggle: boolean
  startDaily: boolean
  /** 기록·이벤트·공유를 남겨도 되나 = 공개 경로이고 출시일(UTC)이 지났고 미리보기가 아님. */
  record: boolean
}

export type DailyAccessCtx = {
  /** /tools/* 내부 경로에서 렌더됨. */
  internal?: boolean
  /** 비운영 빌드(process.env.NODE_ENV !== 'production'). 호출부가 넘긴다(이 모듈은 순수). */
  dev?: boolean
}

export function dailyAccess(search: string, today: string, ctx: DailyAccessCtx = {}): DailyAccess {
  let q = ''
  try {
    q = new URLSearchParams(search).get('daily') ?? ''
  } catch {
    q = ''
  }
  if (ctx.internal) return { toggle: true, startDaily: true, record: false }
  if (q === 'preview' && ctx.dev) return { toggle: true, startDaily: true, record: false }
  const open = dailyOpen(today)
  return { toggle: open, startDaily: open && q === '1', record: open }
}
