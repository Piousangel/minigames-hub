import Link from 'next/link'
import { accentVar, DEFAULT_META, gameMeta } from '@/lib/games/gameMeta'
import { GARDEN_PAPER_BOARD, gameWorld } from '@/lib/games/gardenRollout'
import { roundFont } from '@/app/roundFont'
import { GAME_INTROS } from '@/lib/games/gameIntros'
import { EDITORIAL_GUIDES, getGameFaq } from '@/lib/games/editorialGuides'
import { getEditionInfo } from '@/lib/games/editionPairs'
import { MEASURED, measuredScriptUrl, type MeasuredBlock } from '@/lib/games/measured'
import { hasLeaderboard } from '@/lib/leaderboard'
import type { GamePage } from '@/lib/games/registry'
import { AdSlot } from '@/components/ads/AdSlot'
import { Leaderboard } from '@/components/Leaderboard'
import { Reactions } from '@/components/Reactions'
import { Comments } from '@/components/Comments'
import { RecordPlay } from '@/components/RecordPlay'
import { ShareButtons } from '@/components/ShareButtons'
import { Reveal } from '@/components/Reveal'
import { NextRail } from '@/components/NextRail'
import { GameNavProvider } from '@/components/GameNav'
import { GameSwitcher } from '@/components/GameSwitcher'
import { GameStats } from '@/components/GameStats'
import { DailyDock } from '@/components/DailyDock'
import { ObjectiveBanner } from '@/components/ObjectiveBanner'
import { CollectionLinks } from '@/components/CollectionLinks'
import { RelatedGames } from '@/components/RelatedGames'
import { GameLicensingBridge } from '@/components/licensing/GameLicensingBridge'
import { EmbedModeBridge } from '@/components/licensing/EmbedModeBridge'
import { hasGameLicensingBridge } from '@/lib/licensing/catalog'
import { articlesForGame, guideForGame } from '@/content'
import { moreGuidesForGame, type GuideLink } from '@/content/related'

/** 가이드 링크 앞 표시 — 공략 📖 · 데이터 기사 📊 · 설계 노트 ✏️ (Go deeper 예전 표시 그대로) */
const GUIDE_MARK: Record<GuideLink['kind'], string> = { guide: '📖', data: '📊', 'design-notes': '✏️' }
/** Go deeper·More guides 링크 — 한 줄 전체가 누르는 자리, 높이 ≥44px(허브 터치 기준, #662 리뷰). 두 줄로 접히면 글 높이만큼 커진다 */
const GUIDE_LINK = 'flex min-h-11 items-center py-1 text-accent hover:underline'

/** 오리지널 방의 강조색(정원 금빛) — 제목 밖 섹션 머리·페이지 --accent */
const ROOM_GOLD = '#ffc933'

/** 하단 섹션 헤딩. 정원 틀(R7)은 Fraunces + ink(글로우·액센트색 없음).
 *  오리지널 방(garden-room)은 예전 화면 그대로 — 정원 금빛 산세리프 + 글로우(R8 뒤 남은 네온, HANDOFF). */
function SectionHeading({ children, garden }: { children: React.ReactNode; garden: boolean }) {
  if (garden) {
    return (
      <div className="mb-4 flex items-center gap-3">
        <h2 className="garden-section-heading font-display text-xl">{children}</h2>
        <span aria-hidden="true" className="garden-section-rule h-0.5 flex-1 rounded-full" />
      </div>
    )
  }
  return (
    <div className="mb-4 flex items-center gap-3">
      <h2
        className="neon-text text-sm font-bold uppercase tracking-[0.15em]"
        style={{ color: ROOM_GOLD }}
      >
        {children}
      </h2>
      <span
        aria-hidden="true"
        className="h-px flex-1"
        style={{ background: `linear-gradient(to right, ${ROOM_GOLD}55, transparent)` }}
      />
    </div>
  )
}

/** 측정 블록(#493, D-1206-01 ②) — About 안. check:thin 판정: 숫자 + `[data-method]` 한 줄 + 출처 `<a href>` */
function MeasuredSection({ m }: { m: MeasuredBlock }) {
  return (
    <section data-measured className="mt-6 rounded-xl border border-accent/30 bg-accent/5 p-4">
      <h3 className="mb-2 font-semibold text-fg">{m.title}</h3>
      <div className="space-y-3 leading-relaxed text-fg-muted">
        {[...m.body, ...(m.detail ?? [])].map((para) => (
          <p key={para.slice(0, 32)}>{para}</p>
        ))}
      </div>
      <p data-method className="mt-3 text-sm text-fg-muted">
        <span className="font-semibold text-fg">How we measured: </span>
        <span className="break-words">{m.method}</span>
      </p>
      <p className="mt-1 text-sm">
        <span className="text-fg-muted">Source: </span>
        <a href={measuredScriptUrl(m)} className="text-accent hover:underline" rel="noopener">
          measurement script
        </a>
        {m.guide && (
          <>
            <span className="text-fg-muted"> · </span>
            <Link href={m.guide.href} className="text-accent hover:underline">
              {m.guide.label}
            </Link>
          </>
        )}
      </p>
    </section>
  )
}

