'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { BudIcon, FlowerIcon, SunIcon } from '@/components/site-chrome/GardenIcons'
import { todayPillText } from '@/components/site-chrome/chromeBase'
import { dailyHubFirst, type DailyHubWindow } from '@/lib/games/dailyHubFirst'
import { GARDEN_SLUGS, bloomedCount, type GardenState } from '@/lib/home/garden'
import { LEAD_SLUG } from '@/lib/home/lead'
import { useTodayLead } from '@/lib/home/useTodayLead'

/** 이 줄 링크의 유입 태그(hit.ts entryTag 규칙: 영숫자·_·- 20자 이하) — 그리드 첫 칸의 daily-hub와 따로 센다. */
export const DAILY_TODAY_REF = 'daily-today'

/** 줄 링크: 오늘 판으로. `?daily=1`을 읽는 게임(dailyFirst DAILY_URL_SLUGS — 그리드와 같은 목록)에만 daily=1. */
export const dailyTodayHref = (slug: string, dailyParam: boolean): string => `/${slug}?ref=${DAILY_TODAY_REF}${dailyParam ? '&daily=1' : ''}`

/** 윗줄 둘째 구절(첫 구절은 헤더 pill과 같은 글 — todayPillText). */
export function todayRest(state: GardenState, bloomed: number): string {
  if (state === 'complete') return 'see you tomorrow'
  if (state === 'in-progress') return `${GARDEN_SLUGS.length - bloomed} left today`
  return 'pick one'
}

/**
 * /daily 맨 위 '오늘의 정원' 줄(카드 823). 헤더 pill(Today x/3)을 눌러 온 사람이 첫 화면에서 남은 정원 판을 보고 바로 누른다.
 * - 판정 = 헤더 pill과 같은 훅(useTodayLead → useTodayGarden → readGarden, GARDEN_SLUGS 순서). 읽기만 한다.
 * - 정적 HTML·첫 렌더 = first 모양(D2). 마운트 뒤 같은 크기 칸에서 글자·색만 바뀐다 — 칸 수·높이 불변(CLS 0).
 * - 기간 안 새 오리지널 데일리(dailyHubFirst — 그리드 첫 칸과 같은 판정, 지금 꽃담) 한 칸을 아래에 더한다. 칸이 있는지는
 *   빌드 시각으로만 정하고(칸 수 불변), 클라이언트 시계는 칸 안의 게임만 바꾼다. 꽃담이면 '오늘 끝냄'(readLeadDone, 홈 카드와 같은 판정)에
 *   'Played today'라고만 쓴다 — 결과 무관이라 'Bloomed'·완료라고 쓰지 않는다(lead.ts).
 * 칸 순서는 고정(남은 칸을 앞으로 옮기지 않는다 — 자리 이동도 레이아웃 이동이다).
 */
