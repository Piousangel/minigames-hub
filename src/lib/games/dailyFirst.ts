import { readDone } from '@/lib/daily/result'
import { FIRST_SLOT_HOLD, ORIGINAL_SLUGS, type NextPick } from '@/lib/games/nextGame'

export { FIRST_SLOT_HOLD }

/**
 * Play next 첫 칸 = 아직 안 한 데일리의 '오늘 판'(#392, D-1202-21). 순수 함수 — 저장소는 getItem만 주입받는다(쓰기 0).
 *
 * 후보(순서 = 우선순위): 데일리가 있고 관문을 통과한 게임 중, 그 게임이 '오늘 끝냈다'를 남기는 기존 키를 읽을 수 있는 것.
 * - unblock(장부 23) · snake(장부 22): `best:<slug>:daily` = { date(UTC), … } — 날짜가 오늘이면 끝냄(#299·#311 키, 읽기만).
 * - acorn-hop · plop-landing: `garden:done:<UTC>:<slug>`(daily/result.ts readDone).
 *   plop은 처음 온 사람에게 연습 판부터 열리므로(`plop:played` 없음) 그때는 후보에서 뺀다 — '오늘 판' 약속을 지킬 수 있을 때만.
 * - 말랑 미끄럼길: 12-22 #624 1차 재채점 통과(#381#issuecomment-7922883669, D-1203-15 ⑥)로 FIRST_SLOT_HOLD 해제(현지 날짜 키라 UTC 기준 DAILY_FIRST에는 별도 편입하지 않음).
 * - 꽃담 정원(카드 593): 기간 한정(FENCE_FIRST_WINDOW)에만 맨 앞 후보 — 밖에서는 후보가 아니다(DAILY_FIRST 순서·결과 그대로).
 *   완료 = 오늘의 정원 한 판 끝(`garden:done:<UTC>:fence-garden`, 게임이 recordDoneInBrowser로 남김, readDone 읽기만).
 * - tetris(#704 B2): `garden:done:<UTC>:tetris`(B1 #579가 recordDoneInBrowser로 남김, readDone 읽기만). dailySince(12-19) 전에는 후보 밖, 맨 끝.
 * - sprout-sums(#388): `sprout-sums:daily:v1` = { date, …, done } — 날짜가 오늘이고 done이면 끝냄(읽기만). dailySince(12-05, 공개 12-03 + 2) 전에는 후보 밖.
 */

type Storage1 = Pick<Storage, 'getItem'>

export interface DailyFirstEntry {
  slug: string
  /** 카드 둘째 줄(게임 안 데일리 이름과 같게). */
  label: string
  done: (s: Storage1, today: string) => boolean
  /** 링크를 따라가면 오늘 판이 바로 열리는가(아니면 후보에서 뺀다). */
  opensDaily?: (s: Storage1) => boolean
  /** 이 날짜(UTC) 전에는 후보에서 뺀다 — 공개일·dailySince 전(#388 Sprout Sums). */
  from?: string
}

const get = (s: Storage1, k: string): string | null => {
  try {
    return s.getItem(k)
  } catch {
    return null
  }
}

/** `{ date: 'YYYY-MM-DD', … }` 기록의 날짜가 오늘인가(망가졌으면 false = 안 한 것). */
const datedToday = (key: string) => (s: Storage1, today: string): boolean => {
  const raw = get(s, key)
  if (!raw) return false
  try {
    const o = JSON.parse(raw) as { date?: unknown } | null
    return !!o && typeof o === 'object' && o.date === today
  } catch {
    return false
  }
}

/** `{ date, done }` 기록이 오늘이고 끝났나(진행 중이면 아직 안 한 것). */
const finishedToday = (key: string) => (s: Storage1, today: string): boolean => {
  const raw = get(s, key)
  if (!raw) return false
  try {
    const o = JSON.parse(raw) as { date?: unknown; done?: unknown } | null
    return !!o && typeof o === 'object' && o.date === today && o.done === true
  } catch {
    return false
  }
}

const gardenDone = (slug: string) => (s: Storage1, today: string): boolean => {
  try {
    return readDone(s, today, slug) !== null
  } catch {
    return false
  }
}