export function GamePageLayout({ page, children }: { page: GamePage; children: React.ReactNode }) {
  // room = 오리지널 3종(자기 방을 그림 — 정원 제목만), 그 밖 = R7 정원 틀(크림 바깥 + 밤 정원 게임판).
  // R7f로 전 게임이 둘 중 하나라 예전 네온 화면 갈래는 R8에서 지웠다. 배치에 아직 없는 새 게임도 정원 틀로 그리고,
  // 배치 목록 누락은 gardenRollout.test.ts('전 게임 정원 틀' — gameWorld null 0)가 잡는다.
  const room = gameWorld(page.slug) === 'room'
  const framed = !room
  const neon = accentVar((gameMeta[page.slug] ?? DEFAULT_META).accent)
  const guide = guideForGame(page.slug)
  const related = articlesForGame(page.slug)
  // 같은 카테고리 다른 게임의 가이드 3(#662) — 가이드 30쪽이 쪽당 유입 2쪽뿐이던 것을 ≥10쪽으로
  const more = moreGuidesForGame(page.slug)
  const own = Boolean(guide) || related.length > 0
  const editorialGuide = EDITORIAL_GUIDES[page.slug]
  const editionInfo = getEditionInfo(page.slug)
  const faqItems = getGameFaq(page)
  return (
    // --accent를 페이지 스코프로 깔아 게임 컴포넌트 밖(스탯 패널 등)에서도 text-accent가 먹게 한다.
    // 정원 틀(framed)은 --accent를 CSS 스코프가 정한다(바깥 = coral 글자색, 게임판 = 아래 data-garden-board 인라인).
    <main
      className="mx-auto max-w-3xl px-4 py-6"
      style={framed ? undefined : { ['--accent' as string]: ROOM_GOLD }}
      data-world={room ? 'garden-room' : 'garden'}
      data-game-page
      data-game-slug={page.slug}
    >
      <EmbedModeBridge slug={page.slug} />
      <RecordPlay slug={page.slug} />
      <div data-embed-hide="true">
        {framed ? (
          <h1 className="garden-page-title font-display mb-4 text-center text-3xl sm:text-4xl">{page.h1}</h1>
        ) : (
          <h1 className={`garden-title ${roundFont.className} mb-4 text-center text-4xl`}>{page.h1}</h1>
        )}
        {/* 목표 한 줄(above-the-fold) — 낯선 유저가 승리 조건을 즉시 이해 */}
        <ObjectiveBanner slug={page.slug} compact={page.slug === 'unblock'} />
      </div>

      {/* 게임(children의 GameOverlay)과 NextRail이 같은 '다음 게임' 픽을 공유 → 승/패 모달의
          '다음 게임' 버튼 + 보드 아래 NextRail이 일관, RUN 카운터 이중 증가 없음(체류 세션연장). */}
      <GameNavProvider slug={page.slug}>
        {framed ? (
          // D8 '밤 정원' 게임판: 게임 컴포넌트 전체를 남보라 판에 올린다. --accent는 여기서 정원 꽃색(--neon-* 재매핑)으로.
          // 종이 판(#360)은 크림 위라 네온 꽃색(예: red #ffa184 on #fff3dc = 1.79:1)이 안 읽힌다 → 정원 coral 글자색(5.11:1).
          <div
            data-garden-board={GARDEN_PAPER_BOARD.has(page.slug) ? 'paper' : true}
            style={{ ['--accent' as string]: GARDEN_PAPER_BOARD.has(page.slug) ? 'var(--garden-coral-text)' : neon }}
          >
            {children}
          </div>
        ) : (
          children
        )}

        <div data-embed-hide="true">
          {/* 게임 바로 아래, 스크롤 없이 보이는 위치 — 리액션은 눈에 띄어야 눌린다(사용자 피드백,
              2026-08-10: "이거 보고 잘 눌를것같지 않은데"). GameSwitcher/GameStats/DailyDock/NextRail
              보다 먼저 둬서 시선이 첫 번째로 닿는 위젯으로 만듦. */}
          <Reactions slug={page.slug} />

          {/* 다음 게임 레일(같은 장르·다른 입력 2장, 광고 없음) — 구 NextUp(5번째 블록)을 대체해 2번째로 승격 */}
          <NextRail />

          {/* 최근 게임 퀵스위처 — 게임 중에도 방금 하던 게임으로 원탭 전환(체류) */}
          <GameSwitcher currentSlug={page.slug} />

          {/* 게임 직후 개인 기록(트로피 케이스) — 데이터 없으면 안 뜸 */}
          <GameStats slug={page.slug} />

          {/* 착지 페이지 리턴 훅: 사이트 streak + 오늘 퀘스트 + 다음 데일리 카운트다운 */}
          <DailyDock />
        </div>

      </GameNavProvider>

      <div data-embed-hide="true">
      {/* 공유(Threads·Facebook·KakaoTalk·Instagram·링크 복사) — 유입은 ?ref=share-<채널>로 측정 */}
      <ShareButtons slug={page.slug} title={page.h1} description={page.shortDescription} />

      {hasLeaderboard(page.slug) && <Leaderboard slug={page.slug} />}

      {/* 게임별 익명 댓글 — 리더보드 유무와 무관하게 전 게임 공용(사이트 내장 커뮤니티 Approach A) */}
      <Comments slug={page.slug} />

      {GAME_INTROS[page.slug] && (
        <Reveal>
          <section className="mt-12">
            <SectionHeading garden={framed}>About {page.h1}</SectionHeading>
            {editionInfo && (
              <aside
                data-testid="edition-note"
                aria-label="Edition note"
                className="mb-5 rounded-xl border border-accent/35 bg-accent/5 px-4 py-3 text-sm leading-relaxed text-fg-muted"
              >
                <p>
                  <strong className="font-semibold text-fg">
                    Edition Note ({editionInfo.currentEdition}):
                  </strong>{' '}
                  {editionInfo.note}
                </p>
                <p className="mt-1.5">
                  <Link
                    href={`/${editionInfo.counterpartSlug}`}
                    data-testid="edition-cross-link"
                    className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline"
                  >
                    {editionInfo.currentEdition} ↔ {editionInfo.counterpartEdition}: Play{' '}
                    {editionInfo.counterpartName} →
                  </Link>
                </p>
              </aside>
            )}
            <div className="space-y-4 leading-relaxed text-fg-muted">
              {GAME_INTROS[page.slug].split('\n\n').map((para) => (
                <p key={para.slice(0, 32)}>{para}</p>
              ))}
            </div>
            {editorialGuide && (
              <div className="mt-6 space-y-5 leading-relaxed text-fg-muted" data-testid="editorial-field-guide">
                <div>
                  <h3 className="mb-1.5 font-semibold text-fg">{editorialGuide.controlsTitle}</h3>
                  <p>{editorialGuide.controls}</p>
                </div>
                <div>
                  <h3 className="mb-1.5 font-semibold text-fg">{editorialGuide.mechanicsTitle}</h3>
                  <p>{editorialGuide.mechanics}</p>
                </div>
                <div>
                  <h3 className="mb-1.5 font-semibold text-fg">{editorialGuide.accessibilityTitle}</h3>
                  <p>{editorialGuide.accessibility}</p>
                </div>
              </div>
            )}
            {MEASURED[page.slug] && <MeasuredSection m={MEASURED[page.slug]} />}
          </section>
        </Reveal>
      )}

      {(own || more.length > 0) && (
        <Reveal>
          <section className="mt-8 rounded-xl border border-accent/30 bg-accent/5 p-4" data-testid="game-guides">
            {own && (
              <>
                <p className="mb-2 text-sm font-semibold text-fg">Go deeper</p>
                <ul className="text-sm">
                  {guide && (
                    <li>
                      <Link href={`/guides/${guide.slug}`} className={GUIDE_LINK}>
                        {GUIDE_MARK.guide} {guide.title}
                      </Link>
                    </li>
                  )}
                  {related.map((a) => (
                    <li key={a.slug}>
                      <Link href={`/guides/${a.slug}`} className={GUIDE_LINK}>
                        {GUIDE_MARK[a.kind]} {a.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {more.length > 0 && (
              <>
                <p className={`${own ? 'mt-4 ' : ''}mb-2 text-sm font-semibold text-fg`}>More guides</p>
                <ul className="text-sm">
                  {more.map((g) => (
                    <li key={g.slug}>
                      <Link href={`/guides/${g.slug}`} className={GUIDE_LINK}>
                        {GUIDE_MARK[g.kind]} {g.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </Reveal>
      )}

      <Reveal>
        <section className="mt-12">
          <SectionHeading garden={framed}>How to play</SectionHeading>
          <ul className="list-disc space-y-2 pl-5 text-fg-muted">
            {page.howToPlay.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <section className="mt-8">
          <SectionHeading garden={framed}>Strategy &amp; tips</SectionHeading>
          <ul className="list-disc space-y-2 pl-5 text-fg-muted">
            {page.strategy.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <section className="mt-8">
          <SectionHeading garden={framed}>FAQ</SectionHeading>
          <div className="space-y-4">
            {faqItems.map(({ q, a }) => (
              <div key={q}>
                <h3 className="font-semibold">{q}</h3>
                <p className="text-fg-muted">{a}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      {hasGameLicensingBridge(page.slug) && (
        <Reveal>
          <GameLicensingBridge slug={page.slug} />
        </Reveal>
      )}

      {/* 게임 페이지 → 컬렉션 역링크(내부링크 권위 + 유사 게임 발견) */}
      <CollectionLinks slug={page.slug} />

      {/* 광고 자리 앞 표시(높이 0) — 광고가 꺼져 있을 때 e2e가 광고 위치를 이 아랫변으로 잰다(D11 게임판 ↔ 광고 150px) */}
      <div data-ad-after="game-incontent" aria-hidden="true" />

      {/* 인콘텐츠 광고 자리(승인 전엔 렌더 안 됨) */}
      <AdSlot slot="game-incontent" className="mt-10" />

      <RelatedGames currentSlug={page.slug} room={room} />
      </div>
    </main>
  )
}
