import { test, expect, type Page } from '@playwright/test'

// #291 공용 결과 덮개 정원화: 모든 게임이 같은 GameOverlay를 쓰므로 대표 3개(snake·unblock·2048)를 390·1440에서
// 실제로 끝까지 해서 ① 덮개 글자에 이모지·▶ 글리프 0 ② 아이콘은 aria-hidden SVG ③ Next 링크 이름·?ref=next·44px
// ④ 덮개가 뜬 뒤에도 가로 넘침 0을 본다.
const PICTO = /[\p{Extended_Pictographic}▶►→★✓]/u

const plays: Record<string, { init?: () => void; play: (page: Page, touch: boolean) => Promise<void> }> = {
  snake: {
    init: () => localStorage.setItem('best:snake', '999'),
    play: async (page, touch) => {
      await expect(page.getByTestId('snake-board')).toBeVisible()
      if (touch) await page.getByRole('button', { name: 'Steer up' }).tap()
      else await page.keyboard.press('ArrowRight')
    },
  },
  unblock: {
    init: () => localStorage.setItem('unblock:progress', JSON.stringify({ best: { 0: 2, 1: 5 }, cur: 0 })),
    play: async (page) => {
      await page.locator('[data-block="A"]').click()
      await page.getByLabel('Cell row 5 column 4').click({ force: true })
      await page.getByTestId('target-block').click()
      await page.getByLabel('Cell row 3 column 6').click({ force: true })
    },
  },
  '2048': {
    // 판이 막힐 때까지 정해진 순서로 민다(무작위 타일이라 횟수는 판마다 다르다)
    play: async (page) => {
      await expect(page.getByTestId('score')).toBeVisible()
      const keys = ['ArrowUp', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']
      for (let i = 0; i < 4000; i++) {
        await page.keyboard.press(keys[(i * 7 + (i >> 3)) % keys.length])
        if (i % 25 === 0 && (await page.getByTestId('game-over').isVisible())) return
      }
    },
  },
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  for (const [slug, g] of Object.entries(plays)) {
    test(`결과 덮개 정원 글리프 ${slug} ${vp.width}: 이모지 0·Next 이름·44px·가로 넘침 0 (#291)`, async ({ browser }) => {
      test.setTimeout(150_000)
      const touch = vp.width < 500
      const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch })
      const page = await ctx.newPage()
      if (g.init) await page.addInitScript(g.init)
      await page.goto(`/${slug}`)
      await g.play(page, touch)
      const over = page.getByTestId('game-over')
      await expect(over).toBeVisible({ timeout: 120_000 })
      const next = over.getByTestId('overlay-next-game')
      await expect(next).toBeVisible()
      await expect(next).toHaveAccessibleName(/^Next: \S/)
      await expect(next).toHaveAttribute('href', /^\/[a-z0-9-]+\?ref=next$/)
      // 등장 애니메이션(scale) 중 boundingBox는 작게 잡히므로 레이아웃 높이로 잰다
      expect(await next.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44)
      await expect(next.locator('svg[data-glyph="next"][aria-hidden="true"]')).toHaveCount(1)
      // 키보드: Next 링크에 포커스가 닿는다
      await next.focus()
      await expect(next).toBeFocused()
      expect(await over.innerText()).not.toMatch(PICTO)
      expect(await over.locator('svg[data-glyph]:not([aria-hidden="true"])').count()).toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
      await ctx.close()
    })
  }
}
