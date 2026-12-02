import { expect, test } from '@playwright/test'

/**
 * #317 첫 선 착지 관용: 처음 온 사람이 말풍선대로 '말랑이 바로 아래에서 꽃 쪽으로' 직선을 실제 드래그로 그으면
 * 1단계(First Light)에서 말랑이가 선 윗끝에서 굴러떨어지지 않고 꽃에 도착한다. 저장된 선에는 말랑이 뒤쪽 턱이 붙어 있다(서버도 이 선을 받는다).
 * g-slide: 말랑이 (70,100), 꽃 (320,484). 시작점 = 말랑이 x +5px(턱이 없던 때는 'Fell off'로 끝나던 구간).
 */
for (const vp of [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`Slime Slide 1단계: 말랑이 바로 아래에서 그은 직선이 착지한다 ${vp.width}×${vp.height}`, async ({ page }) => {
    await page.route('**/api/**', (r) => r.abort()) // 점수 제출·집계는 보내지 않는다
    await page.setViewportSize(vp)
    await page.goto('/slime-slide')
    await expect(page.getByRole('status').filter({ hasText: 'Mallang drops straight down. Start just under or behind it' })).toBeVisible() // 판 아래 상태줄 = 고친 안내
    const canvas = page.getByTestId('slime-canvas')
    await expect(canvas).toBeVisible()
    await page.waitForTimeout(1200) // 타이틀 카드·첫 진입 맞춤 스크롤
    await canvas.scrollIntoViewIfNeeded()
    const box = (await canvas.boundingBox())!
    const at = (x: number, y: number) => [box.x + (x * box.width) / 390, box.y + (y * box.height) / 560] as const
    const from = { x: 75, y: 155 }
    const to = { x: 290, y: 454 }
    await page.mouse.move(...at(from.x, from.y))
    await page.mouse.down()
    for (let i = 1; i <= 30; i++) await page.mouse.move(...at(from.x + ((to.x - from.x) * i) / 30, from.y + ((to.y - from.y) * i) / 30))
    await page.mouse.up()
    await expect(page.getByText(/^Landed! /)).toBeVisible({ timeout: 8000 })
    await expect(page.getByText('Fell off')).toHaveCount(0)
    const saved = await page.evaluate(() => {
      const d = new Date()
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      return JSON.parse(localStorage.getItem(`slime:daily2:${iso}`) ?? 'null')
    })
    expect(saved[0][0]).toMatchObject({ outcome: 'nest' })
    const line: number[][] = saved[0][0].line // 보드 좌표 ×2
    expect(line[0][0] / 2).toBeLessThan(70 - 20) // 첫 점 = 말랑이 뒤쪽 턱
  })
}
