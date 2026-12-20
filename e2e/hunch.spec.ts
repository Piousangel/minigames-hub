import { expect, test, type Locator, type Page } from '@playwright/test'
import { challengeQuery } from '../src/lib/challenge'
import { createGame, judge, prevCard, reduce, type HunchState } from '../src/lib/games/hunch/engine'

// 카드 798 마감(실제 빌드): H1 첫 탭 멈칫 제거 · H2 예측 카드 줄 비행 + 5연속 수락 카드 반짝임 뒤 클리어 상자 ·
// H3 승리/패배 peek 오버레이 + 패배 시 규칙 일치 카드 강조 · H4 예측 때 판 높이 변화 0 + 360 첫 화면 안착 ·
// H5 판 안 13px 미만 글자 0 · reduced-motion 새 연출 끄기(즉시 전환/정적 강조) · 판 안 광고 0.

const SEED = 424242
const PANEL = '[data-overlay-panel]'

async function box(loc: Locator) {
  const b = await loc.boundingBox()
  expect(b).not.toBeNull()
  return b!
}

async function smallTextsAndAds(page: Page) {
  return page.evaluate(() => {
    const board = document.querySelector<HTMLElement>('[data-testid=hunch-board]')!
    const small: Array<{ text: string; px: number }> = []
    for (const el of board.querySelectorAll<HTMLElement>('*')) {
      if (el.closest('svg, .sr-only, [hidden]')) continue
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('')
        .trim()
      if (!own) continue
      const r = el.getBoundingClientRect()
      if (r.width <= 1 || r.height <= 1) continue
      const px = parseFloat(cs.fontSize)
      if (px < 13) small.push({ text: own.slice(0, 24), px })
    }
    const ads = board.querySelectorAll('ins.adsbygoogle, [data-ad-slot], [data-testid*=ad]').length
    return { small, ads, scrollWidth: document.documentElement.scrollWidth }
  })
}

async function press(loc: Locator, mobile: boolean) {
  if (mobile) await loc.tap()
  else await loc.click()
}

