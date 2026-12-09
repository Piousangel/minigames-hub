import { expect, test } from '@playwright/test'

/**
 * #456 ①: /tools/slime-proto는 정적 내보내기라 HTML이 빌드한 날 구워진다. 방문일을 빌드일과 다른 날(교체 시작일 뒤)로 두고
 * 하이드레이션 경고·오류가 0이고 보드가 뜨는지 본다(판은 마운트 뒤에 고른다).
 */
const HYDRATION = /hydrat|did not match|Minified React error #(418|423|425)/i

for (const visit of ['2026-12-14T12:00:00', '2027-03-15T23:30:00']) {
  test(`Slime 시험판: 빌드일 ≠ 방문일(${visit.slice(0, 10)})에도 하이드레이션 경고 0`, async ({ page }) => {
    const bad: string[] = []
    page.on('console', (m) => {
      if ((m.type() === 'error' || m.type() === 'warning') && HYDRATION.test(m.text())) bad.push(m.text())
    })
    page.on('pageerror', (e) => {
      if (HYDRATION.test(e.message)) bad.push(e.message)
    })
    await page.clock.setFixedTime(new Date(visit))
    await page.goto('/tools/slime-proto')
    await expect(page.getByTestId('slime-canvas')).toBeVisible()
    await page.waitForTimeout(300)
    expect(bad).toEqual([])
  })
}
