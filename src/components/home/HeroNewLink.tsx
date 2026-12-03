'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { sendHit } from '@/lib/hit'
import { isNew } from '@/lib/newGames'

export type HeroNewGame = { slug: string; title: string; addedDate: string; heroFrom?: string }

/**
 * 홈 히어로 마스트헤드 줄 오른쪽 'New' 링크(#326, 오너 12-02 "NEW 게임에 등록돼 있나").
 * 게임은 서버가 `latestSlug()`(addedDate 최신)로 고른다 — 새 게임을 등록하면 자동으로 이 자리에 오른다.
 * 390 첫 화면에서 새 게임이 보이는 유일한 자리라(히어로가 첫 화면을 다 채운다) 높이 0 추가(마스트헤드 줄 안).
 * 표시: NEW 창(21일) 안이면 'New', 지나면 'Latest'. 정적 HTML은 빌드 시각 기준, 마운트 뒤 클라이언트 시계로 다시 판정
 * (빌드 날짜가 굳지 않게 — HeroMasthead와 같은 이유). 두 낱말 폭이 비슷해 바뀌어도 줄이 밀리지 않는다.
 * upcoming(#413 리뷰 ②): heroFrom이 빌드 뒤에 오는 게임 — 클라이언트 UTC 날짜가 heroFrom에 닿으면 그 게임으로 바꾼다.
 */
export function HeroNewLink({ game: built, upcoming = null, freshAtBuild }: { game: HeroNewGame; upcoming?: HeroNewGame | null; freshAtBuild: boolean }) {
  const [game, setGame] = useState(built)
  const [fresh, setFresh] = useState(freshAtBuild)
  useEffect(() => {
    const now = Date.now()
    const today = new Date(now).toISOString().slice(0, 10)
    const g = upcoming?.heroFrom && upcoming.heroFrom <= today ? upcoming : built
    setGame(g)
    setFresh(isNew(g.addedDate, now))
  }, [built, upcoming])
  return (
    <Link
      href={`/${game.slug}?ref=hero-new`}
      onClick={() => sendHit(game.slug, 'hero_new')}
      data-testid="hero-new"
      data-slug={game.slug}
      className="group -my-1 flex h-11 min-w-0 shrink-0 items-center gap-1.5 rounded-md text-[14px] leading-5 font-semibold text-garden-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink max-[359px]:text-[13px] lg:text-[16px]"
    >
      <span
        data-testid="hero-new-label"
        className="rounded-full border-[1.5px] border-garden-ink bg-garden-sunflower px-1.5 text-[11px] leading-4 font-bold tracking-[0.04em] uppercase lg:text-[12px]"
      >
        {fresh ? 'New' : 'Latest'}
      </span>
      <span className="truncate underline decoration-garden-ink/40 decoration-2 underline-offset-[3px] group-hover:decoration-garden-ink">{game.title}</span>
    </Link>
  )
}