test('hunch 360×740: 첫 화면 안 Test card·Predict, 예측 높이 변화 0, 13px 미만 글자 0, 광고 0 (카드 798)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))

  await page.goto('/hunch?ref=qa')
  const board = page.getByTestId('hunch-board')
  await expect(board).toBeVisible()

  const testBtn = await box(page.getByRole('button', { name: 'Test card' }))
  const predBtn = await box(page.getByTestId('hunch-predict'))
  expect(testBtn.y + testBtn.height, '360 Test card 아래끝 ≤ 740').toBeLessThanOrEqual(740)
  expect(predBtn.y + predBtn.height, '360 Predict 아래끝 ≤ 740').toBeLessThanOrEqual(740)

  const check0 = await smallTextsAndAds(page)
  expect(check0.small, '360 첫 화면 13px 미만 글자').toEqual([])
  expect(check0.ads, '판 안 광고').toBe(0)
  expect(check0.scrollWidth, '가로 넘침').toBeLessThanOrEqual(360)

  const card = page.getByTestId('hunch-card').first()
  await card.tap()
  await card.tap()
  const hBefore = (await box(board)).height
  await page.getByTestId('hunch-predict').tap()
  await expect(page.getByTestId('hunch-accept')).toBeVisible()
  const hDuring = (await box(board)).height
  expect(hDuring - hBefore, '360 예측 진입 판 높이 변화').toBe(0)
  expect(errors).toEqual([])
  await ctx.close()
})

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`hunch ${vp.width}×${vp.height}: 예측 비행·5연속 반짝임 뒤 클리어·패배 일치 카드 강조·peek·높이 고정·13px 하한 (카드 798)`, async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))

    await page.goto(`/hunch?${challengeQuery({ seed: SEED, score: 50, name: 'Ana' })}`)
    const board = page.getByTestId('hunch-board')
    await expect(board).toBeVisible()

    let mirror: HunchState = createGame(SEED)
    const testCard = async (i: number) => {
      const card = page.getByTestId('hunch-card').nth(i)
      await press(card, vp.mobile)
      await press(card, vp.mobile)
      mirror = reduce(mirror, { type: 'play', index: i })
    }
    const enterPredict = async () => {
      await press(page.getByTestId('hunch-predict'), vp.mobile)
      mirror = reduce(mirror, { type: 'predict' })
    }
    const answerPredict = async (correct: boolean) => {
      const truth = judge(mirror.stages[mirror.stageIndex].ruleId, prevCard(mirror), mirror.probe!.id)
      const accept = correct ? truth : !truth
      await press(page.getByTestId(accept ? 'hunch-accept' : 'hunch-reject'), vp.mobile)
      mirror = reduce(mirror, { type: 'answer', accept })
    }

    // 시험 2장 뒤 예측 진입 시 판 높이 변화 0px
    await testCard(0)
    await testCard(1)
    const beforeH = (await box(board)).height
    await enterPredict()
    await expect(page.getByTestId('hunch-accept')).toBeVisible()
    const duringH = (await box(board)).height
    expect(duringH - beforeH, `${vp.width} 예측 진입 판 높이 변화`).toBe(0)

    // 예측 맞힘: 예측 카드가 줄 제자리로 날아붙는다(data-hn-fly)
    await answerPredict(true)
    const flyCount = await page.locator('[data-testid=hunch-line] [data-hn-fly="1"]').count()
    expect(flyCount, '예측 맞힘 비행 카드').toBe(1)

    // 나머지 4번 맞혀 5연속 단계 클리어: 도장·수락 카드 반짝임이 먼저 뜨고, 클리어 상자는 그 뒤
    for (let k = 0; k < 4; k++) await answerPredict(true)
    expect(mirror.phase).toBe('stageClear')
    await expect(page.getByTestId('hunch-end-stamp')).toBeVisible()
    expect(await page.locator('[data-testid=hunch-line] [data-hn-shimmer="1"]').count()).toBeGreaterThan(0)
    await expect(page.getByTestId('hunch-stage-clear')).toHaveCount(0)
    await expect(page.getByTestId('hunch-stage-clear')).toBeVisible({ timeout: 2500 })

    // 2단계로 넘어가 일부러 3번 틀려 패배: 규칙 공개 + 규칙 일치 카드 강조 + peek 결과 창
    await press(page.getByRole('button', { name: /Next rule/ }), vp.mobile)
    mirror = reduce(mirror, { type: 'nextStage' })
    await testCard(0)
    await testCard(1)
    for (let w = 0; w < 3 && mirror.phase !== 'lost'; w++) {
      if (mirror.phase === 'test') await enterPredict()
      await answerPredict(false)
    }
    expect(mirror.phase).toBe('lost')
    await expect(page.getByTestId('hunch-end-stamp')).toBeVisible()
    expect(await page.locator('[data-testid=hunch-line] [data-rule-match="true"]').count()).toBeGreaterThan(0)
    expect(await page.locator('[data-testid=hunch-line] [data-hn-match-badge]').count()).toBeGreaterThan(0)

    const overlay = page.getByTestId('game-over')
    await expect(overlay).toBeVisible({ timeout: 2500 })
    await expect(overlay).toHaveAttribute('data-peek', '')
    const lineBox = await box(page.getByTestId('hunch-line'))
    const panelBox = await box(overlay.locator(PANEL))
    expect(panelBox.y, '결과 상자 위로 줄 윗부분이 남는다').toBeGreaterThan(lineBox.y + 40)

    const checkEnd = await smallTextsAndAds(page)
    expect(checkEnd.small, `${vp.width} 끝 화면 13px 미만 글자`).toEqual([])
    expect(checkEnd.ads, '판 안 광고').toBe(0)
    expect(checkEnd.scrollWidth, '가로 넘침').toBeLessThanOrEqual(vp.width)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('hunch prefers-reduced-motion: 새 연출 꺼짐, 클리어 상자·패배 결과 창 지연 0ms, 일치 카드 정적 강조 (카드 798)', async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto(`/hunch?${challengeQuery({ seed: SEED, score: 50, name: 'Ana' })}`)
  await expect(page.getByTestId('hunch-board')).toBeVisible()

  let mirror: HunchState = createGame(SEED)
  const testCard = async (i: number) => {
    const card = page.getByTestId('hunch-card').nth(i)
    await card.tap()
    await card.tap()
    mirror = reduce(mirror, { type: 'play', index: i })
  }
  const enterPredict = async () => {
    await page.getByTestId('hunch-predict').tap()
    mirror = reduce(mirror, { type: 'predict' })
  }
  const answerPredict = async (correct: boolean) => {
    const truth = judge(mirror.stages[mirror.stageIndex].ruleId, prevCard(mirror), mirror.probe!.id)
    const accept = correct ? truth : !truth
    await page.getByTestId(accept ? 'hunch-accept' : 'hunch-reject').tap()
    mirror = reduce(mirror, { type: 'answer', accept })
  }

  await testCard(0)
  await enterPredict()
  for (let k = 0; k < 5; k++) await answerPredict(true)
  expect(mirror.phase).toBe('stageClear')
  // reduced-motion: 반짝임·비행·단계 도장 없음, 클리어 상자 즉시 표시
  await expect(page.getByTestId('hunch-stage-clear')).toBeVisible({ timeout: 200 })
  expect(await page.locator('[data-testid=hunch-line] [data-hn-fly="1"]').count()).toBe(0)
  expect(await page.locator('[data-testid=hunch-line] [data-hn-shimmer="1"]').count()).toBe(0)
  expect(await page.getByTestId('hunch-end-stamp').count()).toBe(0)

  // 다음 단계에서 패배: 결과 창 지연 0ms + 규칙 일치 카드 정적 강조
  await page.getByRole('button', { name: /Next rule/ }).tap()
  mirror = reduce(mirror, { type: 'nextStage' })
  await testCard(0)
  await testCard(1)
  for (let w = 0; w < 3 && mirror.phase !== 'lost'; w++) {
    if (mirror.phase === 'test') await enterPredict()
    await answerPredict(false)
  }
  expect(mirror.phase).toBe('lost')
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 200 })
  expect(await page.locator('[data-testid=hunch-line] [data-rule-match="true"]').count()).toBeGreaterThan(0)
  await ctx.close()
})
