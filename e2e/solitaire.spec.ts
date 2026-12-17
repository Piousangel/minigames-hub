import { expect, test, type Page } from '@playwright/test'

// 카드 776 Solitaire 1차 — 진짜 브라우저(레이아웃·Web Animations)에서 '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 넘긴 카드가 버림 더미에 순간이동(복제본 0) ② 복제본이 스톡이 아닌 엉뚱한 자리에서 출발 ③ 다 날고도 복제본이 남음
// ④ 시간 표시가 수마다 다시 시작해 0:00에 멈춤 ⑤ 움직임 줄이기인데 움직임 ⑥ 판 안 광고·페이지 오류.

/** 판 연출 칸에 붙는 날아가는 카드(data-fly)를 붙는 순간 기록 — 첫 키프레임(출발 자리) 포함 */
async function watchFlyers(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __fly: { id: string; from: string }[] }
    w.__fly = []
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes) {
          if (!(n instanceof HTMLElement) || !n.dataset.fly) continue
          const k = n.getAnimations()[0]?.effect as KeyframeEffect | undefined
          w.__fly.push({ id: n.dataset.fly, from: String(k?.getKeyframes()[0]?.transform ?? '') })
        }
    }).observe(document.querySelector('[data-testid="solitaire-board"]')!, { childList: true, subtree: true })
  })
}
const flown = (page: Page) => page.evaluate(() => (window as unknown as { __fly: { id: string; from: string }[] }).__fly)
const secs = async (page: Page) => {
  const [m, s] = ((await page.getByTestId('time').textContent()) ?? '0:00').split(':').map(Number)
  return m * 60 + s
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`solitaire ${vp.width}: 넘긴 카드가 스톡에서 날아오고 스스로 지워짐 · 시간이 흐름 · 판 안 광고 0`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.setViewportSize(vp)
    await page.goto('/solitaire')
    await expect(page.getByTestId('stock')).toBeVisible()
    await watchFlyers(page)
    const stock = (await page.getByTestId('stock').boundingBox())!
    const waste = (await page.getByTestId('waste').boundingBox())!
    await page.getByTestId('stock').click()
    // 버림 맨 위 카드의 앞면 복제본: 스톡과 버림 가운데(dx/2)에서 펴지며 온다
    await expect.poll(() => flown(page)).toHaveLength(1)
    const [f] = await flown(page)
    const m = f.from.match(/translate\((-?\d+)px, (-?\d+)px\)/)!
    expect(Math.abs(Number(m[1]) - (stock.x - waste.x) / 2)).toBeLessThanOrEqual(2)
    await expect(page.locator('[data-fly]')).toHaveCount(0, { timeout: 2000 })
    // 0.45초마다 한 수 — 예전엔 수마다 1초 interval이 다시 시작돼 0:00에 머물렀다
    for (let i = 0; i < 6; i++) {
      await page.getByTestId('stock').click()
      await page.waitForTimeout(450)
    }
    expect(await secs(page)).toBeGreaterThanOrEqual(2)
    await expect(page.locator('[data-testid="solitaire-board"] ins.adsbygoogle, [data-testid="solitaire-board"] [data-ad-slot]')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('solitaire 움직임 줄이기: 넘겨도 날아가는 카드 0(예전처럼 바로 놓임)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/solitaire')
  await expect(page.getByTestId('stock')).toBeVisible()
  await watchFlyers(page)
  await page.getByTestId('stock').click()
  await expect(page.getByTestId('moves')).toHaveText('1')
  await page.waitForTimeout(300)
  expect(await flown(page)).toEqual([])
})
