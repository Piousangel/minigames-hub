import { expect, test, type Page } from '@playwright/test'
import { shownHintLine } from '../src/lib/games/slime/guide'
import { SLIME_STAGES } from '../src/lib/games/slime/stages'

/**
 * #380 오답 검사(D-1202-14): 2단계(c-meadow)에서 두 번 실패한 뒤 Redraw 버튼 없이 **판을 눌러** 다시 그리는 길.
 * 예전(#318×#319): 힌트는 빈 판에서만 그려서, 실패 화면을 누르면 reset 뒤 같은 손짓으로 선이 시작돼 전체 추천 길을 한 번도 못 본 채
 * 별 상한(2)만 받았다. 여기선 ① 두 번째 실패 화면 ② 판을 누른 채 긋는 중 — 두 상태 모두 캔버스 픽셀로 추천 길 점선이 보이는지 잰다.
 * ③ 힌트 길로 착지하면 판 아래 줄의 별 표기가 상한(2)과 같다('⭐⭐⭐ … capped at 2'처럼 서로 다르게 나오지 않는다).
 */
const VPS = [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]
const STAGE = SLIME_STAGES[1] // c-meadow
const HINT = shownHintLine(STAGE)!
const FAIL = [{ x: 200, y: 150 }, { x: 360, y: 200 }] // 말랑이 낙하선(x 70) 밖 — 그대로 떨어진다. 추천 길(x 28~277, y 261~533)과 멀다

async function seedStage1Cleared(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    const d = new Date()
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem(`slime:daily2:${iso}`, JSON.stringify([[{ outcome: 'nest', stars: 3, score: 300, hint: false }]]))
    sessionStorage.setItem('seeded', '1')
  })
}

async function drag(page: Page, pts: { x: number; y: number }[], release = true) {
  const box = (await page.getByTestId('slime-canvas').boundingBox())!
  const at = (x: number, y: number) => [box.x + (x * box.width) / 390, box.y + (y * box.height) / 560] as const
  await page.mouse.move(...at(pts[0].x, pts[0].y))
  await page.mouse.down()
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1]
    const b = pts[k]
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8))
    for (let i = 1; i <= n; i++) await page.mouse.move(...at(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n))
  }
  if (release) await page.mouse.up()
}

/** 추천 길 위 점들 중 반경 5(보드 좌표) 안에 크림색(#fff3dc 계열 점선) 픽셀이 있는 비율. */
const hintCoverage = (page: Page) =>
  page.getByTestId('slime-canvas').evaluate((c: HTMLCanvasElement, path) => {
    const g = c.getContext('2d')!
    const k = c.width / 390
    const img = g.getImageData(0, 0, c.width, c.height).data
    const cream = (x: number, y: number) => {
      const i = (Math.round(y) * c.width + Math.round(x)) * 4
      return img[i] >= 240 && img[i + 1] >= 228 && img[i + 2] >= 196 && img[i] - img[i + 2] <= 60
    }
    let hit = 0
    for (const p of path) {
      let found = false
      for (let dy = -5; dy <= 5 && !found; dy += 0.5) for (let dx = -5; dx <= 5 && !found; dx += 0.5) if (dx * dx + dy * dy <= 25 && cream((p.x + dx) * k, (p.y + dy) * k)) found = true
      if (found) hit++
    }
    return hit / path.length
  }, HINT)

for (const vp of VPS) {
  test(`Slime Slide #380: 두 번 실패 뒤 판을 눌러 다시 그릴 때도 추천 길이 보이고, 별 표기 = 상한 ${vp.width}×${vp.height}`, async ({ page }) => {
    await page.route('**/api/**', (r) => r.abort())
    await page.setViewportSize(vp)
    await seedStage1Cleared(page)
    await page.goto('/slime-slide')
    await expect(page.getByLabel(/^Stage 2, /)).toHaveAttribute('aria-current', 'step')
    await page.waitForTimeout(1200) // 타이틀 카드·첫 진입 맞춤 스크롤
    const base = await hintCoverage(page)
    expect(base, '기준: 실패 전 빈 판에는 추천 길이 없다(배경이 크림색으로 잘못 잡히지 않는지)').toBeLessThan(0.35)

    const redraw = page.getByTestId('slime-redraw')
    await drag(page, FAIL) // 시도 1
    await expect(redraw).toBeVisible({ timeout: 8000 })
    await drag(page, FAIL) // 시도 2: Redraw 없이 실패 화면을 눌러 그대로 긋는다(#318 경로)
    await expect(page.getByText('1 try left')).toBeVisible({ timeout: 8000 })
    await expect(redraw).toBeVisible({ timeout: 8000 })
    await page.waitForTimeout(2600) // 실패 말풍선(2.4초)이 사라진 뒤

    expect(await hintCoverage(page), '두 번째 실패 화면(try3 직전)에 전체 추천 길').toBeGreaterThan(0.75)

    // 판을 누른 채 짧게 긋는 중(손을 떼지 않음): 추천 길이 계속 보여야 따라 그릴 수 있다
    await drag(page, [{ x: 300, y: 110 }, { x: 325, y: 115 }], false)
    await page.waitForTimeout(150)
    expect(await hintCoverage(page), '판을 눌러 긋는 동안에도 전체 추천 길').toBeGreaterThan(0.75)
    await page.mouse.up() // 짧은 선(40px 미만)이라 시도로 세지 않는다
    await expect(page.getByText('1 try left')).toBeVisible()

    // 시도 3: 추천 길을 따라 그어 착지 → 판 아래 줄 별 표기가 상한과 같다
    await drag(page, HINT)
    const status = page.getByRole('status').filter({ hasText: /^Landed! / })
    await expect(status).toBeVisible({ timeout: 8000 })
    await expect(status).toContainText('⭐⭐☆')
    await expect(status).not.toContainText('⭐⭐⭐')
    await expect(status).toContainText('capped at 2')
  })
}
