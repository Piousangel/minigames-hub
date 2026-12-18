import { expect, test, type Page } from '@playwright/test'

// 카드 825 2차(실제 빌드): Strata 판 = 종이 정원 판 위 흙밭. 질의하면 추측 판이 그 층으로 넘어가 알뿌리 단면이 칸에 보이고
// (예전: 다른 축 질의는 버튼이 ✓로만 바뀜, 같은 축도 호박색 35% 덮개 2.46:1), 단면·심은 알뿌리·칩 글자 대비가 기준 이상,
// 판 안 13px 미만 글자 0, 390 첫 화면에 Submit, 움직임 줄이기면 연출 0, 판 안 광고 0 · 페이지 오류 0.

/** 판 요소 대비: 알뿌리 단면 원(자두) / 판 칸 바탕, 심은 알뿌리 몸 / 안 판 흙, 판 칸 / 안 판 칸, 안 판 흙 칸 / 판 카드 */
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
    const q = (sel: string) => document.querySelector<HTMLElement>(sel)
    const bg = (el: Element | null) => (el ? getComputedStyle(el).backgroundColor : '')
    const section = q('[data-testid=guess-cell][data-kind=section]')
    const dug = q('[data-testid=guess-cell][data-kind=dug]') ?? section
    const soil = q('[data-testid=guess-cell][data-kind=soil]')
    const planted = q('[data-testid=guess-cell][data-kind=planted]')
    const card = q('[data-testid=strata-board]')
    const chip = q('[data-testid=query-cell]:not([data-dug])')
    const plum = section ? getComputedStyle(section.querySelector('[data-art=section] circle')!).fill : ''
    const bulb = planted ? getComputedStyle(planted.querySelector('[data-art=bulb] > path')!).fill : ''
    return {
      section: section && dug ? ratio(plum, bg(dug)) : null,
      bulb: planted && soil ? ratio(bulb, bg(soil)) : null,
      dugVsSoil: dug && soil ? ratio(bg(dug), bg(soil)) : null,
      soilVsCard: soil && card ? ratio(bg(soil), bg(card)) : null,
      chipText: chip ? ratio(getComputedStyle(chip).color, bg(chip)) : null,
    }
  })
}

