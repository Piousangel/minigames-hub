import { expect, test, type Page } from '@playwright/test'

// 카드 777 Chess 1차 — "그럴듯하지만 틀린 결과"를 떨어뜨리는 검사(실제 빌드·실제 브라우저):
// ① 노트북 첫 화면에서 판 아래끝(내 1단 왕·퀸 줄)이 잘림(진단 1366×768 아래끝 813px) ② 폰 조작 버튼이 작음(진단 28px)
// ③ 메이트 순간 결과 창이 판을 바로 덮음(진단 0ms) ④ 말이 순간이동 ⑤ 움직임 줄이기에서 움직임이 돎 ⑥ 게임판 안 광고·페이지 오류.

const cell = (page: Page, name: string) => page.getByRole('gridcell', { name: new RegExp(`^${name},`) })
async function move(page: Page, a: string, b: string) {
  await cell(page, a).click()
  await cell(page, b).click()
}
async function open(page: Page, errors: string[]) {
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/chess')
  await expect(page.getByTestId('chess-board')).toBeVisible()
  await expect(page.getByRole('gridcell')).toHaveCount(64)
}
const boardBox = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector('[data-testid="chess-board"]')!.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, width: r.width, vh: innerHeight, sx: document.documentElement.scrollWidth, vw: innerWidth }
  })

