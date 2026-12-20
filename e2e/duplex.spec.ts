import { expect, test, type Page } from '@playwright/test'

// 카드 826 2차(실제 빌드): Duplex 판 = 종이 정원 판(흙길 + 생울타리 + 연못 선 + 고슴도치 둘 + 화분 둘), 판 요소 대비 ≥3:1,
// 판 안 13px 미만 글자 0, 첫 화면에 판이 다 들어옴, 한 번 누르면 미끄러진다(순간이동 0 — 중간 프레임이 있다),
// 막힘(코 박기·울타리 흔들림)·풀이(꽃·물결) 연출, 빠른 연타가 밀리거나 꼬이지 않음, 판 안 광고 0 · 페이지 오류 0,
// 움직임 줄이기면 미끄러짐·연출 없이 같은 칸·같은 수.

/** 페이지 안에서 판 요소 색과 흙길(두 톤) 대비를 잰다 */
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
    const board = document.querySelector('[data-testid=duplex-board]')!
    const fill = (sel: string) => getComputedStyle(board.querySelector(sel)!).fill
    const stroke = (sel: string) => getComputedStyle(board.querySelector(sel)!).stroke
    const grounds = [...new Set([fill('[data-part=floor]'), fill('[data-part=floor-alt]')])]
    const parts = {
      hedge: fill('[data-part=hedge]'),
      hedgeEdge: fill('[data-part=hedge-edge]'),
      you: fill('[data-testid=duplex-you] [data-part=body]'),
      echo: fill('[data-testid=duplex-echo] [data-part=body]'),
      youPot: fill('[data-testid=duplex-pot-you] [data-part=pot-body]'),
      echoPot: fill('[data-testid=duplex-pot-echo] [data-part=pot-body]'),
      youPotEdge: stroke('[data-testid=duplex-pot-you] [data-part=pot-body]'),
      echoPotEdge: stroke('[data-testid=duplex-pot-echo] [data-part=pot-body]'),
    }
    const out: Record<string, number> = {}
    for (const [k, c] of Object.entries(parts)) out[k] = Math.min(...grounds.map((g) => ratio(c, g)))
    return { grounds, out }
  })
}

/** 누른 뒤 rAF마다 You의 화면 x를 모은다(미끄러짐 = 처음과 끝 사이 값이 있다) */
async function sampleGlide(page: Page, key: string) {
  return page.evaluate(async (k) => {
    const el = document.querySelector<HTMLElement>('[data-testid=duplex-you]')!
    const xs: number[] = [el.getBoundingClientRect().x]
    window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
    const t0 = performance.now()
    await new Promise<void>((done) => {
      const tick = () => {
        xs.push(el.getBoundingClientRect().x)
        if (performance.now() - t0 < 400) requestAnimationFrame(tick)
        else done()
      }
      requestAnimationFrame(tick)
    })
    return xs
  }, key)
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`duplex ${vp.width}×${vp.height}: 종이 정원 판·대비 ≥3:1·13px·첫 화면·미끄러짐·막힘·연타·꽃·판 안 광고 0 (카드 826 2차)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/duplex')
    const board = page.getByTestId('duplex-board')
    await expect(board).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')
    await expect(board.getByTestId('duplex-board-art')).toBeVisible()
    // 거울 규칙은 그림으로도: 모드 칩에 연못 선 그림, 판에 연못 선(가로 거울)
    await expect(page.locator('[data-testid=duplex-mirror] [data-part=mirror-key]')).toHaveCount(1)
    await expect(board.locator('[data-part=pond][data-axis=horizontal]')).toHaveCount(1)

    const c = await boardContrast(page)
    expect(c.grounds.length).toBe(2)
    for (const [k, v] of Object.entries(c.out)) expect(v, k).toBeGreaterThanOrEqual(3)

    const small = await board.evaluate((b) =>
      [...b.querySelectorAll('*')]
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 1)
        .map((e) => `${parseFloat(getComputedStyle(e).fontSize)}:${e.textContent!.trim().slice(0, 12)}`)
        .filter((t) => parseFloat(t) < 13),
    )
    expect(small).toEqual([])

    const box = (await board.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height)

    await page.locator('body').click({ position: { x: 2, y: 2 } })
    // 막힘(L1 위): 수 그대로, 두 고슴도치 코 박기 + 생울타리 흔들림
    await page.keyboard.press('ArrowUp')
    await expect(page.getByTestId('moves')).toHaveText('0')
    await expect(board.locator('[data-fx=bump]')).toHaveCount(2)
    await expect(board.locator('[data-fx=wall]')).toHaveCount(2)

    // 미끄러짐(L1 오른쪽): 칸 자리(상태)는 바로, 그림은 중간 프레임을 거쳐 간다
    const xs = await sampleGlide(page, 'ArrowRight')
    const [first, last] = [xs[0], xs[xs.length - 1]]
    expect(last).toBeGreaterThan(first + 10)
    expect(xs.some((x) => x > first + 2 && x < last - 2), xs.join(',')).toBe(true)
    // 풀이: 두 화분에 꽃·연못 물결 → 결과 창
    await expect(board).toHaveAttribute('data-end', '')
    await expect(board.locator('[data-home]')).toHaveCount(2)
    await expect(board.locator('[data-part=bloom]')).toHaveCount(2)
    await expect(board.locator('[data-fx=ripple]')).toHaveCount(1)
    await expect(page.getByTestId('duplex-win')).toBeVisible()

    // 연타(L2 par 2를 쉬지 않고 + 쓸데없는 막힘 섞기): 누른 만큼 정확히, 꼬이지 않게
    await page.getByRole('button', { name: 'Next level', exact: true }).click()
    await expect(page.getByTestId('moves')).toHaveText('0')
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    const before = await page.evaluate(() => performance.now())
    for (const k of ['ArrowLeft', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(k)
    const spent = (await page.evaluate(() => performance.now())) - before
    await expect(board).toHaveAttribute('data-end', '')
    await expect(page.getByTestId('moves')).toHaveText('2')
    expect(spent).toBeLessThan(1000)

    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('duplex 움직임 줄이기: 미끄러짐·연출 없이 같은 칸·같은 수, 꽃은 정지 그림, 결과 창 (카드 826 2차)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/duplex')
  const board = page.getByTestId('duplex-board')
  await expect(board).toBeVisible()
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('ArrowUp')
  await expect(board.locator('[data-fx]')).toHaveCount(0)
  await expect(page.getByTestId('duplex-you')).toHaveCSS('transition-property', 'none')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('duplex-you')).toHaveAttribute('data-col', '2')
  await expect(page.getByTestId('moves')).toHaveText('1')
  await expect(board.locator('[data-part=bloom]')).toHaveCount(2)
  const anim = await page
    .getByTestId('duplex-grid')
    .evaluate((b) => [...b.querySelectorAll<Element>('*')].map((e) => getComputedStyle(e).animationName).filter((n) => n !== 'none'))
  expect(anim).toEqual([])
  await expect(board.locator('[data-fx]')).toHaveCount(0)
  await expect(page.getByTestId('duplex-win')).toBeVisible()
  await ctx.close()
})
