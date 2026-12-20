'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { sendHit } from '@/lib/hit'
import { HeroPlayButton } from '@/components/HeroPlayButton'
import { BudIcon, FlameIcon, FlowerIcon, PlayIcon } from '@/components/site-chrome/GardenIcons'
import { currentStreak, loadStreak } from '@/lib/dailyStreak'
import { bloomedCount, type Garden } from '@/lib/home/garden'
import { LEAD_SLUG, cardPick, type CardSlug } from '@/lib/home/lead'
import { useTodayLead } from '@/lib/home/useTodayLead'
import { pickTickets, useRecentGames, type TicketGame } from './HeroTickets'

export type TodayCardGame = { slug: CardSlug; title: string }

/** 재방문 줄 링크의 유입 태그(hit.ts entryTag 규칙: 영숫자·_·- 20자 이하) — 아래 Continue 줄의 home-continue와 따로 센다(카드 822). */
export const HOME_RESUME_REF = 'home-resume'
/** 연속 일수 줄은 이 값부터 보인다. 1일은 아직 '연속'이 아니라 숫자를 걸지 않는다(카드 822). */
export const STREAK_MIN = 2

export type ReturnView = {
  /** 방문 연속 일수(STREAK_MIN 이상일 때만, 아니면 null). */
  streak: number | null
  /** 마지막으로 한 게임(히어로에 이미 링크가 있는 게임은 건너뜀). 없으면 null. */
  resume: { slug: string; title: string; href: string } | null
}

/**
 * 카드 822 — 재방문자에게만 맨 아래 'or toss a random seed' 칸(h-11 고정)을 바꾼다. null = 지금 화면 그대로.
 * - 재방문자 = 마운트 뒤 `recent:games`가 비어 있지 않음. 비어 있으면 연속 기록이 있어도 null(첫 방문 화면 그대로, 0일 연속을 보이지 않는다).
 * - 연속 = `site:streak` currentStreak가 STREAK_MIN 이상일 때만. 이름표는 DailyDock과 같은 'Visit streak'(카드 821).
 * - 마지막 게임 = recent 앞에서부터 registry에 있는 첫 게임. `linked`(노란 Play·데스크톱 티켓 줄이 이미 가리키는 게임)는 건너뛴다 —
 *   히어로에 같은 게임 링크가 두 번 나오지 않고, home-resume와 hero-ticket 유입이 한 게임을 나눠 갖지 않는다.
 *   티켓 줄은 1280 이상에서만 보이지만 판정은 폭과 무관하게 같다(정원 3종은 카드 Play가 차례로 권한다).
 * - 이어 할 게임이 없으면 연속 줄만(좁은 폭에서 연속 줄과 'or toss a random seed'가 한 줄에 들어가지 않는다).
 */
export function returnView(recent: readonly string[], streak: number, linked: ReadonlySet<string>, titles: ReadonlyMap<string, string>): ReturnView | null {
  if (recent.length === 0) return null
  const slug = recent.find((s) => !linked.has(s) && titles.has(s))
  const resume = slug ? { slug, title: titles.get(slug)!, href: `/${slug}?ref=${HOME_RESUME_REF}` } : null
  const shown = streak >= STREAK_MIN ? streak : null
  if (!resume && shown === null) return null
  return { streak: shown, resume }
}

/** 사이트 방문 연속(`site:streak`, DailyDock과 같은 읽기). 첫 렌더는 0, 마운트 뒤 읽는다. */
function useVisitStreak(): number {
  const [n, setN] = useState(0)
  useEffect(() => setN(currentStreak(loadStreak('site:streak'))), [])
  return n
}

const SEED_LINK =
  'flex h-11 items-center px-2 text-[13px] font-semibold text-garden-ink-soft underline decoration-dotted decoration-2 underline-offset-4 hover:text-garden-coral-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink rounded-md'

/**
 * 재방문 줄(카드 822): [Visit streak N days] [Back to <게임>]. 오늘 카드 맨 아래 칸(h-11) 안에서만 그린다 — 칸 높이·카드 높이 그대로(CLS 0).
 * 링크는 'or toss a random seed'와 같은 글자 링크 모양(노란 면은 카드 Play 하나). 게임 이름이 길면 말줄임(…).
 */
