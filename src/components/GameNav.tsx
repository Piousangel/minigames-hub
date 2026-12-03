'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { gamePages } from '@/lib/games/registry'
import { pickNextGames, type NextPick, type NextPicks } from '@/lib/games/nextGame'
import { withNewFirst } from '@/lib/games/nextNew'
import { dailyHref, pickDailyFirst } from '@/lib/games/dailyFirst'
import { newSlugs } from '@/lib/newGames'
import { todayUTC } from '@/lib/dailyDate'
import { loadPlayedToday } from '@/lib/today'
import { RECENT_KEY } from '@/components/RecordPlay'

const RUN_KEY = 'run:count'

export interface GameNav {
  slug: string // 현재 게임(오버레이가 리더보드 존재 여부 등을 판단할 때 씀)
  nextSlug: string | null // 다음에 권할 게임
  nextTitle: string | null
  nextHref: string | null // 다음 게임 링크(오늘 판이면 `&daily=1`) — 오버레이·결과 시트·레일이 같은 곳으로
  runCount: number // 이번 세션 연속 플레이 수
  picks: NextPicks // 레일용 2장(같은 장르·다른 입력)
}

const Ctx = createContext<GameNav>({ slug: '', nextSlug: null, nextTitle: null, nextHref: null, runCount: 0, picks: { same: null, diff: null } })
export const useGameNav = () => useContext(Ctx)

/**
 * 게임 페이지의 '다음 게임' 단일 소스(체류/세션연장 핵심). NextRail(보드 아래 카드)과
 * GameOverlay(승/패 모달의 '다음 게임' 버튼)가 이 하나의 픽을 공유한다 — 그래서 RUN 카운터가
 * 이중 증가하지 않는다. 픽 규칙: 오늘·세션·최근 미플레이 우선, 같은 카테고리 우선, RUN으로 회전.
 * 클라이언트 전용(하이드레이션 안전). 프로바이더 밖에선 nextSlug=null이라 버튼이 안 뜬다.
 */
export function GameNavProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [nav, setNav] = useState<GameNav>({ slug, nextSlug: null, nextTitle: null, nextHref: null, runCount: 0, picks: { same: null, diff: null } })

  useEffect(() => {
    let run = 0
    try {
      run = (Number(sessionStorage.getItem(RUN_KEY)) || 0) + 1
      sessionStorage.setItem(RUN_KEY, String(run))
    } catch {
      run = 1
    }
    const played = new Set(loadPlayedToday(todayUTC()))
    let recent: string[] = []
    try {
      recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') as string[]
    } catch {
      recent = []
    }
    const input = { current: slug, all: gamePages.map((g) => g.slug), exclude: [...played, ...recent], run }
    // 세션 첫 추천은 같은 장르의 NEW 오리지널을 먼저(#326) — run ≥ 2·NEW 창 밖은 원래 규칙 그대로
    const now = Date.now()
    const base = withNewFirst(pickNextGames(input), input, newSlugs(now), now)
    // #392 첫 칸 = 아직 안 한 데일리의 오늘 판(저장은 읽기만). 없으면(다 했거나 저장소 막힘) 기존 추천 그대로.
    let today: NextPick | null = null
    try {
      today = pickDailyFirst({ current: slug, storage: window.localStorage, today: todayUTC(), all: input.all })
    } catch {
      today = null
    }
    // 오늘 판 카드와 둘째 카드(same)가 같은 게임이면 그 게임을 빼고 다시 고른다(#405 리뷰 ② — 같은 카드 2장 방지)
    let picks: NextPicks = base
    if (today) {
      const rest = { ...input, all: input.all.filter((s) => s !== today!.slug) }
      const other = base.same?.slug === today.slug || base.diff?.slug === today.slug ? withNewFirst(pickNextGames(rest), rest, newSlugs(now), now) : base
      picks = { ...other, today }
    }
    const nextSlug = today?.slug ?? picks.same?.slug ?? picks.diff?.slug ?? null
    const g = nextSlug ? gamePages.find((p) => p.slug === nextSlug) : null
    const nextHref = !nextSlug ? null : today ? dailyHref(nextSlug) : `/${nextSlug}?ref=next`
    // 오늘 판이면 덮개·시트 버튼도 그렇게 말한다('Next: Today’s Unblock' — 좁은 덮개에서 한 줄, #405 리뷰 ④). 폰에선 레일이 접힘선 아래라 덮개가 주 경로
    const nextTitle = g ? (today ? `Today’s ${g.h1}` : g.h1) : null
    setNav({ slug, nextSlug, nextTitle, nextHref, runCount: run, picks })
  }, [slug])

  return <Ctx.Provider value={nav}>{children}</Ctx.Provider>
}
