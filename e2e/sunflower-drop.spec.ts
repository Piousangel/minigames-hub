import { expect, test, type Page } from '@playwright/test'
import { gameMeta } from '../src/lib/games/gameMeta'

// Sunflower Drop 공개 경로(/sunflower-drop, #655 — #421 시제품의 공개판, 공개는 오너 승인 뒤). '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 게시 링크 첫 화면이 바로 판이 아님(판·당김 띠가 첫 화면 밖) ② 끈 입력이 엔진 점프로 안 바뀜(80°·12 → 1번에 핌)
// ③ 공개 화면에 /tools 디버그 문구·한국어가 남음 ④ 게임판 안 광고 ⑤ 390·1366 가로 넘침 ⑥ 홈 New 칸이 오늘 카드와 같은 게임.
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/
const DEBUG = ['숫자로 쏘기', '기록 복사', '시험판', 'prototype', '(internal)']

async function pull(page: Page, a: number, p: number) {
  const svg = (await page.getByTestId('drop-board').boundingBox())!
  const pad = (await page.getByTestId('drop-pad').boundingBox())!
  const unit = (10 * (svg.width / 15)) / 26 // SunflowerDrop.tsx unit()과 같은 식
  const L = p * unit
  const rad = (a * Math.PI) / 180
  const x0 = pad.x + pad.width / 2
  const y0 = pad.y + 8
  await page.mouse.move(x0, y0)
  await page.mouse.down()
  await page.mouse.move(x0 - Math.cos(rad) * L, y0 + Math.sin(rad) * L, { steps: 4 })
  await expect(page.getByTestId('drop-status')).toHaveText(`Angle ${a}° · Power ${p}`)
  await page.mouse.up()
}

test.describe('sunflower-drop', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`sunflower-drop 공개 경로 ${vp.width}: 첫 화면에 판·당김 띠, 끌어서 80°·12 → 핌, 디버그·한국어 0, 광고 0, 가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.route('**/api/**', (r) => r.abort())
      await page.setViewportSize(vp)
      await page.goto('/sunflower-drop?ref=qa')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/sunflower-drop$/)
      await expect(page.getByTestId('drop-label')).toHaveText('Garden 1 of 5 · First Pot')
      for (const id of ['drop-board', 'drop-pad']) {
        const box = (await page.getByTestId(id).boundingBox())!
        expect(box.y + box.height, `${id} 첫 화면 안`).toBeLessThanOrEqual(vp.height)
      }
      await pull(page, 80, 12)
      await expect(page.getByTestId('drop-status')).toHaveText('Planted in 1 jump! The sunflower is blooming.')
      await expect(page.locator('[data-testid="drop-board"] [data-kind="sun"]')).toHaveAttribute('data-verdict', 'bloom')
      const next = (await page.getByRole('button', { name: 'Next garden' }).boundingBox())!
      expect(next.height).toBeGreaterThanOrEqual(44)
      const text = await page.locator('main').innerText()
      expect(HANGUL.test(text), '공개 화면 한국어 0').toBe(false)
      for (const d of DEBUG) expect(text).not.toContain(d)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      expect(errors).toEqual([])
    })
  }

  test('sunflower-drop 홈 New 칸: 공개일에 Sunflower Drop을 가리키고 오늘 카드와 같은 게임이 아니다(390)', async ({ page }) => {
    const added = gameMeta['sunflower-drop']!.addedDate!
    await page.clock.setFixedTime(new Date(`${added}T12:00:00Z`))
    await page.route('**/api/**', (r) => r.abort())
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/?ref=qa')
    const link = page.getByTestId('hero-new')
    await expect(link).toHaveAttribute('data-slug', 'sunflower-drop')
    await expect(link).toHaveAttribute('href', '/sunflower-drop?ref=hero-new')
    await expect(page.getByTestId('hero-new-label')).toHaveText('New')
    const box = (await link.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(844)
    expect(await page.getByTestId('today-play').getAttribute('href')).not.toContain('sunflower-drop')
  })
})
