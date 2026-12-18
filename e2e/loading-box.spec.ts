import { expect, test, type Page } from '@playwright/test'

/**
 * 카드 807: 게임 칸 로딩 자리(서버 HTML) 높이 = 마운트 뒤 판 칸 높이. 판이 붙는 순간 아래 본문(다음 게임 레일)이 밀리지 않는다.
 * 1) 앱 JS를 막아 서버 HTML 그대로의 자리에서 다음 칸 윗변을 재고 2) 같은 폭에서 게임을 붙인 뒤 다시 잰다 — 차이 ±24px 안.
 * 자리를 아주 크게 잡아 CLS만 0으로 만드는 답(판 아래 빈 띠)도 2)에서 위로 올라오는 차이로 떨어진다.
 * 폰은 터치 에뮬(터치 조작 단추가 보이는 실제 폰 화면), 데스크톱은 1366×768. /api는 막는다(리액션·리더보드 칸 변동 제외).
 */

const GAMES = ['quadle', 'hogline', 'slotter', 'stakehouse', 'fence-garden', 'sunflower-drop'] as const
const VIEWPORTS = [
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: '1366', viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false },
] as const
const NEXT = '[data-testid="next-rail"], [data-testid="next-rail-reserve"]'

async function nextTop(page: Page) {
  return page.locator(NEXT).first().evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY))
}

for (const vp of VIEWPORTS) {
  test.describe(`loading-box ${vp.name}`, () => {
    test.use({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch })

    for (const slug of GAMES) {
      test(`loading-box ${slug} ${vp.name}: 로딩 자리 ↔ 판 칸 높이 ±24px`, async ({ page }) => {
        await page.route('**/api/**', (route) => route.abort())
        // 1) 서버 HTML의 자리 — 앱 JS를 막아 게임이 붙지 않게 한다
        await page.route(/\/_next\/static\/chunks\/.*\.js$/, (route) => route.abort())
        await page.goto(`/${slug}?ref=qa`)
        await expect(page.locator('[data-game-loading]')).toHaveCount(1)
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
        const reserved = await nextTop(page)
        await page.unroute(/\/_next\/static\/chunks\/.*\.js$/)

        // 2) 게임이 붙은 뒤 — 로딩 자리가 사라지고 판이 그려진 다음
        await page.goto(`/${slug}?ref=qa`)
        await expect(page.locator('[data-game-loading]')).toHaveCount(0, { timeout: 15_000 })
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
        await page.waitForTimeout(500)
        const mounted = await nextTop(page)
        expect(Math.abs(mounted - reserved), `${slug} ${vp.name}: 자리 ${reserved} → 마운트 ${mounted}`).toBeLessThanOrEqual(24)
      })
    }
  })
}
