import Link from 'next/link'
import { collectionsForGame } from '@/lib/games/collections'
import { getDailyCrossLinks } from '@/lib/games/editorialGuides'
import { accentVar } from '@/lib/games/gameMeta'

/**
 * 게임 페이지 → 컬렉션 역링크(팀결정 ⑥) + 상위 클래식 페이지 하단 오리지널 데일리 교차 링크.
 * 66개 게임 페이지에서 소속 컬렉션으로 내부링크 권위를 흘리고, 고검색 클래식 착지 방문자에게는
 * 하단(below-the-fold)에서 관련 오리지널 데일리 게임과 /daily 허브로 이어지는 세션 경로를 제공한다.
 * 서버 렌더(정적) → SSR HTML·SEO에 그대로. 소속 컬렉션과 교차 링크가 모두 없으면 안 그림.
 */
export function CollectionLinks({ slug }: { slug: string }) {
  const collections = collectionsForGame(slug)
  const dailyLinks = getDailyCrossLinks(slug)
  if (collections.length === 0 && dailyLinks.length === 0) return null
  return (
    <div className="mt-8 space-y-4">
      {collections.length > 0 && (
        <nav aria-label="Collections with this game" className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wide text-fg-muted">Also in</span>
          {collections.map((c) => (
            <Link
              key={c.slug}
              href={`/collection/${c.slug}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
              style={{ color: accentVar(c.accent) }}
            >
              {c.h1}
            </Link>
          ))}
        </nav>
      )}
      {dailyLinks.length > 0 && (
        <nav
          aria-label="Try a daily original next"
          data-testid="daily-original-crosslinks"
          className="rounded-xl border border-border bg-surface p-4"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Ready for a fresh daily challenge?
          </p>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {dailyLinks.map((item) => (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-fg transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <span>{item.label}</span>
                  <span className="text-xs font-normal text-fg-muted">— {item.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