for (const vp of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
]) {
  test(`${vp.width}×${vp.height}: 판 전체(내 1단까지)가 첫 화면 안, 조작은 판 오른쪽`, async ({ page }) => {
    const errors: string[] = []
    await page.setViewportSize(vp)
    await open(page, errors)
    await page.waitForTimeout(400) // 판 등장 애니메이션
    const b = await boardBox(page)
    expect(b.bottom, '판 아래끝 ≤ 화면 높이').toBeLessThanOrEqual(b.vh)
    expect(b.width, '판이 예전(448px)보다 작아지지 않음').toBeGreaterThanOrEqual(448)
    expect(b.sx, '가로 스크롤 없음').toBeLessThanOrEqual(b.vw)
    const board = (await page.getByTestId('chess-board').boundingBox())!
    const controls = (await page.getByTestId('chess-controls').boundingBox())!
    expect(controls.x, '조작 칸은 판 오른쪽').toBeGreaterThanOrEqual(board.x + board.width)
    expect(controls.y + controls.height).toBeLessThanOrEqual(vp.height)
    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test.describe('390×844 터치', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('판 전체가 첫 화면 안, 조작 버튼 높이 ≥ 40px, 메이트 결과 창이 떠도 판 크기·자리 불변(keepSeat)', async ({ page }) => {
    const errors: string[] = []
    await open(page, errors)
    await page.waitForTimeout(400)
    const b = await boardBox(page)
    expect(b.bottom).toBeLessThanOrEqual(b.vh)
    expect(b.width).toBeGreaterThanOrEqual(350)
    expect(b.sx).toBeLessThanOrEqual(b.vw)
    const heights = await page.getByTestId('chess-controls').getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
    expect(heights.length).toBeGreaterThanOrEqual(9)
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(40)
    // 메이트 결과 창이 떠도 정사각 판 크기·위치가 늘어나지 않는다(카드 777 D4 keepSeat)
    await page.getByRole('button', { name: '2 Player' }).click()
    const before = (await page.getByTestId('chess-board').boundingBox())!
    await move(page, 'f2', 'f3')
    await move(page, 'e7', 'e5')
    await move(page, 'g2', 'g4')
    await move(page, 'd8', 'h4')
    await expect(page.getByTestId('chess-result-win')).toBeVisible({ timeout: 3000 })
    const after = (await page.getByTestId('chess-board').boundingBox())!
    expect([after.x, after.y, after.width, after.height]).toEqual([before.x, before.y, before.width, before.height])
    expect(after.height).toBeCloseTo(after.width, 0)
    expect(errors).toEqual([])
  })
})

test('메이트: 결과 창은 메이트 수 뒤 ≥ 800ms, 그 사이 판(쓰러지는 왕·메이트 표시)이 보인다', async ({ page }) => {
  const errors: string[] = []
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page, errors)
  await page.getByRole('button', { name: '2 Player' }).click()
  await move(page, 'f2', 'f3')
  await move(page, 'e7', 'e5')
  await move(page, 'g2', 'g4')
  await cell(page, 'd8').click()
  // 메이트 클릭 시각과 결과 창이 DOM에 들어온 시각을 페이지 시계로 잰다
  await page.evaluate(() => {
    const w = window as unknown as { __mateAt?: number; __overlayAt?: number }
    document.addEventListener('click', () => (w.__mateAt = performance.now()), { capture: true, once: true })
    new MutationObserver((_, mo) => {
      if (document.querySelector('[data-testid="chess-result-win"]')) {
        w.__overlayAt = performance.now()
        mo.disconnect()
      }
    }).observe(document.body, { childList: true, subtree: true })
  })
  await cell(page, 'h4').click()
  await expect(page.getByTestId('chess-status')).toHaveText('Checkmate — Black wins.')
  await expect(cell(page, 'e1').locator('[data-mark="mate"]')).toHaveCount(1)
  await expect(page.getByTestId('chess-result-win')).toBeVisible({ timeout: 3000 })
  const gap = await page.evaluate(() => {
    const w = window as unknown as { __mateAt: number; __overlayAt: number }
    return w.__overlayAt - w.__mateAt
  })
  expect(gap).toBeGreaterThanOrEqual(800)
  expect(gap).toBeLessThan(2000)
  // 결과 창은 방금 미끄러진 말(판 안 z-index 30)보다 위 — 메이트 말이 창을 뚫고 보이지 않는다
  await page.waitForTimeout(400) // 창 등장 애니메이션
  const top = await page.evaluate(() => {
    const sq = document.querySelector('[data-square="h4"]')!
    const piece = sq.querySelector<HTMLElement>('svg[data-piece]')!.parentElement!
    piece.style.pointerEvents = 'auto' // 말은 평소 pointer-events:none — 칠하는 순서대로 맞히게 잠깐 켠다
    const r = sq.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    piece.style.pointerEvents = ''
    return !!hit?.closest('[data-testid="chess-result-win"]')
  })
  expect(top, 'h4 퀸 자리에서 맨 위는 결과 창').toBe(true)
  expect(errors).toEqual([])
})

test('말이 출발 칸에서 미끄러진다(내 수·컴퓨터 수), 움직임 줄이기면 움직임 0·결과 창 바로', async ({ page }) => {
  const errors: string[] = []
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page, errors)
  const slides = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => (a as CSSAnimation).animationName === 'cfx-slide')
        .map((a) => (a.effect as KeyframeEffect).target instanceof Element && ((a.effect as KeyframeEffect).target as Element).closest('[data-square]')?.getAttribute('data-square')),
    )
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause())) // 판 등장 등 다른 애니메이션은 멈춰 둔다
  await cell(page, 'e2').click()
  await cell(page, 'e4').click()
  expect(await slides()).toEqual(['e4'])
  await expect(cell(page, 'e4')).toHaveAttribute('data-last-move', 'to')
  // 컴퓨터 응수(380ms 생각 뒤)도 미끄러진다
  await expect.poll(slides, { timeout: 3000 }).not.toEqual(['e4'])
  expect((await slides()).length).toBe(1)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.getByRole('gridcell')).toHaveCount(64)
  await page.getByRole('button', { name: '2 Player' }).click()
  await move(page, 'f2', 'f3')
  expect(await slides()).toEqual([])
  await move(page, 'e7', 'e5')
  await move(page, 'g2', 'g4')
  await cell(page, 'd8').click()
  await cell(page, 'h4').click()
  await expect(page.getByTestId('chess-result-win')).toBeVisible({ timeout: 500 })
  await expect(cell(page, 'e1').locator('[data-mark="mate"]')).toHaveCount(1)
  expect(errors).toEqual([])
})
