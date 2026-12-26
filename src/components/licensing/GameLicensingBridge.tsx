import Link from 'next/link'
import {
  licensingCatalogBridgeHref,
  licensingSandboxHrefForGame,
  resolveLicensableTitle,
} from '@/lib/licensing/catalog'

const TRUST_BADGE = 'Zero CDN · Offline-ready · White-label sandbox'

/**
 * 허브 주력 오리지널 게임 페이지 하단(below-the-fold)에 배치하는
 * 비침습 인컨텍스트 B2B 화이트라벨 브리지.
 * - 카탈로그 5종(demoHref 보유): `/licensing?game=<slug>&utm_source=hub_game#sandbox` 직행 CTA + 1줄 기술 신뢰 배지.
 * - 나머지 주력 3종(garden-turf, sprout-sums, acorn-hop): `/licensing?utm_source=hub_game#sandbox` 카탈로그 탐색 링크.
 * - Trust Nothing 등 독점 대상·미등록 게임에는 절대 렌더하지 않는다.
 * - `<h2>`를 쓰지 않아 게임 페이지 h2 문서 순서(e2e/garden-frame ORDER_2048)와
 *   `check:thin` 편집 본문 집계에 간섭하지 않는다.
 */
export function GameLicensingBridge({ slug }: { slug: string }) {
  const title = resolveLicensableTitle(slug)
  const sandboxHref = licensingSandboxHrefForGame(slug)

  if (title && sandboxHref) {
    return (
      <aside
        aria-label={`Commercial HTML5 licensing for ${title.name}`}
        data-testid="game-licensing-bridge"
        data-bridge-variant="direct"
        className="mt-8 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3.5"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg">
              Publishing a portal, newsletter, or branded campaign?
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">
              Preview {title.name} inside your own brand frame as a self-contained, tracker-free HTML5 embed or custom whitelabel reskin.
            </p>
            <p
              data-testid="game-licensing-trust-badge"
              className="mt-1.5 text-xs font-medium tracking-wide text-fg-muted"
            >
              {TRUST_BADGE}
            </p>
          </div>
          <Link
            href={sandboxHref}
            data-testid="game-licensing-link"
            className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent underline underline-offset-4 hover:opacity-85"
          >
            Embed / White-Label This Game &rarr;
          </Link>
        </div>
      </aside>
    )
  }

  const catalogHref = licensingCatalogBridgeHref(slug)
  if (!catalogHref) return null

  return (
    <aside
      aria-label="Explore HTML5 white-label licensing catalog"
      data-testid="game-licensing-bridge"
      data-bridge-variant="catalog"
      className="mt-8 rounded-xl border border-border/80 bg-surface/60 px-4 py-3"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg">
            Built in-house by Quick MiniGames for fast, tracker-free web embeds.
          </p>
          <p
            data-testid="game-licensing-trust-badge"
            className="mt-0.5 text-xs font-medium tracking-wide text-fg-muted"
          >
            {TRUST_BADGE}
          </p>
        </div>
        <Link
          href={catalogHref}
          data-testid="game-licensing-link"
          className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent underline underline-offset-4 hover:opacity-85"
        >
          Explore White-Label Catalog &rarr;
        </Link>
      </div>
    </aside>
  )
}
