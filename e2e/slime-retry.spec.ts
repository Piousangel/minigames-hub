import { expect, test, type Page } from '@playwright/test'

/**
 * #318 실패 뒤 다시 그리기 + 결과 공개 시점(1단계 First Light, 말랑이 (70,100), 꽃 (320,484), 보드 390×560).
 * - 실패 결과가 떠 있을 때 판을 다시 그으면 같은 제스처로 새 선이 그려진다(예전: 입력 무시).
 * - 첫 실패 직후 스크롤 없이 Redraw가 화면 안, 시도 수·단계 점·잉크가 고정 헤더에 가려지지 않는다.
 * - 놓은 직후 0.3초: 저장값은 이미 시도 1개, 화면 점수·단계 점은 이전 값. 착지 뒤 새 값.
 * - 놓자마자 새로고침해도 시도가 1 줄어 있다(저장은 놓는 순간 — 공짜 재시도 방지).
 */
const VPS = [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]
const FAIL = { from: { x: 200, y: 150 }, to: { x: 360, y: 200 } } // 말랑이 낙하선(x 70) 밖 — 그대로 떨어진다
const WIN = { from: { x: 75, y: 155 }, to: { x: 290, y: 454 } } // #317 턱으로 착지하는 직선

async function open(page: Page, vp: { width: number; height: number }) {
  await page.route('**/api/**', (r) => r.abort()) // 점수 제출·집계는 보내지 않는다
  await page.setViewportSize(vp)
  await page.goto('/slime-slide')
  await expect(page.getByTestId('slime-canvas')).toBeVisible()
  await page.waitForTimeout(1200) // 타이틀 카드·첫 진입 맞춤 스크롤
}

async function drag(page: Page, seg: typeof FAIL, release = true) {
  const box = (await page.getByTestId('slime-canvas').boundingBox())!
  const at = (x: number, y: number) => [box.x + (x * box.width) / 390, box.y + (y * box.height) / 560] as const
  await page.mouse.move(...at(seg.from.x, seg.from.y))
  await page.mouse.down()
  for (let i = 1; i <= 24; i++) await page.mouse.move(...at(seg.from.x + ((seg.to.x - seg.from.x) * i) / 24, seg.from.y + ((seg.to.y - seg.from.y) * i) / 24))
  if (release) await page.mouse.up()
}

const savedTries = (page: Page) =>
  page.evaluate(() => {
    const d = new Date()
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const v = JSON.parse(localStorage.getItem(`slime:daily2:${iso}`) ?? 'null')
    return v ? (v[0] as unknown[]).length : 0
  })

async function headerBottom(page: Page) {
  return (await page.locator('header').first().boundingBox())!.y + (await page.locator('header').first().boundingBox())!.height
}

for (const vp of VPS) {
  test(`Slime Slide: 실패 뒤 판을 다시 그으면 바로 새 선 + Redraw·HUD가 첫 화면 안 ${vp.width}×${vp.height}`, async ({ page }) => {
    await open(page, vp)
    const hb = await headerBottom(page)
    const hud = [page.getByText(/^\d (try|tries) left$/), page.getByRole('list', { name: "Today's stages" }), page.getByText(/^Ink \d+%/)]
    for (const el of hud) expect((await el.boundingBox())!.y, 'HUD가 고정 헤더 아래').toBeGreaterThanOrEqual(hb - 1)

    await drag(page, FAIL)
    await expect(page.getByText(/^Missed the line\. Mallang drops straight down/)).toBeVisible({ timeout: 8000 }) // 실패 이유 한 줄(#380)
    await expect(page.getByText('2 tries left')).toBeVisible()
    // 첫 실패 직후, 스크롤 없이: Redraw가 화면 안(헤더 아래 ~ 뷰포트 바닥), HUD는 여전히 헤더 아래
    const redraw = (await page.getByRole('button', { name: 'Redraw' }).boundingBox())!
    expect(redraw.y, 'Redraw 위').toBeGreaterThanOrEqual(hb - 1)
    expect(redraw.y + redraw.height, 'Redraw 아래').toBeLessThanOrEqual(vp.height)
    expect(Math.min(redraw.width, redraw.height)).toBeGreaterThanOrEqual(44)
    for (const el of hud) expect((await el.boundingBox())!.y, '실패 뒤 HUD가 고정 헤더 아래').toBeGreaterThanOrEqual(hb - 1)

    // 같은 제스처로 새 선: 누른 채 그리는 동안 잉크가 새 선 길이로 바뀌고, 놓으면 두 번째 시도로 착지
    const ink = page.getByText(/^Ink \d+%/)
    const inkAfterFail = (await ink.textContent())!.match(/Ink \d+%/)![0] // 실패한 선의 잉크
    await drag(page, WIN, false)
    await expect(ink).not.toContainText(inkAfterFail) // 예전: 입력 무시, 잉크 그대로
    await page.mouse.up()
    await expect(page.getByText(/^Landed! /)).toBeVisible({ timeout: 8000 })
    expect(await savedTries(page)).toBe(2)
  })

  test(`Slime Slide: 결과는 착지 뒤에 공개, 저장은 놓는 순간 ${vp.width}×${vp.height}`, async ({ page }) => {
    await open(page, vp)
    await expect(page.getByText('0/6 stages · 0 pts')).toBeVisible()
    await drag(page, WIN)
    await page.waitForTimeout(300)
    expect(await savedTries(page), '저장은 놓는 순간').toBe(1)
    await expect(page.getByText('0/6 stages · 0 pts'), '착지 전 점수는 이전 값').toBeVisible()
    await expect(page.getByLabel(/^Stage 1, /)).toHaveAttribute('aria-label', /: open$/)
    await expect(page.getByText('3 tries left')).toBeVisible()
    await expect(page.getByText(/^Landed! /)).toBeVisible({ timeout: 8000 })
    await expect(page.getByText(/^1\/6 stages · \d+ pts$/)).toBeVisible()
    await expect(page.getByLabel(/^Stage 1, /)).toHaveAttribute('aria-label', /: cleared$/)
  })

  test(`Slime Slide: 놓자마자 새로고침해도 시도 1 차감 ${vp.width}×${vp.height}`, async ({ page }) => {
    await open(page, vp)
    await expect(page.getByText('3 tries left')).toBeVisible()
    await drag(page, FAIL)
    await page.reload() // 재생(낙하) 중 탭 닫기
    await expect(page.getByText('2 tries left')).toBeVisible()
  })
}
