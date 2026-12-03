import { expect, test } from '@playwright/test'

// #422 Falling Blocks Daily 내부 미리보기(/tools/tetris-daily — 출시일 전에도 Daily 체험 판, 기록 0. 운영 빌드 공개 /tetris?daily=preview는 Classic): Daily 라벨이 보이고,
// 390 폰·1366 데스크톱에서 보드·조작 버튼이 그대로 보인다(#259 배치 유지).
const LABELS = ['Move left', 'Rotate', 'Move right', 'Soft drop', 'Hard drop']
const VIEWPORTS = [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]

for (const vp of VIEWPORTS) {
  test.describe(`tetris daily ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.mobile, isMobile: vp.mobile })

    test('/tools/tetris-daily: Daily 라벨·보드·조작 버튼 5개가 보인다', async ({ page }) => {
      await page.goto('/tools/tetris-daily')
      await expect(page.getByTestId('tetris-board')).toBeVisible()
      await expect(page.getByTestId('tetris-daily-line')).toContainText('Today’s blocks')
      await expect(page.getByTestId('daily-toggle')).toHaveAttribute('aria-pressed', 'true')
      for (const label of LABELS) {
        const box = await page.getByRole('button', { name: label, exact: true }).boundingBox()
        expect(box, label).not.toBeNull()
        if (vp.mobile) expect(box!.y + box!.height, `${label} 하단이 뷰포트 안`).toBeLessThanOrEqual(vp.height)
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)
    })
  })
}
