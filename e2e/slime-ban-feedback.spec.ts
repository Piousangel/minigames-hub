import { expect, test } from '@playwright/test'

/**
 * 카드 547(D-1209-04 · D-1210-04): 390×844에서 시작 금지 원(점선 원) 안 입력 거절이
 * 판 위(첫 화면 안, bottom ≤ 844)에 보이고, 가로 넘침 0, 분석 이벤트 sl_reject_ban이 전송된다.
 */
test('Slime Slide 390×844: 시작 금지 원 안·가로지르기 입력 거절이 판 위(bottom ≤ 844)에 보이고 가로 넘침 0', async ({ page }) => {
  const events: string[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/api/**', async (route) => {
    if (route.request().url().includes('/api/hit')) {
      try {
        const body = JSON.parse(route.request().postData() ?? '{}') as { event?: string }
        if (body.event) events.push(body.event)
      } catch {}
    }
    await route.abort()
  })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/slime-slide?ref=qa')
  const canvas = page.getByTestId('slime-canvas')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(1100)

  const cbox = (await canvas.boundingBox())!
  const at = (x: number, y: number) => [cbox.x + (x * cbox.width) / 390, cbox.y + (y * cbox.height) / 560] as const

  // 1) 시작 금지 원 중심(g-slide spawn 70,100) 안에서 누름 → 판 위 거절 표시 + bottom ≤ 844 + sl_reject_ban
  await page.mouse.move(...at(70, 100))
  await page.mouse.down()
  await page.mouse.up()

  const callout = page.getByTestId('slime-ban-callout')
  await expect(callout).toBeVisible()
  await expect(callout).toContainText('dotted circle')
  const box1 = (await callout.boundingBox())!
  expect(box1.y).toBeGreaterThanOrEqual(cbox.y)
  expect(box1.y + box1.height).toBeLessThanOrEqual(cbox.y + cbox.height)
  expect(box1.y + box1.height).toBeLessThanOrEqual(844)
  const fontPx = await callout.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(fontPx).toBeGreaterThanOrEqual(13)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect(events.filter((e) => e === 'sl_reject_ban').length).toBeGreaterThanOrEqual(1)

  // 2) 원 바깥(30,100)에서 시작해 원 안(110,100)을 가로지르는 드래그(segmentHitsSpawnBan) → 판 위 거절 표시 유지 + bottom ≤ 844
  const beforeHits = events.filter((e) => e === 'sl_reject_ban').length
  await page.mouse.move(...at(30, 100))
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(...at(30 + (80 * i) / 10, 100))
  await page.mouse.up()

  await expect(callout).toBeVisible()
  const box2 = (await callout.boundingBox())!
  expect(box2.y).toBeGreaterThanOrEqual(cbox.y)
  expect(box2.y + box2.height).toBeLessThanOrEqual(844)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect(events.filter((e) => e === 'sl_reject_ban').length).toBe(beforeHits + 1)
  expect(errors).toEqual([])
})
