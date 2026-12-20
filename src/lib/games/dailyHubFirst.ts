/**
 * /daily 첫 칸 = 새 데일리(카드 593). 순수 함수 — 시각(nowMs)은 부르는 쪽이 넘긴다.
 *
 * 대상: `dailySince`가 가장 최근인 오리지널 데일리 1개. 기간 = dailySince 날(UTC 00:00)부터 dailySince + 21일 날 끝까지.
 * - 오리지널만 보는 이유: 이 칸은 사이트 안에서 새 오리지널 데일리를 만나게 하는 자리다(카드 의도 = 꽃담 노출).
 *   Falling Blocks(tetris, dailySince 12-19)처럼 오리지널이 아닌 데일리는 Play next 첫 칸·스포트라이트로 이미 편입된다.
 * - dailySince가 아직 안 온 게임은 그날까지 후보가 아니다(지금 기간 안의 것 중 가장 최근).
 * 기간 밖이면 null → 목록은 지금 순서(registry) 그대로.
 * 이 파일은 값 import가 없다(클라이언트 칸이 같이 가져가도 gameMeta·컬렉션이 번들에 더 붙지 않게) — 목록은 부르는 쪽이 넘긴다.
 */
export const DAILY_HUB_DAYS = 21
/** 첫 칸 링크에만 붙는 유입 태그(hit.ts entryTag 규칙: 영숫자·_·- 20자 이하). */
export const DAILY_HUB_REF = 'daily-hub'

const DAY = 86_400_000

export interface DailyHubWindow {
  slug: string
  /** 이 순간부터 기간 안(ms, UTC 00:00) */
  from: number
  /** 이 순간부터 기간 밖(ms) */
  until: number
}

/** 후보 기간들 — dailySince 최근 순. 빌드(서버)에서 gameMeta·ORIGINAL_SLUGS로 만들어 클라이언트에 넘긴다. */
export function dailyHubWindows(meta: Record<string, { daily?: boolean; dailySince?: string }>, originals: ReadonlySet<string>): DailyHubWindow[] {
  return Object.entries(meta)
    .filter(([slug, m]) => m.daily && m.dailySince && originals.has(slug))
    .map(([slug, m]) => {
      const from = Date.parse(`${m.dailySince}T00:00:00Z`)
      return { slug, from, until: from + (DAILY_HUB_DAYS + 1) * DAY }
    })
    .filter((w) => Number.isFinite(w.from))
    .sort((a, b) => b.from - a.from)
}

/** nowMs에 첫 칸을 받는 게임(기간 안 후보 중 dailySince가 가장 최근). 없으면 null. */
export function dailyHubFirst(windows: readonly DailyHubWindow[], nowMs: number): string | null {
  return windows.find((w) => nowMs >= w.from && nowMs < w.until)?.slug ?? null
}

/**
 * /daily 카드 링크(카드 819). 첫 칸이면 `ref=daily-hub`, `?daily=1`을 읽는 게임(dailyFirst DAILY_URL_SLUGS)이면 `daily=1`.
 * 둘 다 아니면 undefined → SeedCard 기본 `/slug`(예전 href 그대로).
 */
export function dailyHubHref(slug: string, first: boolean, dailyParam: boolean): string | undefined {
  const q = [first ? `ref=${DAILY_HUB_REF}` : '', dailyParam ? 'daily=1' : ''].filter(Boolean)
  return q.length ? `/${slug}?${q.join('&')}` : undefined
}

/** 첫 칸 게임을 맨 앞으로, 나머지는 원래 순서. first가 null이거나 목록에 없으면 같은 배열을 그대로 돌려준다. */
export function dailyHubOrder<T extends { slug: string }>(games: readonly T[], first: string | null): readonly T[] {
  const i = first ? games.findIndex((g) => g.slug === first) : -1
  return i < 0 ? games : [games[i], ...games.slice(0, i), ...games.slice(i + 1)]
}
