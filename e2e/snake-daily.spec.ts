import { expect, test } from '@playwright/test'

// #311 Snake 오늘의 사과: 머리 줄 Daily 버튼 → 날짜로 정해진 사과 순서, 하루 최고·연속 기록(새 키 2개, best:snake 불변).
// 시계를 2026-12-24로 고정 — 그날 첫 사과는 머리와 같은 줄(x=17)이라 오른쪽으로만 가도 먹는다(엔진 테스트와 같은 사실).
const DAY = new Date('2026-12-24T10:00:00Z')

for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`snake daily ${vp.width}×${vp.height}: Daily 버튼·판 첫 화면 안, 가로 넘침 0, 한 판 → 연속 1·best:snake 불변`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.clock.install({ time: DAY })
    await page.addInitScript(() => localStorage.setItem('best:snake', '0'))
    await page.goto('/snake')
    const board = page.getByTestId('snake-board')
    await expect(board).toBeVisible()
    const toggle = page.getByTestId('daily-toggle')
    await expect(toggle).toHaveText(/Daily/)
    await expect(page.getByTestId('daily-dot')).toBeVisible()
    for (const el of [toggle, board]) {
      const b = (await el.boundingBox())!
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('snake-daily-line')).toContainText('Daily #23')
    if (vp.mobile) {
      const r = (await page.getByRole('button', { name: 'Steer right' }).boundingBox())!
      expect(r.y + r.height).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await page.keyboard.press('ArrowRight')
    await page.clock.runFor(5000)
    await expect(page.getByTestId('snake-daily-result')).toBeVisible()
    await expect(page.getByTestId('game-over')).toContainText('Today’s best!')
    await expect(page.getByTestId('daily-streak')).toHaveText('1')
    // Daily 결과는 자기 칸이 주인공: Classic 최고점 제출·넛지 숨김, 덮개 글자에 이모지 0(#291 규칙)
    await expect(page.getByTestId('overlay-leaderboard')).toHaveCount(0)
    await expect(page.getByTestId('snake-daily-flowers')).toHaveAttribute('data-flowers', '0')
    expect(await page.getByTestId('game-over').innerText()).not.toMatch(/[\p{Extended_Pictographic}▶►→★✓]/u)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    const store = await page.evaluate(() => ({
      best: localStorage.getItem('best:snake'),
      daily: JSON.parse(localStorage.getItem('best:snake:daily') ?? 'null'),
      streak: JSON.parse(localStorage.getItem('best:snake:streak') ?? 'null'),
    }))
    expect(store.best).toBe('0')
    expect(store.daily.date).toBe('2026-12-24')
    expect(store.daily.score).toBeGreaterThanOrEqual(1)
    expect(store.streak).toMatchObject({ lastDate: '2026-12-24', streak: 1 })
    // Classic으로 돌아가면 오늘 했으니 점이 없다
    await toggle.click()
    await expect(page.getByTestId('daily-dot')).toHaveCount(0)
    await ctx.close()
  })
}

test('snake daily: 같은 날 두 번 열어도 첫 사과 자리가 같다', async ({ page }) => {
  await page.clock.install({ time: DAY })
  const foodIndex = async () => {
    await page.goto('/snake')
    await page.getByTestId('daily-toggle').click()
    return page.getByTestId('snake-board').evaluate((b) => [...b.children].findIndex((c) => c.getAttribute('data-testid') === 'snake-food'))
  }
  const a = await foodIndex()
  const b = await foodIndex()
  expect(a).toBeGreaterThan(-1)
  expect(b).toBe(a)
})
