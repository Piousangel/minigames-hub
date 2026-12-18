import { expect, test, type Page } from '@playwright/test'
import { ARENA_H, ARENA_W, DIRS, FP, SPAWN_X, SPAWN_Y, dirFromVector } from '../src/lib/games/recoil/engine'

// 카드 796 2차(실제 빌드): Recoil 판 = 종이 정원 판(크림 카드 + 낮 하늘 상자), 판 요소 대비 ≥3:1, 390 판 안 13px 미만 글자 0,
// 1366 첫 화면에 판이 다 들어옴, 쏘면 꽃가루·몸 스쿼시, 화면 크기가 달라도 같은 상대 위치면 같은 조준, 판 안 광고 0 · 페이지 오류 0.

/** 페이지 안에서 판 요소 색과 하늘(위·아래 끝) 대비를 잰다 */
async function boardContrast(page: Page) {
  return page.evaluate(() => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    const rgb = (css: string): [number, number, number] => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2]]
    }
    const lum = (c: [number, number, number]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const ratio = (a: string, b: string) => {
      const x = lum(rgb(a))
      const y = lum(rgb(b))
      return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100
    }
    const board = document.querySelector('[data-testid=recoil-board]')!
    const sky = [...board.querySelectorAll('#rc-sky stop')].map((s) => getComputedStyle(s).stopColor)
    const cs = (sel: string, prop: 'fill' | 'stroke') => getComputedStyle(board.querySelector(sel)!)[prop]
    const parts = {
      wallFill: cs('[data-testid=recoil-wall]', 'fill'),
      wallEdge: cs('[data-testid=recoil-wall]', 'stroke'),
      starEdge: cs('[data-testid=recoil-star] path:nth-of-type(2)', 'stroke'),
      jellyEdge: cs('[data-testid=recoil-jelly] circle', 'stroke'),
      preview: cs('[data-testid=recoil-preview]', 'stroke'),
    }
    const out: Record<string, number> = {}
    for (const [k, c] of Object.entries(parts)) out[k] = Math.min(...sky.map((s) => ratio(c, s)))
    return { sky, out }
  })
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`recoil ${vp.width}×${vp.height}: 종이 판·판 요소 대비 ≥3:1·첫 화면·쏘기 연출·판 안 광고 0 (카드 796 2차)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/recoil')
    const board = page.getByTestId('recoil-board')
    await expect(board).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')

    const c = await boardContrast(page)
    expect(c.sky).toHaveLength(2)
    for (const [k, v] of Object.entries(c.out)) expect(v, k).toBeGreaterThanOrEqual(3)

    // 판 안 글자는 13px 이상(탄창 줄·이름표·떠오르는 글)
    const small = await board.evaluate((b) =>
      [...b.querySelectorAll('*')]
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 1)
        .map((e) => parseFloat(getComputedStyle(e).fontSize))
        .filter((px) => px < 13),
    )
    expect(small).toEqual([])

    // 첫 화면에 판(탄창 줄 + 하늘 상자)이 다 들어온다
    const box = (await board.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height)

    // 쏘면 분사구 꽃가루와 몸 스쿼시
    await board.focus()
    await page.keyboard.press('Space')
    await expect(board.locator('[data-fx="puff"]')).toHaveCount(1)
    await expect(page.getByTestId('recoil-jelly')).toHaveAttribute('data-pulse', 'fire')
    await expect(page.getByTestId('ammo')).toContainText('11')

    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('recoil 조준: 390·1366·확대 화면에서 배 기준 같은 상대 위치를 가리키면 같은 방향 (카드 796 2차)', async ({ browser }) => {
  const seen: number[] = []
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
    { width: 1366, height: 768, zoom: 1.5 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.zoom ?? 1 })
    const page = await ctx.newPage()
    await page.goto('/recoil')
    const svg = page.getByTestId('recoil-board').locator('svg')
    await expect(svg).toBeVisible()
    const r = (await svg.boundingBox())!
    // 배(스폰) 오른쪽 아래로 (70, 40) 판 단위 — 마우스 올림으로 조준(누르지 않음 = 쏘지 않음)
    await page.mouse.move(r.x + ((SPAWN_X + 70) / ARENA_W) * r.width, r.y + ((SPAWN_Y + 40) / ARENA_H) * r.height)
    await expect(page.getByTestId('recoil-ship')).not.toHaveAttribute('data-aim', '0')
    seen.push(Number(await page.getByTestId('recoil-ship').getAttribute('data-aim')))
    await ctx.close()
  }
  const want = dirFromVector(70 * FP, 40 * FP)!
  expect(DIRS[want]).toBeTruthy()
  expect(seen).toEqual([want, want, want])
})

test('recoil 움직임 줄이기: 쏴도 꽃가루·스쿼시 없음, 엔진 결과는 같다 (카드 796 2차)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto('/recoil')
  const board = page.getByTestId('recoil-board')
  await expect(board).toBeVisible()
  await board.focus()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('ammo')).toContainText('11')
  await expect(board.locator('[data-fx]')).toHaveCount(0)
  await expect(page.getByTestId('recoil-jelly')).not.toHaveAttribute('data-pulse', /.+/)
  await ctx.close()
})
