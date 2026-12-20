import { expect, test, type Page } from '@playwright/test'

// 카드 779 Flow 마감(실제 빌드): 1366×768·390×844 첫 화면 배치·지우개 ≥44px·결과 시 판/버튼 이동 0,
// D1 푸는 순간 판 위 보상(빛·꽃·물결) 뒤 결과 창(≥1000ms) 및 지연 중 Clear/레벨 전환 취소,
// D2 다 잇고 덜 채움 안내·힌트 문구, D3 줄 이음(굵어짐·두 끝점 고리)·막힘(머리 튕김·막은 파이프 깜빡임),
// D6 종이 정원 판·흙/풀 결·씨앗→꽃 끝점, reduced-motion 대기 ≤300ms.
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
  test(`flow ${vp.width}×${vp.height}: 정원 종이 판·첫 화면 배치·지우개 ≥ 44px·결과 때 판/버튼 이동 0 (카드 779)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.goto('/flow')
    await expect(page.getByTestId('flow-pipes-svg')).toBeVisible()
    await expect(page.locator('[data-garden-board="paper"]')).toBeVisible()
    await expect(page.getByTestId('flow-soil-texture')).toBeAttached()
    await expect(page.locator('[data-endpoint-state="seed"]')).toHaveCount(8)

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

    // 결과 전 판·지우개·Undo/Clear 위치를 기억하고, 다 푼 뒤 결과 창이 떠도 위치 변화 0px 확인(keepSeat)
    const beforeBoard = (await page.getByTestId('flow-board').boundingBox())!
    const beforeEraser = (await erasers.first().boundingBox())!
    const beforeUndo = (await page.getByRole('button', { name: 'Undo', exact: true }).boundingBox())!
    const beforeClear = (await page.getByRole('button', { name: 'Clear', exact: true }).boundingBox())!

    for (const cells of L1_FULL) await drag(page, cells)
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 3000 })

    const afterBoard = (await page.getByTestId('flow-board').boundingBox())!
    const afterEraser = (await erasers.first().boundingBox())!
    const afterUndo = (await page.getByRole('button', { name: 'Undo', exact: true }).boundingBox())!
    const afterClear = (await page.getByRole('button', { name: 'Clear', exact: true }).boundingBox())!

    expect(Math.abs(afterBoard.height - beforeBoard.height)).toBeLessThanOrEqual(1)
    expect(Math.abs(afterEraser.y - beforeEraser.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(afterUndo.y - beforeUndo.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(afterClear.y - beforeClear.y)).toBeLessThanOrEqual(1)
    await ctx.close()
  })
}

test('flow 1366: 잇기(굵어짐·두 끝점 고리)·막힘(머리 튕김·깜빡임)·덜 채움 안내·푸는 순간 보상(≥1000ms) (카드 779)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page = await ctx.newPage()
  await page.goto('/flow')
  await expect(page.getByTestId('flow-pipes-svg')).toBeVisible()

  // D3 잇기: cyan 1줄 완성 → 굵어짐(thicken) + 두 끝점 고리(2개) + 꽃 끝점(2개)
  await drag(page, L1_SHORT[0])
  await expect(page.getByTestId('flow-link-pop')).toBeAttached()
  await expect(page.locator('[data-testid=flow-link-pop] [data-fx=thicken]')).toHaveCount(1)
  await expect(page.locator('[data-testid=flow-link-pop] [data-fx=ring]')).toHaveCount(2)
  await expect(page.locator('[data-endpoint-state="linked"]')).toHaveCount(2)

  // D3 막힘: amber를 (3,1)→(2,1)→(1,1)(이은 cyan 끝점)로 끌면 block-fx(머리 튕김 + cyan 파이프 깜빡임)
  await drag(page, [[3, 1], [2, 1], [1, 1]])
  const blk = page.getByTestId('flow-block-fx')
  await expect(blk).toBeAttached()
  await expect(blk).toHaveAttribute('data-blocker', 'cyan')
  await expect(blk.locator('[data-fx=block-head]')).toHaveCount(1)
  await expect(blk.locator('[data-fx=block-blink]')).toHaveCount(1)

  // D2 다 잇고 60%: 빈 칸 10개 + 힌트 문구 + 판 위 안내
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  for (const cells of L1_SHORT) await drag(page, cells)
  await expect(page.getByTestId('pairs')).toHaveText('4/4')
  await expect(page.getByTestId('coverage')).toHaveText('60%')
  await expect(page.getByTestId('flow-fill-toast')).toHaveText('Fill every square to finish')
  await expect(page.getByText('All pairs linked — fill the empty squares too.')).toBeVisible()
  await expect(page.locator('[data-fx=empty]')).toHaveCount(10)

  // D1 푸는 순간: 빛·꽃·물결 뒤 ≥ 1000ms에 결과 창
  await page.getByRole('button', { name: 'Restart', exact: true }).click()
  await expect(page.getByTestId('coverage')).toHaveText('0%')
  for (const cells of L1_FULL.slice(0, -1)) await drag(page, cells)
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
  await expect(page.locator('[data-testid=flow-celebration] [data-fx=bloom]')).toHaveCount(8)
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

test('flow 지연 중 Clear·레벨 전환 취소 & reduced-motion 대기 ≤ 300ms (카드 779)', async ({ browser }) => {
  // 1) 지연 중 Clear 취소
  const ctx1 = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page1 = await ctx1.newPage()
  await page1.goto('/flow')
  await expect(page1.getByTestId('flow-pipes-svg')).toBeVisible()
  for (const cells of L1_FULL) await drag(page1, cells)
  await expect(page1.getByTestId('flow-celebration')).toBeAttached()
  await page1.getByRole('button', { name: 'Clear', exact: true }).click()
  await page1.waitForTimeout(1500)
  await expect(page1.getByTestId('game-over')).toHaveCount(0)

  // 2) 지연 중 Next level 전환 취소
  for (const cells of L1_FULL) await drag(page1, cells)
  await expect(page1.getByTestId('flow-celebration')).toBeAttached()
  await page1.getByRole('button', { name: 'Next level', exact: true }).click()
  await expect(page1.getByTestId('level')).toHaveText('2')
  await page1.waitForTimeout(1500)
  await expect(page1.getByTestId('game-over')).toHaveCount(0)
  await ctx1.close()

  // 3) reduced-motion: 연출 없이 ≤ 300ms(스케줄링 여유 포함 ≤ 350ms), D2 힌트 문구 유지
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page2 = await ctx2.newPage()
  await page2.goto('/flow')
  await expect(page2.getByTestId('flow-pipes-svg')).toBeVisible()
  for (const cells of L1_SHORT) await drag(page2, cells)
  await expect(page2.getByText('All pairs linked — fill the empty squares too.')).toBeVisible()
  await page2.getByRole('button', { name: 'Clear', exact: true }).click()

  for (const cells of L1_FULL.slice(0, -1)) await drag(page2, cells)
  await drag(page2, L1_FULL[L1_FULL.length - 1], () =>
    page2.evaluate(() => {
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
  await expect(page2.getByTestId('flow-celebration')).toHaveCount(0)
  await expect(page2.getByTestId('game-over')).toBeVisible()
  const reducedGap = await page2.evaluate(() => {
    const w = window as unknown as { __full: number | null; __over: number | null }
    return w.__full !== null && w.__over !== null ? w.__over - w.__full : null
  })
  expect(reducedGap).not.toBeNull()
  expect(reducedGap!).toBeLessThanOrEqual(350)
  await ctx2.close()
})
