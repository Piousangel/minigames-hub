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
    await page.getByTestId('stock').click()
    // 버림 맨 위 카드의 앞면 복제본: 스톡과 버림 맨 위 카드 자리 가운데(dx/2)에서 펴지며 온다
    // (3차: 버림은 세 장 펼침 — 맨 위 카드는 펼친 더미 맨 오른쪽이라 넘긴 뒤 그 카드 자리를 잰다)
    await expect.poll(() => flown(page)).toHaveLength(1)
    const [f] = await flown(page)
    const top = (await page.locator('[data-testid="waste"] [data-card]').last().boundingBox())!
    const m = f.from.match(/translate\((-?\d+)px, (-?\d+)px\)/)!
    expect(Math.abs(Number(m[1]) - (stock.x - top.x) / 2)).toBeLessThanOrEqual(2)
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
    const cardW = Math.round((board.querySelector('[data-testid="stock"]')?.getBoundingClientRect().width ?? 0) * 10) / 10
    return { faces: faces.length, text: Math.round(text * 100) / 100, card: Math.round(card * 100) / 100, small, bottom: Math.round(r.bottom + scrollY), cardW }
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
    if (vp.width === 1366) {
      expect(first.cardW).toBeGreaterThanOrEqual(80)
      expect(first.bottom).toBeLessThanOrEqual(vp.height)
    }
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

// 카드 776 3차(D6) 끌어 놓기 — 진짜 브라우저의 터치(390)·마우스(1366)로: ① 놓을 수 있는 줄로 끌면 그 줄로 가고(수 +1), 손을 뗀 자리에서
// 미끄러져 들어간다(원래 자리에서 순간이동·재출발 아님) ② 못 놓는 곳이면 판 그대로·카드가 제자리 ③ 끄는 동안 페이지가 스크롤되지 않고,
// 엎은 카드에서 쓸어 올리면 예전처럼 페이지가 스크롤된다(끌기와 스크롤이 부딪히지 않음).
type Col = { col: number; cards: (string | null)[] }
const tableau = (page: Page) =>
  page.$$eval('[data-testid="tableau-col"]', (cs) =>
    cs.map((c) => ({ col: Number((c as HTMLElement).dataset.col), cards: [...c.querySelectorAll('[data-testid="tableau-card"]')].map((b) => b.getAttribute('data-card')) })),
  )
const suitRed = (id: string) => id[0] === 'H' || id[0] === 'D'
const rankOf = (id: string) => Number(id.slice(1))
/** 줄 a의 앞면 줄 맨 앞 카드를 줄 b 맨 아래에 놓을 수 있나(엔진 규칙: 한 장 높고 색이 다름, 빈 줄엔 킹) */
function fits(lead: string, onto: string | null | undefined) {
  if (onto === undefined) return rankOf(lead) === 13
  return !!onto && suitRed(lead) !== suitRed(onto) && rankOf(onto) === rankOf(lead) + 1
}
function findMove(cols: Col[], legal: boolean) {
  for (const a of cols) {
    const i = a.cards.findIndex((c) => c !== null)
    if (i < 0) continue
    const lead = a.cards[i]!
    for (const b of cols) {
      if (b.col === a.col) continue
      const onto = b.cards.length ? b.cards[b.cards.length - 1] : undefined
      if (fits(lead, onto) === legal) return { from: a.col, index: i, lead, to: b.col }
    }
  }
  return null
}
async function boxOf(page: Page, sel: string) {
  return (await page.locator(sel).first().boundingBox())!
}

async function dragTest(page: Page, how: (from: { x: number; y: number }, to: { x: number; y: number }, during?: () => Promise<void>) => Promise<void>) {
  await expect(page.getByTestId('stock')).toBeVisible()
  let mv = findMove(await tableau(page), true)
  for (let i = 0; !mv && i < 40; i++) {
    await page.getByRole('button', { name: 'New deal' }).first().click()
    await page.waitForTimeout(80)
    mv = findMove(await tableau(page), true)
  }
  expect(mv, '놓을 수 있는 줄 → 줄 수가 있는 판').not.toBeNull()
  await watchFlyers(page)
  const moves0 = Number(await page.getByTestId('moves').textContent())
  const leadSel = `[data-testid="tableau-card"][data-card="${mv!.lead}"]`
  const lead = await boxOf(page, leadSel)
  const toSel = `[data-testid="tableau-col"][data-col="${mv!.to}"] [data-testid="tableau-card"]`
  const onto = (await page.locator(toSel).last().boundingBox())!
  const y0 = await page.evaluate(() => scrollY)
  // 맨 앞 카드 모서리를 잡고 놓을 줄 맨 아래 카드의 30px 아래로
  await how({ x: lead.x + lead.width / 2, y: lead.y + 8 }, { x: onto.x + onto.width / 2, y: onto.y + 38 }, async () => {
    expect(await page.locator('[data-drag-ghost]').count()).toBeGreaterThanOrEqual(1)
    await expect(page.locator(`[data-testid="tableau-col"][data-col="${mv!.to}"][data-drop-hint]`)).toHaveCount(1)
    expect(await page.evaluate(() => scrollY)).toBe(y0)
  })
  await expect(page.locator(`[data-testid="tableau-col"][data-col="${mv!.to}"] [data-card="${mv!.lead}"]`)).toHaveCount(1)
  await expect(page.getByTestId('moves')).toHaveText(String(moves0 + 1))
  // 손을 뗀 뒤 브라우저가 보내는 클릭이 놓은 자리 카드를 고르지 않는다
  await page.waitForTimeout(100)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  // 손을 뗀 자리(도착 자리 근처)에서 미끄러져 들어간다 — 원래 줄(한 줄 이상 떨어짐)에서 다시 출발하지 않는다
  const slide = (await flown(page)).find((f) => f.id === mv!.lead && f.from.startsWith('translate'))
  const t = slide!.from.match(/translate\((-?\d+)px, (-?\d+)px\)/)!
  expect(Math.abs(onto.x - lead.x)).toBeGreaterThan(40)
  expect(Math.abs(Number(t[1]))).toBeLessThanOrEqual(12)
  expect(Math.abs(Number(t[2]))).toBeLessThanOrEqual(40)
  await expect(page.locator('[data-drag-ghost], [data-fly]')).toHaveCount(0, { timeout: 2000 })

  // 못 놓는 곳: 판 그대로, 카드는 제자리로 미끄러져 돌아간다
  const bad = findMove(await tableau(page), false)!
  const badSel = `[data-testid="tableau-card"][data-card="${bad.lead}"]`
  const before = await boxOf(page, badSel)
  const target = (await page.locator(`[data-testid="tableau-col"][data-col="${bad.to}"]`).boundingBox())!
  await how({ x: before.x + before.width / 2, y: before.y + 8 }, { x: target.x + target.width / 2, y: target.y + 40 })
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0, { timeout: 2000 })
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  const after = await boxOf(page, badSel)
  expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
  expect(await page.locator(badSel).evaluate((e) => getComputedStyle(e).visibility)).toBe('visible')
  await expect(page.getByTestId('moves')).toHaveText(String(moves0 + 1))
}

