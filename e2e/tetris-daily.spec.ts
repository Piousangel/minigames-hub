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

// #422 B1(D-1209-06 ②(b)(c)) — 공개일(12-17 UTC) 시계로 운영 빌드 공개 경로 /tetris?daily=1 한 판을 실제로 끝낸다.
// 덮개 관문: 360·390·1366에서 결과 덮개 아래 끝이 조작 버튼 줄 위, Play again·Share는 첫 화면 안, 가로 넘침 0.
// 결과 시트는 Falling Blocks 전용 문구(정원 3칸·'of 3 bloomed' 0), 공유 꼬리는 'Today's blocks · No. N'.
// Game Trio(공용 업적 — 옛 이름 Daily Three, 카드 821에서 머리 pill 'Today x/3'과 이름을 나눔): 오늘 처음 연 게임이 Falling Blocks면 덮개 넛지가 3 → 2.
const PUBLIC_NOW = process.env.E2E_TETRIS_NOW ?? '2026-12-17T03:00:00Z'
const GATE_VIEWPORTS = [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]

for (const vp of GATE_VIEWPORTS) {
  test.describe(`tetris-daily 공개일 결과 ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.mobile, isMobile: vp.mobile })

    test('tetris-daily: 판 끝 → 전용 결과 시트, 덮개가 조작 버튼을 가리지 않음, Game Trio 3 → 2', async ({ page, context }) => {
      test.setTimeout(90_000)
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.clock.setFixedTime(new Date(PUBLIC_NOW))
      await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' })) // 계측·리더보드 호출은 막는다
      // 가장 긴 덮개: Classic 최고점이 있는데 리더보드에 안 올린 사람(예전엔 제출 칸이 덮개에 붙었다)
      await page.addInitScript(() => localStorage.setItem('best:tetris', '5000'))
      await page.goto('/tetris?daily=1')
      await expect(page.getByTestId('daily-toggle')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('tetris-daily-line')).toContainText('Daily #1')

      // 하드 드롭만 반복해 판을 끝낸다(첫 키가 시작 게이트를 연다)
      await page.keyboard.press('ArrowDown')
      for (let i = 0; i < 80 && !(await page.getByTestId('game-over').isVisible()); i++) await page.keyboard.press('Space')
      await expect(page.getByTestId('game-over')).toBeVisible()

      // 결과 시트(800ms 뒤 자동으로 열림): 전용 문구, 정원 3칸·'of 3 bloomed' 없음, Share는 첫 화면 안
      const sheet = page.getByTestId('daily-result-sheet')
      await expect(sheet).toBeVisible()
      await expect(sheet.getByRole('heading', { level: 2 })).toContainText('Today’s blocks')
      await expect(sheet).not.toContainText(/of 3 bloomed|garden \d\/3|Today’s garden/)
      await expect(sheet.getByTestId('sheet-garden')).toHaveCount(0)
      await expect(sheet.getByTestId('sheet-blocks')).toContainText(/\d+ lines? cleared/)
      const share = sheet.getByTestId('sheet-share')
      await expect(share).toBeInViewport({ ratio: 1 })
      await page.waitForTimeout(400) // 시트 등장 애니메이션
      if (!vp.mobile) {
        await share.click()
        await expect(sheet).toContainText('Copied')
        const text = await page.evaluate(() => navigator.clipboard.readText())
        expect(text).toMatch(/^Falling Blocks Daily #1\n/)
        expect(text).toMatch(/\nToday's blocks · No\. \d+\n/)
        expect(text).not.toMatch(/garden|of 3/)
      }
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tetris-daily-sheet-${vp.width}.png` })
      await page.getByTestId('sheet-close').click()
      await expect(sheet).toHaveCount(0)

      // 덮개 관문: 덮개(자리 전체) 아래 끝 ≤ 조작 버튼 줄 위 끝
      const cover = await page.getByTestId('game-over').boundingBox()
      const pad = await page.getByRole('button', { name: 'Move left', exact: true }).boundingBox()
      expect(cover && pad).toBeTruthy()
      expect(cover!.y + cover!.height, `덮개 아래 끝(${Math.round(cover!.y + cover!.height)}) < 조작 줄 위(${Math.round(pad!.y)})`).toBeLessThanOrEqual(pad!.y)
      await expect(page.getByRole('button', { name: 'Play again' })).toBeInViewport({ ratio: 1 })
      await expect(page.getByTestId('open-result-sheet')).toBeInViewport({ ratio: 1 })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)

      // Game Trio(공용 업적, 옛 Daily Three): 오늘 처음 연 게임 = Falling Blocks → 넛지 3 → 2
      await expect(page.getByTestId('overlay-goal-hint')).toContainText('2 more games for Game Trio')
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tetris-daily-cover-${vp.width}.png` })
    })
  })
}
