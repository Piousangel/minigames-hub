import { expect, test, type Page } from '@playwright/test'
import { VINES, isJumpVine, solve } from '../src/lib/games/sproutsums/engine'
import { dailyBoard } from '../src/lib/games/sproutsums/daily'

// Sprout Sums 공개 경로(/sprout-sums, #388 PR-B) — '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 페이지는 뜨는데 화단·꼬리표가 첫 화면에 안 보이거나 잘림 ② 공개 경로가 ?day=로 다른 날 판을 열어 줌
// ③ 새로고침으로 시든 잎이 되살아남(저장 키 sprout-sums:daily:v1) ④ 게임판 안 광고 ⑤ 390·1366 가로 넘침.
const DAY = '2026-12-07'
const board = dailyBoard(DAY)
const wrong = VINES.map((v, i) => ({ v, i })).filter((x) => !solve(board).includes(x.i) && !isJumpVine(x.v)).map((x) => [...x.v])
const down = (page: Page, c: number) => page.getByTestId(`sprout-pot-${c}`).dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true })

test.describe('sprout-sums', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`sprout-sums 공개 경로 ${vp.width}: 첫 화면·?day 무시·새로고침 저장·광고 0·가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.clock.setFixedTime(new Date(`${DAY}T03:00:00Z`))
      await page.setViewportSize(vp)
      await page.goto('/sprout-sums?day=2026-12-12')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/sprout-sums$/)
      await page.getByTestId('sprout-tutorial-skip').click()
      // 공개 경로는 ?day를 무시하고 오늘(12-07, #3) 판을 연다
      await expect(page.getByTestId('sprout-label')).toHaveText('Sprout Sums · #3 · Mon')
      const bed = (await page.getByTestId('sprout-bed').boundingBox())!
      expect(bed.y + bed.height).toBeLessThanOrEqual(vp.height)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      for (const c of wrong[0]) await down(page, c)
      await expect(page.getByTestId('sprout-wilts')).toHaveAttribute('aria-label', '1 of 3 leaves wilted')
      await page.reload()
      await expect(page.getByTestId('sprout-wilts')).toHaveAttribute('aria-label', '1 of 3 leaves wilted')
      expect(errors).toEqual([])
    })
  }
})