export const DAILY_FIRST: readonly DailyFirstEntry[] = [
  { slug: 'unblock', label: 'Today’s garden', done: datedToday('best:unblock:daily') },
  { slug: 'snake', label: 'Today’s apples', done: datedToday('best:snake:daily') },
  { slug: 'acorn-hop', label: 'Today’s sky', done: gardenDone('acorn-hop') },
  { slug: 'plop-landing', label: 'Today’s landing', done: gardenDone('plop-landing'), opensDaily: (s) => get(s, 'plop:played') === '1' },
  { slug: 'sprout-sums', label: 'Today’s flower bed', done: finishedToday('sprout-sums:daily:v1'), from: '2026-12-05' },
  { slug: 'tetris', label: 'Today’s blocks', done: gardenDone('tetris'), from: '2026-12-19' },
]

/**
 * 카드 593: 꽃담 정원 기간 한정 첫 칸. `today`(UTC 날짜 — 데일리 판 경계)가 이 범위(양 끝 포함)일 때만 DAILY_FIRST 맨 앞에 선다.
 * 날짜는 KST 달력 12-19~01-01을 `today` 문자열 비교로 옮긴 것 — 판이 바뀌는 UTC 자정(09:00 KST)에 켜지고 꺼진다.
 * 라벨은 게임 안 데일리 이름(`Daily garden #N`)에 맞춰 Unblock('Today’s garden')과 겹치지 않게.
 * opensDaily 없음: 꽃담은 `?daily=1`이면 처음 온 사람도 시범을 마치거나 Skip한 뒤 오늘의 정원으로 간다(홈 '오늘 호' 링크와 같은 착지).
 * /daily 첫 칸 기간(dailyHubFirst — dailySince + 21일)과는 카드가 따로 정한 별개 기간이다.
 */
export const FENCE_FIRST_WINDOW = { from: '2026-12-19', until: '2027-01-01' } as const
export const FENCE_FIRST: DailyFirstEntry = { slug: 'fence-garden', label: 'Daily garden', done: gardenDone('fence-garden') }

/** 그날 후보 순서. 기간 밖이면 DAILY_FIRST 그 자체(같은 배열 — 출력 diff 0). */
export function dailyFirstOrder(today: string): readonly DailyFirstEntry[] {
  return today >= FENCE_FIRST_WINDOW.from && today <= FENCE_FIRST_WINDOW.until ? [FENCE_FIRST, ...DAILY_FIRST] : DAILY_FIRST
}

/** 오늘 판으로 바로 여는 링크. `?ref=next`(유입 태그)는 그대로, `daily=1`은 DAILY_URL_SLUGS 게임이 읽는다. */
export const dailyHref = (slug: string): string => `/${slug}?ref=next&daily=1`

/**
 * `?daily=1`로 들어와야 첫 화면이 오늘 판인 게임(카드 819) — 쿼리가 없으면 연습·Classic·손 레벨로 연다.
 * Unblock·Snake·Fence Garden은 아래 wantsDailyFromUrl, Falling Blocks는 tetris/daily.ts dailyAccess(출시일 전엔 무시 → Classic)로 읽는다.
 * /daily 카드 링크는 이 게임들에만 `daily=1`을 붙인다. 새 게임이 `?daily=1`을 읽게 되면 여기에 한 줄 더한다
 * (DailyHubGrid.test의 착지 표·읽는 곳 검사가 어긋나면 빨강).
 */
export const DAILY_URL_SLUGS: readonly string[] = ['unblock', 'snake', 'fence-garden', 'tetris']

/** 오늘 판 링크로 들어왔나(`?daily=1` — Play next·홈 '오늘의 퍼즐' 카드 643·/daily 카드). Unblock·Snake·Fence Garden이 첫 화면을 Daily로 연다. 저장과 무관. */
export function wantsDailyFromUrl(search: string): boolean {
  try {
    return new URLSearchParams(search).get('daily') === '1'
  } catch {
    return false
  }
}

export function pickDailyFirst(input: {
  current: string
  storage: Storage1
  /** UTC 날짜(todayUTC). */
  today: string
  all: readonly string[]
  /** 첫 칸(오늘 판) 제외 목록. 기본 FIRST_SLOT_HOLD. */
  hold?: ReadonlySet<string>
}): NextPick | null {
  const known = new Set(input.all)
  const hold = input.hold ?? FIRST_SLOT_HOLD
  for (const d of dailyFirstOrder(input.today)) {
    if (d.slug === input.current || !known.has(d.slug) || hold.has(d.slug)) continue
    if (d.from && input.today < d.from) continue
    if (d.opensDaily && !d.opensDaily(input.storage)) continue
    if (d.done(input.storage, input.today)) continue
    return { slug: d.slug, reason: d.label, original: ORIGINAL_SLUGS.has(d.slug) }
  }
  return null
}
