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

// 1023 = lg 바로 아래(아직 폰 배치). 375는 카드 760 후속(360·375에서 단계 막대 여유 ≥ 4px)
for (const [w, cleared] of [[390, 0], [375, 0], [360, 0], [360, 6], [375, 6], [390, 6], [1023, 0]] as const)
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
    const ol = el.querySelector('ol')!
    const dots = [...ol.querySelectorAll(':scope > li')].reduce((sum, li) => sum + li.getBoundingClientRect().width, 0)
    return { row: el.getBoundingClientRect().toJSON(), parts: parts.map((p) => p!.getBoundingClientRect().toJSON()), slack: ol.getBoundingClientRect().width - dots }
  })
  // 상자 겹침 0(허용 오차 없음 — 카드 760 후속)
  for (let i = 1; i < boxes.parts.length; i++) expect(boxes.parts[i].left, `칸 ${i}`).toBeGreaterThanOrEqual(boxes.parts[i - 1].right)
  // 단계 막대가 더 줄어들 수 있는 여유(막대 폭 − 마디 폭 합). 360 다 깬 날 0.1px였다 — 글꼴이 조금만 넓은 기기에서 마디가 시도 수 글자 상자로 들어간다(카드 760 후속)
  expect(boxes.slack, '단계 막대 여유(px)').toBeGreaterThanOrEqual(4)
  expect(boxes.parts.at(-1)!.right).toBeLessThanOrEqual(boxes.row.right + 0.5)
  expect(boxes.parts[0].left).toBeGreaterThanOrEqual(boxes.row.left - 0.5)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
})

for (const cleared of [0, 6] as const)
test(`1024×768(lg 경계): 모드 탭은 판 왼쪽 세로, 단계 막대·시도·잉크·소리는 판 오른쪽 세로 — 판과 겹침 0, 가로 스크롤 0(카드 760 후속${cleared ? ', 다 깬 날' : ''})`, async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  if (cleared) await seedCleared(page, cleared)
  await page.goto('/slime-slide')
  const canvas = page.getByTestId('slime-canvas')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(800)
  const hud = page.getByTestId('slime-hud')
  await expect(hud.getByText(/^Ink \d+%$/)).toBeVisible()
  await expect(hud.getByRole('button', { name: /Turn sound/ })).toBeVisible()
  await expect(hud.getByText(cleared ? 'All stages cleared!' : '3 tries left')).toBeVisible()
  const m = await page.evaluate(() => {
    const box = (e: Element | null) => e!.getBoundingClientRect().toJSON() as DOMRect
    const hudEl = document.querySelector('[data-testid=slime-hud]')!
    return {
      board: box(document.querySelector('[data-testid=slime-canvas]')),
      tabs: box(document.querySelector('[role=tablist][aria-label=Mode]')),
      tabButtons: [...document.querySelectorAll('[role=tablist][aria-label=Mode] > [role=tab]')].map(box),
      hud: box(hudEl),
      dots: [...hudEl.querySelectorAll('ol > li')].map(box),
      // 세로로 쌓이는 칸: 단계 막대 / 시도 수 / 잉크·소리 자리(잉크 %와 소리 버튼은 그 안에서 가로로 나란히)
      parts: [hudEl.querySelector('ol'), hudEl.querySelector('p'), hudEl.querySelector('[data-testid=slime-ink]')!.parentElement].map(box),
      ink: box(hudEl.querySelector('[data-testid=slime-ink]')),
      sound: box(hudEl.querySelector('button')),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  const { board: b, tabs, hud: h } = m
  expect(b.width, '판이 판 위 크롬 없이 커진다(진단 12-17 1366: 307px)').toBeGreaterThanOrEqual(400)
  expect(b.bottom).toBeLessThanOrEqual(768)
  // 판과 겹침 0: 탭 칸은 판 왼쪽, HUD 칸은 판 오른쪽, 둘 다 화면 안
  expect(tabs.right).toBeLessThanOrEqual(b.left)
  expect(tabs.left).toBeGreaterThanOrEqual(0)
  expect(h.left).toBeGreaterThanOrEqual(b.right)
  expect(h.right).toBeLessThanOrEqual(1024)
  // 판 옆에 나란히: 두 칸의 윗변이 판 윗변 높이에 있다(판 위에 따로 줄을 쓰지 않는다)
  for (const r of [tabs, h]) {
    expect(r.top).toBeGreaterThanOrEqual(b.top - 1)
    expect(r.top).toBeLessThan(b.top + 40)
  }
  // 모드 탭은 세로로 쌓이고(Daily 위, Practice 아래), 단계 마디도 세로로 이어진다
  expect(m.tabButtons).toHaveLength(2)
  expect(m.tabButtons[1].top).toBeGreaterThanOrEqual(m.tabButtons[0].bottom)
  expect(Math.abs(m.tabButtons[1].left - m.tabButtons[0].left)).toBeLessThanOrEqual(0.5)
  expect(m.dots).toHaveLength(6)
  for (let i = 1; i < m.dots.length; i++) expect(m.dots[i].top, `마디 ${i + 1}`).toBeGreaterThanOrEqual(m.dots[i - 1].bottom)
  // HUD 칸 안 단계 막대·시도 수·잉크 자리는 세로로 겹침 0, 잉크 %와 소리 버튼은 가로로 겹침 0, 모두 칸 밖으로 나가지 않는다
  for (let i = 1; i < m.parts.length; i++) expect(m.parts[i].top, `HUD 칸 ${i}`).toBeGreaterThanOrEqual(m.parts[i - 1].bottom)
  expect(m.sound.left).toBeGreaterThanOrEqual(m.ink.right)
  for (const r of [...m.parts, m.ink, m.sound]) {
    expect(r.left).toBeGreaterThanOrEqual(h.left - 0.5)
    expect(r.right).toBeLessThanOrEqual(h.right + 0.5)
  }
  expect(m.overflow, '가로 스크롤').toBe(0)
})