export function DailyTodayRow({
  titles,
  windows,
  builtAt,
  dailyParamSlugs = [],
}: {
  /** slug → 게임 이름(정원 3종 + windows의 게임). 서버(page)가 registry에서 넘긴다. */
  titles: Record<string, string>
  windows: DailyHubWindow[]
  builtAt: number
  dailyParamSlugs?: readonly string[]
}) {
  const { garden, leadDone } = useTodayLead()
  const [now, setNow] = useState(builtAt)
  useEffect(() => setNow(Date.now()), [])
  // 새 데일리 칸이 있는지는 빌드 시각(정적 HTML)으로만 정한다 — 마운트 뒤 칸을 넣거나 빼면 아래 소개·카운트다운·그리드가 밀린다(CLS).
  // 클라이언트 시계는 같은 칸 안의 게임만 바꾼다: 지금 기간 안 게임이 따로 있으면 그 게임, 없으면(기간이 막 끝남) 빌드 때 게임 그대로 —
  // 다음 배포의 정적 HTML에서 칸이 빠진다. 빌드 때 없던 칸은 마운트 뒤에도 넣지 않는다(다음 배포에서 생긴다).
  const built = dailyHubFirst(windows, builtAt)
  const fresh = built && (dailyHubFirst(windows, now) ?? built)
  const bloomed = bloomedCount(garden)
  const pill = todayPillText(garden.state, bloomed)
  const freshPlayed = fresh === LEAD_SLUG && leadDone

  return (
    <nav
      aria-label="Today’s garden puzzles"
      data-testid="daily-today"
      data-state={garden.state}
      className="font-ui mb-5 rounded-[16px] border-2 border-garden-ink bg-garden-cream p-3 text-garden-ink shadow-[var(--garden-highlight),var(--garden-shadow-seed)] sm:p-4"
    >
      <p className="flex h-6 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[14px] leading-5" data-testid="daily-today-summary">
        {garden.state === 'first' ? <SunIcon className="h-[18px] w-[18px] shrink-0" /> : <FlowerIcon className="h-[18px] w-[18px] shrink-0" />}
        {/* 한 글자 덩어리(텍스트 노드 하나)로 둔다 — 앞 구절 폭이 바뀌어도 뒤 구절이 옆으로 밀리지 않게(가로 이동도 CLS) */}
        <span className="min-w-0 truncate font-semibold tabular-nums">{`${pill.label} · ${todayRest(garden.state, bloomed)}`}</span>
      </p>
      <ul className="mt-2 grid grid-cols-3 gap-2 sm:gap-3">
        {garden.slots.map((s) => {
          const done = s.status === 'bloomed'
          return (
            <li key={s.slug}>
              <Link
                href={dailyTodayHref(s.slug, dailyParamSlugs.includes(s.slug))}
                data-testid={`daily-today-${s.slug}`}
                data-state={s.status}
                className={`garden-jelly flex h-16 flex-col justify-center rounded-[12px] border-2 border-garden-ink px-2 sm:px-3 ${done ? 'bg-[#eef7e6]' : 'bg-garden-cream-2 hover:bg-[#f7e2b8]'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream`}
              >
                {/* 칸 사이 공백 글자는 flex라 화면에 안 그려지고, 접근 이름·글자 복사에만 남는다 */}
                <span className="line-clamp-2 text-[13px] leading-4 font-semibold sm:text-[15px] sm:leading-5">{titles[s.slug] ?? s.slug}</span>{' '}
                <span className={`mt-1 flex h-4 items-center gap-1 whitespace-nowrap text-[12px] leading-4 font-semibold ${done ? 'text-garden-leaf-text' : 'text-garden-ink'}`}>
                  {done ? <FlowerIcon className="h-3.5 w-3.5 shrink-0" /> : <BudIcon className="h-3.5 w-3.5 shrink-0" />}
                  {done ? 'Bloomed' : 'Play'}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      {fresh && (
        <Link
          href={dailyTodayHref(fresh, dailyParamSlugs.includes(fresh))}
          data-testid="daily-today-new"
          data-slug={fresh}
          data-state={freshPlayed ? 'played' : 'unplayed'}
          className="garden-jelly mt-2 flex h-[52px] items-center gap-2 rounded-[12px] border-2 border-garden-ink bg-garden-cream-2 px-3 hover:bg-[#f7e2b8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream sm:gap-3"
        >
          <span className="shrink-0 rounded-full border-[1.5px] border-garden-ink bg-garden-paper px-2 text-[11px] leading-[18px] font-semibold">New daily</span>{' '}
          {/* 상태 글은 이름 아래 왼쪽에(오른쪽 끝에 두면 'Play' → 'Played today'로 폭이 바뀔 때 글자 시작점이 옆으로 밀린다) */}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[14px] leading-5 font-semibold">{titles[fresh] ?? fresh}</span>{' '}
            <span className={`h-4 whitespace-nowrap text-[12px] leading-4 font-semibold ${freshPlayed ? 'text-garden-leaf-text' : ''}`}>
              {freshPlayed ? 'Played today' : 'Play'}
            </span>
          </span>
        </Link>
      )}
    </nav>
  )
}
