import { expect, test, type Page } from '@playwright/test'

// 노을 새총 go/no-go 시제품(/tools/dusk-sling-proto, noindex, #421) — "그럴듯하지만 틀린 결과"를 떨어뜨리는 검사:
// 판은 그려지는데 끈 입력이 엔진 샷으로 안 바뀌거나, 같은 샷을 다시 쐈는데 결과가 달라지는 경우.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

async function manualShot(page: Page, a: number, p: number) {
  const box = page.locator('details', { hasText: '숫자로 쏘기' })
  if (!(await box.evaluate((d) => (d as HTMLDetailsElement).open))) await box.locator('summary').click()
  await page.getByLabel('각도').fill(String(a))
  await page.getByLabel('세기').fill(String(p))
  await page.getByRole('button', { name: '쏘기', exact: true }).click()
}

test.describe('dusk-sling-proto', () => {
  test('noindex · 판 1을 끈 당기기로 80°·세기 12 → 1발로 심음, 390 가로 넘침 없음', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/tools/dusk-sling-proto/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    const svg = (await page.getByRole('img', { name: '첫 화분 판' }).boundingBox())!
    const band = (await page.getByRole('application', { name: '당기는 띠' }).boundingBox())!
    const unit = (10 * (svg.width / 15)) / 26
    const L = 12 * unit
    const rad = (80 * Math.PI) / 180
    const x0 = band.x + band.width / 2
    const y0 = band.y + 8
    await page.mouse.move(x0, y0)
    await page.mouse.down()
    await page.mouse.move(x0 - Math.cos(rad) * L, y0 + Math.sin(rad) * L, { steps: 4 })
    await expect(page.getByText('각도 80° · 세기 12')).toBeVisible()
    await page.mouse.up()
    await expect(page.getByText('1발로 심었어요! 해바라기가 피었어요.')).toBeVisible()
    await expect(page.getByRole('button', { name: '기록 복사 (1)' })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
  })

  test('심을 자리: 판 2에 같은 샷(78°·13)은 한 칸만 밀려 시듦, 다시 쏴도 같은 결과', async ({ page }) => {
    await page.goto('/tools/dusk-sling-proto/')
    await page.getByRole('button', { name: '2', exact: true }).click()
    for (let k = 0; k < 2; k++) {
      await manualShot(page, 78, 13)
      await expect(page.getByText('화분 옆에 떨어져 시들었어요. 같은 탑을 다시 해 보세요.')).toBeVisible()
      await page.getByRole('button', { name: '같은 탑 다시' }).click()
    }
    const rows = page.locator('tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('78°·13')
    await expect(rows.nth(1)).toContainText('78°·13')
    // 세게(76°·14, 측정 P* 조준점)면 두 칸 → 핌
    await manualShot(page, 76, 14)
    await expect(page.getByText('1발로 심었어요! 해바라기가 피었어요.')).toBeVisible()
  })
})