function ReturnRow({ view }: { view: ReturnView }) {
  const { streak, resume } = view
  return (
    <div data-testid="today-return" className="flex h-11 w-full min-w-0 items-center justify-center gap-2 min-[360px]:gap-3">
      {streak !== null && (
        <p data-testid="today-streak" className="shrink-0 whitespace-nowrap text-[13px] leading-5 font-semibold text-garden-ink-soft">
          Visit streak <FlameIcon className="inline-block h-4 w-4 align-[-0.2em]" />
          <b className="tabular-nums text-garden-ink">{streak}</b> days
        </p>
      )}
      {resume && (
        <Link href={resume.href} onClick={() => sendHit(resume.slug, 'home_resume')} data-testid="today-resume" className={`${SEED_LINK} min-w-0`}>
          <span className="truncate">Back to {resume.title}</span>
        </Link>
      )}
    </div>
  )
}

// 카드 문구(게임 제목은 서버가 registry에서 넘긴다 — 클라이언트에 registry를 싣지 않으려고).
const COPY: Record<CardSlug, { tagline: string; minutes: number }> = {
  // 오늘의 정원 최소 3~4턴(dailyPool) — 규칙 익히는 시범까지 3분
  'fence-garden': { tagline: 'Hop, fence, keep every flower in.', minutes: 3 },
  'slime-slide': { tagline: 'One line, one jelly, one flower.', minutes: 2 },
  'plop-landing': { tagline: 'Charge, boing, land on the flower.', minutes: 1 },
  'acorn-hop': { tagline: 'Fire an acorn down, fly up.', minutes: 3 },
}

type View = {
  /** 카드가 가리키는 게임(data-pick) — 다 피었으면 'daily'. */
  pick: CardSlug | 'daily'
  kicker: string
  kickerWide?: string // 360 이상에서만 붙는 꼬리(320에서 한 줄 유지)
  title: string
  tagline: string
  thumb: string | null // 확장자 없는 경로
  cta: string
  href: string
  /** 링크 쿼리에 `daily=1`(오늘 판으로 바로 여는 기존 관례, dailyFirst.dailyHref) — 꽃담만. */
  daily?: boolean
}

/**
 * 상태 → 카드 문구. 모든 상태가 같은 칸(높이 고정)을 채운다. 테스트도 이 함수의 결과를 본다.
 * 권하는 게임은 cardPick(#643): 꽃담 오늘의 정원 → (끝냈으면) 정원 다음 칸 → (다 피었으면) /daily.
 * 머리글(kicker)은 옆의 꽃 수와 어긋나지 않게(리뷰 #648): 꽃담인데 세 송이 다 = 'Bonus puzzle', 정원 첫 칸(0송이) = 'Start today’s garden',
 * 한 송이 이상 = 'Next in today’s garden'.
 */
export function todayCardView(g: Garden, leadDone: boolean, games: TodayCardGame[]): View {
  const title = (slug: CardSlug) => games.find((x) => x.slug === slug)?.title ?? slug
  const slug = cardPick(g, leadDone)
  if (slug === null) {
    return {
      pick: 'daily',
      kicker: 'Today’s garden is full',
      title: 'All three bloomed',
      tagline: 'New puzzles bloom tomorrow.', // 시각은 쓰지 않는다: 말랑은 현지 자정, 나머지는 UTC 자정(D3)
      thumb: null,
      cta: 'Play more daily games',
      href: '/daily',
    }
  }
  const lead = slug === LEAD_SLUG
  const { tagline, minutes } = COPY[slug]
  const head = lead ? (g.state === 'complete' ? 'Bonus puzzle' : 'Today’s puzzle') : g.state === 'first' ? 'Start today’s garden' : 'Next in today’s garden'
  return {
    pick: slug,
    kicker: `${head} · ${minutes} min`,
    kickerWide: lead && g.state === 'first' ? ' · no sign-up' : undefined,
    title: title(slug),
    tagline,
    thumb: `/art/thumb-${slug}`, // + '-144.webp'(72px 2x, 약 5KB) / '.webp'(512 원본, 3x 기기용)
    cta: `Play today’s ${title(slug)}`,
    href: `/${slug}`,
    daily: lead,
  }
}

/**
 * 홈 히어로 '오늘 호' 카드(D2). 정적 HTML = first(Fence Garden 오늘의 정원 #643, 꽃 3칸 빈칸, 노란 Play 하나).
 * 마운트 뒤 꽃담 오늘 기록·오리지널 3종의 오늘 기록으로 권하는 게임과 in-progress / complete가 바뀐다. 칸 높이는 전부 고정값이라
 * 상태가 바뀌어도 카드 높이는 그대로(CLS 0). 노란색(sun)은 이 카드의 Play 버튼 하나만 쓴다.
 * 재방문자는 맨 아래 칸이 연속 일수·마지막 게임 줄로 바뀐다(카드 822, returnView). 첫 방문자·정적 HTML은 그대로.
 *
 * @param titles 마지막 게임 이름을 찾을 전 게임 목록(slug·제목) — HomeHero가 티켓 줄과 같은 배열을 넘긴다.
 */
