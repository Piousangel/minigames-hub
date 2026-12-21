import { OBJECTIVES } from '@/lib/games/objectives'
import { CONTROL_GLYPH, gameMeta } from '@/lib/games/gameMeta'
import { GardenGlyph } from '@/components/icons/GardenGlyph'

/**
 * 보드 위 '목표(승리 조건)' 한 줄 — above-the-fold 노출(DOMAIN §5). 글로벌·모바일 낯선
 * 유저가 "무엇을 하면 이기는지"를 즉시 알게 한다(우리 흔한 실수: 힌트가 조작만 말하고 목표 누락).
 * 언어독립 조작 글리프(DOMAIN.md P3 잔여 항목)도 같은 줄에 붙여, 텍스트를 안 읽어도
 * "어떻게 조작하는지"가 보인다 — 별도 박스를 안 만든 이유는 클러터 방지(이미 above-the-fold
 * 요소가 많음).
 *
 * 서버 렌더(정적 텍스트) → SSR HTML·SEO에 그대로 들어간다. 목표 문구가 없으면 안 그림.
 */
export function ObjectiveBanner({ slug, compact = false }: { slug: string; compact?: boolean }) {
  const objective = OBJECTIVES[slug]
  if (!objective) return null
  const controls = gameMeta[slug]?.controls
  const primary = controls?.[0] ? CONTROL_GLYPH[controls[0]] : null
  // #359: 예전엔 '·'·글리프가 flex 칸으로 따로 서서, 목표 글이 두 줄이 되는 폰(390)에서 글 옆에 떠 보였다.
  // 이제 목표 글의 마지막 낱말 + '·' + 글리프를 한 덩어리(줄바꿈 없음)로 묶어 늘 마지막 줄 끝에 붙인다.
  const cut = objective.lastIndexOf(' ')
  const head = cut >= 0 ? objective.slice(0, cut + 1) : ''
  const tail = cut >= 0 ? objective.slice(cut + 1) : objective
  return (
    <p
      className={
        compact
          ? 'mx-auto mb-2 flex max-w-md items-center justify-center gap-1.5 rounded-lg border border-border bg-surface/50 px-2.5 py-1 text-center text-sm leading-tight text-fg-muted'
          : 'mx-auto mb-4 flex max-w-md items-center justify-center gap-2 rounded-lg border border-border bg-surface/50 px-3 py-2 text-center text-sm text-fg-muted'
      }
      data-testid="objective"
    >
      <span
        aria-hidden="true"
        className={
          compact
            ? 'shrink-0 text-[13px] font-extrabold uppercase tracking-[0.08em] text-accent'
            : 'font-pixel text-[9px] uppercase tracking-[0.2em] text-accent'
        }
      >
        Goal
      </span>
      <span className="text-fg">
        {head}
        {primary ? (
          <span className="whitespace-nowrap">
            {tail}
            <span aria-hidden="true" className="mx-1.5 text-border">
              ·
            </span>
            <span
              data-testid="controls-glyph"
              // 글리프가 SVG(aria-hidden)여도 조작 설명이 읽히게: 이름 붙은 그림(role=img). 일반 span의 aria-label은 무시될 수 있다.
              role="img"
              aria-label={`Controls: ${controls!.map((c) => CONTROL_GLYPH[c].label).join(' or ')}`}
              className="text-fg-muted"
              title={controls!.map((c) => CONTROL_GLYPH[c].label).join(' or ')}
            >
              {/* 끄는 조작은 이모지(✋) 대신 ink 손그림 글리프 — 정원 결과 덮개(#291)와 같은 결 */}
              {controls![0] === 'drag' ? <GardenGlyph name="drag" /> : primary.icon}
            </span>
          </span>
        ) : (
          tail
        )}
      </span>
    </p>
  )
}
