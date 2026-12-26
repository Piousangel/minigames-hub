import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { DEFAULT_LOADING_BOX_PX, LOADING_BOX, PHONE_CW_RANGE, boxFitCss, loadingBoxVars, type BoxFit } from './loadingBox'

/** 식을 주어진 칸 폭·화면 높이에서 계산한다(CSS min()과 같은 규칙). 폰 식은 칸 폭을 잰 범위로 묶는다(PHONE_CW) */
function evalPhone(fit: BoxFit, cw: number, vh: number): number {
  return evalFit(fit, Math.min(PHONE_CW_RANGE[1], Math.max(PHONE_CW_RANGE[0], cw)), vh)
}
function evalFit(fit: BoxFit, cw: number, vh: number): number {
  if (typeof fit === 'number') return fit
  const terms = [fit.a + (fit.b ?? 0) * cw]
  if (fit.c !== undefined && fit.e !== undefined) terms.push(Math.max(fit.lo ?? -Infinity, fit.c + fit.e * vh))
  if (fit.max !== undefined) terms.push(fit.max)
  return Math.min(...terms)
}

describe('게임 로딩 자리 높이 표(카드 807)', () => {
  it('표의 slug는 모두 레지스트리 게임이다(지운·바꾼 slug가 남지 않는다)', () => {
    const slugs = new Set(gamePages.map((g) => g.slug))
    for (const slug of Object.keys(LOADING_BOX)) expect(slugs.has(slug), slug).toBe(true)
  })

  it('카드 807에서 잰 116게임이 표에 있다 — 뿅 착지는 첫 판 그림(PlopPoster)이 자리를 대신해 빠진다', () => {
    // 새 게임은 공개 PR에서 한 줄을 더한다(빠져도 420px 기본이라 깨지지는 않는다)
    expect(Object.keys(LOADING_BOX).length).toBeGreaterThanOrEqual(116)
    expect(LOADING_BOX['plop-landing']).toBeUndefined()
  })

  it('폰(칸 폭 288~568 · 화면 높이 640~932)과 데스크톱(칸 폭 736 · 높이 700~1200)에서 높이가 150~4000px 안이다', () => {
    for (const [slug, box] of Object.entries(LOADING_BOX)) {
      for (const cw of [288, 328, 358, 398, 448, 568]) for (const vh of [640, 844, 932]) {
        const h = evalPhone(box.m, cw, vh)
        expect(h, `${slug} 폰 ${cw}/${vh}`).toBeGreaterThanOrEqual(150)
        expect(h, `${slug} 폰 ${cw}/${vh}`).toBeLessThanOrEqual(4000)
      }
      for (const fit of [box.d, box.l ?? box.d]) for (const vh of [700, 900, 1200]) {
        const h = evalFit(fit, 736, vh)
        expect(h, `${slug} 데스크톱 ${vh}`).toBeGreaterThanOrEqual(150)
        expect(h, `${slug} 데스크톱 ${vh}`).toBeLessThanOrEqual(4000)
      }
    }
  })

  it('식 → CSS: 숫자는 px, 항은 min()으로 묶는다(칸 폭 100cqw · 화면 높이 100svh)', () => {
    expect(boxFitCss(612)).toBe('612px')
    expect(boxFitCss({ a: 40, b: 1.5 })).toBe('calc(40px + 1.5 * 100cqw)')
    expect(boxFitCss({ a: 40, b: 1.5, max: 600 })).toBe('min(40px + 1.5 * 100cqw, 600px)')
    expect(boxFitCss({ a: 900, c: 120, e: 0.8 })).toBe('min(900px, 120px + 0.8 * 100svh)')
    expect(boxFitCss({ a: 188, b: 1.2, c: -182, e: 1, lo: 510, max: 670 })).toBe('min(188px + 1.2 * 100cqw, max(510px, -182px + 1 * 100svh), 670px)')
  })

  it('CSS 변수: 폰·640 이상·1024 이상(l이 없으면 d와 같다)', () => {
    expect(loadingBoxVars('slotter')).toEqual({ '--lb-m': '308px', '--lb-d': '256px', '--lb-l': '256px' })
    expect(loadingBoxVars('flow')).toEqual({ '--lb-m': 'calc(276px + 1 * clamp(328px, 100cqw, 398px))', '--lb-d': '692px', '--lb-l': '552px' })
  })

  it('폰 식은 잰 칸 폭(328~398) 밖으로 뻗지 않는다 — 600 폭(칸 568)은 430 폭 값, 320 폭(칸 288)은 360 폭 값', () => {
    for (const box of Object.values(LOADING_BOX)) {
      expect(evalPhone(box.m, 568, 900)).toBe(evalFit(box.m, 398, 900))
      expect(evalPhone(box.m, 288, 640)).toBe(evalFit(box.m, 328, 640))
    }
  })

  it('식의 값 = 잰 판 칸 높이(표본, 390×844 칸 폭 358 · 1366×768 칸 폭 736, ±24px)', () => {
    // 빌드 미리보기에서 잰 마운트 뒤 판 칸 높이(카드 807 PR 표 + Wave 6 moss-isle·fence-garden 실측).
    const measured: Record<string, [number, number]> = {
      quadle: [3000, 1445],
      hogline: [960, 862],
      slotter: [308, 256],
      stakehouse: [903, 521],
      'moss-isle': [508, 522],
      'fence-garden': [573, 495],
    }
    for (const [slug, [phone, desk]] of Object.entries(measured)) {
      expect(Math.abs(evalPhone(LOADING_BOX[slug].m, 358, 844) - phone), `${slug} 390`).toBeLessThanOrEqual(24)
      expect(Math.abs(evalFit(LOADING_BOX[slug].l ?? LOADING_BOX[slug].d, 736, 768) - desk), `${slug} 1366`).toBeLessThanOrEqual(24)
    }
  })

  it('Classic 4 CLS regression guard: sudoku, solitaire, word-search, checkers loading box heights match mounted heights (+/-2px)', () => {
    const classic4: Record<string, { cw360: number; h360: number; cw390: number; h390: number; hDesk: number }> = {
      sudoku: { cw360: 336, h360: 589, cw390: 366, h390: 589, hDesk: 485 },
      solitaire: { cw360: 352, h360: 487, cw390: 382, h390: 487, hDesk: 649 },
      'word-search': { cw360: 352, h360: 554, cw390: 382, h390: 580, hDesk: 597 },
      checkers: { cw360: 344, h360: 488, cw390: 374, h390: 524, hDesk: 517 },
    }
    for (const [slug, m] of Object.entries(classic4)) {
      const box = LOADING_BOX[slug]
      expect(Math.abs(evalPhone(box.m, m.cw360, 740) - m.h360), `${slug} 360x740`).toBeLessThanOrEqual(2)
      expect(Math.abs(evalPhone(box.m, m.cw390, 844) - m.h390), `${slug} 390x844`).toBeLessThanOrEqual(2)
      expect(Math.abs(evalFit(box.l ?? box.d, 736, 900) - m.hDesk), `${slug} 1440x900`).toBeLessThanOrEqual(2)
    }
  })

  it('표에 없는 게임은 null(예전 420px 상자) — 기본값은 오류 대체 화면 높이와 같다', () => {
    expect(loadingBoxVars('no-such-game')).toBeNull()
    expect(DEFAULT_LOADING_BOX_PX).toBe(420)
  })
})
