import { expect, test, type Page } from '@playwright/test'

// 카드 779 Flow 1차(실제 빌드): 1366×768에서 판·Undo·Clear가 첫 화면 안, 색 지우개 누르는 칸 44px,
// 다 잇고 덜 채우면 판 위 안내, 다 채우면 판 위 보상 뒤 결과 창(마지막 칸에서 ≥ 1000ms).
// 레벨 1(5×5): cyan (3,0)-(1,1) · magenta (4,4)-(0,4) · lime (3,2)-(2,3) · amber (3,1)-(4,0)
type Cell = [number, number]
const L1_FULL: Cell[][] = [
  [[3, 0], [2, 0], [2, 1], [2, 2], [1, 2], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0], [1, 1]],
  [[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]],
  [[3, 2], [4, 2], [4, 3], [3, 3], [2, 3]],
  [[3, 1], [4, 1], [4, 0]],
]
const L1_SHORT: Cell[][] = [
  [[3, 0], [2, 0], [1, 0], [1, 1]],
  [[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]],
  [[3, 2], [2, 2], [2, 3]],
  [[3, 1], [4, 1], [4, 0]],
]

async function cellPoint(page: Page) {
  const b = (await page.getByTestId('flow-board').boundingBox())!
  return ([r, c]: Cell) => ({ x: b.x + ((c + 0.5) / 5) * b.width, y: b.y + ((r + 0.5) / 5) * b.height })
}
async function drag(page: Page, cells: Cell[], beforeLast?: () => Promise<void>) {
  const pt = await cellPoint(page)
  const p0 = pt(cells[0])
  await page.mouse.move(p0.x, p0.y)
  await page.mouse.down()
  for (let i = 1; i < cells.length; i++) {
    if (i === cells.length - 1 && beforeLast) await beforeLast()
    const p = pt(cells[i])
    await page.mouse.move(p.x, p.y, { steps: 3 })
  }
  await page.mouse.up()
}

for (const vp of [
  { width: 1366, height: 768, mobile: false },
  { width: 390, height: 844, mobile: true },
]) {
  test(`flow ${vp.width}×${vp.height}: 판·색 지우개·Undo·Clear 첫 화면 안, 색 지우개 누르는 칸 ≥ 44px (카드 779)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.goto('/flow')
    await expect(page.locator('[data-testid=flow-board] svg').first()).toBeVisible()
    for (const loc of [
      page.getByTestId('flow-board'),
      page.getByRole('button', { name: 'Undo', exact: true }),
      page.getByRole('button', { name: 'Clear', exact: true }),
      page.getByRole('button', { name: 'Next level', exact: true }),
    ]) {
      const b = (await loc.boundingBox())!
      expect(b.y, String(loc)).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height, String(loc)).toBeLessThanOrEqual(vp.height)
    }
    const erasers = page.getByTestId('flow-eraser')
    await expect(erasers).toHaveCount(4)
    for (const b of await Promise.all((await erasers.all()).map((e) => e.boundingBox()))) {
      expect(b!.width).toBeGreaterThanOrEqual(44)
      expect(b!.height).toBeGreaterThanOrEqual(44)
      expect(b!.y + b!.height).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => scrollY)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

test('flow 1366: 다 잇고 60%면 판 위 안내·힌트 줄, 다 채우면 판 위 보상 뒤 결과 창(≥ 1000ms) (카드 779)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page = await ctx.newPage()
  await page.goto('/flow')
  await expect(page.locator('[data-testid=flow-board] svg').first()).toBeVisible()

  for (const cells of L1_SHORT) await drag(page, cells)
  await expect(page.getByTestId('pairs')).toHaveText('4/4')
  await expect(page.getByTestId('coverage')).toHaveText('60%')
  await expect(page.getByTestId('flow-fill-toast')).toHaveText('Fill every square to finish')
  await expect(page.getByText('All pairs linked — fill the empty squares too.')).toBeVisible()
  await expect(page.locator('[data-fx=empty]')).toHaveCount(10)

  await page.getByRole('button', { name: 'Restart', exact: true }).click()
  await expect(page.getByTestId('coverage')).toHaveText('0%')
  for (const cells of L1_FULL.slice(0, -1)) await drag(page, cells)
  // 판이 다 찬 순간(Filled 100%)과 결과 창이 뜬 순간을 페이지 안에서 잰다
  await drag(page, L1_FULL[L1_FULL.length - 1], () =>
    page.evaluate(() => {
      const w = window as unknown as { __full: number | null; __over: number | null }
      w.__full = null
      w.__over = null
      new MutationObserver(() => {
        const now = performance.now()
        if (w.__full === null && document.querySelector('[data-testid=coverage]')?.textContent === '100%') w.__full = now
        if (w.__over === null && document.querySelector('[data-testid=game-over]')) w.__over = now
      }).observe(document.body, { childList: true, subtree: true, characterData: true })
    }),
  )
  await expect(page.getByTestId('flow-celebration')).toBeAttached()
  await expect(page.getByTestId('game-over')).toBeVisible()
  const gap = await page.evaluate(() => {
    const w = window as unknown as { __full: number | null; __over: number | null }
    return w.__full !== null && w.__over !== null ? w.__over - w.__full : null
  })
  expect(gap).not.toBeNull()
  expect(gap!).toBeGreaterThanOrEqual(1000)
  expect(gap!).toBeLessThan(1700)
  await expect(page.getByTestId('game-over')).toHaveAttribute('data-peek', '')
  await ctx.close()
})
