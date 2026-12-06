/**
 * 재측정 대조(#493 오답 검사) — 측정 함수를 실제로 다시 돌려 스냅숏(measured.snapshot.json)과 값·해시가 같은지 본다.
 * 오래 도는 동기 시뮬이라 기본 vitest(pnpm test)에서 빼고 `pnpm measure:check`(MEASURE_FULL=1, vitest 프로젝트 measure)로만 돈다.
 * 다르면: 엔진이 바뀐 것 → `pnpm measure:write`로 스냅숏을 다시 쓰고 본문(measured.ts) 문장이 새 값에 맞는지 읽는다.
 */
import { describe, expect, it } from 'vitest'
import snapshot from '@/lib/games/measured.snapshot.json'
import { MEASURES } from './index'
import { measuredHash } from './hash'

const snap = snapshot as Record<string, { sha256: string; values: unknown }>

describe('측정 스냅숏 = 측정 스크립트 재실행 출력', () => {
  it('레지스트리와 스냅숏 slug가 같다', () => {
    expect(Object.keys(snap).sort()).toEqual(Object.keys(MEASURES).sort())
  })
  for (const slug of Object.keys(MEASURES)) {
    it(slug, () => {
      const values = MEASURES[slug]()
      expect(values).toEqual(snap[slug].values)
      expect(measuredHash(values)).toBe(snap[slug].sha256)
    })
  }
})
