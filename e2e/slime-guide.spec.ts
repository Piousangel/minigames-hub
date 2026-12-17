import { expect, test, type Page } from '@playwright/test'
import { seedSlimeDaily } from './slimeSeed'

/**
 * #319 말랑 안내 자리: ① 6단계 STAGE 카드가 말풍선·별을 덮지 않는다(390×844 실측 DOM) ② 단계별 상태줄
 * ③ 1366×768에서 보드 바닥이 첫 화면 안이고 보드가 가운데(#338 지적).
 */
const WIN = { outcome: 'nest', stars: 3, score: 300, hint: false }
/** 앞 n칸을 통과한 저장값(칸마다 그날 판 sid — 12-14 교체 앞뒤 어느 날이든 같은 뜻, #473). */
const seedCleared = (page: Page, n: number) => seedSlimeDaily(page, Array.from({ length: n }, () => [WIN]))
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
  // 카드 760: 모드 탭·단계 막대를 판 양옆으로 옮겨 판이 커졌다(진단 12-17: 307px)
  expect(b.width).toBeGreaterThanOrEqual(400)
  for (const el of [page.getByRole('tablist', { name: 'Mode' }), page.getByTestId('slime-hud')]) {
    const r = (await el.boundingBox())!
    expect(r.x + r.width <= b.x || r.x >= b.x + b.width, '판 옆(판을 덮지 않는다)').toBe(true)
    await expect(el).toBeInViewport()
  }
})

for (const [w, cleared] of [[390, 0], [360, 0], [360, 6], [390, 6]] as const)
test(`${w}×844: 판 위 크롬 2줄 — 판이 y 230 안에서 시작하고, 잉크 %·소리 버튼이 단계 막대 줄에 겹침 없이 있다(카드 760${cleared ? ', 다 깬 날' : ''})`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 })
  if (cleared) await seedCleared(page, cleared)
  await page.goto('/slime-slide')
  const canvas = page.getByTestId('slime-canvas')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(800)
  const top = await canvas.evaluate((c) => c.getBoundingClientRect().top + window.scrollY)
  expect(top, '진단 12-17(390): y 306').toBeLessThanOrEqual(230)
  const hud = page.getByTestId('slime-hud')
  await expect(hud.getByText(/^Ink \d+%$/)).toBeVisible()
  await expect(hud.getByRole('button', { name: /Turn sound/ })).toBeVisible()
  await expect(hud.getByText(cleared ? 'All stages cleared!' : '3 tries left')).toBeVisible()
  const h = (await hud.boundingBox())!
  const c = (await canvas.boundingBox())!
  expect(h.y + h.height).toBeLessThanOrEqual(c.y) // 단계 막대 줄은 판 위, 판과 겹치지 않는다
  // 한 줄 안의 마디·시도 수·잉크·소리 버튼이 서로 겹치지 않고 줄 밖으로 나가지 않는다(360px 폭 포함 — 리뷰)
  const boxes = await hud.evaluate((el) => {
    const parts = [...el.querySelectorAll('ol > li'), el.querySelector('p'), el.querySelector('[data-testid=slime-ink]'), el.querySelector('button')]
    return { row: el.getBoundingClientRect().toJSON(), parts: parts.map((p) => p!.getBoundingClientRect().toJSON()) }
  })
  for (let i = 1; i < boxes.parts.length; i++) expect(boxes.parts[i].left + 0.5, `칸 ${i}`).toBeGreaterThanOrEqual(boxes.parts[i - 1].right)
  expect(boxes.parts.at(-1)!.right).toBeLessThanOrEqual(boxes.row.right + 0.5)
  expect(boxes.parts[0].left).toBeGreaterThanOrEqual(boxes.row.left - 0.5)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
})
