import { describe, expect, it } from 'vitest'
import { guide } from '@/content/guides/moss-isle'
import { GAME_INTROS } from '../gameIntros'
import { gamePages } from '../registry'

/**
 * #726 리뷰 ② 2: Moss Isle 소개·가이드·FAQ가 실제 엔진 동작과 서로 맞는지.
 * - 합치기로 커진 물체가 작은 이웃을 고리 밖으로 밀어내 끝나는 판이 있다(리뷰 실측: 연습 600판 중 111판,
 *   가이드 FAQ 'a small piece pushed outward when a merge made a bigger one'). → '합치기로는 끝나지 않는다'는 문장 0.
 * - 엔진은 위치 기반 접촉(반발 계수 없음)이라 물체가 튕기지 않는다(가이드 'Pieces do not bounce'). → '튕긴다'는 문장 0.
 */
const page = gamePages.find((p) => p.slug === 'moss-isle')!
const texts: [string, string][] = [
  ['gameIntros', GAME_INTROS['moss-isle']],
  ['guide', JSON.stringify(guide)],
  ['registry', JSON.stringify(page)],
]

describe('Moss Isle 소개·가이드·FAQ — 엔진과 같은 말', () => {
  it('세 곳 모두 글이 있다(검사가 빈 글로 통과하지 않게)', () => {
    for (const [, t] of texts) expect(t?.length ?? 0).toBeGreaterThan(500)
  })

  it('합치기 뒤 밀려나 끝나는 판이 있으므로 "합치기로는 끝나지 않는다"는 주장 0', () => {
    for (const [where, t] of texts) {
      expect(t, where).not.toMatch(/cannot end your game/i)
      expect(t, where).not.toMatch(/merge (cannot|can't|can not|never) (throw|push|end)/i)
      expect(t, where).not.toMatch(/lucky merge/i)
    }
    // FAQ·가이드가 그 끝을 실제로 설명한다
    expect(JSON.stringify(guide)).toMatch(/pushed outward when a merge/)
  })

  it('물체는 튕기지 않는다 — "bounce/bouncing"은 "do not bounce" 한 곳뿐', () => {
    for (const [where, t] of texts) {
      const rest = t.replace(/do not bounce/gi, '')
      expect(rest, where).not.toMatch(/bounc/i)
    }
  })
})