test.describe('solitaire 390 터치 끌어 놓기', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('카드를 손가락으로 끌어 놓음 · 못 놓으면 제자리 · 끄는 동안 스크롤 0 · 엎은 카드에서 쓸면 페이지 스크롤', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/solitaire')
    const cdp = await page.context().newCDPSession(page)
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: Math.round(p.x), y: Math.round(p.y) }] : [] })
    const swipe = async (from: { x: number; y: number }, to: { x: number; y: number }, during?: () => Promise<void>) => {
      await touch('touchStart', from)
      for (let i = 1; i <= 8; i++) {
        await touch('touchMove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 })
        await page.waitForTimeout(16)
      }
      if (during) await during()
      await touch('touchEnd')
    }
    await dragTest(page, swipe)
    // 엎은 카드(줄 6 맨 위)에서 위로 쓸면 페이지가 스크롤된다 — 끌기용 touch-action은 앞면 카드에만
    await page.evaluate(() => scrollTo(0, 0))
    const back = await boxOf(page, '[data-testid="tableau-col"][data-col="6"] [data-testid="tableau-card"]')
    const cols0 = await tableau(page)
    await swipe({ x: back.x + back.width / 2, y: back.y + 4 }, { x: back.x + back.width / 2, y: back.y - 200 })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50)
    expect(await tableau(page)).toEqual(cols0)
    expect(errors).toEqual([])
  })
})

test('solitaire 1366 마우스 끌어 놓기: 놓을 수 있는 줄로 감 · 기초로 끌어 올리기 · 못 놓으면 제자리', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/solitaire')
  const mouseDrag = async (from: { x: number; y: number }, to: { x: number; y: number }, during?: () => Promise<void>) => {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8)
      await page.waitForTimeout(16)
    }
    if (during) await during()
    await page.mouse.up()
  }
  await dragTest(page, mouseDrag)

  // D6 기초로 끌어 놓기 + D3 '+100' 겹침 없음 확인: 앞면 A가 있는 판을 찾아 기초로 끌어 올린다
  let ace: { suit: string; id: string } | null = null
  const findAce = async () => {
    const cols = await tableau(page)
    for (const c of cols) {
      const top = c.cards[c.cards.length - 1]
      if (top && rankOf(top) === 1) return { suit: top[0], id: top }
    }
    return null
  }
  ace = await findAce()
  for (let i = 0; !ace && i < 40; i++) {
    await page.getByRole('button', { name: 'New deal' }).first().click()
    await page.waitForTimeout(80)
    ace = await findAce()
  }
  expect(ace, '앞면 A가 있는 판').not.toBeNull()
  const aceSel = `[data-testid="tableau-card"][data-card="${ace!.id}"]`
  const from = await boxOf(page, aceSel)
  const foundSel = `[data-testid="foundation"][data-suit="${ace!.suit}"]`
  const dest = await boxOf(page, foundSel)
  await mouseDrag(
    { x: from.x + from.width / 2, y: from.y + from.height / 2 },
    { x: dest.x + dest.width / 2, y: dest.y + dest.height / 2 },
    async () => {
      await expect(page.locator(`${foundSel}[data-drop-hint]`)).toHaveCount(1)
    },
  )
  await expect(page.locator(`${foundSel} [data-card="${ace!.id}"]`)).toHaveCount(1)
  await expect(page.getByTestId('score')).toHaveText('100')
  // '+100' 떠오름이 Score 칸 위(겹침 0)인지 확인
  const overlap = await page.evaluate(() => {
    const fl = document.querySelector('.anim-float')?.getBoundingClientRect()
    const scoreBox = document.querySelector('[data-testid="score"]')?.parentElement?.getBoundingClientRect()
    if (!fl || !scoreBox) return 0
    return Math.max(0, fl.bottom - scoreBox.top)
  })
  expect(overlap).toBeLessThanOrEqual(1)
  await expect(page.locator('[data-drag-ghost], [data-fly]')).toHaveCount(0, { timeout: 2000 })
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
})
