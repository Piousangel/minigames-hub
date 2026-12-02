import { expect, test } from '@playwright/test'

// #302 Unblock 머리 정리: 숫자 칸(Moves·Par)과 Reset이 한 줄, 판 고르기 줄은 그 아래(xl에선 판 왼쪽 칸).
// 예전(#299)엔 칩이 360·390에서 3줄(머리 128px)로 흩어졌다. 판·전환 버튼 첫 화면 안, 가로 넘침 0, 데스크톱 판 폭 452px 그대로.
const init = () => {
  localStorage.setItem('unblock:progress', JSON.stringify({ best: { 0: 2, 1: 5 }, cur: 2 }))
  localStorage.setItem('best:unblock', '2')
  localStorage.setItem('best:unblock:streak', JSON.stringify({ lastDate: '2026-11-30', streak: 3, freezes: 0, maxStreak: 3 }))
}

for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`unblock ${vp.width}×${vp.height}: 머리 한 줄·판 첫 화면 안·가로 넘침 0, 'Garden streak' 한 용어 (#302)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'))
    await page.addInitScript(init)
    await page.goto('/unblock')
    await expect(page.getByTestId('target-block')).toBeVisible()
    for (const mode of ['levels', 'daily'] as const) {
      if (mode === 'daily') {
        await page.getByTestId('daily-toggle').click()
        await expect(page.getByTestId('unblock-board')).toHaveAttribute('data-mode', 'daily')
        await expect(page.getByTestId('daily-chip')).toContainText('Garden streak 3 days')
        await expect(page.getByTestId('daily-chip')).not.toContainText(/(^|[^n] )Streak/)
      }
      const header = (await page.getByTestId('game-shell-header').boundingBox())!
      expect(header.height, `${mode} 머리 높이`).toBeLessThanOrEqual(48)
      // 폰은 Undo까지 첫 화면 안(데스크톱 1366×768은 판까지 — #287 기준 그대로)
      for (const id of vp.mobile ? ['daily-toggle', 'unblock-board', 'undo'] : ['daily-toggle', 'unblock-board']) {
        const b = (await page.getByTestId(id).boundingBox())!
        expect(b.y, `${mode} ${id}`).toBeGreaterThanOrEqual(0)
        expect(b.y + b.height, `${mode} ${id}`).toBeLessThanOrEqual(vp.height)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), mode).toBeLessThanOrEqual(vp.width)
      if (!vp.mobile) {
        expect(await page.getByTestId('unblock-board').evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(452)
        if (mode === 'levels') {
          // 데스크톱: 오늘의 정원 칸이 판 왼쪽, 첫 화면 안
          const card = (await page.getByTestId('daily-card').boundingBox())!
          const board = (await page.getByTestId('unblock-board').boundingBox())!
          expect(card.x + card.width).toBeLessThanOrEqual(board.x)
          expect(card.y + card.height).toBeLessThanOrEqual(vp.height)
        }
      }
    }
    await ctx.close()
  })
}
