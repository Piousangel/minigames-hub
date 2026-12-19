import { expect, test, type Page } from '@playwright/test'

// 카드 828 2차(실제 빌드): Gomoku 판 = 종이 정원 판 위 나무 틀·흙 바닥, 검은 돌·흰 돌·고랑 모두 흙 바닥과 ≥3:1,
// 판 안 13px 미만 글자 0, 1366 첫 화면에 판이 다 들어옴, 390 판 374px·교차점 ≥24px, 390 터치 오착 0(한 칸 안 어긋난 탭·나무 틀 탭),
// 놓인 돌 누름 반응, 움직임 줄이기면 연출 0, 판 안 광고 0 · 페이지 오류 0.

const SIZE = 15

/** 판 요소 색과 흙 바닥(가운데·가장자리) 대비 — 돌은 화면에 그려진 배경 그라데이션의 면·테두리 색, 고랑은 실제 stroke */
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
    const board = document.querySelector('[data-testid=gomoku-board]')!
    const soil = [...board.querySelectorAll('#gm-soil stop')].map((s) => getComputedStyle(s).stopColor)
    // 돌 배경: radial-gradient(… hi 0%, body 34%, body 78%, rim 100%) — 광택(첫 색)을 뺀 면·테두리
    const stoneColors = (color: string) => {
      const el = board.querySelector(`[data-testid=gomoku-stone][data-color=${color}]`)!
      const cols = getComputedStyle(el).backgroundImage.match(/rgba?\([^)]*\)/g)!
      return cols.slice(1)
    }
    const grid = [...board.querySelectorAll('[data-testid=gomoku-grid] path')].map((p) => getComputedStyle(p).stroke)
    const worst = (cs: string[]) => Math.min(...cs.flatMap((c) => soil.map((s) => ratio(c, s))))
    return {
      soil,
      black: worst(stoneColors('black')),
      white: worst(stoneColors('white')),
      grid: worst([...new Set(grid)]),
      gridLines: grid.length,
    }
  })
}

async function smallText(page: Page) {
  return page.getByTestId('gomoku-board').evaluate((b) =>
    [...b.querySelectorAll('*')]
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
      .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 1)
      .map((e) => parseFloat(getComputedStyle(e).fontSize))
      .filter((px) => px < 13),
  )
}

/** 판 등장 연출(juice-board-in: 아래 10px·0.98배에서 시작)이 끝난 뒤에 판 자리를 잰다 — 도중에 재면 탭 좌표가 몇 px 어긋난다 */
async function boardSettled(page: Page) {
  await page.getByTestId('gomoku-board').evaluate(async (b) => {
    const box = b.closest('.anim-board-in')
    await Promise.all((box?.getAnimations() ?? []).map((a) => a.finished))
  })
}

