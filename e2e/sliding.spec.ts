import { expect, test, type Page } from '@playwright/test'

// 카드 827 2차(실제 빌드): Sliding Puzzle = 종이 정원 판(나무 틀·흙 빈칸·정원 풍경 나무 조각 1~15 + 완성 시 16번째 모서리),
// 판 요소 대비 ≥3:1, 타일 숫자 글자 대비 ≥4.5:1(진단 때 4.02), 판 안 13px 미만 글자 0, 첫 화면에 판이 다 들어옴,
// 안 붙은 타일 누름 → 끄덕임·빈칸 반짝임(이동 수 0 유지), 완성 → 16번째 모서리·물결 → ≥900ms 뒤 결과 창(판 높이 변화 0),
// 움직임 줄이기면 연출 0, 판 안 광고 0, 페이지 오류 0.

async function measureContrast(page: Page) {
  return page.evaluate(() => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    const rgb = (css: string): [number, number, number] => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2]]
    }
    const lum = (c: [number, number, number]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const ratio = (a: string, b: string) => {
      const x = lum(rgb(a))
      const y = lum(rgb(b))
      return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100
    }
    const board = document.querySelector('[data-testid=sliding-board]')!
    const soil = getComputedStyle(board.querySelector('[data-part=soil-slot]')!).backgroundColor
    const tileIn = board.querySelector('[data-part=tile-in]')
    const tileOut = board.querySelector('[data-part=tile-out]')
    const nums = [...board.querySelectorAll<HTMLElement>('[data-part=tile-num]')]
    const numRatios = nums.map((el) => ratio(getComputedStyle(el).color, getComputedStyle(el).backgroundColor))
    return {
      minNumContrast: Math.min(...numRatios),
      tileInVsSoil: tileIn ? ratio(getComputedStyle(tileIn).backgroundColor, soil) : null,
      tileOutVsSoil: tileOut ? ratio(getComputedStyle(tileOut).backgroundColor, soil) : null,
    }
  })
}

const SOLVE_LOOP = [
  'ArrowRight',
  'ArrowRight',
  'ArrowRight',
  'ArrowDown',
  'ArrowLeft',
  'ArrowLeft',
  'ArrowLeft',
  'ArrowUp',
] as const

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`sliding-puzzle ${vp.width}×${vp.height}: 종이 정원 판·대비·13px·안 붙은 타일·완성 16조각·지연 결과·광고 0 (카드 827 2차)`, async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.addInitScript(() => {
      Math.random = () => 0.99
    })
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/sliding-puzzle')

    const board = page.getByTestId('sliding-board')
    await expect(board).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')
    await expect(board.locator('button')).toHaveCount(15)

    // 대비 검사: 숫자 글자 ≥4.5:1, 나무 조각 대 빈칸 흙 자리 ≥3:1
    const c = await measureContrast(page)
    expect(c.minNumContrast, 'tile number contrast').toBeGreaterThanOrEqual(4.5)
    if (c.tileInVsSoil !== null) expect(c.tileInVsSoil, 'tile-in vs soil').toBeGreaterThanOrEqual(3)
    if (c.tileOutVsSoil !== null) expect(c.tileOutVsSoil, 'tile-out vs soil').toBeGreaterThanOrEqual(3)

    // 판 안 13px 미만 글자 0
    const small = await board.evaluate((b) =>
      [...b.querySelectorAll('*')]
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 1)
        .map((e) => `${parseFloat(getComputedStyle(e).fontSize)}:${e.textContent!.trim().slice(0, 12)}`)
        .filter((t) => parseFloat(t) < 13),
    )
    expect(small).toEqual([])

    // 첫 화면에 판이 다 들어옴
    const box0 = (await board.boundingBox())!
    expect(box0.y + box0.height).toBeLessThanOrEqual(vp.height)

    // 안 붙은 타일(1번) 누름 → 이동 수 0 유지, 끄덕임 반응(실제 사용자 클릭 좌표로 aria-disabled 타일 누름)
    const tile1 = board.locator('button[data-tile="1"]')
    await expect(tile1).toHaveAttribute('aria-disabled', 'true')
    const t1Box = (await tile1.boundingBox())!
    await page.mouse.click(t1Box.x + t1Box.width / 2, t1Box.y + t1Box.height / 2)
    await expect(page.getByTestId('moves')).toHaveText('0')
    await expect(tile1).toHaveAttribute('data-fx', 'nudge')

    // 24수로 완성 → 16번째 모서리 조각 등장 + 결과 창은 ≥900ms 뒤 + 판 높이 변화 0
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    for (let k = 0; k < 3; k++) {
      for (const key of SOLVE_LOOP) await page.keyboard.press(key)
    }
    const endAt = await page.evaluate(() => performance.now())
    await expect(board).toHaveAttribute('data-end', '')
    await expect(page.getByTestId('sliding-corner-16')).toBeVisible()
    await expect(page.getByTestId('you-win')).toBeVisible({ timeout: 3000 })
    const winAt = await page.evaluate(() => performance.now())
    expect(winAt - endAt).toBeGreaterThanOrEqual(850)
    await expect(page.getByTestId('sliding-goal-note')).toHaveText('New best!')

    const box1 = (await board.boundingBox())!
    expect(Math.abs(box1.height - box0.height)).toBeLessThanOrEqual(1)

    // 판 안 광고 0, 페이지 오류 0
    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('sliding-puzzle 움직임 줄이기: 연출 0, 16번째 모서리 조각·결과 창 정상 (카드 827 2차)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    Math.random = () => 0.99
  })
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/sliding-puzzle')

  const board = page.getByTestId('sliding-board')
  await expect(board).toBeVisible()
  const tile1 = board.locator('button[data-tile="1"]')
  const t1Box = (await tile1.boundingBox())!
  await page.mouse.click(t1Box.x + t1Box.width / 2, t1Box.y + t1Box.height / 2)
  await expect(board.locator('[data-fx]')).toHaveCount(0)
  await expect(page.getByTestId('moves')).toHaveText('0')

  await page.locator('body').click({ position: { x: 2, y: 2 } })
  for (let k = 0; k < 3; k++) {
    for (const key of SOLVE_LOOP) await page.keyboard.press(key)
  }
  await expect(page.getByTestId('sliding-corner-16')).toBeVisible()
  await expect(board.locator('[data-fx=row-bloom]')).toHaveCount(0)
  await expect(page.getByTestId('you-win')).toBeVisible({ timeout: 2000 })
  await ctx.close()
})
