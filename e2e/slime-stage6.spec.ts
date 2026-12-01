import { expect, test, type Page } from '@playwright/test'

/**
 * 말랑 미끄럼길 6단계(Jelly Hollow, 12-01, #290). 6단계 이전 번들이 남긴 5칸 저장값으로 들어와
 * ① 6단계가 열리고 ② 꽃(도착점)이 첫 화면 안이고 ③ 가로 넘침이 없고 ④ 젤리 받침 한 줄로 깨면 1~5단계 기록이 그대로 남는지 본다.
 */
const OLD_5_DONE = [
  [{ outcome: 'nest', stars: 3, score: 372, hint: false }],
  [{ outcome: 'spiked', stars: 1, score: 0, hint: false }, { outcome: 'nest', stars: 2, score: 255, hint: false }],
  [{ outcome: 'fell', stars: 0, score: 0, hint: false }, { outcome: 'stalled', stars: 1, score: 0, hint: false }, { outcome: 'fell', stars: 0, score: 0, hint: true }],
  [{ outcome: 'nest', stars: 3, score: 351, hint: false }],
  [{ outcome: 'nest', stars: 2, score: 233, hint: true }],
]
const NEST_BOTTOM = 289 + 22 // j-hollow 꽃 y + 꽃 반경(보드 좌표, 보드 높이 560)

async function seedOldSave(page: Page, value: unknown[] = OLD_5_DONE) {
  await page.addInitScript((old) => {
    if (sessionStorage.getItem('seeded')) return // 새로고침 때 다시 덮지 않는다
    const d = new Date()
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem(`slime:daily2:${iso}`, JSON.stringify(old))
    sessionStorage.setItem('seeded', '1')
  }, value)
}

for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 664 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`Slime Slide 6단계: 옛 5칸 저장으로 진입 ${vp.width}×${vp.height} — 열림·꽃 첫 화면 안·가로 넘침 0`, async ({ page }) => {
    await page.setViewportSize(vp)
    await seedOldSave(page)
    await page.goto('/slime-slide')
    await expect(page.getByLabel('Stage 6, Jelly Hollow: open')).toHaveAttribute('aria-current', 'step')
    await expect(page.getByLabel('Stage 1, First Light: cleared')).toBeVisible()
    await expect(page.getByText('4/6 stages · 1211 pts')).toBeVisible() // 옛 기록 합계 그대로, 분모만 6
    const canvas = page.getByTestId('slime-canvas')
    await expect(canvas).toBeVisible()
    await page.waitForTimeout(600) // 첫 진입 맞춤 스크롤(1회) 뒤
    const box = (await canvas.boundingBox())!
    expect(box.y + (box.height * NEST_BOTTOM) / 560).toBeLessThanOrEqual(vp.height)
    expect(box.y).toBeGreaterThanOrEqual(0) // 보드 윗부분(말랑이)도 잘리지 않는다
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
  })
}


// #298: 저장값이 이 번들의 풀(6)보다 길면(다음 단계가 생긴 더 새 탭이 쓴 값) 시도를 저장해도 뒤 칸이 남는다
const FUTURE_7TH = [{ outcome: 'nest', stars: 2, score: 250, hint: false }]

for (const seven of [false, true]) {
  test(`Slime Slide 6단계: 젤리 받침 한 줄로 도착하고 1~5단계 기록은 그대로${seven ? ' — 7칸 저장값의 뒤 칸 보존(#298)' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    await seedOldSave(page, seven ? [...OLD_5_DONE, [], FUTURE_7TH] : OLD_5_DONE)
    await page.goto('/slime-slide')
    await expect(page.getByLabel('Stage 6, Jelly Hollow: open')).toBeVisible()
    const canvas = page.getByTestId('slime-canvas')
    await page.waitForTimeout(1000) // 타이틀 카드
    const box = (await canvas.boundingBox())!
    const at = (x: number, y: number) => [box.x + (x * box.width) / 390, box.y + (y * box.height) / 560] as const
    // 추천 길과 같은 짧은 받침: (33,261) → (122,269)
    await page.mouse.move(...at(33, 261))
    await page.mouse.down()
    for (let i = 1; i <= 15; i++) await page.mouse.move(...at(33 + (89 * i) / 15, 261 + (8 * i) / 15))
    await page.mouse.up()
    await expect(page.getByText(/^Landed! /)).toBeVisible({ timeout: 8000 }) // 점수 줄(Landed! ⭐⭐⭐ …)
    const saved = await page.evaluate(() => {
      const d = new Date()
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      return JSON.parse(localStorage.getItem(`slime:daily2:${iso}`) ?? 'null')
    })
    expect(saved).toHaveLength(seven ? 7 : 6)
    expect(saved.slice(0, 5)).toEqual(OLD_5_DONE)
    expect(saved[5][0]).toMatchObject({ outcome: 'nest', stars: 3 })
    if (seven) expect(saved[6]).toEqual(FUTURE_7TH)
  })
}
