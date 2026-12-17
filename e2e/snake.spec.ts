import { expect, test, type Page } from '@playwright/test'

// 카드 780 Snake 1차(실제 빌드): 엔진은 130ms마다 한 칸(칸 표지 data-testid=snake-head 그대로), 화면 뱀은 그 사이를 이어 그린다.
// 부딪히면 결과 창 전에 부딪힌 자리 별이 먼저. 움직임 줄이기면 칸 단위 그대로. 판 안 광고 0 · 페이지 오류 0.

/** 진짜 rAF마다 [머리 칸 번호, 머리 그림 x, y]를 ms 동안 모은다. */
async function sampleHead(page: Page, ms: number) {
  return page.evaluate(
    (ms) =>
      new Promise<[number, number, number][]>((resolve) => {
        const out: [number, number, number][] = []
        const board = document.querySelector('[data-testid=snake-board]')!
        const cells = () => [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone')).slice(0, 400)
        const t0 = performance.now()
        const f = () => {
          const i = cells().findIndex((e) => (e as HTMLElement).dataset.testid === 'snake-head')
          const m = (document.querySelector('[data-testid=snake-head-art]')?.getAttribute('transform') ?? '').match(/translate\(([-\d.]+) ([-\d.]+)\)/)
          if (m) out.push([i, Number(m[1]), Number(m[2])])
          if (performance.now() - t0 < ms) requestAnimationFrame(f)
          else resolve(out)
        }
        requestAnimationFrame(f)
      }),
    ms,
  )
}

async function start(page: Page, mobile: boolean) {
  if (mobile) await page.getByRole('button', { name: 'Steer up' }).tap()
  else await page.keyboard.press('ArrowUp')
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`snake ${vp.width}×${vp.height}: 틱 사이 머리가 미끄러지고 칸 표지는 틱마다 한 칸, 부딪힌 자리 → 결과 창, 판 안 광고 0 (카드 780)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.addInitScript(() => localStorage.setItem('best:snake', '999'))
    await page.goto('/snake')
    const board = page.getByTestId('snake-board')
    await expect(board).toBeVisible()
    await expect(page.getByTestId('snake-head-art')).toHaveAttribute('transform', /translate\(10\.500 10\.500\)/)
    await start(page, vp.mobile)
    const s = await sampleHead(page, 700)
    // 한 칸(같은 머리 칸 번호) 동안 그림 자리가 여러 번 바뀐다 = 순간이동이 아니라 미끄러짐
    const perCell = new Map<number, Set<string>>()
    for (const [i, x, y] of s) perCell.set(i, (perCell.get(i) ?? new Set()).add(`${x},${y}`))
    expect(Math.max(...[...perCell.values()].map((v) => v.size))).toBeGreaterThanOrEqual(3)
    // 위로 가는 동안 x는 그대로, y는 줄기만(뒤로 튀지 않음)
    for (let k = 1; k < s.length; k++) {
      expect(s[k][1]).toBeCloseTo(10.5, 3)
      expect(s[k][2]).toBeLessThanOrEqual(s[k - 1][2] + 1e-6)
    }
    // 칸 표지는 틱마다 정확히 한 칸 위(20칸 = 한 줄)
    const idx = [...new Set(s.map(([i]) => i))]
    for (let k = 1; k < idx.length; k++) expect(idx[k - 1] - idx[k]).toBe(20)
    // 위 벽에 부딪힘: 별이 먼저, 결과 창은 그 뒤
    await expect(page.getByTestId('snake-crash-mark')).toBeVisible({ timeout: 5000 })
    await expect(page.getByTestId('game-over')).toHaveCount(0)
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 3000 })
    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('snake 움직임 줄이기: 머리 그림이 칸 중심에만 선다(보간 없음) (카드 780)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  await page.keyboard.press('ArrowUp')
  const s = await sampleHead(page, 500)
  expect(s.length).toBeGreaterThan(5)
  for (const [, x, y] of s) {
    expect(Math.abs(x - Math.floor(x) - 0.5)).toBeLessThan(1e-6)
    expect(Math.abs(y - Math.floor(y) - 0.5)).toBeLessThan(1e-6)
  }
  await expect(page.getByTestId('snake-body')).toHaveAttribute('data-progress', '0.00')
  await ctx.close()
})