export function TodayCard({ games, titles }: { games: TodayCardGame[]; titles: TicketGame[] }) {
  const { garden, leadDone } = useTodayLead()
  const recent = useRecentGames()
  const streak = useVisitStreak()
  const titleBySlug = useMemo(() => new Map(titles.map((g) => [g.slug, g.title])), [titles])
  const titleRecord = useMemo(() => Object.fromEntries(titleBySlug), [titleBySlug])
  const v = todayCardView(garden, leadDone, games)
  // 히어로에 이미 링크가 있는 게임 = 노란 Play + 티켓 줄(HeroTickets와 같은 pickTickets 판정)
  const linked = new Set<string>([v.pick])
  for (const t of pickTickets(garden, cardPick(garden, leadDone), titleRecord, recent)) {
    if (t.kind === 'garden') linked.add(t.slot.slug)
    else if (t.kind === 'continue') linked.add(t.slug)
  }
  const back = returnView(recent, streak, linked, titleBySlug)
  const n = bloomedCount(garden)
  return (
    <section
      aria-labelledby="today-card-title"
      data-testid="today-card"
      data-state={garden.state}
      data-pick={v.pick}
      className="today-card font-ui relative rounded-3xl border-4 border-garden-ink bg-garden-cream p-3 text-garden-ink shadow-[inset_0_2px_0_#fff8ea,0_6px_0_var(--garden-ink-deep)] min-[360px]:p-4"
    >
      <div className="flex h-5 items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[12px] leading-4 font-semibold text-garden-coral-text">
          {v.kicker}
          {v.kickerWide && <span className="max-[359px]:hidden">{v.kickerWide}</span>}
        </p>
        <p role="img" className="flex shrink-0 items-center gap-0.5 text-[13px] leading-none font-bold" aria-label={`Today's garden: ${n} of 3 bloomed`}>
          {garden.slots.map((s) =>
            s.status === 'bloomed' ? (
              <FlowerIcon key={s.slug} className="h-[18px] w-[18px]" />
            ) : (
              <BudIcon key={s.slug} className="h-[18px] w-[18px]" />
            ),
          )}
          <b aria-hidden="true" className="ml-1.5 tabular-nums">
            {n}/3
          </b>
        </p>
      </div>

      <div className="mt-3 flex h-[72px] items-center gap-3 min-[360px]:gap-4">
        <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl border-2 border-garden-ink bg-garden-cream-2">
          {v.thumb ? (
            // 정적 export(이미지 최적화 없음), 크기 고정. fetchPriority low: React가 이 썸네일에 preload를 걸어
            // 히어로 키아트(LCP)와 다투지 않게
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${v.thumb}-144.webp`} srcSet={`${v.thumb}-144.webp 144w, ${v.thumb}.webp 512w`} sizes="72px" alt="" width={72} height={72} decoding="async" fetchPriority="low" className="block h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              <FlowerIcon className="h-10 w-10" />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h2 id="today-card-title" className="font-display truncate text-[24px] leading-8 font-semibold tracking-[-0.015em] min-[360px]:text-[28px]">{v.title}</h2>
          <p className="font-display-italic mt-0.5 truncate text-[13px] leading-5 min-[360px]:text-[15px] text-garden-ink-soft italic">{v.tagline}</p>
        </div>
      </div>

      <Link
        // ?ref=hero-today: 히어로 1차 CTA 유입 코호트(예전 HeroPlayButton의 ?ref=hero와 구분). 링크 수 집계엔 영향 없음
        href={`${v.href}?ref=hero-today${v.daily ? '&daily=1' : ''}`}
        onClick={() => sendHit(v.href.slice(1), 'hero_today')}
        data-testid="today-play"
        className="garden-jelly mt-4 flex h-[52px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border-[3px] border-garden-ink bg-garden-sun px-3 text-[15px] leading-none font-bold text-garden-ink shadow-garden-button min-[360px]:gap-2.5 min-[360px]:text-[17px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
      >
        <PlayIcon className="h-[22px] w-[22px] shrink-0" />
        <span className="truncate">{v.cta}</span>
      </Link>

      <div className="mt-1 flex h-11 items-center justify-center">
        {/* 카드 822: 재방문자만 ReturnRow(다른 컴포넌트라 링크가 새로 그려진다 — 같은 링크가 옆으로 '이동'하면 CLS로 잡힌다) */}
        {back ? <ReturnRow view={back} /> : <HeroPlayButton className={SEED_LINK} />}
      </div>
    </section>
  )
}
