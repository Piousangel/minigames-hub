import { gameMeta } from './games/gameMeta'

/**
 * '홈 신선함'(DOMAIN §3) — 최근 추가 게임을 NEW로 표시해 복귀 유저에게 홈이 죽은 격자로
 * 안 보이게 한다. addedDate 기준 자동 만료(재빌드 없이 클라이언트 now로 판정).
 */
export const NEW_WINDOW_DAYS = 21

const DAY = 86_400_000

/** addedDate가 now로부터 NEW_WINDOW_DAYS 이내면 true(미래 날짜는 하루 여유). */
export function isNew(addedDate: string | undefined, nowMs: number): boolean {
  if (!addedDate) return false
  const t = Date.parse(addedDate + 'T00:00:00Z')
  if (!Number.isFinite(t)) return false
  const age = nowMs - t
  return age >= -DAY && age < NEW_WINDOW_DAYS * DAY
}

/** 최근 추가 게임 slug, 최신순. */
export function newSlugs(nowMs: number): string[] {
  return Object.entries(gameMeta)
    .filter(([, m]) => isNew(m.addedDate, nowMs))
    .sort((a, b) => ((b[1].addedDate ?? '') < (a[1].addedDate ?? '') ? -1 : 1))
    .map(([slug]) => slug)
}

/**
 * 홈 최상단 '최신 출시' 슬롯의 게임: addedDate가 가장 늦은 게임(동률이면 gameMeta에서 나중에 선언된 쪽).
 * 만료 없이 항상 하나를 보여 줘서(서버 렌더, 레이아웃 흔들림 없음) 새 게임을 내면 자동으로 최상단에 오른다.
 */
export function latestSlugs(n = 3, meta: Record<string, { addedDate?: string }> = gameMeta): string[] {
  // 날짜 내림차순, 동률이면 gameMeta에서 나중에 선언된 쪽이 앞(= 최신으로 본다). 안정 정렬을 위해 선언 순서를 같이 기록한다.
  return Object.entries(meta)
    .map(([slug, m], order) => ({ slug, date: m.addedDate ?? '', order }))
    .filter((x) => x.date)
    .sort((a, b) => (a.date === b.date ? b.order - a.order : a.date < b.date ? 1 : -1))
    .slice(0, Math.max(0, n))
    .map((x) => x.slug)
}

/** 가장 최근에 추가된 게임 하나(latestSlugs의 첫 항목). */
export function latestSlug(meta: Record<string, { addedDate?: string }> = gameMeta): string | null {
  return latestSlugs(1, meta)[0] ?? null
}

/**
 * 홈 히어로 'New' 칸 기간 한정 덮어쓰기(D-1209-05 ⑤, #549): 꽃담 '오늘의 정원' 첫 주(12-10 00:00 ~ 12-16 23:59 KST)에만
 * 이 칸이 꽃담을 가리킨다. addedDate는 그대로(사실과 다른 표시 금지) — 날짜 비교로 12-17 00:00 KST에 latestSlug 규칙으로 자동 복귀.
 */
export const HERO_NEW_OVERRIDE = {
  slug: 'fence-garden',
  from: Date.parse('2026-12-10T00:00:00+09:00'),
  until: Date.parse('2026-12-17T00:00:00+09:00'), // 이 순간부터 기간 밖
} as const

/** nowMs가 덮어쓰기 기간 [from, until) 안이면 true. */
export function heroNewInWindow(nowMs: number): boolean {
  return nowMs >= HERO_NEW_OVERRIDE.from && nowMs < HERO_NEW_OVERRIDE.until
}

/** 홈 히어로 'New' 칸 게임: 기간 안이고 meta에 있으면 꽃담, 아니면 latestSlug(meta). */
export function heroNewSlug(meta: Record<string, { addedDate?: string }>, nowMs: number): string | null {
  return heroNewInWindow(nowMs) && meta[HERO_NEW_OVERRIDE.slug] ? HERO_NEW_OVERRIDE.slug : latestSlug(meta)
}
