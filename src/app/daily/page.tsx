import { ogImage } from '@/lib/og/ogImage'
import type { Metadata } from 'next'
import Link from 'next/link'
import { gamePages } from '@/lib/games/registry'
import { DEFAULT_META, gameMeta } from '@/lib/games/gameMeta'
import { GardenChipNav, GardenFaq, GardenHubHead, GardenHubPage, HAESSI_SKY, categoryOf, gardenLink } from '@/components/garden-hub/GardenHub'
import { DailyHubGrid } from '@/components/garden-hub/DailyHubGrid'
import { DailySetTrophy } from '@/components/garden-hub/DailySetTrophy'
import { DailyTodayRow } from '@/components/garden-hub/DailyTodayRow'
import { dailyHubWindows } from '@/lib/games/dailyHubFirst'
import { ORIGINAL_SLUGS } from '@/lib/games/nextGame'
import { DAILY_URL_SLUGS } from '@/lib/games/dailyFirst'
import { DailyCountdown } from '@/components/DailyCountdown'
import { GARDEN_SLUGS } from '@/lib/home/garden'
import { siteConfig } from '@/lib/siteConfig'

// 데일리 허브 — "daily puzzle games / daily word game" 같은 고의도·습관성 검색을 잡는 SEO
// 랜딩이자 데일리 스위트(streak·카운트다운)를 묶는 재방문 허브. 순수 SSG(gameMeta.daily 재사용).

const H1 = 'Free Daily Puzzle Games'
const TITLE = 'Daily Browser Puzzles — Free 90-Second Brain Games'
const META_DESC =
  'Play free daily browser puzzles — word, logic, and number games with shared daily boards, local streaks, and spoiler-free sharing. No sign-up.'
const INTRO =
  'A fresh set of puzzles, every single day — free in your browser with no download and no sign-up. Everyone gets the same daily board, so you and your friends can compare how you did, and each daily game keeps its own day streak you will not want to break. From daily word games and grouping puzzles to logic and number challenges, there is a new reason to come back every morning. Your streaks, best scores and stats all save right in your browser, and a countdown ticks down to the next day’s puzzles. Miss a single day? In most games a streak freeze, if you have earned one, keeps your streak alive. Solve today’s, share the spoiler-free grid, and come back tomorrow for the next one.'

// 연속·프리즈·자정 글은 실제 규칙대로(카드 821): 연속은 게임마다 따로, 프리즈는 bumpStreak를 쓰는 게임과 방문 연속에만
// (정원 결과 시트를 쓰는 말랑·뿅·도토리·Falling Blocks는 nextStreak — 프리즈 없음), 말랑만 현지 자정(D3). 규칙을 바꾸면 이 글도 바꾼다.
const FAQ: { q: string; a: string }[] = [
  { q: 'What is a daily game?', a: 'A daily game gives everyone the same puzzle for that calendar day, generated from the date. You get one board per day per game — solve it, then come back tomorrow for a fresh one.' },
  { q: 'Do my streaks and stats save?', a: 'Yes, in your browser. Each daily game keeps its own day streak: finish that game’s daily board (some games count only a win) to extend it. Your best score, longest streak and (for games with a win condition) your win rate are kept locally — no account needed. The visit streak under each game is separate: it grows on any day you open at least one game.' },
  { q: 'What happens if I miss a day?', a: 'In most daily games, and in the visit streak, a streak freeze can bridge a single missed day so your streak survives. You earn one each time that streak reaches a multiple of five days, and you can hold up to two. Miss two days in a row and the streak starts over. Slime Slide, Plop Landing, Acorn Hop and Falling Blocks have no streak freezes: miss a day there and that streak starts over at 1.' },
  { q: 'Can I share my result without spoiling it?', a: 'Yes. Daily games make a spoiler-free result card — a grid of colored squares that shows how you did without revealing the answer.' },
  { q: 'Is there a new puzzle every day?', a: 'Yes. Most daily games roll over to a new board at midnight UTC, and the countdown at the top of this page shows the time until then. Slime Slide is the exception: it rolls over at midnight in your own time zone.' },
]

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: META_DESC,
  alternates: { canonical: '/daily' },
  openGraph: {
    title: TITLE,
    description: META_DESC,
    url: '/daily',
    siteName: siteConfig.name,
    type: 'website',
    images: ogImage(),
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: META_DESC },
}

