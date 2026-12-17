import { expect, test, type Page } from '@playwright/test'

// 카드 776 Solitaire 1차 — 진짜 브라우저(레이아웃·Web Animations)에서 '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 넘긴 카드가 버림 더미에 순간이동(복제본 0) ② 복제본이 스톡이 아닌 엉뚱한 자리에서 출발 ③ 다 날고도 복제본이 남음
// ④ 시간 표시가 수마다 다시 시작해 0:00에 멈춤 ⑤ 움직임 줄이기인데 움직임 ⑥ 판 안 광고·페이지 오류.

/** 판 연출 칸에 붙는 날아가는 카드(data-fly)를 붙는 순간 기록 — 첫 키프레임(출발 자리) 포함 */
async function watchFlyers(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __fly: { id: string; from: string }[] }
    w.__fly = []
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes) {
          if (!(n instanceof HTMLElement) || !n.dataset.fly) continue
          const k = n.getAnimations()[0]?.effect as KeyframeEffect | undefined
          w.__fly.push({ id: n.dataset.fly, from: String(k?.getKeyframes()[0]?.transform ?? '') })
        }
    }).observe(document.querySelector('[data-testid="solitaire-board"]')!, { childList: true, subtree: true })
  })
}
const flown = (page: Page) => page.evaluate(() => (window as unknown as { __fly: { id: string; from: string }[] }).__fly)
const secs = async (page: Page) => {
  const [m, s] = ((await page.getByTestId('time').textContent()) ?? '0:00').split(':').map(Number)
  return m * 60 + s
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`solitaire ${vp.width}: 넘긴 카드가 스톡에서 날아오고 스스로 지워짐 · 시간이 흐름 · 판 안 광고 0`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.setViewportSize(vp)
    await page.goto('/solitaire')
    await expect(page.getByTestId('stock')).toBeVisible()
    await watchFlyers(page)
    const stock = (await page.getByTestId('stock').boundingBox())!
    const waste = (await page.getByTestId('waste').boundingBox())!
    await page.getByTestId('stock').click()
    // 버림 맨 위 카드의 앞면 복제본: 스톡과 버림 가운데(dx/2)에서 펴지며 온다
    await expect.poll(() => flown(page)).toHaveLength(1)
    const [f] = await flown(page)
    const m = f.from.match(/translate\((-?\d+)px, (-?\d+)px\)/)!
    expect(Math.abs(Number(m[1]) - (stock.x - waste.x) / 2)).toBeLessThanOrEqual(2)
    await expect(page.locator('[data-fly]')).toHaveCount(0, { timeout: 2000 })
    // 0.45초마다 한 수 — 예전엔 수마다 1초 interval이 다시 시작돼 0:00에 머물렀다
    for (let i = 0; i < 6; i++) {
      await page.getByTestId('stock').click()
      await page.waitForTimeout(450)
    }
    expect(await secs(page)).toBeGreaterThanOrEqual(2)
    await expect(page.locator('[data-testid="solitaire-board"] ins.adsbygoogle, [data-testid="solitaire-board"] [data-ad-slot]')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('solitaire 움직임 줄이기: 넘겨도 날아가는 카드 0(예전처럼 바로 놓임)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/solitaire')
  await expect(page.getByTestId('stock')).toBeVisible()
  await watchFlyers(page)
  await page.getByTestId('stock').click()
  await expect(page.getByTestId('moves')).toHaveText('1')
  await page.waitForTimeout(300)
  expect(await flown(page)).toEqual([])
})