/** 지금 판에 놓인 돌 수와 마지막 수 칸 번호 */
async function stones(page: Page) {
  return page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-testid=gomoku-board] button')]
    const last = document.querySelector('[data-testid=gomoku-last]')?.closest('button')
    return { count: document.querySelectorAll('[data-testid=gomoku-stone]').length, last: last ? btns.indexOf(last) : -1 }
  })
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`gomoku ${vp.width}×${vp.height}: 종이 판·돌·고랑 대비 ≥3:1·판 안 13px 미만 0·첫 화면·판 안 광고 0 (카드 828 2차)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    await ctx.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/gomoku')
    const board = page.getByTestId('gomoku-board')
    await expect(board).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')
    await boardSettled(page)

    const b = (await board.boundingBox())!
    expect(b.y + b.height, '판 아래끝이 첫 화면 안').toBeLessThanOrEqual(vp.height)
    if (vp.mobile) {
      expect(b.width, '390 판 폭(예전 358)').toBeGreaterThanOrEqual(372)
      expect(b.x, '판은 화면 안').toBeGreaterThanOrEqual(0)
    }
    const pitch = await page.evaluate(() => {
      const bs = document.querySelectorAll('[data-testid=gomoku-board] button')
      return bs[1].getBoundingClientRect().x - bs[0].getBoundingClientRect().x
    })
    expect(pitch, '교차점 간격 px(예전 390 22.3)').toBeGreaterThanOrEqual(vp.mobile ? 24 : 26)

    // vs CPU: 내 검은 돌 → 컴퓨터 흰 돌(생각 중 이름표는 판 위, 13px 이상)
    const tap = async (r: number, c: number) => {
      const cb = (await page.locator(`button[aria-label^="Row ${r}, column ${c},"]`).boundingBox())!
      if (vp.mobile) await page.touchscreen.tap(cb.x + cb.width / 2, cb.y + cb.height / 2)
      else await page.mouse.click(cb.x + cb.width / 2, cb.y + cb.height / 2)
    }
    await tap(8, 8)
    await expect(page.getByTestId('gomoku-thinking')).toBeVisible()
    expect(await smallText(page)).toEqual([])
    await expect(page.locator('[data-testid=gomoku-stone][data-color=white]')).toHaveCount(1)
    await expect(page.getByTestId('gomoku-thinking')).toHaveCount(0)

    const c = await boardContrast(page)
    expect(c.soil).toHaveLength(2)
    expect(c.gridLines).toBe(2 * SIZE)
    expect(c.black, '검은 돌/흙').toBeGreaterThanOrEqual(3)
    expect(c.white, '흰 돌/흙').toBeGreaterThanOrEqual(3)
    expect(c.grid, '고랑/흙').toBeGreaterThanOrEqual(3)
    expect(await smallText(page)).toEqual([])

    const sw = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(sw, '가로 넘침').toBeLessThanOrEqual(vp.width)
    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('gomoku 390 터치 오착 0: 한 칸 안 어긋난 탭(±0.42칸)·나무 틀 탭은 가장 가까운 교차점, 놓인 돌 탭은 흔들림만 (카드 828 2차)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  const page = await ctx.newPage()
  await page.goto('/gomoku')
  const board = page.getByTestId('gomoku-board')
  await expect(board).toBeVisible()
  const two = (await page.getByRole('button', { name: '2 Player' }).boundingBox())!
  await page.touchscreen.tap(two.x + two.width / 2, two.y + two.height / 2)
  await expect(page.getByRole('button', { name: '2 Player' })).toHaveAttribute('aria-pressed', 'true')
  await boardSettled(page)
  const b = (await board.boundingBox())!
  // 교차점 자리 = 버튼 가운데(판 기준 px), 줄 간격 = 이웃 버튼 간격
  const g = await page.evaluate(() => {
    const bs = document.querySelectorAll('[data-testid=gomoku-board] button')
    const r0 = bs[0].getBoundingClientRect()
    const r1 = bs[1].getBoundingClientRect()
    const box = document.querySelector('[data-testid=gomoku-board]')!.getBoundingClientRect()
    return { first: r0.x + r0.width / 2 - box.x, pitch: r1.x - r0.x }
  })
  const unit = g.pitch
  const at = (k: number) => g.first + k * unit
  const offs: [number, number][] = [
    [0.42, 0.42],
    [-0.42, 0.3],
    [0.3, -0.42],
    [-0.4, -0.4],
    [0.42, 0],
    [0, -0.42],
  ]
  // 흩어진 22곳(다섯 줄이 생기지 않게) — 교차점에서 한 칸의 0.3~0.42만큼 어긋나게 탭
  const targets: [number, number][] = [
    [7, 7], [0, 7], [7, 0], [14, 7], [7, 14], [3, 4], [4, 10], [10, 3], [11, 11], [2, 12], [12, 2],
    [5, 6], [9, 8], [6, 1], [1, 5], [13, 9], [8, 13], [10, 6], [2, 2], [12, 12], [4, 13], [13, 4],
  ]
  let n = 0
  const misplaced: string[] = []
  for (const [k, [r, c]] of targets.entries()) {
    const [dx, dy] = offs[k % offs.length]
    await page.touchscreen.tap(b.x + at(c) + dx * unit, b.y + at(r) + dy * unit)
    n++
    await expect.poll(async () => (await stones(page)).count).toBe(n)
    const s = await stones(page)
    if (s.last !== r * SIZE + c) misplaced.push(`${r},${c}→${s.last}`)
  }
  // 나무 틀(판 끝 3px 안) 탭 — 네 모서리 교차점
  for (const [x, y, want] of [
    [3, 3, 0],
    [b.width - 3, 3, SIZE - 1],
    [3, b.height - 3, (SIZE - 1) * SIZE],
    [b.width - 3, b.height - 3, SIZE * SIZE - 1],
  ] as const) {
    await page.touchscreen.tap(b.x + x, b.y + y)
    n++
    await expect.poll(async () => (await stones(page)).count).toBe(n)
    const s = await stones(page)
    if (s.last !== want) misplaced.push(`rim ${x},${y}→${s.last}`)
  }
  expect(misplaced, `오착 (${n}번 탭)`).toEqual([])

  // 놓인 돌 탭: 수는 그대로, 그 돌에 산호 고리
  await page.touchscreen.tap(b.x + at(7), b.y + at(7))
  await expect(page.locator('button[aria-label^="Row 8, column 8,"] [data-fx="nope"]')).toHaveCount(1)
  expect((await stones(page)).count).toBe(n)
  await ctx.close()
})

test('gomoku 움직임 줄이기: 놓아도 흙·고리 연출 없음, 다섯 줄은 선·고리만(반짝이·꽃잎 0) (카드 828 2차)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  const page = await ctx.newPage()
  await page.goto('/gomoku')
  await expect(page.getByTestId('gomoku-board')).toBeVisible()
  await page.getByRole('button', { name: '2 Player' }).click()
  const cell = (r: number, c: number) => page.locator(`button[aria-label^="Row ${r}, column ${c},"]`)
  for (let c = 3; c <= 7; c++) {
    await cell(6, c).click()
    await expect(page.locator('[data-fx]')).toHaveCount(0)
    if (c < 7) await cell(12, c).click()
  }
  await expect(page.getByTestId('gomoku-win-line')).toHaveAttribute('stroke-dashoffset', '0')
  await expect(page.locator('[data-fx="sparkle"], [data-fx="petals"]')).toHaveCount(0)
  await expect(page.getByTestId('gomoku-result-win')).toBeVisible()
  await ctx.close()
})
