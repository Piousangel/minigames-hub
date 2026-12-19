import { expect, test, type Page } from '@playwright/test'

// 카드 822: 재방문자 홈 첫 화면 — 오늘 카드 맨 아래 칸(h-11) 안에서 'Visit streak N days'(2일 이상) + 'Back to <게임>'(?ref=home-resume).
// 첫 방문(빈 저장소)은 지금 화면 그대로. 카드 자리·높이·섹션 순서는 정적 HTML(JS 끔)과 같고 CLS 0.
// 저장 상태 = 12-18 리텐션 점검 S2(.work/hub-retention-1218/scripts/state.js)의 recent·site:streak — '어제'만 오늘 기준.

const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '1366', width: 1366, height: 768 },
]

async function seed(page: Page, streak: number, recent = ['sunflower-drop', '2048', 'snake', 'fence-garden']) {
  const y = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
  await page.addInitScript(
    ([y, streak, recent]) => {
      if (sessionStorage.getItem('__seed822')) return // 첫 내비게이션에만(뒤 내비게이션은 사이트가 바꾼 값 그대로)
      sessionStorage.setItem('__seed822', '1')
      localStorage.setItem('recent:games', JSON.stringify(recent))
      localStorage.setItem('site:streak', JSON.stringify({ lastDate: y, streak, freezes: 0, maxStreak: streak }))
    },
    [y, streak, recent] as const,
  )
}

/** 첫 페인트부터 쌓인 layout-shift 합(입력 직후 제외). */
const cls = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((res) => {
        let v = 0
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) v += e.value
        }).observe({ type: 'layout-shift', buffered: true })
        setTimeout(() => res(v), 1200)
      }),
  )

/** main 안 섹션 순서(testid·aria-labelledby) — 홈 실험은 한 번에 하나, 순서 diff 0. */
const sectionOrder = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('main section, main nav')].map((s) => s.getAttribute('data-testid') ?? s.getAttribute('aria-labelledby') ?? s.getAttribute('aria-label') ?? ''))

// 좁은 폭: 연속 줄은 줄바꿈 없이, 게임 이름은 말줄임(…)으로 칸 안에 — 가로 넘침 0, 칸 높이 44 그대로
for (const width of [320, 360]) {
  test(`홈 재방문 줄 ${width}px(카드 822): 한 줄·가로 넘침 0·링크 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await seed(page, 4)
    await page.goto('/')
    const row = page.getByTestId('today-return')
    await expect(row.getByTestId('today-streak')).toHaveText('Visit streak 4 days')
    await expect(row.getByTestId('today-resume')).toHaveAttribute('href', '/sunflower-drop?ref=home-resume')
    expect((await row.boundingBox())!.height).toBe(44)
    expect((await row.getByTestId('today-streak').boundingBox())!.height).toBeLessThanOrEqual(20) // 한 줄(leading 20)
    expect((await row.getByTestId('today-resume').boundingBox())!.height).toBeGreaterThanOrEqual(44)
    const [card, link] = await Promise.all([page.getByTestId('today-card').boundingBox(), row.getByTestId('today-resume').boundingBox()])
    expect(link!.x + link!.width).toBeLessThanOrEqual(card!.x + card!.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })

  test(`홈 재방문 줄 ${width}px(카드 822): 최근 게임이 노란 Play(꽃담)뿐이면 연속 줄만 — 한 줄·가로 넘침 0`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await seed(page, 4, ['fence-garden'])
    await page.goto('/')
    const row = page.getByTestId('today-return')
    await expect(row.getByTestId('today-streak')).toHaveText('Visit streak 4 days')
    await expect(row.getByRole('link')).toHaveCount(0)
    expect((await row.boundingBox())!.height).toBe(44)
    expect((await row.getByTestId('today-streak').boundingBox())!.height).toBeLessThanOrEqual(20)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
}

for (const vp of VIEWPORTS) {
  test.describe(`홈 재방문 줄 ${vp.name}(카드 822)`, () => {
    const viewport = { width: vp.width, height: vp.height }
    let staticBox: { x: number; y: number; width: number; height: number } | null = null
    let staticOrder: string[] = []

    test.beforeEach(async ({ browser, baseURL }) => {
      const off = await browser.newContext({ javaScriptEnabled: false, viewport, baseURL })
      const p0 = await off.newPage()
      await p0.goto('/')
      await expect(p0.getByTestId('today-card').getByRole('link', { name: 'or toss a random seed' })).toBeVisible()
      staticBox = await p0.getByTestId('today-card').boundingBox()
      staticOrder = await sectionOrder(p0)
      await off.close()
    })

    test('S2(어제까지 4일 연속): 첫 화면 안에 Visit streak 4 days + Back to Sunflower Drop, 카드 자리·섹션 순서 = 정적 HTML, CLS 0', async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
      await seed(page, 4)
      await page.goto('/')
      const card = page.getByTestId('today-card')
      const streak = card.getByTestId('today-streak')
      const resume = card.getByTestId('today-resume')
      await expect(streak).toHaveText('Visit streak 4 days')
      await expect(resume).toHaveText('Back to Sunflower Drop')
      await expect(resume).toHaveAttribute('href', '/sunflower-drop?ref=home-resume')
      await expect(card.getByRole('link', { name: 'or toss a random seed' })).toHaveCount(0)
      await expect(streak).toBeInViewport({ ratio: 1 })
      await expect(resume).toBeInViewport({ ratio: 1 })
      expect((await resume.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect(await card.boundingBox()).toEqual(staticBox)
      expect(await sectionOrder(page)).toEqual(staticOrder)
      expect(await cls(page)).toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await resume.click()
      await expect(page).toHaveURL(/\/sunflower-drop\?ref=home-resume$/)
    })

    test('연속 1일 재방문자: 연속 줄 없음, 마지막 게임 링크만 · 빈 저장소: 지금 화면 그대로(random seed) · 둘 다 CLS 0', async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
      await page.goto('/')
      const card = page.getByTestId('today-card')
      await expect(card.getByRole('link', { name: 'or toss a random seed' })).toBeVisible()
      await expect(card.getByTestId('today-return')).toHaveCount(0)
      expect(await card.boundingBox()).toEqual(staticBox)
      expect(await cls(page)).toBe(0)

      await page.evaluate(() => localStorage.clear())
      await seed(page, 1)
      await page.reload()
      await expect(card.getByTestId('today-resume')).toHaveAttribute('href', '/sunflower-drop?ref=home-resume')
      await expect(card.getByTestId('today-streak')).toHaveCount(0)
      await expect(card).not.toContainText(/streak/i)
      expect(await card.boundingBox()).toEqual(staticBox)
      expect(await cls(page)).toBe(0)
    })
  })
}
