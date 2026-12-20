import { expect, test, type Page } from '@playwright/test'

// 폰에서 조작 버튼 전부가 첫 화면 안에 있어야 한다 — 스크롤하면 판이 가려진다.
// 390×844(#245)에 더해 작은 폰 360×740·320×568(#253). 320×568은 높이가 판 하나로 꽉 차서 '첫 화면 안'은 보지 않고 크기만 본다.
const LABELS = ['Move left', 'Rotate', 'Move right', 'Soft drop', 'Hard drop']
const PHONES = [
  { width: 390, height: 844, foldCheck: true },
  { width: 360, height: 740, foldCheck: true },
  { width: 320, height: 568, foldCheck: false },
]

for (const vp of PHONES) {
  test.describe(`tetris ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true })

    test(`터치 조작 버튼 5개가 44px 이상${vp.foldCheck ? ', 스크롤 없이 한 화면 안' : ''}`, async ({ page }) => {
      await page.goto('/tetris')
      await expect(page.getByTestId('tetris-board')).toBeVisible()
      for (const label of LABELS) {
        const box = await page.getByRole('button', { name: label, exact: true }).boundingBox()
        expect(box, label).not.toBeNull()
        if (vp.foldCheck) {
          expect(box!.y + box!.height, `${label} 하단이 뷰포트(${vp.height}) 안`).toBeLessThanOrEqual(vp.height)
        }
        expect(box!.width, `${label} 너비`).toBeGreaterThanOrEqual(44)
        expect(box!.height, `${label} 높이`).toBeGreaterThanOrEqual(44)
      }
    })
  })
}

async function boardBox(page: Page) {
  // 등장 애니메이션(anim-board-in, scale)이 끝난 뒤 잰다 — 도중이면 소수점 차이로 흔들린다.
  await page.getByTestId('tetris-board').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
  const box = await page.getByTestId('tetris-board').boundingBox()
  expect(box).not.toBeNull()
  return box!
}

test.describe('tetris 점수 칸 폭', () => {
  for (const width of [320, 390]) {
    test(`${width}: 숫자 칸 전부 0 → 99999에서 판 위치가 그대로`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/tetris')
      await expect(page.getByTestId('tetris-board')).toBeVisible()
      const before = await boardBox(page)
      // 점수 자릿수만 늘린다(규칙·저장은 건드리지 않음): 화면의 숫자 칸 글자를 바꿔 레이아웃 반응만 잰다.
      // 헤더 칸(Score 등)과 옆 칸(data-tetris-stat: Best·Lines·Level) 모두 다섯 자리로.
      await page.evaluate(() => {
        document
          .querySelectorAll('[data-testid="game-shell-stats"] span.font-bold, [data-tetris-stat]')
          .forEach((el) => {
            el.textContent = '99999'
          })
      })
      const after = await boardBox(page)
      expect(after.x, '판 x').toBe(before.x)
      expect(after.y, '판 y(헤더가 접혀 판이 내려가면 실패)').toBe(before.y)
    })
  }
})

for (const vp of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`tetris ${vp.width}: 게임 오버 결과 시트가 판 위쪽(마지막 쌓인 모습)을 덮지 않는다`, async ({ page }) => {
    await page.setViewportSize(vp)
    await page.goto('/tetris')
    const board = page.getByTestId('tetris-board')
    await expect(board).toBeVisible()
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    await page.keyboard.press('Space') // 시작
    const over = page.getByTestId('game-over')
    for (let i = 0; i < 80 && !(await over.isVisible()); i++) await page.keyboard.press('Space')
    await expect(over).toBeVisible()
    const b = await boardBox(page)
    const o = (await over.boundingBox())!
    // 판 위쪽 35%는 덮개 밖이어야 한다(꼭대기까지 쌓인 블록이 보이게).
    expect(o.y, '결과 시트 위끝').toBeGreaterThanOrEqual(b.y + b.height * 0.35)
    await expect(page.getByRole('button', { name: 'Play again' })).toBeInViewport()
  })
}

// #339 정원 테트리스: 흙 화단 판·꽃 블록이 그려지고, 결과(꽃밭·다음 목표)가 떠도 가로 넘침 0 · Play again 첫 화면 안.
for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]) {
  test(`tetris ${vp.width}: 정원 화단 + 결과 꽃밭이 떠도 가로 넘침 0`, async ({ page }) => {
    await page.setViewportSize(vp)
    await page.goto('/tetris')
    const board = page.getByTestId('tetris-board')
    await expect(board).toHaveClass(/fb-bed/)
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    await page.keyboard.press('Space') // 시작
    await expect(board.locator('[data-piece]').first()).toBeVisible()
    const over = page.getByTestId('game-over')
    for (let i = 0; i < 80 && !(await over.isVisible()); i++) await page.keyboard.press('Space')
    await expect(over).toBeVisible()
    await expect(page.getByTestId('tetris-harvest')).toBeVisible()
    await expect(page.getByTestId('tetris-next-goal')).toBeVisible()
    const sw = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(sw, '가로 넘침').toBeLessThanOrEqual(vp.width)
    await expect(page.getByRole('button', { name: 'Play again' })).toBeInViewport()
  })
}

// 카드 800: 360·390·1366 결과 상자 경계(x ≥ 0, 아래끝 ≤ 판 아래끝, 옆 칸·조작 줄 겹침 0), 1366 판 폭 ≥ 250px,
// 13px 미만 글자 0, 첫 판 'First score saved', reduced-motion에서 새 연출 꺼짐.
for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`tetris ${vp.width}×${vp.height}: 카드 800 판 크기·13px 하한·첫 판 문구·결과 상자 경계`, async ({ page }) => {
    await page.setViewportSize(vp)
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/tetris')
    const board = page.getByTestId('tetris-board')
    await expect(board).toBeVisible()
    const b0 = await boardBox(page)
    if (vp.width === 1366) {
      expect(b0.width, '1366 판 폭 ≥ 250px').toBeGreaterThanOrEqual(250)
      expect(b0.y + b0.height, '1366 판 아래끝 ≤ 768').toBeLessThanOrEqual(768)
    }

    const smallFonts = () =>
      page.evaluate(() => {
        const H = innerHeight
        const root = document.querySelector('main') ?? document.body
        const out: string[] = []
        const seen = new Set<Element>()
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const t = n.textContent?.trim() ?? ''
          const el = n.parentElement
          if (!t || !el || seen.has(el)) continue
          seen.add(el)
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height || r.top > H * 1.2) continue
          const cs = getComputedStyle(el)
          if (cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('.sr-only')) continue
          const fs = parseFloat(cs.fontSize)
          if (fs < 13) out.push(`${fs}px:${t.slice(0, 24)}`)
        }
        return out
      })

    expect(await smallFonts(), '첫 화면 13px 미만 글자').toEqual([])

    await page.locator('body').click({ position: { x: 2, y: 2 } })
    await page.keyboard.press('Space')
    const over = page.getByTestId('game-over')
    for (let i = 0; i < 80 && !(await over.isVisible()); i++) await page.keyboard.press('Space')
    await expect(over).toBeVisible()
    await expect(over).toContainText('First score saved')
    await expect(over).not.toContainText('New best!')

    const b1 = await boardBox(page)
    expect(Math.abs(b1.height - b0.height), 'keepSeat: 결과 전후 판 높이 불변').toBeLessThanOrEqual(1)
    const panel = (await over.locator('[data-overlay-panel]').boundingBox())!
    expect(panel.x, '결과 상자 x ≥ 0').toBeGreaterThanOrEqual(0)
    expect(panel.y + panel.height, '결과 상자 아래끝 ≤ 판 아래끝').toBeLessThanOrEqual(b1.y + b1.height + 1)
    expect(await smallFonts(), '결과 화면 13px 미만 글자').toEqual([])
  })
}

test('tetris reduced-motion: 하드 드롭 때 판 눌림·자국·흙먼지 연출이 꺼진다 (카드 800)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/tetris')
  const board = page.getByTestId('tetris-board')
  await expect(board).toBeVisible()
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('Space') // 시작
  await page.keyboard.press('Space') // 하드 드롭
  await expect(board).not.toHaveClass(/fb-press-/)
  await expect(page.locator('.fb-trail, .fb-dust, [class*="fb-slam-"]')).toHaveCount(0)
  await ctx.close()
})