export default function DailyHub() {
  const games = gamePages.filter((g) => (gameMeta[g.slug] ?? DEFAULT_META).daily)
  const windows = dailyHubWindows(gameMeta, ORIGINAL_SLUGS)
  const builtAt = Date.now()
  // 맨 위 줄(카드 823)이 쓰는 이름만 — 정원 3종 + 첫 칸 후보(windows)
  const rowSlugs = new Set<string>([...GARDEN_SLUGS, ...windows.map((w) => w.slug)])
  const rowTitles = Object.fromEntries(gamePages.filter((g) => rowSlugs.has(g.slug)).map((g) => [g.slug, g.h1]))

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: H1,
        description: META_DESC,
        url: `${siteConfig.url}/daily`,
      },
      {
        '@type': 'ItemList',
        itemListElement: games.map((g, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${siteConfig.url}/${g.slug}`,
          name: g.h1,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQ.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  }

  return (
    <GardenHubPage page="daily">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* 오늘의 정원 = 해씨(D5). 카운트다운은 '밤 정원 판'(내일 판이 오기 전 밤) */}
      <GardenHubHead
        crumbs={[{ href: '/', label: 'Home' }, { label: 'Daily' }]}
        kicker={`Today’s garden · ${games.length} daily games`}
        title={H1}
        art={{ mascot: 'haessi-cheer', wash: HAESSI_SKY }}
      >
        {/* 카드 823: 헤더 pill(Today x/3)을 눌러 온 사람이 첫 화면에서 남은 정원 판을 본다 — 390에서 카운트다운 아래는 첫 화면(844) 밖이라
            제목 바로 아래(소개 문단 위)에 둔다. 판정은 pill과 같은 훅, 정적 HTML은 first 모양(같은 크기 칸) */}
        <DailyTodayRow titles={rowTitles} windows={windows} builtAt={builtAt} dailyParamSlugs={DAILY_URL_SLUGS} />
        <p>{INTRO}</p>
      </GardenHubHead>
      <DailyCountdown />
      <DailySetTrophy />

      {/* Daily Precision Spotlight chain: connects /daily players straight into the complete 3-game Daily Precision Trilogy without shifting grid layout */}
      <section
        aria-label="Featured daily precision puzzles"
        data-testid="daily-halve-it-chain"
        className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-garden-ink bg-garden-cream px-4 py-3 text-garden-ink shadow-[var(--garden-highlight),var(--garden-shadow-seed)]"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-garden-coral-text">
            Daily Precision Trilogy · 5 UTC Rounds Each
          </p>
          <p className="mt-0.5 text-[15px] leading-5 font-semibold text-garden-ink">
            Halve It (50/50 geometry), True Hue (OKLab color), &amp; Dead Level (torque balance)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/halve-it"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-sun px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Halve It →
          </Link>
          <Link
            href="/true-hue"
            data-testid="daily-true-hue-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play True Hue →
          </Link>
          <Link
            href="/dead-level"
            data-testid="daily-dead-level-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Dead Level →
          </Link>
          <Link
            href="/tile-bloom"
            data-testid="daily-tile-bloom-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Tile Bloom →
          </Link>
          <Link
            href="/nectar-pour"
            data-testid="daily-nectar-pour-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Nectar Pour →
          </Link>
          <Link
            href="/petal-stack"
            data-testid="daily-petal-stack-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Petal Stack →
          </Link>
          <Link
            href="/meadow-peaks"
            data-testid="daily-meadow-peaks-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Meadow Peaks →
          </Link>
          <Link
            href="/nonogram-bloom"
            data-testid="daily-nonogram-bloom-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Nonogram Bloom →
          </Link>
          <Link
            href="/vine-link"
            data-testid="daily-vine-link-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Vine Link →
          </Link>
          <Link
            href="/honeycomb-hexa"
            data-testid="daily-honeycomb-hexa-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Honeycomb Hexa →
          </Link>
          <Link
            href="/dewdrop-pop"
            data-testid="daily-dewdrop-pop-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Dewdrop Pop →
          </Link>
          <Link
            href="/bloom-cascade"
            data-testid="daily-bloom-cascade-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Bloom Cascade →
          </Link>
          <Link
            href="/botanical-mahjong"
            data-testid="daily-botanical-mahjong-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Botanical Mahjong →
          </Link>
          <Link
            href="/meadow-freecell"
            data-testid="daily-meadow-freecell-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Meadow FreeCell →
          </Link>
          <Link
            href="/spider-bloom"
            data-testid="daily-spider-bloom-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Spider Bloom →
          </Link>
          <Link
            href="/meadow-sudoku"
            data-testid="daily-meadow-sudoku-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Meadow Sudoku →
          </Link>
          <Link
            href="/clover-klondike"
            data-testid="daily-clover-klondike-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Clover Klondike →
          </Link>
          <Link
            href="/meadow-2048"
            data-testid="daily-meadow-2048-link"
            className="garden-jelly inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-cream"
          >
            Play Meadow 2048 →
          </Link>
        </div>
      </section>

      {/* 새 오리지널 데일리 1개를 기간 동안 첫 칸에(카드 593) — 기간 밖이면 위 순서 그대로. 구조화 데이터 순서는 그대로 둔다.
          `?daily=1`을 읽는 게임 링크에만 daily=1(카드 819) — 처음 온 사람도 오늘 판으로 연다 */}
      <DailyHubGrid
        games={games.map((g) => ({ slug: g.slug, h1: g.h1, shortDescription: g.shortDescription, category: categoryOf(g.slug) }))}
        label="Daily games"
        windows={windows}
        builtAt={builtAt}
        dailyParamSlugs={DAILY_URL_SLUGS}
      />

      <GardenFaq id="daily-faq" items={FAQ} />

      <GardenChipNav
        label="Browse by category"
        title="Browse by category"
        links={['puzzle', 'arcade', 'classic', 'skill'].map((c) => ({ href: `/category/${c}`, label: `${c[0].toUpperCase()}${c.slice(1)} games` }))}
      />

      <p className="mt-10 border-t border-dashed border-garden-ink/30 pt-5 text-[14px] leading-6 text-garden-ink-soft">
        Sister Physics Lab:{' '}
        <a
          href="https://sandlab.app/daily"
          rel="noopener noreferrer"
          className={`hit-44 ${gardenLink}`}
        >
          Play today&apos;s falling-sand physics puzzle on Sandlab →
        </a>
      </p>
    </GardenHubPage>
  )
}
