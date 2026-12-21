import { test, expect, type Page } from '@playwright/test'

// 카드 778 2048·2048 Animals 1차: 판이 막히면 판 위 장면(흐린 판·가장 큰 타일·'No moves left')을 먼저 보이고 결과 창은 그 뒤 —
// 마지막 수 뒤 결과 창까지 ≥ 900ms(전 130ms, 움직임 줄이기 ≤ 300ms + 여유), 결과 전후 판 크기·위치 불변(전 390에서 358→413),
// 판 안 광고 0, 페이지 오류 0. 같은 시드(Math.random 고정)로 끝까지 둔다(smoke 2048 테스트와 같은 시드·같은 키 순서).
const seed = () => {
  let a = 309
  Math.random = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  // 판이 막힌 때(data-stuck)와 결과 창이 뜬 때, 그 순간의 판 크기를 적는다
  const marks: Record<string, unknown> = {}
  ;(window as unknown as { __marks: typeof marks }).__marks = marks
  const rect = () => {
    const r = document.querySelector('[data-testid=board]')!.getBoundingClientRect()
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]
  }
  new MutationObserver(() => {
    if (!('stuck' in marks) && document.querySelector('[data-stuck]')) {
      marks.stuck = performance.now()
      marks.stuckRect = rect()
      marks.noMoves = !!document.querySelector('[data-testid=no-moves]')
      marks.ring = !!document.querySelector('[data-testid=board] [data-top] [data-testid=top-tile-ring]')
      marks.resultAtStuck = !!document.querySelector('[data-testid=game-over]')
    }
    if (!('result' in marks) && document.querySelector('[data-testid=game-over]')) {
      marks.result = performance.now()
      marks.resultRect = rect()
    }
  }).observe(document, { subtree: true, childList: true, attributes: true })
}
const KEYS = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']
async function playUntilStuck(page: Page) {
  for (let i = 0; i < 2000; i++) {
    await page.keyboard.press(KEYS[(i * 7 + (i >> 2)) % 4])
    if (i % 10 === 9 && (await page.locator('[data-stuck]').count())) return
  }
}
type Marks = { stuck: number; result: number; stuckRect: number[]; resultRect: number[]; noMoves: boolean; ring: boolean; resultAtStuck: boolean }

for (const slug of ['2048', '2048-animals']) {
  for (const vp of [
    { width: 390, height: 844, mobile: true },
    { width: 1366, height: 768, mobile: false },
    { width: 1440, height: 900, mobile: false },
  ]) {
    test(`${slug} ${vp.width}: 막힌 판 장면 ≥ 900ms 뒤 결과 창, 결과 전후 판 크기·위치 그대로, 판 안 광고 0 (카드 778)`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.addInitScript(seed)
      await page.goto(`/${slug}`)
      const board = page.getByTestId('board')
      await expect(board.getByTestId('tile').first()).toBeVisible()
      // 판 등장 애니메이션(크기·위치가 움직임)이 끝난 뒤의 자리를 기준으로 잡는다
      await page.waitForFunction(() => {
        for (let el = document.querySelector('[data-testid=board]'); el; el = el.parentElement) {
          if (el.getAnimations().some((a) => a.playState === 'running')) return false
        }
        return true
      })
      const before = (await board.boundingBox())!
      await playUntilStuck(page)
      await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 5000 })
      const m = (await page.evaluate(() => (window as unknown as { __marks: unknown }).__marks)) as Marks
      // 막힌 순간: 결과 창은 아직 없고 판 위 이름표·가장 큰 타일 테두리가 있다
      expect(m).toMatchObject({ noMoves: true, ring: true, resultAtStuck: false })
      expect(m.result - m.stuck).toBeGreaterThanOrEqual(900)
      expect(m.resultRect).toEqual(m.stuckRect)
      const after = (await board.boundingBox())!
      expect([after.x, after.y, after.width, after.height]).toEqual([before.x, before.y, before.width, before.height])
      expect(after.height).toBeCloseTo(after.width, 0) // 정사각 그대로(전 390: 358×413)
      await expect(page.getByTestId('no-moves')).toHaveCount(0)
      await expect(board.locator('ins.adsbygoogle, [data-ad-slot]')).toHaveCount(0)
      expect(errors).toEqual([])
      await ctx.close()
    })
  }
}

test('2048 390 움직임 줄이기: 흔들림 없이 막힌 판 정보는 그대로, 결과 창은 짧게(≤ 300ms + 여유)', async ({ browser }) => {
  test.setTimeout(120_000)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.addInitScript(seed)
  await page.goto('/2048')
  await expect(page.getByTestId('board').getByTestId('tile').first()).toBeVisible()
  await playUntilStuck(page)
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 5000 })
  const m = (await page.evaluate(() => (window as unknown as { __marks: unknown }).__marks)) as Marks
  expect(m).toMatchObject({ noMoves: true, ring: true, resultAtStuck: false })
  expect(m.result - m.stuck).toBeLessThanOrEqual(450)
  expect(m.resultRect).toEqual(m.stuckRect)
  await expect(page.locator('[data-testid=board] .g2048-shake')).toHaveCount(0)
  await ctx.close()
})
