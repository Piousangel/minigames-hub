import { expect, test, type Page } from '@playwright/test'

// 카드 797 2차(실제 빌드): Lagline 판 = 종이 정원 판(크림 씨앗 칸 + 흙밭 다섯 고랑), 판 요소 대비 ≥3:1, 판 안 13px 미만 글자 0,
// 첫 화면에 판이 다 들어옴, 점프 앞 웅크림 → 점프(날개 펼침)·착지 흙먼지, 떨어질 줄(해바라기 띠), 판 안 광고 0 · 페이지 오류 0,
// 움직임 줄이기면 알갱이·자세 애니메이션 없이 같은 박에 같은 자세 이름.

/** 페이지 안에서 판 요소 색과 흙(보이는 줄 바탕 색 전부) 대비를 잰다 */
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
    const board = document.querySelector('[data-testid=lagline-board]')!
    const grounds = [...new Set([...board.querySelectorAll<HTMLElement>('[data-lagline-row]')].map((r) => getComputedStyle(r).backgroundColor))]
    const cs = (sel: string, prop: 'fill' | 'stroke' | 'borderTopColor') => getComputedStyle(board.querySelector(sel)!)[prop]
    const parts = {
      stoneFill: cs('[data-testid=lagline-wall] [data-part=stone]', 'fill'),
      stoneEdge: cs('[data-testid=lagline-wall] [data-part=stone]', 'stroke'),
      hopperBody: cs('[data-testid=lagline-hopper] [data-part=body]', 'fill'),
      hopperEdge: cs('[data-testid=lagline-hopper] [data-part=body]', 'stroke'),
      landingEdge: cs('[data-testid=lagline-landing]', 'borderTopColor'),
    }
    const out: Record<string, number> = {}
    for (const [k, c] of Object.entries(parts)) out[k] = Math.min(...grounds.map((g) => ratio(c, g)))
    return { grounds, out }
  })
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 360, height: 740, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`lagline ${vp.width}×${vp.height}: 종이 판·흙밭 대비 ≥3:1·13px·첫 화면·웅크림 → 점프·흙먼지·3박 충돌 경로·결과 판 높이 고정·광고 0 (카드 797)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/lagline')
    const board = page.getByTestId('lagline-board')
    await expect(board).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')

    const c = await boardContrast(page)
    expect(c.grounds.length).toBeGreaterThanOrEqual(2) // 박마다 번갈이
    for (const [k, v] of Object.entries(c.out)) expect(v, k).toBeGreaterThanOrEqual(3)

    // 판 안 글자는 13px 이상(씨앗 칸 +1·now, 준비 카드, 이름표)
    const small = await board.evaluate((b) =>
      [...b.querySelectorAll('*')]
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 1)
        .map((e) => `${parseFloat(getComputedStyle(e).fontSize)}:${e.textContent!.trim().slice(0, 12)}`)
        .filter((t) => parseFloat(t) < 13),
    )
    expect(small).toEqual([])

    // 첫 화면에 판(씨앗 칸 + 흙밭)이 다 들어온다
    const box = (await board.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)

    // 첫 입력 = 점프 → 3박 뒤(박 4) 실행: 박 3 끝 무렵 웅크림 → 점프(날개) → 착지 흙먼지
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    await page.keyboard.press('ArrowUp')
    const player = page.getByTestId('lagline-player')
    await expect(page.getByTestId('lagline-landing')).toHaveCount(1)
    await expect(player).toHaveAttribute('data-pose', 'crouch', { timeout: 6000 })
    await expect(player).toHaveAttribute('data-pose', 'jump', { timeout: 3000 })
    await expect(page.locator('[data-testid=lagline-hopper] [data-wings]')).toHaveAttribute('data-wings', 'open')
    await expect(board.locator('[data-fx="dust"]')).toHaveCount(1)
    await expect(page.getByTestId('score')).toContainText('4')

    // 손을 떼면 곧 부딪힘 → 충돌 칸 + 3박 큐 고리 경로가 먼저 보이고, ~700ms 뒤 결과 상자가 판 높이 변화 없이 뜬다
    await page.evaluate(() => {
      const w = { tMark: -1, tOverlay: -1, rings: 0 }
      ;(window as unknown as { __l797: typeof w }).__l797 = w
      const step = (t: number) => {
        if (w.tMark < 0 && document.querySelector('[data-testid=lagline-death-mark]')) {
          w.tMark = t
          w.rings = document.querySelectorAll('[data-testid=lagline-crash-ring]').length
        }
        if (w.tOverlay < 0 && document.querySelector('[data-testid=game-over] [data-overlay-panel]')) {
          w.tOverlay = t
        }
        if (w.tOverlay < 0) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    const panel = page.getByTestId('game-over').locator('[data-overlay-panel]')
    await expect(panel).toBeVisible({ timeout: 30_000 })
    const timing = await page.evaluate(() => (window as unknown as { __l797: { tMark: number; tOverlay: number; rings: number } }).__l797)
    expect(timing.rings).toBe(3)
    expect(timing.tOverlay - timing.tMark).toBeGreaterThanOrEqual(550)

    const afterBoard = (await board.boundingBox())!
    expect(Math.abs(afterBoard.height - box.height)).toBeLessThanOrEqual(1)
    const panelBox = (await panel.boundingBox())!
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)

    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('lagline 움직임 줄이기: 점프·충돌 애니메이션 0, 결과 창 지연 0ms, 3박 고리 경로 정적 표시 (카드 797)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/lagline')
  const board = page.getByTestId('lagline-board')
  await expect(board).toBeVisible()
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('ArrowUp')
  const player = page.getByTestId('lagline-player')
  await expect(player).toHaveAttribute('data-pose', 'jump', { timeout: 6000 })
  await expect(page.getByTestId('score')).toContainText('4')
  await expect(page.locator('[data-testid=lagline-hopper] [data-wings]')).toHaveAttribute('data-wings', 'open')
  const anim = await player.evaluate((p) => [...p.querySelectorAll<HTMLElement>('*')].map((e) => getComputedStyle(e).animationName).filter((n) => n !== 'none'))
  expect(anim).toEqual([])
  await expect(board.locator('[data-fx]')).toHaveCount(0)

  // 충돌 시 결과 창 지연 0ms(같은 프레임에 즉시 표시) + 3박 고리 경로 정적 표시 + 애니메이션 0
  await page.evaluate(() => {
    const w = { tMark: -1, tOverlay: -1 }
    ;(window as unknown as { __l797r: typeof w }).__l797r = w
    const step = (t: number) => {
      if (w.tMark < 0 && document.querySelector('[data-testid=lagline-death-mark]')) w.tMark = t
      if (w.tOverlay < 0 && document.querySelector('[data-testid=game-over] [data-overlay-panel]')) w.tOverlay = t
      if (w.tOverlay < 0) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
  const panel = page.getByTestId('game-over').locator('[data-overlay-panel]')
  await expect(panel).toBeVisible({ timeout: 30_000 })
  const timing = await page.evaluate(() => (window as unknown as { __l797r: { tMark: number; tOverlay: number } }).__l797r)
  expect(timing.tOverlay - timing.tMark).toBeLessThanOrEqual(50)
  await expect(board.getByTestId('lagline-crash-ring')).toHaveCount(3)
  await expect(board.locator('[data-fx]')).toHaveCount(0)
  const boardAnims = await board.evaluate((b) =>
    [...b.querySelectorAll<HTMLElement>('[data-testid=lagline-crash-ring], [data-testid=lagline-death-mark] *')]
      .map((e) => getComputedStyle(e).animationName)
      .filter((n) => n !== 'none'),
  )
  expect(boardAnims).toEqual([])
  await ctx.close()
})
