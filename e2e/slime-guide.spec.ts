import { expect, test, type Page } from '@playwright/test'

/**
 * #319 말랑 안내 자리: ① 6단계 STAGE 카드가 말풍선·별을 덮지 않는다(390×844 실측 DOM) ② 단계별 상태줄
 * ③ 1366×768에서 보드 바닥이 첫 화면 안이고 보드가 가운데(#338 지적).
 */
const WIN = { outcome: 'nest', stars: 3, score: 300, hint: false }
async function seedCleared(page: Page, n: number) {
  await page.addInitScript((n) => {
    if (sessionStorage.getItem('seeded')) return
    const d = new Date()
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem(`slime:daily2:${iso}`, JSON.stringify(Array.from({ length: n }, () => [{ outcome: 'nest', stars: 3, score: 300, hint: false }])))
    sessionStorage.setItem('seeded', '1')
  }, n)
  void WIN
}
type Box = { x: number; y: number; width: number; height: number }
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 768 }])
test(`6단계 ${vp.width}×${vp.height}: STAGE 카드가 말풍선·별 3개와 겹치지 않는다`, async ({ page }) => {
  await page.setViewportSize(vp)
  await seedCleared(page, 5)
  await page.goto('/slime-slide')
  const card = page.getByTestId('slime-title-card')
  await expect(card).toBeVisible()
  const spans = await card.locator('span').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }))
  const c = (await page.getByTestId('slime-canvas').boundingBox())!
  const k = c.width / 390
  const at = (x0: number, y0: number, x1: number, y1: number): Box => ({ x: c.x + x0 * k, y: c.y + y0 * k, width: (x1 - x0) * k, height: (y1 - y0) * k })
  // j-hollow: 말풍선 가운데 y = 40(말랑이 y 90 − 50), 폭 최대 300 / 별 3개 반경 20 / 말랑이(60,90) 반경 26
  const keep = [at(45, 24, 345, 56), ...[[60, 134], [120, 185], [250, 222]].map(([x, y]) => at(x - 20, y - 20, x + 20, y + 20)), at(34, 64, 86, 116)]
  expect(spans.length).toBe(2)
  for (const s of spans) for (const r of keep) expect(overlap(s, r), `${JSON.stringify(s)} vs ${JSON.stringify(r)}`).toBe(false)
  // 상태줄은 6단계 문구(꽃까지 긋기와 반대되는 말 없음)
  await expect(page.getByRole('status').first()).toContainText('small pad')
})

test('2단계 상태줄은 그 단계의 새 요소(독꽃)를 말한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await seedCleared(page, 1)
  await page.goto('/slime-slide')
  await expect(page.getByRole('status').first()).toContainText('poison flowers')
})

test('1366×768: 보드 바닥이 첫 화면 안이고, 보드가 가운데에 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/slime-slide')
  const canvas = page.getByTestId('slime-canvas')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(800)
  const b = (await canvas.boundingBox())!
  expect(b.y + b.height).toBeLessThanOrEqual(768)
  expect(Math.abs(b.x + b.width / 2 - 683)).toBeLessThanOrEqual(4)
  await expect(page.getByText('3 tries left')).toBeInViewport()
})