// 카드 776 2차(아트·읽기 쉬움) — 실제 렌더의 계산된 색·글자 크기로: ① 판 안 13px 미만 글자 0 ② 카드 글자 ↔ 카드 면 ≥ 4.5:1
// ③ 카드 면 ↔ 이끼 탁자 ≥ 3:1(그라데이션은 색 멈춤마다 — 가장 나쁜 쌍) ④ 1366 첫 화면에 판 전체 ⑤ 320에서도 7줄이 가로로 넘치지 않음.
async function readability(page: Page) {
  return page.evaluate(() => {
    const rgb = (s: string): number[] | null => {
      const m = s.match(/rgba?\((\d+(?:\.\d+)?), (\d+(?:\.\d+)?), (\d+(?:\.\d+)?)/)
      if (m) return [+m[1], +m[2], +m[3]]
      const c = s.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/)
      return c ? [+c[1] * 255, +c[2] * 255, +c[3] * 255] : null
    }
    const stops = (cs: CSSStyleDeclaration) => {
      const g = (cs.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) ?? []).map(rgb).filter((x): x is number[] => !!x)
      return g.length ? g : [rgb(cs.backgroundColor)!]
    }
    const lum = (c: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const cr = (a: number[], b: number[]) => {
      const [x, y] = [lum(a), lum(b)]
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const board = document.querySelector('[data-testid="solitaire-board"]')!
    const table = stops(getComputedStyle(board.querySelector('[data-sol-table]')!))
    let text = Infinity
    let card = Infinity
    const faces = board.querySelectorAll<HTMLElement>('[data-face]')
    for (const face of faces) {
      const cs = getComputedStyle(face)
      const fg = rgb(cs.color)!
      for (const bg of stops(cs)) {
        text = Math.min(text, cr(fg, bg))
        for (const t of table) card = Math.min(card, cr(bg, t))
      }
    }
    const small: string[] = []
    for (const el of board.querySelectorAll<HTMLElement>('*')) {
      if (el.closest('[data-testid="game-over"]')) continue
      const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join('').trim()
      if (!own || !el.getClientRects().length) continue
      const fs = parseFloat(getComputedStyle(el).fontSize)
      if (fs < 13) small.push(`${fs}px:${own}`)
    }
    const r = board.getBoundingClientRect()
    return { faces: faces.length, text: Math.round(text * 100) / 100, card: Math.round(card * 100) / 100, small, bottom: Math.round(r.bottom + scrollY) }
  })
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`solitaire ${vp.width} 읽기 쉬움: 판 안 13px 미만 0 · 카드 글자 ≥ 4.5:1 · 카드 ↔ 탁자 ≥ 3:1 (고른 카드 포함)`, async ({ page }) => {
    await page.setViewportSize(vp)
    await page.goto('/solitaire')
    await expect(page.getByTestId('stock')).toBeVisible()
    const first = await readability(page)
    expect(first.faces).toBeGreaterThanOrEqual(7)
    expect(first.small).toEqual([])
    expect(first.text).toBeGreaterThanOrEqual(4.5)
    expect(first.card).toBeGreaterThanOrEqual(3)
    if (vp.width === 1366) expect(first.bottom).toBeLessThanOrEqual(vp.height)
    // 고른 카드(해바라기빛 면)도 같은 기준
    await page.locator('[data-testid="tableau-col"][data-col="0"] [data-testid="tableau-card"]').last().click()
    await expect(page.locator('[data-selected="true"]')).toHaveCount(1)
    const picked = await readability(page)
    expect(picked.text).toBeGreaterThanOrEqual(4.5)
    expect(picked.card).toBeGreaterThanOrEqual(3)
  })
}

test('solitaire 320: 7줄 카드가 판 안에 들고 가로로 넘치지 않음', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/solitaire')
  await expect(page.getByTestId('stock')).toBeVisible()
  const m = await page.evaluate(() => {
    const table = document.querySelector('[data-sol-table]')!.getBoundingClientRect()
    const cols = [...document.querySelectorAll('[data-testid="tableau-col"]')].map((c) => c.getBoundingClientRect())
    return { doc: document.documentElement.scrollWidth, left: cols[0].left - table.left, right: table.right - cols[6].right, w: cols[0].width }
  })
  expect(m.doc).toBeLessThanOrEqual(320)
  expect(m.left).toBeGreaterThanOrEqual(0)
  expect(m.right).toBeGreaterThanOrEqual(0)
  expect(m.w).toBeGreaterThanOrEqual(36)
})
