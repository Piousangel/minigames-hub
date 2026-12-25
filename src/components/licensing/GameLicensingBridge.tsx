import Link from 'next/link'
import { licensingHrefForGame, resolveLicensableTitle } from '@/lib/licensing/catalog'

/**
 * 라이선스 가능한 허브 오리지널 게임 페이지 하단(below-the-fold)에 배치하는
 * 은은한 B2B 마이크로 브리지.
 * - 카탈로그에 등록된 비독점 라이브 데모 게임(demoHref 보유)에서만 렌더한다.
 * - Trust Nothing 등 독점 후보·미등록 게임에는 절대 렌더하지 않는다.
 * - `<h2>`를 쓰지 않아 게임 페이지 h2 문서 순서(e2e/garden-frame ORDER_2048)와
 *   `check:thin` 편집 본문 집계에 간섭하지 않는다.
 */
export function GameLicensingBridge({ slug }: { slug: string }) {
  const title = resolveLicensableTitle(slug)
  const href = licensingHrefForGame(slug)
  if (!title || !href) return null

  return (
    <aside
      aria-label={`Commercial HTML5 licensing for ${title.name}`}
      data-testid="game-licensing-bridge"
      className="mt-8 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3.5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-fg">
            Publishing a portal, newsletter, or branded campaign?
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">
            {title.name} is available as a self-contained, tracker-free HTML5 embed or custom whitelabel reskin.
          </p>
        </div>
        <Link
          href={href}
          data-testid="game-licensing-link"
          className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent underline underline-offset-4 hover:opacity-85"
        >
          License or embed this game &rarr;
        </Link>
      </div>
    </aside>
  )
}
