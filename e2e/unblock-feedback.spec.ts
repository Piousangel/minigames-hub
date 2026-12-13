import { expect, test, type Page } from '@playwright/test'

// #364 Unblock 막힘 피드백 — 고무줄(최대 10px)·놓으면 120ms 복귀·4배 CPU 감속에서 long task 0·결과 CTA 위계.
// 레벨 1 'First Steps': X(보미) row 2 col 0–1, A col 3 row 2–3. X는 왼쪽 0칸·오른쪽 1칸.

const center = async (page: Page, sel: string) => {
  const b = (await page.locator(sel).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }
}
const offPx = (page: Page) =>
  page.getByTestId('target-block').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)

test('unblock 1366: 막힌 쪽으로 끌면 10px까지만 따라오고, 놓으면 원위치·수 그대로 (#364 오답 검사)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/unblock')
  const x = await center(page, '[data-testid="target-block"]')
  await page.mouse.move(x.x, x.y)
  await page.mouse.down()
  await page.mouse.move(x.x - 200, x.y, { steps: 8 })
  expect(await offPx(page)).toBeCloseTo(-10, 0)
  await page.mouse.up()
  await page.waitForTimeout(300)
  expect(await offPx(page)).toBe(0)
  await expect(page.getByTestId('moves')).toContainText('0')

  // 오른쪽으로 한계를 넘겨 끌면 1칸(A 앞)만 확정
  const cell = x.w / 2
  await page.mouse.move(x.x, x.y)
  await page.mouse.down()
  await page.mouse.move(x.x + cell * 4, x.y, { steps: 8 })
  expect(Math.abs((await offPx(page)) - (cell + 10))).toBeLessThan(2) // 판 테두리만큼 칸 폭 오차
  await page.mouse.up()
  await expect(page.getByTestId('moves')).toContainText('1')
  await page.waitForTimeout(300)
  expect(await offPx(page)).toBe(0)
})

test('unblock 1366: 4배 CPU 감속에서 드래그 60회 동안 50ms 넘는 long task 0 (#364)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP 감속은 chromium만')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/unblock')
  await expect(page.getByTestId('target-block')).toBeVisible()
  await page.waitForLoadState('networkidle') // 첫 로드·지연 청크가 끝난 뒤부터 잰다(드래그 몫만)
  await page.waitForTimeout(1000)
  // 첫 소리(공용 useGameSound가 AudioContext를 처음 만듦 — 4배 감속에서 1회 ~55ms)는 드래그와 무관한 1회 비용이라 감속 전에 데운다
  const w0 = await center(page, '[data-testid="target-block"]')
  await page.mouse.move(w0.x, w0.y)
  await page.mouse.down()
  await page.mouse.move(w0.x - 60, w0.y, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.evaluate(() => {
    const w = window as unknown as { __lt: string[] }
    w.__lt = []
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (e.duration > 50) w.__lt.push(`${Math.round(e.duration)}ms@drag${(window as unknown as { __i?: number }).__i ?? '-'}`)
    }).observe({ type: 'longtask' })
  })
  const a = await center(page, '[data-block="A"]')
  const x = await center(page, '[data-testid="target-block"]')
  for (let i = 0; i < 30; i++) {
    await page.evaluate((n) => ((window as unknown as { __i: number }).__i = n), i)
    // 막힌 쪽(X 왼쪽)과 A 위아래 왕복 — 확정 없이(놓을 때 0칸) 끌기만
    await page.mouse.move(x.x, x.y)
    await page.mouse.down()
    await page.mouse.move(x.x - 120, x.y, { steps: 10 })
    await page.mouse.up()
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(a.x, a.y + 12, { steps: 10 })
    await page.mouse.move(a.x, a.y - 12, { steps: 10 })
    await page.mouse.up()
  }
  await page.waitForTimeout(300)
  const long = await page.evaluate(() => (window as unknown as { __lt: string[] }).__lt)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  expect(long).toEqual([])
  await expect(page.getByTestId('moves')).toContainText('0')
})

for (const vp of [
  { width: 390, height: 844 },
  { width: 360, height: 780 },
]) {
  test(`unblock ${vp.width}: 꽃 2 결과 — Next level 채움 1개·Try for 3 flowers·Today’s garden, 가로 넘침 0 (#364)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    await page.addInitScript(() => localStorage.setItem('unblock:progress', JSON.stringify({ best: { 1: 2, 2: 4 }, cur: 0 })))
    await page.goto('/unblock')
    const tap = async (sel: string, row: number, col: number) => {
      await page.locator(sel).click()
      await page.getByLabel(`Cell row ${row} column ${col}`).click({ force: true })
    }
    await tap('[data-testid="target-block"]', 3, 3)
    await tap('[data-block="A"]', 5, 4)
    await tap('[data-testid="target-block"]', 3, 6)
    const over = page.getByTestId('game-over')
    await expect(over).toBeVisible()
    await expect(page.getByTestId('bloom-rating')).toHaveAttribute('data-rating', '2')
    await expect(page.getByTestId('level-retry')).toBeVisible()
    await expect(page.getByTestId('level-daily')).toBeVisible()
    const next = over.getByTestId('overlay-next-game')
    if (await next.count()) await expect(next).toHaveAttribute('data-quiet', '')
    const sw = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(sw).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}