/** 판 안 보이는 글자 중 13px 미만, 그리고 글자색/가장 가까운 칠한 바탕 대비 < 4.5(큰 글자 3) */
async function boardText(page: Page) {
  return page.getByTestId('strata-board').evaluate((b) => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    const rgba = (css: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2], d[3] / 255]
    }
    const lum = (c: number[]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const over = (t: number[], u: number[]) => [0, 1, 2].map((i) => t[i] * t[3] + u[i] * (1 - t[3]))
    const small: string[] = []
    const low: string[] = []
    let checked = 0
    const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT)
    const seen = new Set<Element>()
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent!.trim()
      const el = n.parentElement!
      if (!t || seen.has(el)) continue
      seen.add(el)
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (!r.width || cs.visibility === 'hidden' || el.closest('.sr-only, [aria-hidden=true], button:disabled, [disabled]')) continue
      checked++
      const fs = parseFloat(cs.fontSize)
      if (fs < 13) small.push(`${fs}px:${t.slice(0, 20)}`)
      let base: number[] = [255, 250, 240, 1]
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor)
        if (c[3] >= 1) {
          base = c
          break
        }
      }
      const fg = over(rgba(cs.color), base)
      const x = lum(fg)
      const y = lum(base)
      const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
      const need = fs >= 24 || (fs >= 18.66 && +cs.fontWeight >= 700) ? 3 : 4.5
      if (ratio < need) low.push(`${t.slice(0, 20)} ${ratio.toFixed(2)}`)
    }
    return { checked, small, low }
  })
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`strata ${vp.width}×${vp.height}: 질의한 단면이 판에 보임·판 요소 ≥3:1·글자 ≥4.5:1·13px 미만 0·첫 화면 Submit (카드 825 2차)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    await ctx.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/strata')
    const board = page.getByTestId('strata-board')
    await expect(board).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')
    await page.waitForTimeout(400) // 판 등장(0.3초) 뒤

    const submit = (await page.getByTestId('submit-guess').boundingBox())!
    expect(submit.y + submit.height, 'Submit 아래끝이 첫 화면 안(예전 390: 881)').toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? ''), '로드 때 칸 포커스 0').not.toBe('guess-cell')

    const tap = async (sel: string, nth = 0) => {
      const b = (await page.locator(sel).nth(nth).boundingBox())!
      if (vp.mobile) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
      else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
    }
    // 첫 층(Z1)에 하나 심고(안 판 흙 위 심은 알뿌리), 다른 축 X3을 질의 → 판이 X3으로 넘어가 단면이 칸에 보인다
    await tap('[data-testid=guess-cell]', 0)
    await expect(page.locator('[data-testid=guess-cell][data-kind=planted]')).toHaveCount(1)
    await tap('[data-testid=guess-cell]', 24)
    const early = await boardContrast(page)
    expect(early.bulb, '심은 알뿌리 / 안 판 흙').toBeGreaterThanOrEqual(3)
    expect(early.soilVsCard, '안 판 흙 칸 / 판 카드').toBeGreaterThanOrEqual(3)
    expect(early.chipText, '질의 칩 번호 글자').toBeGreaterThanOrEqual(4.5)

    // 단면에 알뿌리가 있는 축·층을 고른다(오늘 판마다 다르다)
    let found = false
    for (const [axis, index] of [['x', 2], ['y', 2], ['x', 1], ['y', 1], ['z', 2], ['x', 3]] as const) {
      await tap(`[data-testid=query-cell][data-axis=${axis}][data-index="${index}"]`)
      await expect(board).toHaveAttribute('data-view', `${axis}:${index}`)
      const dots = await page.locator(`[data-testid=query-cell][data-axis=${axis}][data-index="${index}"] rect[data-on]`).count()
      await expect(page.locator('[data-testid=guess-cell][data-kind=section], [data-testid=guess-cell][data-kind=match]')).toHaveCount(dots)
      if (dots > 0) {
        found = true
        break
      }
    }
    expect(found, '알뿌리가 있는 단면 하나').toBe(true)
    await page.waitForTimeout(700) // 뚜껑·단면 연출 뒤
    const dugView = await boardContrast(page)
    test.info().annotations.push({ type: 'contrast', description: `${vp.width} ${JSON.stringify({ ...early, section: dugView.section, dugVsSoil: dugView.dugVsSoil })}` })
    expect(dugView.section, '알뿌리 단면 / 판 칸(예전 단면 덮개 2.46)').toBeGreaterThanOrEqual(3)
    expect(await page.getByTestId('strata-slice-note').textContent()).toMatch(/bulbs? here/)

    // 잘못된 제출 → 새싹 막대·글
    await tap('[data-testid=submit-guess]')
    await expect(page.getByTestId('submit-feedback')).toHaveAttribute('data-submitted', '')
    await expect(page.getByTestId('submit-feedback')).toContainText('match')
    await page.waitForTimeout(800)

    const t1 = await boardText(page)
    test.info().annotations.push({ type: 'text', description: `${vp.width} checked ${t1.checked}` })
    expect(t1.checked, '검사한 글자 수').toBeGreaterThan(15)
    expect(t1.small, '판 안 13px 미만 글자(예전 26)').toEqual([])
    expect(t1.low, '판 안 글자 대비').toEqual([])

    // 포기 → 끝 장면 → 결과(판 안 상자) — 결과 때도 13px 미만 0
    await page.getByRole('button', { name: 'Give Up' }).click()
    await expect(page.getByTestId('strata-end-mark')).toHaveText('The hidden shape')
    await expect(page.locator('[data-testid=guess-cell][data-kind=missed], [data-testid=guess-cell][data-kind=found]').first()).toBeVisible()
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(400)
    const t2 = await boardText(page)
    expect(t2.small, '결과 때 판 안 13px 미만 글자').toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth), '가로 넘침').toBeLessThanOrEqual(vp.width)
    expect(await board.locator('ins.adsbygoogle, [data-ad-slot]').count(), '판 안 광고').toBe(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('strata 움직임 줄이기: 질의·심기·틀린 제출·끝에 연출 0, 그림은 그대로 (카드 825 2차)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  const page = await ctx.newPage()
  await page.goto('/strata')
  await expect(page.getByTestId('strata-board')).toBeVisible()
  const running = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => a instanceof CSSAnimation && /^st-/.test(a.animationName) && (a.effect as KeyframeEffect | null)?.target instanceof Element && (a.effect as KeyframeEffect).target!.closest('[data-testid=strata-board]')).length,
    )
  await page.locator('[data-testid=query-cell][data-axis=x][data-index="2"]').click()
  await page.getByTestId('guess-cell').nth(0).click()
  await page.getByTestId('submit-guess').click()
  expect(await running(), '질의·심기·제출 연출').toBe(0)
  await expect(page.getByTestId('strata-board')).toHaveAttribute('data-view', 'x:2')
  await expect(page.locator('[data-testid=guess-cell][data-kind]')).toHaveCount(25)
  await page.getByRole('button', { name: 'Give Up' }).click()
  await expect(page.getByTestId('strata-end-mark')).toBeVisible()
  expect(await running(), '끝 장면 연출').toBe(0)
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 2000 })
  await ctx.close()
})

test('strata 360×740 Hard(6줄): 질의 칩 6개 + 남은 수가 칸 안, 가로 넘침 0 (카드 825 2차 리뷰 반영)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  const page = await ctx.newPage()
  await page.goto('/strata')
  await expect(page.getByTestId('strata-board')).toBeVisible()
  await page.getByRole('button', { name: 'Practice', exact: true }).click()
  await page.getByRole('button', { name: 'hard', exact: true }).click()
  await expect(page.locator('[data-testid=query-cell]')).toHaveCount(18)
  await page.waitForTimeout(400)
  const m = await page.evaluate(() => {
    const g = document.querySelector('[role=group][aria-label="Dig slices"]')!
    const gr = g.getBoundingClientRect()
    const right = Math.max(...[...g.querySelectorAll('[data-testid=query-cell], [data-testid=strata-dig-counter]')].map((e) => e.getBoundingClientRect().right))
    return { overflow: g.scrollWidth - g.clientWidth, spill: Math.round(right - gr.right), docW: document.documentElement.scrollWidth }
  })
  expect(m.overflow, '질의 칸 안 넘침(예전 +10px)').toBeLessThanOrEqual(0)
  expect(m.spill, '칩·남은 수 오른쪽 끝이 칸 안').toBeLessThanOrEqual(0)
  expect(m.docW, '가로 넘침').toBeLessThanOrEqual(360)
  await ctx.close()
})
