import { expect, test, type Page } from '@playwright/test'

// Minesweeper 정원 리마스터(#479): 판 안 이모지 0(손그림 SVG), 결과에 다음 목표 한 줄,
// 360·390 가로 넘침 0 — 결과가 떠도 0. Math.random=0 → 첫 클릭 (0,0)에서 지뢰 (1..8,0),(0,1),(1,1).
const EMOJI = /\p{Extended_Pictographic}/u

async function noHorizontalOverflow(page: Page, w: number) {
  const s = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(s.scrollWidth, `scrollWidth ${s.scrollWidth} > ${w}`).toBeLessThanOrEqual(w)
  expect(s.clientWidth).toBe(w)
}

for (const w of [360, 390]) {
  test.describe(`minesweeper ${w}px`, () => {
    test.use({ viewport: { width: w, height: w === 360 ? 740 : 844 }, hasTouch: true, isMobile: true })
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        Math.random = () => 0
      })
    })

    test('이긴 판: 손그림 깃발 10·이모지 0·다음 목표·가로 넘침 0', async ({ page }) => {
      await page.goto('/minesweeper')
      const board = page.getByTestId('ms-board')
      await expect(board).toBeVisible()
      await noHorizontalOverflow(page, w)
      const cell = (x: number, y: number) => page.getByTestId('ms-cell').nth(y * 9 + x)
      await cell(0, 0).click()
      await cell(2, 1).click()
      for (const [x, y] of [
        [1, 0],
        [2, 0],
        [3, 0],
        [1, 1],
      ])
        await cell(x, y).click({ button: 'right' })
      await cell(2, 1).click()
      await expect(page.getByTestId('game-over')).toBeVisible()
      await expect(page.getByTestId('ms-next-goal')).toHaveText(/^Next goal: /)
      await expect(board.locator('[data-ms-glyph="flag"]')).toHaveCount(10)
      expect(await board.locator('[data-testid="ms-cell"]').allTextContents()).not.toContainEqual(expect.stringMatching(EMOJI))
      await noHorizontalOverflow(page, w)
    })

    test('진 판: 터진 밤송이·틀린 깃발, 결과가 떠도 가로 넘침 0', async ({ page }) => {
      await page.goto('/minesweeper')
      const board = page.getByTestId('ms-board')
      await expect(board).toBeVisible()
      const cell = (x: number, y: number) => page.getByTestId('ms-cell').nth(y * 9 + x)
      await cell(0, 0).click()
      await cell(4, 4).click({ button: 'right' })
      await cell(1, 1).click()
      await expect(board.locator('[data-ms-glyph="burst"]')).toHaveCount(1)
      await expect(board.locator('[data-ms-glyph="wrong-flag"]')).toHaveCount(1)
      await expect(page.getByTestId('game-over')).toBeVisible()
      await expect(page.getByTestId('ms-next-goal')).toHaveText(/^Next goal: /)
      expect(await board.locator('[data-testid="ms-cell"]').allTextContents()).not.toContainEqual(expect.stringMatching(EMOJI))
      await expect(page.getByRole('group', { name: 'Tap mode' })).not.toHaveText(EMOJI)
      await noHorizontalOverflow(page, w)
    })
  })
}
