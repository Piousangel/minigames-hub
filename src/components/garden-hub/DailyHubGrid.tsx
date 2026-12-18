'use client'

import { useEffect, useState } from 'react'
import type { GameCategory } from '@/lib/games/gameMeta'
import { dailyHubFirst, dailyHubHref, dailyHubOrder, type DailyHubWindow } from '@/lib/games/dailyHubFirst'
import { SeedCard } from '@/components/home/SeedCard'

export type DailyHubCard = { slug: string; h1: string; shortDescription: string; category: GameCategory }

/**
 * /daily 데일리 게임 격자(카드 593) — GardenGameGrid와 같은 마크업에, 새 오리지널 데일리 1개를 기간 동안 첫 칸에 둔다.
 * SSG라 정적 HTML은 빌드 시각(builtAt)으로 고르고, 마운트 뒤 클라이언트 시계로 다시 골라(홈 New 칸과 같은 방식)
 * 재배포 없이 기간 끝에 원래 순서로 돌아간다. 카드 크기가 모두 같아 자리만 바뀐다.
 * 첫 칸 링크에만 `?ref=daily-hub`. 기간 밖에서는 GardenGameGrid 출력과 같다(DailyHubGrid.test).
 * 카드 819: `?daily=1`을 읽는 게임(dailyParamSlugs = dailyFirst DAILY_URL_SLUGS)의 링크에만 `daily=1` — 처음 온 사람도 오늘 판으로 연다.
 * 목록은 서버(page)가 넘긴다(dailyFirst를 이 클라이언트 칸 번들에 싣지 않게). 나머지 링크는 그대로다.
 */
export function DailyHubGrid({
  games,
  label,
  windows,
  builtAt,
  dailyParamSlugs = [],
}: {
  games: DailyHubCard[]
  label: string
  windows: DailyHubWindow[]
  builtAt: number
  dailyParamSlugs?: readonly string[]
}) {
  const [now, setNow] = useState(builtAt)
  useEffect(() => setNow(Date.now()), [])
  const first = dailyHubFirst(windows, now)
  const ordered = dailyHubOrder(games, first)
  return (
    <section aria-label={label}>
      {/* 카드 제목이 h3라 h1 → h3 건너뜀(axe heading-order)을 막는 화면 읽기용 h2 — 보이는 화면은 그대로 */}
      <h2 className="sr-only">{label}</h2>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {ordered.map((g) => (
          <li key={g.slug}>
            <SeedCard
              slug={g.slug}
              title={g.h1}
              description={g.shortDescription}
              category={g.category}
              href={dailyHubHref(g.slug, g.slug === first, dailyParamSlugs.includes(g.slug))}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
