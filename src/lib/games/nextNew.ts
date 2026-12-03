import { DEFAULT_META, gameMeta } from '@/lib/games/gameMeta'
import { FIRST_SLOT_HOLD, ORIGINAL_SLUGS, type NextPicks, type PickInput } from '@/lib/games/nextGame'

/**
 * 'Play next' 같은 장르 카드의 새 게임 우선(#326, 오너 12-02 "꽃담 정원 홍보"). 순수 함수.
 * 세션 첫 추천(run 1)에서만, 같은 장르·오리지널·NEW 창(21일) 안·미플레이 게임이 있으면 가장 새것을 same 카드로.
 * 기존 규칙(nextGame.ts) 안의 순서 바꾸기다: 후보는 원래 same이 고르던 최상위 계층(오리지널)·같은 장르·제외 목록 밖에서만 고르고,
 * 원래 same이 이미 오리지널이었으므로 diff 카드의 순위 규칙(sameIsOriginal)도 그대로다. run ≥ 2와 NEW 창이 끝난 뒤는 원래 결과 그대로.
 * fresh = newSlugs(now) — 최신순 NEW slug(클라이언트 시계). nowMs = 같은 시계 — meta.nextFrom(UTC 날짜)이 아직 안 온 게임은 후보에서 뺀다(#413 리뷰 ②).
 */
export function withNewFirst(picks: NextPicks, input: PickInput, fresh: readonly string[], nowMs: number = Date.now()): NextPicks {
  if (input.run !== 1 || !picks.same) return picks
  const meta = input.meta ?? gameMeta
  const originals = input.originals ?? ORIGINAL_SLUGS
  const category = (meta[input.current] ?? DEFAULT_META).category
  const ex = new Set(input.exclude)
  const known = new Set(input.all)
  const hold = input.hold ?? FIRST_SLOT_HOLD
  const today = new Date(nowMs).toISOString().slice(0, 10)
  const pick = fresh.find(
    (s) =>
      s !== input.current &&
      !hold.has(s) &&
      known.has(s) &&
      !ex.has(s) &&
      originals.has(s) &&
      ((meta[s] ?? DEFAULT_META).nextFrom ?? '') <= today &&
      (meta[s] ?? DEFAULT_META).category === category &&
      s !== picks.diff?.slug,
  )
  if (!pick || pick === picks.same.slug || !picks.same.original) return picks
  return { ...picks, same: { slug: pick, reason: `More ${category}`, original: true } }
}
