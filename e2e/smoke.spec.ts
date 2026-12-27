import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { challengeQuery } from '../src/lib/challenge'
import { slide, solvePath, type State } from '../src/lib/games/unblock/engine'
import { DAILY_PAR, dailyLevel } from '../src/lib/games/unblock/daily'

test('홈에서 게임 카드로 이동할 수 있다', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Free online mini games')
  await page.getByRole('link', { name: /2048 Animals/ }).click()
  await expect(page).toHaveURL(/\/2048-animals/)
  await expect(page.getByTestId('board')).toBeVisible()
})

test('홈 히어로(R3): H1 키워드·마스트헤드·오늘 호 Play → /fence-garden 오늘의 정원(fg-daily) 도착(#643)', async ({ page }) => {
  await page.goto('/')
  const h1 = page.getByRole('heading', { level: 1 })
  await expect(h1).toContainText('Free online mini games')
  await expect(h1).toContainText('A small garden that blooms daily.')
  await expect(page.getByTestId('hero-masthead')).toHaveText(/^No\. \d+ · [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/)
  const card = page.getByTestId('today-card')
  await expect(card).toHaveAttribute('data-state', 'first')
  await expect(card).toHaveAttribute('data-pick', 'fence-garden')
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Fence Garden')
  await expect(page.getByTestId('today-play')).toHaveText('Play today’s Fence Garden')
  await page.getByTestId('today-play').click()
  await expect(page).toHaveURL(/\/fence-garden\?ref=hero-today&daily=1$/)
  await expect(page.getByTestId('fence-garden')).toBeVisible()
  // #649: CTA → 오늘의 정원(fg-daily) 도착. 처음 온 사람은 시범 1/2가 먼저, Skip 한 번이면 세트 1번 판이 아니라 오늘의 정원
  await expect(page.getByTestId('fg-demo1')).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  const daily = page.getByTestId('fg-daily')
  await expect(daily).toBeVisible()
  await expect(daily.getByRole('heading', { name: /^Daily garden #\d+$/ })).toBeVisible()
  await expect(daily.getByRole('img', { name: /^Daily garden #\d+ board$/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Fence Garden #\d+ board$/ })).toBeHidden()
})

// #643 리뷰: 1280 미만은 티켓 줄이 없다 — 정원 세 섬으로 가는 길 = 오늘 호 카드의 차례 권유 + 목차. 꽃담을 끝내면(결과 무관) 카드가 Slime → Plop → Acorn → /daily로 넘어간다.
test('홈 390(#643): 꽃담 오늘의 정원을 끝내면 카드가 Slime → Plop → Acorn → /daily 차례로 권하고, 목차에 세 섬', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByTestId('hero-tickets')).toBeHidden()
  const card = page.getByTestId('today-card')
  await expect(card).toHaveAttribute('data-pick', 'fence-garden')
  const done = (slug: string, fenced?: number) =>
    page.evaluate(
      ([slug, fenced]) => {
        const d = new Date()
        const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        const day = slug === 'slime-slide' ? local : d.toISOString().slice(0, 10) // 말랑 = 현지 날짜, 나머지 = UTC(R5)
        const primary = fenced === undefined ? { label: 'points', value: 58 } : { label: 'fenced', value: fenced }
        localStorage.setItem(`garden:done:${day}:${slug}`, JSON.stringify({ slug, day, primary, streak: 1, bloomed: true }))
      },
      [slug, fenced] as const,
    )
  await done('fence-garden', 0) // 오늘의 정원을 턴을 다 써 끝냄(못 풂)
  await page.reload()
  await expect(card).toHaveAttribute('data-pick', 'slime-slide')
  await expect(card).toContainText('Start today’s garden')
  const toc = page.getByTestId('originals-toc')
  await expect(toc.getByRole('link')).toHaveCount(3)
  for (const slug of ['slime-slide', 'plop-landing', 'acorn-hop']) await expect(toc.locator(`a[href="/${slug}?ref=home-toc"]`)).toHaveCount(1)
  for (const [slug, next] of [['slime-slide', 'plop-landing'], ['plop-landing', 'acorn-hop'], ['acorn-hop', 'daily']] as const) {
    await done(slug)
    await page.reload()
    await expect(card).toHaveAttribute('data-pick', next)
  }
  await expect(page.getByTestId('today-play')).toHaveAttribute('href', '/daily?ref=hero-today')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

for (const width of [320, 360]) {
  test(`홈 히어로(R3) ${width}px: 가로 스크롤 없음, Play 버튼 보임`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    await page.goto('/')
    await expect(page.getByTestId('today-play')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

// #326 오너 12-02 "NEW 게임에 등록돼 있나": 히어로가 390 첫 화면을 다 채우므로 새 게임은 마스트헤드 줄 'New' 링크로 보인다.
for (const vp of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 1366, height: 768 }]) {
  test(`홈 New 슬롯 ${vp.width}: 최신 게임 링크가 첫 화면 안, 44px, 가로 넘침 0`, async ({ page }) => {
    await page.setViewportSize(vp)
    await page.goto('/')
    const link = page.getByTestId('hero-new')
    await expect(link).toBeVisible()
    await expect(page.getByTestId('hero-new-label')).toHaveText(/^(New|Latest)$/i)
    const b = (await link.boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(0)
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    expect(b.height).toBeGreaterThanOrEqual(44)
    // 제목이 잘려 사라지지 않는다(…로 줄어도 최소 60px)
    expect(b.width).toBeGreaterThanOrEqual(60)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const slug = await link.getAttribute('data-slug')
    await link.click()
    await expect(page).toHaveURL(new RegExp(`/${slug}\\?ref=hero-new$`))
  })
}

test('게임 페이지(모바일): 헤더 2행 내비 숨김, 홈은 보임(R3)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/2048')
  await expect(page.locator('nav[data-site-nav-row]')).toBeHidden()
  await page.goto('/')
  await expect(page.locator('nav[data-site-nav-row]')).toBeVisible()
})

test('2048: 로드 → 조작 → 상태 변화', async ({ page }) => {
  await page.goto('/2048')
  await expect(page.getByTestId('board')).toBeVisible()
  await expect(page.getByTestId('tile')).toHaveCount(2) // 초기 타일 2개

  // 방향 4개를 눌러 최소 1회 이동을 보장 → 스폰으로 타일 3개 이상
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
    await page.keyboard.press(key)
  }
  await expect
    .poll(async () => page.getByTestId('tile').count())
    .toBeGreaterThanOrEqual(3)
})

// #309 정원 2048 리마스터: 같은 시드(Math.random 고정)로 끝까지 둔다. 기존 Best 2400을 심어 저장 키가 그대로 읽히는지 본다.
const g2048Init = () => {
  let a = 309
  Math.random = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  localStorage.setItem('best:2048', '2400')
  localStorage.setItem('best:2048-animals', '2400')
}
const G2048_KEYS = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']
async function play2048ToEnd(page: import('@playwright/test').Page) {
  for (let i = 0; i < 2000; i++) {
    await page.keyboard.press(G2048_KEYS[(i * 7 + (i >> 2)) % 4])
    if (i % 25 === 24 && (await page.getByTestId('game-over').count())) break
  }
  await expect(page.getByTestId('game-over')).toBeVisible()
}
for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]) {
  test(`2048 ${vp.width}×${vp.height}: 첫 화면에 판 전체 + 점수, 정원 타일, 결과 성장 사다리, 결과가 떠도 가로 넘침 0 (#309)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(g2048Init)
    await page.goto('/2048')
    const board = page.getByTestId('board')
    await expect(board.getByTestId('tile').first()).toBeVisible()
    await expect(page.getByTestId('game-shell-stats')).toContainText('2400') // 기존 best:2048 그대로 읽음
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const b = (await board.boundingBox())!
    const sc = (await page.getByTestId('score').boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(0)
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    expect(sc.y).toBeGreaterThanOrEqual(0)
    expect(sc.y + sc.height).toBeLessThanOrEqual(vp.height)
    expect(b.width).toBe(vp.width - 32)
    await expect(board.getByTestId('tile').first().locator('svg[data-garden-stage]')).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await play2048ToEnd(page)
    const over = page.getByTestId('game-over')
    // 카드 778: 결과 창이 떠도 판은 정사각 그대로(전 390: 358→413으로 늘어 아래 칩·Play next가 밀렸다)
    const ba = (await board.boundingBox())!
    expect([ba.x, ba.y, ba.width, ba.height]).toEqual([b.x, b.y, b.width, b.height])
    await expect(over.getByTestId('growth-ladder').locator('[data-step]')).toHaveCount(11)
    await expect(over.getByTestId('next-goal')).toHaveText(/^Next goal: \d+$/)
    expect(await page.evaluate(() => localStorage.getItem('best:2048'))).toBe('2400')
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('2048')).sort())).toEqual(['best:2048', 'best:2048-animals', 'stats:2048']) // 새 저장 키 0(animals 키는 위 init이 심은 것)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]) {
  test(`2048-animals ${vp.width}×${vp.height}: 첫 화면에 흙 화단 판 전체 + 점수, 이모지 타일 그대로, 도감 이야기, 결과가 떠도 가로 넘침 0 (#461)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(g2048Init)
    await page.goto('/2048-animals')
    const board = page.getByTestId('board')
    await expect(board.getByTestId('tile').first()).toBeVisible()
    await expect(page.getByTestId('game-shell-stats')).toContainText('2400') // 기존 best:2048-animals 그대로 읽음
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const b = (await board.boundingBox())!
    const sc = (await page.getByTestId('score').boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(0)
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    expect(sc.y + sc.height).toBeLessThanOrEqual(vp.height)
    expect(b.width).toBe(vp.width - 32)
    await expect(board).toHaveClass(/garden2048-bed/)
    await expect(board.locator('svg[data-garden-stage]')).toHaveCount(0) // classic 씨앗 그림은 안 씀 — 동물 그대로
    await expect(board.getByTestId('tile-value').first()).toBeVisible()
    await expect(page.getByTestId('evolution-ladder')).toBeVisible()
    await expect(page.getByTestId('friend-story')).toContainText('Mouse') // 첫 방문: 가장 높이 만난 친구 = Mouse
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await play2048ToEnd(page)
    await expect(page.getByTestId('game-over').getByTestId('result-animal')).toBeVisible()
    const ba = (await board.boundingBox())! // 카드 778: 결과 창이 떠도 판 크기·위치 그대로
    expect([ba.x, ba.y, ba.width, ba.height]).toEqual([b.x, b.y, b.width, b.height])
    await expect(page.getByTestId('growth-ladder')).toHaveCount(0)
    expect(Number(await page.evaluate(() => localStorage.getItem('bestTile:2048-animals')))).toBeGreaterThanOrEqual(64)
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('2048')).sort())).toEqual([
      'best:2048',
      'best:2048-animals',
      'bestTile:2048-animals',
      'stats:2048-animals',
    ]) // 새 저장 키 0(best:2048은 init이 심은 것)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

// #477 리뷰 ②: 'Friend chain ×N' 칩과 'New friend!' 이름표가 플레이 중 첫 화면 안에서 보이고, 이름표는 한 줄·다음 입력에 접혀 판을 덜 가린다.
for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1440, height: 900, mobile: false },
]) {
  test(`2048-animals ${vp.width}×${vp.height}: 사슬 칩은 첫 화면 안, 'New friend!' 이름표는 한 줄·다음 입력에 접힘, 가로 넘침 0 (#477)`, async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      reducedMotion: 'reduce',
    })
    const page = await ctx.newPage()
    await page.addInitScript(g2048Init)
    await page.goto('/2048-animals')
    const board = page.getByTestId('board')
    await expect(board.getByTestId('tile').first()).toBeVisible()
    const inView = async (testId: string) => {
      const r = (await page.getByTestId(testId).first().boundingBox())!
      expect(r.y, `${testId} top`).toBeGreaterThanOrEqual(0)
      expect(r.y + r.height, `${testId} bottom`).toBeLessThanOrEqual(vp.height)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x + r.width).toBeLessThanOrEqual(vp.width)
    }
    await inView('board')
    await inView('score')
    // 도감 이야기 줄(높이 고정 2줄)이 390·1440 첫 화면 끝에서 잘리지 않는다 — 360은 판이 첫 화면을 채워 원래 아래
    if (vp.width !== 360) await inView('friend-story')
    const b0 = (await board.boundingBox())!
    // 타일이 놓이는 안쪽(테두리 3px + 안쪽 여백 8px 밖)
    const tileArea = { x: b0.x + 11, y: b0.y + 11, w: b0.width - 22, h: b0.height - 22 }
    const overlap = (r: { x: number; y: number; width: number; height: number }) =>
      Math.max(0, Math.min(r.x + r.width, tileArea.x + tileArea.w) - Math.max(r.x, tileArea.x)) *
      Math.max(0, Math.min(r.y + r.height, tileArea.y + tileArea.h) - Math.max(r.y, tileArea.y))
    const cellArea = ((tileArea.w - 24) / 4) ** 2
    let sawChip = false
    let sawFriend = false
    for (let i = 0; i < 400 && !(sawChip && sawFriend); i++) {
      await page.keyboard.press(G2048_KEYS[(i * 7 + (i >> 2)) % 4])
      const chip = page.getByTestId('garden-chain')
      if (!sawChip && (await chip.count())) {
        sawChip = true
        const r = (await chip.boundingBox())!
        expect.soft(r.y + r.height, 'chain chip bottom').toBeLessThanOrEqual(vp.height)
        expect.soft(r.y).toBeGreaterThanOrEqual(0)
        expect.soft(overlap(r), 'chain chip over tiles').toBeLessThanOrEqual(cellArea * 0.05)
      }
      const banner = page.locator('[data-testid="friend-banner"][data-kind="lifetime"]')
      if (!sawFriend && (await banner.count())) {
        sawFriend = true
        const text = (await banner.textContent())!
        const tag = (await banner.locator('div').first().boundingBox())!
        expect.soft(tag.height, 'name tag height').toBeLessThanOrEqual(32) // 한 줄
        expect.soft(overlap(tag), 'name tag over tiles').toBeLessThanOrEqual(cellArea * 0.05) // 판 타일을 거의 안 가림
        expect.soft(await banner.getByTestId('friend-banner-story').count(), 'story in name tag').toBe(0) // 이야기는 도감 이야기 줄에만
        await page.keyboard.press(G2048_KEYS[((i + 1) * 7 + ((i + 1) >> 2)) % 4])
        i++
        await expect.soft(page.getByTestId('friend-banner').filter({ hasText: text }), 'collapses on next input').toHaveCount(0, { timeout: 300 })
      }
    }
    expect(sawChip).toBe(true)
    expect(sawFriend).toBe(true)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await inView('board')
    await inView('score')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

test('게임 페이지에 SEO 텍스트 섹션이 있다', async ({ page }) => {
  await page.goto('/2048')
  await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Strategy/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'FAQ' })).toBeVisible()
})

test('snake: 시작 → 자동 전진 → 벽 충돌 게임오버', async ({ page }) => {
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  await page.keyboard.press('ArrowRight') // 시작: 중앙(10,10)에서 오른쪽으로
  // 10칸 × 130ms ≈ 1.3초 뒤 벽 충돌이 결정론적으로 발생
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('score')).toBeVisible()
  // 정원 지도(#272): 꽃 수 = 먹은 수(먹이가 가는 길에 놓이면 1일 수 있다 — 무작위)
  const eaten = (await page.getByTestId('score').innerText()).replace(/\D/g, '')
  await expect(page.getByTestId('snake-garden-map')).toHaveAttribute('data-blooms', eaten)
})

for (const vp of [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]) {
  test(`snake ${vp.width}×${vp.height}: 판 + D-pad 4버튼(≥44px)이 첫 화면 안, 결과가 떠도 가로 넘침 0 (#272)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    // 기록이 있으면 결과 패널에 '기록 차이'·리더보드 제출 칸이 붙어 판보다 길어진다 — 넘침이 나던 조건
    await page.addInitScript(() => localStorage.setItem('best:snake', '12'))
    await page.goto('/snake')
    const board = page.getByTestId('snake-board')
    await expect(board).toBeVisible()
    const layoutW = () => board.evaluate((el) => (el as HTMLElement).offsetWidth) // 등장 scale 애니메이션과 무관한 폭
    const w0 = await layoutW()
    const b = (await board.boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(0)
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    for (const name of ['Steer up', 'Steer left', 'Steer down', 'Steer right']) {
      const r = (await page.getByRole('button', { name }).boundingBox())!
      expect(r.width).toBeGreaterThanOrEqual(44)
      expect(r.height).toBeGreaterThanOrEqual(44)
      expect(r.y + r.height).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => scrollY)).toBe(0)
    // 결과 패널이 판보다 길어도(리더보드 칸) 판이 옆으로 넓어지지 않는다 — 예전엔 390에서 418px로 밀렸다
    await page.getByRole('button', { name: 'Steer up' }).tap()
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 10_000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    expect(await layoutW()).toBe(w0)
    await ctx.close()
  })
}

// 리뷰 ② #277: 판 높이 맞춤은 D-pad가 있는 모바일에만 — 데스크톱 노트북 높이에서도 판이 컨테이너 폭 그대로(리마스터 전과 같음)
test('snake 1366×768 데스크톱: 판이 높이 때문에 줄지 않는다 (#277)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page = await ctx.newPage()
  await page.goto('/snake')
  const board = page.getByTestId('snake-board')
  await expect(board).toBeVisible()
  const [w, parentW] = await board.evaluate((el) => [(el as HTMLElement).offsetWidth, (el.parentElement as HTMLElement).clientWidth])
  expect(w).toBeGreaterThanOrEqual(380)
  expect(Math.abs(w - parentW)).toBeLessThanOrEqual(2)
  await ctx.close()
})

test('minesweeper: 첫 클릭 → 안전 공개', async ({ page }) => {
  await page.goto('/minesweeper')
  await expect(page.getByTestId('ms-board')).toBeVisible()
  await page.getByTestId('ms-cell').first().click()
  // 첫 클릭은 항상 안전 → 최소 1칸 공개, 게임오버 아님
  await expect.poll(async () => page.locator('[data-revealed="true"]').count()).toBeGreaterThanOrEqual(1)
  await expect(page.getByTestId('game-over')).not.toBeVisible()
})

test.describe('minesweeper 390 터치', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('길게 누르기 → 깃발(칸은 안 열림), 진행 중 New Game은 Restart? 확인', async ({ page, context }) => {
    await page.goto('/minesweeper')
    const cells = page.getByTestId('ms-cell')
    await cells.nth(40).tap()
    await expect.poll(async () => page.locator('[data-revealed="true"]').count()).toBeGreaterThanOrEqual(1)
    // 닫힌 칸 하나를 aria-label 좌표('cell x, y')로 고정한다 — `.first()`는 판이 바뀌면 다른 칸으로 다시 풀린다.
    const label = await page.locator('[data-testid="ms-cell"][data-revealed="false"]').first().getAttribute('aria-label')
    const where = label?.match(/^cell \d+, \d+/)?.[0]
    if (!where) throw new Error(`unexpected label ${label}`)
    const closed = page.getByRole('button', { name: `${where}: hidden`, exact: true })
    // CDP 터치는 스크롤해 주지 않는다 — 첫 tap()이 판을 스크롤해 둔 탓에 좌표가 화면 밖(y<0)이면 아무 데도 안 닿는다(#630 간헐 실패 원인).
    await closed.scrollIntoViewIfNeeded()
    const box = await closed.boundingBox()
    if (!box) throw new Error('no closed cell')
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(844)
    // 진짜 터치 시퀀스(touchStart → 450ms → touchEnd)는 CDP로만 낼 수 있다(page.tap은 짧은 탭)
    const cdp = await context.newCDPSession(page)
    const pt = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] })
    await page.waitForTimeout(450)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    // #542 이모지 → 손그림 SVG(#630): 글자 대신 aria-label·깃발 그림(data-ms-glyph)·남은 수를 그 칸에서 본다.
    const flagged = page.getByRole('button', { name: `${where}: flagged`, exact: true })
    await expect(flagged).toHaveAttribute('data-revealed', 'false')
    await expect(flagged.locator('svg[data-ms-glyph="flag"]')).toHaveCount(1)
    await expect(page.getByRole('button', { name: /: flagged$/ })).toHaveCount(1)
    await expect(page.getByTestId('mines-left')).toHaveText('9')
    // 판을 지우는 버튼: 한 번은 확인 문구, 두 번째에 새 판
    await page.getByRole('button', { name: 'New Game' }).tap()
    await expect(page.getByRole('button', { name: 'Restart?' })).toBeVisible()
    await expect(page.locator('[data-revealed="true"]').first()).toBeVisible()
    await page.getByRole('button', { name: 'Restart?' }).tap()
    await expect(page.locator('[data-revealed="true"]')).toHaveCount(0)
  })
})

test('memory: 두 장 뒤집기 → moves 1', async ({ page }) => {
  await page.goto('/memory-game')
  await expect(page.getByTestId('memory-board')).toBeVisible()
  const cards = page.getByTestId('memory-card')
  await cards.nth(0).click()
  await cards.nth(1).click()
  await expect(page.getByTestId('moves')).toHaveText('1')
})

// #280 정원 기억 리마스터: Math.random=0이면 배치가 [1..7,0,1..7,0] → 쌍은 (i, i+8). 기존 Best 14를 심어 결과에 기록 비교 줄이 붙게 한다.
const memoryInit = () => {
  localStorage.setItem('best:memory-game', '14')
  Math.random = () => 0
}
for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]) {
  test(`memory ${vp.width}×${vp.height}: 판이 첫 화면 안, 꽃길 연속·꽃다발, 결과가 떠도 가로 넘침 0 (#280)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    await page.addInitScript(memoryInit)
    await page.goto('/memory-game')
    const board = page.getByTestId('memory-board')
    await expect(board).toBeVisible()
    await expect(page.getByTestId('best')).toHaveText('14') // 기존 저장값 그대로 읽음
    const layoutW = () => board.evaluate((el) => (el as HTMLElement).offsetWidth)
    const w0 = await layoutW()
    const b = (await board.boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(0)
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const cards = page.getByTestId('memory-card')
    await expect(cards.first().locator('svg[data-art]')).toHaveCount(1)
    for (let i = 0; i < 8; i++) {
      await cards.nth(i).tap()
      await cards.nth(i + 8).tap()
      if (i === 2) await expect(page.getByTestId('memory-streak')).toHaveText(/Bloom streak ×3/)
    }
    await expect(page.getByTestId('game-over')).toBeVisible()
    await expect(page.getByTestId('memory-bouquet').locator('[data-kind]')).toHaveCount(8)
    await expect(page.getByTestId('memory-result')).toContainText('Longest streak 8')
    expect(await page.evaluate(() => localStorage.getItem('best:memory-game'))).toBe('8')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    expect(await layoutW()).toBe(w0)
    await ctx.close()
  })
}

// #277 교훈: 데스크톱 판 크기 불변 — 리마스터 전 1366×768·1440×900 모두 400px(컨테이너 폭)
for (const vp of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
]) {
  test(`memory ${vp.width}×${vp.height} 데스크톱: 판 폭 400px 그대로·가로 넘침 0 (#280)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp })
    const page = await ctx.newPage()
    await page.addInitScript(memoryInit)
    await page.goto('/memory-game')
    const board = page.getByTestId('memory-board')
    await expect(board).toBeVisible()
    const [w, parentW] = await board.evaluate((el) => [(el as HTMLElement).offsetWidth, (el.parentElement as HTMLElement).clientWidth])
    expect(w).toBe(400)
    expect(Math.abs(w - parentW)).toBeLessThanOrEqual(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

test('typing: 입력 시작 → 타이머 동작 + WPM 표시', async ({ page }) => {
  await page.goto('/typing-test')
  const input = page.getByTestId('typing-input')
  await expect(input).toBeVisible()
  // 단어 판을 눌러도 입력칸이 잡힌다(모바일 첫 탭이 단어 쪽이어도 키보드가 뜨게).
  await input.blur()
  await page.getByTestId('typing-words').click()
  await expect(input).toBeFocused()
  await input.fill('hello ')
  await expect.poll(async () => page.getByTestId('typing-timer').textContent(), { timeout: 5_000 }).not.toBe('60')
  await expect(page.getByTestId('wpm')).toBeVisible()
})

// #285 정원 타자 리마스터: Math.random=0이면 단어가 전부 'the'. 기존 Best 42를 심어 저장 호환·기록 비교를 같이 본다.
const typingInit = () => {
  localStorage.setItem('best:typing-test', '42')
  Math.random = () => 0
}
for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]) {
  test(`typing ${vp.width}×${vp.height}: 화단·단어 판·입력칸이 첫 화면 안, 연속 칩·결과 꽃밭, 가로 넘침 0 (#285)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    await page.clock.install()
    await page.addInitScript(typingInit)
    await page.goto('/typing-test')
    const input = page.getByTestId('typing-input')
    await expect(input).toBeVisible()
    await expect(page.getByTestId('best')).toHaveText('42') // 기존 저장값 그대로 읽음
    const area = page.getByTestId('typing-area')
    const w0 = await area.evaluate((el) => (el as HTMLElement).offsetWidth)
    for (const id of ['typing-bed', 'typing-words', 'typing-input']) {
      const b = (await page.getByTestId(id).boundingBox())!
      expect(b.y, id).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height, id).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => scrollY)).toBe(0)
    for (const w of ['the', 'the', 'the', 'xyz', 'the', 'the']) {
      await input.fill(w)
      await input.fill(`${w} `)
    }
    await expect(page.getByTestId('typing-streak')).toHaveText('Bloom streak ×2')
    await expect(page.getByTestId('typing-bed').locator('[data-bloom]')).toHaveCount(5)
    await expect(page.getByTestId('typing-bed').locator('[data-wilt]')).toHaveCount(1)
    await page.clock.runFor(62_000)
    await expect(page.getByTestId('typing-results')).toBeVisible()
    await expect(page.getByTestId('typing-garden').locator('[data-kind]')).toHaveCount(5)
    await expect(page.getByTestId('typing-results')).toContainText('Longest streak 3')
    expect(await page.evaluate(() => localStorage.getItem('best:typing-test'))).toBe('42')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    expect(await area.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(w0)
    await ctx.close()
  })
}

// #277 교훈: 데스크톱 판 크기 불변 — 리마스터 전 1366×768·1440×900 모두 typing-area 672px(max-w-2xl 안쪽)
for (const vp of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
]) {
  test(`typing ${vp.width}×${vp.height} 데스크톱: 판 폭 672px 그대로·입력칸 첫 화면 안·가로 넘침 0 (#285)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp })
    const page = await ctx.newPage()
    await page.addInitScript(typingInit)
    await page.goto('/typing-test')
    await expect(page.getByTestId('typing-input')).toBeVisible()
    for (const id of ['typing-area', 'typing-words', 'typing-input']) {
      expect(await page.getByTestId(id).evaluate((el) => (el as HTMLElement).offsetWidth), id).toBe(672)
    }
    const b = (await page.getByTestId('typing-input').boundingBox())!
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

test('tetris: 로드 → 조작 → 점수판 표시', async ({ page }) => {
  await page.goto('/tetris')
  await expect(page.getByTestId('tetris-board')).toBeVisible()
  await page.keyboard.press('Space') // 하드 드롭
  await expect(page.getByTestId('score')).toBeVisible()
})

test('sliding: 로드 → 타일 15개', async ({ page }) => {
  await page.goto('/sliding-puzzle')
  await expect(page.getByTestId('sliding-board')).toBeVisible()
  await expect(page.locator('[data-testid="sliding-board"] button')).toHaveCount(15)
})

test('breakout: 로드 → 캔버스 + 점수판', async ({ page }) => {
  await page.goto('/breakout')
  await expect(page.getByTestId('breakout-board')).toBeVisible()
  await expect(page.getByTestId('score')).toBeVisible()
})

test('word-guess: 로드 → 보드 + 입력 반영', async ({ page }) => {
  await page.goto('/word-guess')
  await expect(page.getByTestId('wordguess-board')).toBeVisible()
  await page.keyboard.type('crane')
  // 첫 행에 입력한 글자가 나타난다
  await expect(page.getByTestId('wordguess-board')).toContainText('C')
})

test('tic-tac-toe: 로드 → 칸 클릭 → 마크 배치', async ({ page }) => {
  await page.goto('/tic-tac-toe')
  await expect(page.getByTestId('ttt-board')).toBeVisible()
  await page.getByTestId('ttt-cell').first().click()
  await expect(page.getByTestId('ttt-board')).toContainText('X')
})

test('reaction-time: 로드 → 패드 표시', async ({ page }) => {
  await page.goto('/reaction-time')
  await expect(page.getByTestId('reaction-pad')).toBeVisible()
})

test('connect-four: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/connect-four')
  await expect(page.getByTestId('c4-board')).toBeVisible()
})

test('hangman: 로드 → 보드 + 글자 추측', async ({ page }) => {
  await page.goto('/hangman')
  await expect(page.getByTestId('hangman-board')).toBeVisible()
  await page.keyboard.press('e')
  await expect(page.getByTestId('hangman-board')).toBeVisible()
})

test('simon: 로드 → 보드 + 4패드', async ({ page }) => {
  await page.goto('/simon')
  await expect(page.getByTestId('simon-board')).toBeVisible()
  await expect(page.getByTestId('simon-pad')).toHaveCount(4)
})

test('whack-a-mole: 로드 → 보드 + 9홀', async ({ page }) => {
  await page.goto('/whack-a-mole')
  await expect(page.getByTestId('whack-board')).toBeVisible()
  await expect(page.getByTestId('whack-hole')).toHaveCount(9)
})

test('aim-trainer: 로드 → 플레이 영역', async ({ page }) => {
  await page.goto('/aim-trainer')
  await expect(page.getByTestId('aim-area')).toBeVisible()
})

test('sudoku: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/sudoku')
  await expect(page.getByTestId('sudoku-board')).toBeVisible({ timeout: 10_000 })
})

test('rock-paper-scissors: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/rock-paper-scissors')
  await expect(page.getByTestId('rps-board')).toBeVisible()
})

test('pong: 로드 → 캔버스 표시', async ({ page }) => {
  await page.goto('/pong')
  await expect(page.getByTestId('pong-board')).toBeVisible()
})

test('lights-out: 로드 → 25칸', async ({ page }) => {
  await page.goto('/lights-out')
  await expect(page.getByTestId('lightsout-board')).toBeVisible()
  await expect(page.getByTestId('lightsout-cell')).toHaveCount(25)
})

test('mastermind: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/mastermind')
  await expect(page.getByTestId('mastermind-board')).toBeVisible()
})

test('bubble-shooter: 로드 → 캔버스 표시', async ({ page }) => {
  await page.goto('/bubble-shooter')
  await expect(page.getByTestId('bubble-board')).toBeVisible()
})

test('nonogram: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/nonogram')
  await expect(page.getByTestId('nonogram-board')).toBeVisible({ timeout: 10_000 })
})

test('nonogram-bloom: 로드 → 보드·모드 전환·도구·힌트 동작', async ({ page }) => {
  await page.goto('/nonogram-bloom')
  await expect(page.getByTestId('nonogram-bloom-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('nonogram-bloom-canvas')).toBeVisible()
  await page.getByTestId('nonogram-bloom-mode-campaign').click()
  await expect(page.getByTestId('nonogram-bloom-badge')).toContainText('BLOOM 1/100 · 5×5')
  await page.getByTestId('nonogram-bloom-hint').click()
  await expect(page.getByTestId('nonogram-bloom-hint')).toBeDisabled()
})

test('vine-link: 로드 → 보드·모드 전환·힌트 동작', async ({ page }) => {
  await page.goto('/vine-link')
  await expect(page.getByTestId('vine-link-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('vine-link-canvas')).toBeVisible()
  await page.getByTestId('vine-link-mode-campaign').click()
  await expect(page.getByTestId('vine-link-badge')).toContainText('GARDEN 1/100 · 5×5')
  await page.getByTestId('vine-link-hint').click()
  await expect(page.getByTestId('vine-link-hint')).toBeDisabled()
  await expect(page.getByTestId('vine-link-vines')).toContainText('1/5')
})

test('honeycomb-hexa: 로드 → 보드·모드 전환·힌트·배치·실행취소 동작', async ({ page }) => {
  await page.goto('/honeycomb-hexa')
  await expect(page.getByTestId('honeycomb-hexa-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('honeycomb-hexa-canvas')).toBeVisible()
  await page.getByTestId('honeycomb-hexa-mode-campaign').click()
  await expect(page.getByTestId('honeycomb-hexa-badge')).toContainText('LVL 1/100 · 19 HEX')
  await page.getByTestId('honeycomb-hexa-hint').click()
  await expect(page.getByTestId('honeycomb-hexa-toast')).toContainText('Hint: Tray')
  await page.getByTestId('honeycomb-hexa-canvas').focus()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('honeycomb-hexa-undo')).toBeEnabled()
  await page.getByTestId('honeycomb-hexa-undo').click()
  await expect(page.getByTestId('honeycomb-hexa-undo')).toBeDisabled()
})

test('dewdrop-pop: 로드 → 보드·모드 전환·스왑·발사·실행취소 동작', async ({ page }) => {
  await page.goto('/dewdrop-pop')
  await expect(page.getByTestId('dewdrop-pop-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('dewdrop-pop-canvas')).toBeVisible()
  await page.getByTestId('dewdrop-pop-mode-campaign').click()
  await expect(page.getByTestId('dewdrop-pop-badge')).toContainText('LVL 1/100 · Archway')
  await page.getByTestId('dewdrop-pop-swap').click()
  await expect(page.getByTestId('dewdrop-pop-toast')).toContainText('Swapped')
  await page.getByTestId('dewdrop-pop-canvas').focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('dewdrop-pop-undo')).toBeEnabled()
  await page.getByTestId('dewdrop-pop-undo').click()
  await expect(page.getByTestId('dewdrop-pop-undo')).toBeDisabled()
})

test('bloom-cascade: 로드 → 보드·모드 전환·힌트·키보드 스왑·실행취소 동작', async ({ page }) => {
  await page.goto('/bloom-cascade')
  await expect(page.getByTestId('bloom-cascade-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('bloom-cascade-canvas')).toBeVisible()
  await page.getByTestId('bloom-cascade-mode-campaign').click()
  await expect(page.getByTestId('bloom-cascade-badge')).toContainText('LVL 1/100 · Frost Bed')
  await page.getByTestId('bloom-cascade-hint').click()
  await expect(page.getByTestId('bloom-cascade-toast')).toContainText('Hint')
  const hintPair = await page.getByTestId('bloom-cascade-root').getAttribute('data-hint-pair')
  expect(hintPair).toMatch(/^\d,\d,\d,\d$/)
  const [r1, c1, r2, c2] = hintPair!.split(',').map(Number)
  await page.getByTestId('bloom-cascade-canvas').focus()
  // Cursor starts at (3,3); navigate to (r1,c1), select with Space, swap toward (r2,c2)
  for (let i = 0; i < Math.abs(r1 - 3); i++) await page.keyboard.press(r1 < 3 ? 'ArrowUp' : 'ArrowDown')
  for (let i = 0; i < Math.abs(c1 - 3); i++) await page.keyboard.press(c1 < 3 ? 'ArrowLeft' : 'ArrowRight')
  await page.keyboard.press('Space')
  const swapKey = r2 > r1 ? 'ArrowDown' : r2 < r1 ? 'ArrowUp' : c2 > c1 ? 'ArrowRight' : 'ArrowLeft'
  await page.keyboard.press(swapKey)
  await expect(page.getByTestId('bloom-cascade-undo')).toBeEnabled()
  await page.getByTestId('bloom-cascade-undo').click()
  await expect(page.getByTestId('bloom-cascade-undo')).toBeDisabled()
})

test('botanical-mahjong: 로드 → 보드·모드 전환·힌트·키보드 매칭·실행취소·셔플 동작', async ({ page }) => {
  await page.goto('/botanical-mahjong')
  await expect(page.getByTestId('botanical-mahjong-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('botanical-mahjong-canvas')).toBeVisible()
  await page.getByTestId('botanical-mahjong-mode-campaign').click()
  await expect(page.getByTestId('botanical-mahjong-badge')).toContainText('LVL 1/100 · Seedbed')
  await expect(page.getByTestId('botanical-mahjong-tiles')).toHaveText('72t')

  // Request Smart Hint to highlight a guaranteed open pair (idA, idB) and focus cursor on idA
  await page.getByTestId('botanical-mahjong-hint').click()
  await expect(page.getByTestId('botanical-mahjong-toast')).toContainText('Hint:')
  const hintPair = await page.getByTestId('botanical-mahjong-root').getAttribute('data-hint-pair')
  expect(hintPair).toMatch(/^\d+,\d+$/)
  const [, idB] = hintPair!.split(',')

  // Select idA via Space from canvas, cycle Tab until cursor reaches idB, then Space to match!
  await page.getByTestId('botanical-mahjong-canvas').focus()
  await page.keyboard.press('Space')
  for (let step = 0; step < 80; step++) {
    const cur = await page.getByTestId('botanical-mahjong-root').getAttribute('data-cursor-id')
    if (cur === idB) break
    await page.keyboard.press('Tab')
  }
  await page.keyboard.press('Space')

  await expect(page.getByTestId('botanical-mahjong-tiles')).toHaveText('70t')
  await expect(page.getByTestId('botanical-mahjong-undo')).toBeEnabled()
  await page.getByTestId('botanical-mahjong-undo').click()
  await expect(page.getByTestId('botanical-mahjong-tiles')).toHaveText('72t')
  await expect(page.getByTestId('botanical-mahjong-undo')).toBeDisabled()

  // Sunbeam Shuffle & Reveal (1x per board)
  await page.getByTestId('botanical-mahjong-rescue').click()
  await expect(page.getByTestId('botanical-mahjong-rescue')).toBeDisabled()
  await expect(page.getByTestId('botanical-mahjong-rescue-badge')).toHaveText('0×')
})

test('meadow-freecell: 로드 → 보드·모드 전환·힌트·키보드 스마트 이동·실행취소·5th Gold Cell·리셋 동작', async ({ page }) => {
  await page.goto('/meadow-freecell')
  await expect(page.getByTestId('meadow-freecell-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('meadow-freecell-canvas')).toBeVisible()
  await page.getByTestId('meadow-freecell-mode-campaign').click()
  await expect(page.getByTestId('meadow-freecell-badge')).toContainText('LVL 1/100 · Meadow Breeze')
  await expect(page.getByTestId('meadow-freecell-moves')).toHaveText('0m')
  await expect(page.getByTestId('meadow-freecell-root')).toHaveAttribute('data-max-supermove', '5')

  // Smart Hint highlights best legal move
  await page.getByTestId('meadow-freecell-hint').click()
  await expect(page.getByTestId('meadow-freecell-toast')).toContainText('Hint:')

  // Keyboard Arrow from canvas + Space executes Smart Move (moves >= 1)
  await page.getByTestId('meadow-freecell-canvas').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('meadow-freecell-moves')).toHaveText('1m')
  await expect(page.getByTestId('meadow-freecell-undo')).toBeEnabled()

  // Unlock 5th Gold FreeCell Rescue (1x per deal)
  await page.getByTestId('meadow-freecell-rescue').click()
  await expect(page.getByTestId('meadow-freecell-rescue')).toBeDisabled()
  await expect(page.getByTestId('meadow-freecell-rescue-badge')).toHaveText('0×')
  await expect(page.getByTestId('meadow-freecell-root')).toHaveAttribute('data-max-freecells', '5')

  // Undo reverts move cleanly while preserving unlocked 5th Gold FreeCell monotonically
  await page.getByTestId('meadow-freecell-undo').click()
  await expect(page.getByTestId('meadow-freecell-moves')).toHaveText('0m')
  await expect(page.getByTestId('meadow-freecell-undo')).toBeDisabled()
  await expect(page.getByTestId('meadow-freecell-root')).toHaveAttribute('data-max-freecells', '5')
  await expect(page.getByTestId('meadow-freecell-root')).toHaveAttribute('data-rescue-used', 'true')

  // Reset restores fresh 4-FreeCell deal
  await page.getByTestId('meadow-freecell-restart').click()
  await expect(page.getByTestId('meadow-freecell-root')).toHaveAttribute('data-max-freecells', '4')
  await expect(page.getByTestId('meadow-freecell-rescue')).toBeEnabled()
})

test('spider-bloom: 로드 → 보드·모드 전환·힌트·스톡 딜·실행취소·Golden Pocket·리셋 동작', async ({ page }) => {
  await page.goto('/spider-bloom')
  await expect(page.getByTestId('spider-bloom-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('spider-bloom-canvas')).toBeVisible()
  await page.getByTestId('spider-bloom-mode-campaign').click()
  await expect(page.getByTestId('spider-bloom-badge')).toContainText('LVL 1/100 · 1-Suit Emerald')
  await expect(page.getByTestId('spider-bloom-moves')).toHaveText('0m')
  await expect(page.getByTestId('spider-bloom-deal-badge')).toHaveText('5')

  // Smart Hint highlights best legal move
  await page.getByTestId('spider-bloom-hint').click()
  await expect(page.getByTestId('spider-bloom-toast')).toContainText('Hint:')

  // Deal 10 cards from Stock (5 -> 4, moves 0m -> 1m)
  await page.getByTestId('spider-bloom-deal').click()
  await expect(page.getByTestId('spider-bloom-deal-badge')).toHaveText('4')
  await expect(page.getByTestId('spider-bloom-moves')).toHaveText('1m')
  await expect(page.getByTestId('spider-bloom-undo')).toBeEnabled()

  // Unlock Golden Pocket Rescue (1x per deal)
  await page.getByTestId('spider-bloom-rescue').click()
  await expect(page.getByTestId('spider-bloom-rescue')).toBeDisabled()
  await expect(page.getByTestId('spider-bloom-rescue-badge')).toHaveText('0×')
  await expect(page.getByTestId('spider-bloom-root')).toHaveAttribute('data-pocket-enabled', 'true')

  // Undo reverts stock deal cleanly while preserving unlocked Golden Pocket monotonically
  await page.getByTestId('spider-bloom-undo').click()
  await expect(page.getByTestId('spider-bloom-deal-badge')).toHaveText('5')
  await expect(page.getByTestId('spider-bloom-moves')).toHaveText('0m')
  await expect(page.getByTestId('spider-bloom-undo')).toBeDisabled()
  await expect(page.getByTestId('spider-bloom-root')).toHaveAttribute('data-pocket-enabled', 'true')
  await expect(page.getByTestId('spider-bloom-root')).toHaveAttribute('data-rescue-used', 'true')

  // Reset restores fresh locked-pocket deal
  await page.getByTestId('spider-bloom-restart').click()
  await expect(page.getByTestId('spider-bloom-root')).toHaveAttribute('data-pocket-enabled', 'false')
  await expect(page.getByTestId('spider-bloom-rescue')).toBeEnabled()
})

test('meadow-sudoku (Meadow Sudoku): 로드 → 보드·모드 전환·메모·힌트·Sunbeam Reveal·실행취소·리셋 동작', async ({ page }) => {
  await page.goto('/meadow-sudoku')
  await expect(page.getByTestId('meadow-sudoku-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('meadow-sudoku-canvas')).toBeVisible()
  await page.getByTestId('meadow-sudoku-mode-campaign').click()
  await expect(page.getByTestId('meadow-sudoku-badge')).toContainText('LVL 1/100 · Gentle')
  await expect(page.getByTestId('meadow-sudoku-mistakes')).toHaveText('0 err')

  // Smart Logic Hint explains exact human deduction without mutating board
  await page.getByTestId('meadow-sudoku-hint').click()
  await expect(page.getByTestId('meadow-sudoku-toast')).toContainText('Hint:')

  // Notes mode toggles pencil marks on the selected open cell
  await page.getByTestId('meadow-sudoku-notes').click()
  await expect(page.getByTestId('meadow-sudoku-root')).toHaveAttribute('data-notes-mode', 'true')
  await page.getByTestId('meadow-sudoku-num-1').click()
  await expect(page.getByTestId('meadow-sudoku-root')).toHaveAttribute('data-selected-notes', '1')
  await expect(page.getByTestId('meadow-sudoku-undo')).toBeEnabled()

  // Turn Notes OFF and trigger Sunbeam Reveal (1x per board)
  await page.getByTestId('meadow-sudoku-notes').click()
  await page.getByTestId('meadow-sudoku-sunbeam').click()
  await expect(page.getByTestId('meadow-sudoku-sunbeam')).toBeDisabled()
  await expect(page.getByTestId('meadow-sudoku-sunbeam-badge')).toHaveText('0×')
  await expect(page.getByTestId('meadow-sudoku-root')).toHaveAttribute('data-rescue-used', 'true')
  await expect(page.getByTestId('meadow-sudoku-root')).toHaveAttribute('data-revealed-count', '1')

  // Reset restores fresh board with Sunbeam Reveal re-enabled
  await page.getByTestId('meadow-sudoku-restart').click()
  await expect(page.getByTestId('meadow-sudoku-root')).toHaveAttribute('data-rescue-used', 'false')
  await expect(page.getByTestId('meadow-sudoku-sunbeam')).toBeEnabled()
})

test('clover-klondike (Clover Klondike): 로드 → 보드·모드 전환·스톡 드로우·힌트·골든 포켓·실행취소·리셋 동작', async ({ page }) => {
  await page.goto('/clover-klondike')
  await expect(page.getByTestId('clover-klondike-root')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('clover-klondike-canvas')).toBeVisible()
  await page.getByTestId('clover-klondike-mode-campaign').click()
  await expect(page.getByTestId('clover-klondike-badge')).toContainText('LVL 1/100 · Sunlit Meadow')
  await expect(page.getByTestId('clover-klondike-draw-pill')).toHaveText('Draw-1')
  await expect(page.getByTestId('clover-klondike-foundations')).toHaveText('0/52')

  // Smart Hint explains next move in dedicated status strip
  await page.getByTestId('clover-klondike-hint').click()
  await expect(page.getByTestId('clover-klondike-toast')).toContainText('Hint:')

  // Draw Stock moves 1 card to Waste (24 -> 23) and enables Undo
  await page.getByTestId('clover-klondike-draw').click()
  await expect(page.getByTestId('clover-klondike-draw-badge')).toHaveText('23')
  await expect(page.getByTestId('clover-klondike-undo')).toBeEnabled()

  // Unlock 1x Golden Pocket -> stays monotonically unlocked across Undo
  await page.getByTestId('clover-klondike-rescue').click()
  await expect(page.getByTestId('clover-klondike-rescue')).toBeDisabled()
  await expect(page.getByTestId('clover-klondike-rescue-badge')).toHaveText('0×')
  await expect(page.getByTestId('clover-klondike-root')).toHaveAttribute('data-rescue-used', 'true')
  await expect(page.getByTestId('clover-klondike-root')).toHaveAttribute('data-pocket-enabled', 'true')

  // Undo restores Stock back to 24 while keeping Golden Pocket monotonically unlocked
  await page.getByTestId('clover-klondike-undo').click()
  await expect(page.getByTestId('clover-klondike-draw-badge')).toHaveText('24')
  await expect(page.getByTestId('clover-klondike-root')).toHaveAttribute('data-rescue-used', 'true')
  await expect(page.getByTestId('clover-klondike-rescue')).toBeDisabled()

  // Reset restores fresh deal with Golden Pocket re-enabled
  await page.getByTestId('clover-klondike-restart').click()
  await expect(page.getByTestId('clover-klondike-root')).toHaveAttribute('data-rescue-used', 'false')
  await expect(page.getByTestId('clover-klondike-rescue')).toBeEnabled()
})

test('meadow-2048 (Meadow 2048): 로드 → 보드·3모드 전환·키보드 슬라이드·힌트·실행취소·선빔 프룬·리셋 동작', async ({ page }) => {
  await page.goto('/meadow-2048')
  const root = page.getByTestId('meadow-2048-root')
  await expect(root).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('meadow-2048-canvas')).toBeVisible()
  await expect(root).toHaveAttribute('data-mode', 'daily')

  // Switch to Campaign (Level 1 Meadow) & Endless (4x4), then back to Campaign
  await page.getByTestId('meadow-2048-mode-campaign').click()
  await expect(page.getByTestId('meadow-2048-badge')).toContainText('LVL 1/100 · Meadow')
  await expect(root).toHaveAttribute('data-grid', '4x4')

  await page.getByTestId('meadow-2048-mode-endless').click()
  await expect(page.getByTestId('meadow-2048-badge')).toContainText('CLASSIC ENDLESS · 4×4')
  await page.getByTestId('meadow-2048-mode-campaign').click()

  // Smart Hint renders in dedicated status strip strictly below canvas
  await page.getByTestId('meadow-2048-hint').click()
  await expect(page.getByTestId('meadow-2048-toast')).toContainText('Hint:')

  // Slide from keyboard (Arrow keys directly from document.body) -> increments moves & enables Undo
  const sigBefore = await root.getAttribute('data-board-sig')
  let moved = false
  for (const key of ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp']) {
    await page.keyboard.press(key)
    const m = Number(await root.getAttribute('data-moves'))
    if (m >= 1) {
      moved = true
      break
    }
  }
  expect(moved).toBe(true)
  await expect(page.getByTestId('meadow-2048-undo')).toBeEnabled()
  await expect(page.getByTestId('meadow-2048-undo-badge')).toHaveText('1')

  // Undo restores exact starting board signature
  await page.getByTestId('meadow-2048-undo').click()
  await expect(root).toHaveAttribute('data-moves', '0')
  await expect(root).toHaveAttribute('data-board-sig', sigBefore!)

  // 1x Sunbeam Prune clears lowest tiles & latches rescueUsed monotonically across subsequent Undo
  await page.getByTestId('meadow-2048-sunbeam').click()
  await expect(root).toHaveAttribute('data-rescue-used', 'true')
  await expect(page.getByTestId('meadow-2048-sunbeam')).toBeDisabled()
  await expect(page.getByTestId('meadow-2048-sunbeam-badge')).toHaveText('0×')

  // Reset restores fresh Level 1 board with Sunbeam Prune re-enabled
  await page.getByTestId('meadow-2048-restart').click()
  await expect(root).toHaveAttribute('data-rescue-used', 'false')
  await expect(page.getByTestId('meadow-2048-sunbeam')).toBeEnabled()
  await expect(page.getByTestId('meadow-2048-sunbeam-badge')).toHaveText('1×')
})

test('sokoban: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/sokoban')
  await expect(page.getByTestId('sokoban-board')).toBeVisible()
})

test('dots-and-boxes: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/dots-and-boxes')
  await expect(page.getByTestId('dab-board')).toBeVisible()
})

test('flappy: 로드 → 캔버스 표시', async ({ page }) => {
  await page.goto('/flappy')
  await expect(page.getByTestId('flappy-board')).toBeVisible()
})

test('checkers: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/checkers')
  await expect(page.getByTestId('checkers-board')).toBeVisible()
})

test('maze: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/maze')
  await expect(page.getByTestId('maze-board')).toBeVisible({ timeout: 10_000 })
})

test('number-memory: 로드 → 영역 표시', async ({ page }) => {
  await page.goto('/number-memory')
  await expect(page.getByTestId('numbermemory-board')).toBeVisible()
})

test('word-search: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/word-search')
  await expect(page.getByTestId('wordsearch-board')).toBeVisible({ timeout: 10_000 })
})

test('reversi: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/reversi')
  await expect(page.getByTestId('reversi-board')).toBeVisible()
})

test('gem-match: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/gem-match')
  await expect(page.getByTestId('gemmatch-board')).toBeVisible({ timeout: 10_000 })
})

test('space-shooter: 로드 → 캔버스 표시', async ({ page }) => {
  await page.goto('/space-shooter')
  await expect(page.getByTestId('space-board')).toBeVisible()
})

test('tower-stack: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/tower-stack')
  await expect(page.getByTestId('stack-board')).toBeVisible()
})

test('prospector: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/prospector')
  await expect(page.getByTestId('prospector-board')).toBeVisible()
})

test('zero-hour: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/zero-hour')
  await expect(page.getByTestId('zero-hour-board')).toBeVisible()
})

test('overload: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/overload')
  await expect(page.getByTestId('overload-board')).toBeVisible()
})

test('ricochet: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/ricochet')
  await expect(page.getByTestId('ricochet-board')).toBeVisible()
})

test('stackpot: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/stackpot')
  await expect(page.getByTestId('stackpot-board')).toBeVisible()
})

test('flywheel: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/flywheel')
  await expect(page.getByTestId('flywheel-board')).toBeVisible()
})

test('ripple: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/ripple')
  await expect(page.getByTestId('ripple-board')).toBeVisible()
})

test('ticker: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/ticker')
  await expect(page.getByTestId('ticker-board')).toBeVisible()
})

test('overfold: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/overfold')
  await expect(page.getByTestId('overfold-board')).toBeVisible({ timeout: 10_000 })
})

test('splice: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/splice')
  await expect(page.getByTestId('splice-board')).toBeVisible({ timeout: 10_000 })
})

test('quarry: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/quarry')
  await expect(page.getByTestId('quarry-board')).toBeVisible()
})

test('latch: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/latch')
  await expect(page.getByTestId('latch-board')).toBeVisible()
})

test('decant: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/decant')
  await expect(page.getByTestId('decant-board')).toBeVisible()
})

test('backspace: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/backspace')
  await expect(page.getByTestId('backspace-board')).toBeVisible()
})

test('duplex: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/duplex')
  await expect(page.getByTestId('duplex-board')).toBeVisible()
})

// 로컬 정적 서버(serve out)에는 Worker의 /api/leaderboard가 없다. 응답이 없으면
// 컴포넌트가 스스로를 숨기므로(available=false), 보드를 렌더시키려면 API를 목킹한다.
async function mockLeaderboardApi(page: import('@playwright/test').Page) {
  await page.route('**/api/leaderboard**', (route) =>
    route.fulfill({ json: { week: '2026-W29', top: [] } }),
  )
}

test('decant: 리더보드가 best 점수를 읽는다 (레거시 JSON 저장분 포함)', async ({ page }) => {
  // decant는 한때 best:decant에 {score, daily} JSON을 넣었다. 리더보드는 그 키를
  // Number()로 읽으므로 마이그레이션이 없으면 점수가 0이 되어 제출이 막힌다.
  await mockLeaderboardApi(page)
  await page.addInitScript(() => {
    localStorage.setItem(
      'best:decant',
      JSON.stringify({ score: 1234, daily: { lastDate: '2026-07-15', streak: 3 } }),
    )
  })
  await page.goto('/decant')
  await expect(page.getByTestId('decant-board')).toBeVisible()
  await expect(page.getByRole('button', { name: /Submit Score 1,234/ })).toBeVisible()
  // 연속 기록은 전용 키로 옮겨가고 best는 숫자로 정규화된다.
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('best:decant')))
    .toBe('1234')
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('decant:daily')))
    .toContain('"streak":3')
})

test('ticker: 리더보드가 살아 있다 (레거시 blob 저장분 포함)', async ({ page }) => {
  // ticker/zero-hour는 best:<slug>에 통계 blob을 통째로 넣어 리더보드가 Number()→NaN이
  // 되면서 제출 버튼이 영구히 뜨지 않았다. 28개 보드 중 2개가 영원히 빈 보드였다.
  await mockLeaderboardApi(page)
  await page.addInitScript(() => {
    localStorage.setItem('best:ticker', JSON.stringify({ bestW: 4200, bestStreak: 5, streak: 2 }))
  })
  await page.goto('/ticker')
  await expect(page.getByRole('button', { name: /Submit Worth 4,200/ })).toBeVisible()
  // 기록은 숫자로 정규화되고 통계는 전용 키로 옮겨간다.
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('best:ticker'))).toBe('4200')
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('best:ticker:stats')))
    .toContain('"bestStreak":5')
})

test('zero-hour: 리더보드가 살아 있다 (레거시 blob 저장분 포함)', async ({ page }) => {
  await mockLeaderboardApi(page)
  await page.addInitScript(() => {
    localStorage.setItem('best:zero-hour', JSON.stringify({ score: 3300, chain: 7 }))
  })
  await page.goto('/zero-hour')
  await expect(page.getByRole('button', { name: /Submit Score 3,300/ })).toBeVisible()
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('best:zero-hour')))
    .toBe('3300')
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('best:zero-hour:stats')))
    .toContain('"chain":7')
})

test('backspace: 리더보드 제출 UI가 붙어 있다', async ({ page }) => {
  await mockLeaderboardApi(page)
  await page.addInitScript(() => localStorage.setItem('best:backspace', '567'))
  await page.goto('/backspace')
  await expect(page.getByRole('button', { name: /Submit Score 567/ })).toBeVisible()
})

test('2048-animals: 리더보드 제출 UI가 붙어 있다', async ({ page }) => {
  await mockLeaderboardApi(page)
  await page.addInitScript(() => localStorage.setItem('best:2048-animals', '890'))
  await page.goto('/2048-animals')
  await expect(page.getByRole('button', { name: /Submit Score 890/ })).toBeVisible()
})

test('overdub: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/overdub')
  await expect(page.getByTestId('overdub-board')).toBeVisible()
})

test('cleave: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/cleave')
  await expect(page.getByTestId('cleave-board')).toBeVisible()
})

test('umbra: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/umbra')
  await expect(page.getByTestId('umbra-board')).toBeVisible()
})

test('fuse: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/fuse')
  await expect(page.getByTestId('fuse-board')).toBeVisible()
})

test('polytap: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/polytap')
  await expect(page.getByTestId('polytap-board')).toBeVisible()
})

test('polytap: 키 입력 경로가 크래시 없이 돈다', async ({ page }) => {
  // 빌드 에이전트가 브라우저 확인을 못 했다고 명시적으로 보고했다. 입력 경로
  // (Space 시작 → F/J 탭)가 렌더 중에 죽지 않는지만이라도 e2e로 고정한다.
  await page.goto('/polytap')
  await expect(page.getByTestId('polytap-board')).toBeVisible()
  await page.getByTestId('polytap-board').press('Space')
  await page.keyboard.press('f')
  await page.keyboard.press('j')
  await expect(page.getByTestId('polytap-board')).toBeVisible()
})

test('deepdive: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/deepdive')
  await expect(page.getByTestId('deepdive-board')).toBeVisible()
})

test('sonar: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/sonar')
  await expect(page.getByTestId('sonar-board')).toBeVisible()
})

test('handful: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/handful')
  await expect(page.getByTestId('handful-board')).toBeVisible()
})

test('flapjack: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/flapjack')
  await expect(page.getByTestId('flapjack-board')).toBeVisible()
})

test('interlock: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/interlock')
  await expect(page.getByTestId('interlock-board')).toBeVisible()
})

test('clusters: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/clusters')
  await expect(page.getByTestId('clusters-board')).toBeVisible()
})

test('quadle: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/quadle')
  await expect(page.getByTestId('quadle-board')).toBeVisible()
})

test('equate: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/equate')
  await expect(page.getByTestId('equate-board')).toBeVisible()
})

test('reactor: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/reactor')
  await expect(page.getByTestId('reactor-board')).toBeVisible()
})

test('solitaire: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/solitaire')
  await expect(page.getByTestId('solitaire-board')).toBeVisible()
})

test('freecell: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/freecell')
  await expect(page.getByTestId('freecell-board')).toBeVisible()
})

test('spider: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/spider')
  await expect(page.getByTestId('spider-board')).toBeVisible()
})

test('pyramid: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/pyramid')
  await expect(page.getByTestId('pyramid-board')).toBeVisible()
})

test('tripeaks: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/tripeaks')
  await expect(page.getByTestId('tripeaks-board')).toBeVisible()
})

test('mahjong: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/mahjong')
  await expect(page.getByTestId('mahjong-board')).toBeVisible()
})

test('chess: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/chess')
  await expect(page.getByTestId('chess-board')).toBeVisible()
})

test('golf-solitaire: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/golf-solitaire')
  await expect(page.getByTestId('golf-solitaire-board')).toBeVisible()
})

test('dominoes: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/dominoes')
  await expect(page.getByTestId('dominoes-board')).toBeVisible()
})

test('jigsaw: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/jigsaw')
  await expect(page.getByTestId('jigsaw-board')).toBeVisible()
})

test('yukon-solitaire: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/yukon-solitaire')
  await expect(page.getByTestId('yukon-solitaire-board')).toBeVisible()
})

test('gomoku: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/gomoku')
  await expect(page.getByTestId('gomoku-board')).toBeVisible()
})

test('게임 페이지: 목표 한 줄이 보드 위에 노출된다', async ({ page }) => {
  await page.goto('/clusters')
  await expect(page.getByTestId('objective')).toBeVisible()
})

test('게임 페이지: 언어독립 조작 글리프가 목표 배너에 붙는다', async ({ page }) => {
  await page.goto('/snake') // arrows
  await expect(page.getByTestId('controls-glyph')).toHaveText('↑↓←→')
  await page.goto('/minesweeper') // tap
  await expect(page.getByTestId('controls-glyph')).toHaveText('👆')
})

test('게임 페이지: DailyDock 리턴 훅(streak+퀘스트+카운트다운)', async ({ page }) => {
  await page.goto('/clusters')
  await expect(page.getByTestId('daily-dock')).toBeVisible()
  await expect(page.getByTestId('dock-countdown')).toBeVisible()
})

test('게임 페이지: 리액션 클릭 시 카운트가 오르고 재클릭이 막힌다', async ({ page }) => {
  // 로컬 정적 서버(serve out)에는 Worker의 /api/reaction(s)가 없다 — 리더보드와 같은 이유로
  // API를 목킹해야 컴포넌트가 스스로를 숨기지 않는다.
  await page.route('**/api/reactions**', (route) =>
    route.fulfill({ json: { counts: { '🔥': 0, '😂': 0, '😭': 0, '💀': 0 } } }),
  )
  await page.route('**/api/reaction', (route) =>
    route.fulfill({ json: { counts: { '🔥': 1, '😂': 0, '😭': 0, '💀': 0 } } }),
  )
  await page.goto('/snake')
  const fireBtn = page.getByRole('button', { name: 'React with 🔥' })
  await expect(fireBtn).toBeVisible()
  await expect(fireBtn).toContainText('0')
  await fireBtn.click()
  await expect(fireBtn).toContainText('1')
  await expect(fireBtn).toBeDisabled()
})

test('게임 페이지: 댓글을 남기면 목록에 바로 나타난다', async ({ page }) => {
  // 리액션과 같은 이유로 /api/comments(s)를 목킹한다.
  await page.route('**/api/comments**', (route) =>
    route.fulfill({ json: { comments: [] } }),
  )
  await page.route('**/api/comment', (route) =>
    route.fulfill({ json: { comments: [{ name: 'Anon', text: 'great game', createdAt: 1 }] } }),
  )
  await page.goto('/snake')
  // 0건은 접힌 한 줄(#730): 빈 상태 문구 없이 버튼 하나 → 누르면 폼
  const open = page.getByRole('button', { name: 'Leave a comment' })
  await expect(open).toBeVisible()
  await expect(page.getByText('No comments yet')).toHaveCount(0)
  await open.click()
  await page.getByLabel('Your comment').fill('great game')
  await page.getByRole('button', { name: 'Post' }).click()
  await expect(page.getByText('great game')).toBeVisible()
  await expect(page.getByLabel('Your comment')).toHaveValue('')
})

test('pinwheel: 마우스 클릭으로 핀이 꽂힌다', async ({ page }) => {
  // 셀의 onFocus가 핀을 꽂고 onClick 토글이 곧바로 해제해 마우스로는 플레이가
  // 불가능했다. 실제 마우스 클릭은 포커스를 유발하므로 이 경로를 고정한다.
  await page.goto('/pinwheel')
  await expect(page.getByTestId('pinwheel-board')).toBeVisible()
  const before = await page.getByTestId('pinwheel-board').innerHTML()
  await page.getByTestId('cell').nth(24).click()
  const spin = page.getByRole('button', { name: /Spin CW/ })
  await expect(spin).toBeEnabled()
  await spin.click()
  await expect(page.getByTestId('moves')).toHaveText('1')
  expect(before).not.toBe(await page.getByTestId('pinwheel-board').innerHTML())
})

test('pinwheel: 키보드만으로 격자에 진입할 수 있다', async ({ page }) => {
  // 핀이 없으면 모든 셀이 tabIndex -1이라 키보드 사용자는 진입조차 못 했다.
  await page.goto('/pinwheel')
  await expect(page.getByTestId('pinwheel-board')).toBeVisible()
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'cell')) break
  }
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('cell')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: /Spin CW/ })).toBeEnabled()
})

// 엔드리스 게임은 신기록이 유일한 보상 순간인데 7종이 패배 오버레이만 띄우고 있었다.
// 함정: 죽는 시점엔 best가 이미 갱신돼 score와 같으므로 비교로는 판정할 수 없다 —
// 경신 지점에서 세운 ref 플래그로 판정한다. 아래 두 테스트가 양성/오탐을 함께 고정한다.
test('backspace: 신기록으로 끝나면 New best 축하', async ({ page }) => {
  await page.goto('/backspace')
  await expect(page.getByTestId('backspace-board')).toBeVisible()
  await page.getByTestId('backspace-board').click({ force: true }) // 조작 구역 오버레이가 캔버스 위를 덮는다(같은 좌표를 누름)
  await page.keyboard.down('Space') // 되감기 미터를 비워 다음 충돌이 치명타가 되게
  await page.waitForTimeout(4000)
  await page.keyboard.up('Space')
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('game-over')).toContainText('New best!')
})

test('backspace: 기록을 못 넘으면 Game over (ref 플래그 오탐 방지)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('best:backspace', '999999'))
  await page.goto('/backspace')
  await expect(page.getByTestId('backspace-board')).toBeVisible()
  await page.getByTestId('backspace-board').click({ force: true }) // 조작 구역 오버레이가 캔버스 위를 덮는다(같은 좌표를 누름)
  await page.keyboard.down('Space')
  await page.waitForTimeout(4000)
  await page.keyboard.up('Space')
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('game-over')).toContainText('Game over')
  await expect(page.getByTestId('game-over')).not.toContainText('New best')
})

test('snake: 기록을 못 넘으면 Game over + Best 표시', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('best:snake', '999'))
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('game-over')).toContainText('Game over')
  await expect(page.getByTestId('game-over')).toContainText('Best: 999')
})

test('홈: Daily 필터가 Daily 모드 게임만 보여준다', async ({ page }) => {
  // Daily는 재방문 훅인데 그전엔 홈에서 찾을 경로가 0개였다.
  // gameMeta의 daily 표시와 실제 게임의 Daily 모드 구현이 어긋나면 여기서 깨진다.
  await page.goto('/')
  await page.getByRole('button', { name: 'Daily', exact: true }).click()
  // TodayBoard/RecentlyPlayed도 게임 카드를 그리므로 브라우저 결과 그리드로 좁힌다.
  const titles = await page.getByTestId('browse-results').locator('a:has(h3) h3').allInnerTexts()
  expect(titles.sort()).toEqual(
    ['Acorn Hop', 'Plop Landing', 'Bankshot', 'Beatline', 'Bearing', 'Bloom Cascade', 'Botanical Mahjong', 'Clover Klondike', 'Clusters', 'Dead Level', 'Decant', 'Deepdive', 'Dewdrop Pop', 'Duplex', 'Equate', 'Falling Blocks', 'Fence Garden', 'Flapjack', 'Gravwell', 'Grasp', 'Halve It', 'Handful', 'Hogline', 'Honeycomb Hexa', 'Hunch', 'Interlock', 'Loopgrid', 'Meadow 2048', 'Meadow FreeCell', 'Meadow Peaks', 'Meadow Sudoku', 'Moss Isle', 'Nectar Pour', 'Nonogram Bloom', 'Overfold', 'Petal Stack', 'Prismbox', 'Quadle', 'Quarry', 'Recoil', 'Ricochet', 'Slime Slide', 'Snake', 'Sonar', 'Spider Bloom', 'Splice', 'Sprout Sums', 'Stackpot', 'Strata', 'Tile Bloom', 'True Hue', 'Turntile', 'Unblock', 'Vine Link', 'Word Guess'].sort(),
  )
})

// R4: 예전 '최신 출시' 카드(최신 3종 = 정원 오리지널)는 히어로 오늘 호 카드 + Originals 목차로 바뀌었다.
// 같은 뜻 — 최신 오리지널이 홈 위쪽(안내판·씨앗 도서관보다 위)에 있고 눌러서 게임으로 간다.
test('홈: 오리지널 목차가 히어로 아래 위쪽에 있고 게임으로 이동한다(R4)', async ({ page }) => {
  await page.goto('/')
  const toc = page.getByTestId('originals-toc')
  await expect(toc).toBeVisible()
  const box = await toc.boundingBox()
  const board = await page.locator('main nav[aria-label="Explore games"]').boundingBox()
  const library = await page.locator('#all-games').boundingBox()
  expect(box!.y).toBeLessThan(board!.y)
  expect(box!.y).toBeLessThan(library!.y)
  // #643: 히어로 카드가 꽃담을 먼저 권하므로 Slime Slide도 목차에 든다(정원 세 섬)
  await expect(toc.getByRole('link')).toHaveCount(3)
  await expect(page.getByTestId('toc-status-slime-slide')).toHaveText('Unplayed')
  await expect(page.getByTestId('toc-status-plop-landing')).toHaveText('Unplayed')
  await toc.getByRole('link', { name: /Plop Landing/ }).click()
  await expect(page).toHaveURL(/\/plop-landing\?ref=home-toc$/)
})

test('홈(R4): 헤더 검색 → 2048 입력 → 2048 페이지 진입', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/leaderboards')
  await page.getByRole('link', { name: 'Search games' }).first().click()
  await expect(page).toHaveURL(/\/#search$/)
  const input = page.getByRole('searchbox', { name: 'Search games' })
  await expect(input).toBeFocused()
  await input.fill('2048')
  const results = page.getByTestId('browse-results')
  await expect(results.locator('h3')).toContainText(['2048'])
  // 390에선 카드 설명이 숨겨져 링크 이름 = 제목
  await results.getByRole('link', { name: '2048', exact: true }).click()
  await expect(page).toHaveURL(/\/2048$/)
  await expect(page.getByTestId('board')).toBeVisible()
})

test('홈(R4): Show all을 안 눌러도 전 게임 링크가 HTML에 있다(접힌 건 24개 뒤)', async ({ page, request }) => {
  const html = await (await request.get('/')).text()
  const slugs = [...html.matchAll(/data-testid="library-grid"[\s\S]*?<\/ul>/g)][0]?.[0] ?? ''
  const hrefs = new Set([...slugs.matchAll(/href="\/([a-z0-9-]+)"/g)].map((m) => m[1]))
  await page.goto('/')
  const total = Number((await page.getByTestId('library-toggle').innerText()).match(/\d+/)![0])
  expect(total).toBeGreaterThanOrEqual(113)
  expect(hrefs.size).toBe(total)
  // 화면에는 24개만, 링크는 전부 DOM에
  const grid = page.getByTestId('library-grid')
  await expect(grid.locator('li:visible')).toHaveCount(24)
  await expect(grid.locator('li')).toHaveCount(total)
  await page.getByTestId('library-toggle').click()
  await expect(grid.locator('li:visible')).toHaveCount(total)
})

test('홈(오너 11-20): 390은 씨앗 도서관 기본 12개(카테고리별 3), 링크는 전부 DOM, Show all로 편다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const grid = page.getByTestId('library-grid')
  const total = Number((await page.getByTestId('library-toggle').innerText()).match(/\d+/)![0])
  expect(total).toBeGreaterThanOrEqual(113)
  await expect(grid.locator('li:visible')).toHaveCount(12)
  await expect(grid.locator('li')).toHaveCount(total)
  await expect(grid.locator('li a[href^="/"]')).toHaveCount(total)
  await page.getByTestId('library-toggle').click()
  await expect(grid.locator('li:visible')).toHaveCount(total)
  await page.getByTestId('library-toggle').click()
  await expect(grid.locator('li:visible')).toHaveCount(12)
  // md(768) 경계: 767까지 12개, 768부터 24개
  await page.setViewportSize({ width: 767, height: 900 })
  await expect(grid.locator('li:visible')).toHaveCount(12)
  await page.setViewportSize({ width: 768, height: 900 })
  await expect(grid.locator('li:visible')).toHaveCount(24)
})

test('홈(R4): 내부 링크가 R3 기준(전체 168 / 고유 경로 127)보다 줄지 않는다', async ({ request }) => {
  const html = (await (await request.get('/')).text()).replace(/<script[\s\S]*?<\/script>/g, '')
  const hrefs = [...html.matchAll(/<a\b[^>]*?href="(\/[^"]*)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('//'))
  const paths = new Set(hrefs.map((h) => h.split(/[?#]/)[0] || '/'))
  expect(hrefs.length).toBeGreaterThanOrEqual(168)
  expect(paths.size).toBeGreaterThanOrEqual(127)
  for (const p of ['/daily', '/collections', '/guides', '/leaderboards', '/collection/original-games', '/about', '/privacy', '/terms', '/contact']) {
    expect(paths.has(p), p).toBe(true)
  }
})

test('홈(R4): 4선반 수 합계 = 전체 게임 수, 각 행은 /category로', async ({ page }) => {
  await page.goto('/')
  const counts = (await page.getByTestId('shelf-count').allInnerTexts()).map((t) => parseInt(t, 10))
  expect(counts).toHaveLength(4)
  const total = Number((await page.getByTestId('library-toggle').innerText()).match(/\d+/)![0])
  expect(counts.reduce((a, b) => a + b, 0)).toBe(total)
  for (const c of ['puzzle', 'arcade', 'classic', 'skill']) {
    await expect(page.getByTestId(`shelf-${c}`)).toHaveAttribute('href', `/category/${c}`)
  }
  // 광고 꺼진 빌드(adsenseEnabled false): 빈 광고 박스 0
  await expect(page.locator('[data-testid="home-ad"], ins.adsbygoogle')).toHaveCount(0)
})

test('홈(R4): 하트·필터 칩 44px(bugs Q2), My games 필터가 즐겨찾기를 보여준다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const chip = page.getByRole('button', { name: 'Daily', exact: true })
  expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const heart = page.getByRole('button', { name: 'Add Snake to My Games' })
  const hb = (await heart.boundingBox())!
  expect(hb.height).toBeGreaterThanOrEqual(44)
  expect(hb.width).toBeGreaterThanOrEqual(44)
  await heart.click()
  await page.getByRole('button', { name: /My games/ }).click()
  await expect(page.getByTestId('browse-results').locator('h3')).toHaveText(['Snake'])
})

test('leaderboards: 허브 페이지 로드', async ({ page }) => {
  await page.goto('/leaderboards')
  await expect(page.getByRole('heading', { name: 'Leaderboards', level: 1 })).toBeVisible()
})

test('flow: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/flow')
  await expect(page.getByTestId('flow-board')).toBeVisible()
})

test('unblock: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/unblock')
  await expect(page.getByTestId('unblock-board')).toBeVisible()
})

// #287 정원 길 트기 리마스터: 기존 저장값(레벨 1·2 기록, 깬 수 2)을 심어 저장 호환·정원 지도를 같이 본다.
// 레벨 1 'First Steps'는 A를 한 칸 내리고 무당벌레를 끝까지 = par 2 → 꽃 3송이.
const unblockInit = () => {
  localStorage.setItem('unblock:progress', JSON.stringify({ best: { 0: 2, 1: 5 }, cur: 0 }))
  localStorage.setItem('best:unblock', '2')
}
async function unblockSolveFirst(page: import('@playwright/test').Page) {
  await page.locator('[data-block="A"]').click()
  await page.getByLabel('Cell row 5 column 4').click({ force: true })
  await page.getByTestId('target-block').click()
  await page.getByLabel('Cell row 3 column 6').click({ force: true })
  await expect(page.getByTestId('game-over')).toBeVisible()
}
for (const vp of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]) {
  test(`unblock ${vp.width}×${vp.height}: 판·Undo 첫 화면 안, 정원 지도·꽃 평가, 깬 뒤에도 가로 넘침 0 (#287)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    await page.addInitScript(unblockInit)
    await page.goto('/unblock')
    const board = page.getByTestId('unblock-board')
    await expect(page.getByTestId('target-block')).toBeVisible()
    await expect(page.getByTestId('solved')).toHaveText('2') // 기존 저장값 그대로
    const w0 = await board.evaluate((el) => (el as HTMLElement).offsetWidth)
    for (const id of ['unblock-board', 'undo']) {
      const b = (await page.getByTestId(id).boundingBox())!
      expect(b.y, id).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height, id).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => scrollY)).toBe(0)
    // 레벨 선택: 글자 16px(iOS 확대 방지)·높이 44px 이상
    const sel = page.getByTestId('level-select')
    expect(await sel.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px')
    expect((await sel.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    const map = page.getByTestId('garden-map')
    await expect(map.locator('[data-plot]')).toHaveCount(42)
    await expect(map.locator('[data-plot="1"]')).toHaveAttribute('data-bloom', '3')
    await expect(map.locator('[data-plot="2"]')).toHaveAttribute('data-bloom', '1')
    await unblockSolveFirst(page)
    await expect(page.getByTestId('bloom-rating')).toHaveAttribute('data-rating', '3')
    await page.waitForTimeout(600) // 무당벌레가 문 밖으로 나가는 연출이 끝난 뒤
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    expect(await board.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(w0)
    expect(await page.evaluate(() => localStorage.getItem('best:unblock'))).toBe('2')
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('unblock:progress')))!)).toEqual({ best: { 0: 2, 1: 5 }, cur: 0 })
    await ctx.close()
  })
}

// #277 교훈: 데스크톱 판 크기 불변 — 리마스터 전 1366×768·1440×900 모두 unblock-board 452px.
for (const vp of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
]) {
  test(`unblock ${vp.width}×${vp.height} 데스크톱: 판 폭 452px 그대로·판 첫 화면 안·가로 넘침 0 (#287)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp })
    const page = await ctx.newPage()
    await page.addInitScript(unblockInit)
    await page.goto('/unblock')
    const board = page.getByTestId('unblock-board')
    await expect(page.getByTestId('target-block')).toBeVisible()
    expect(await board.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(452)
    const b = (await board.boundingBox())!
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await unblockSolveFirst(page)
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

// #299 오늘의 정원: 시계를 2026-12-01 12:00 UTC(풀 0번 판)로 고정하고, 엔진 최단 풀이를 탭으로 그대로 둔다.
for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`unblock ${vp.width}×${vp.height} 오늘의 정원: Daily 버튼·판 첫 화면 안, 풀면 연속 1·기존 저장 그대로·가로 넘침 0 (#299)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'))
    await page.addInitScript(unblockInit)
    await page.goto('/unblock')
    await expect(page.getByTestId('target-block')).toBeVisible()
    for (const id of ['daily-toggle', 'unblock-board']) {
      const b = (await page.getByTestId(id).boundingBox())!
      expect(b.y, id).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height, id).toBeLessThanOrEqual(vp.height)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await page.getByTestId('daily-toggle').click()
    await expect(page.getByTestId('unblock-board')).toHaveAttribute('data-mode', 'daily')
    await expect(page.getByTestId('daily-chip')).toContainText('Tue · Medium')
    await expect(page.getByTestId('par')).toHaveText(String(DAILY_PAR[0]))
    const bb = (await page.getByTestId('unblock-board').boundingBox())!
    expect(bb.y + bb.height).toBeLessThanOrEqual(vp.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    const lv = dailyLevel('2026-12-01')
    let st: State = { blocks: lv.blocks.map((b) => ({ ...b })), status: 'playing', moves: 0, levelIndex: 0 }
    for (const step of solvePath(lv)!) {
      const b = st.blocks.find((x) => x.id === step.id)!
      const d = step.delta
      const r = b.dir === 'h' ? b.row : d > 0 ? b.row + b.len - 1 + d : b.row + d
      const c = b.dir === 'v' ? b.col : d > 0 ? b.col + b.len - 1 + d : b.col + d
      await page.locator(`[data-block="${step.id}"]`).click()
      await page.getByLabel(`Cell row ${r + 1} column ${c + 1}`).click({ force: true })
      st = slide(st, step.id, d)
      if (st.status === 'won') break
      await expect(page.getByTestId('moves')).toHaveText(String(st.moves))
      await page.waitForTimeout(200) // 미끄러지는 연출(.14s)이 끝나야 다음 탭이 엉뚱한 조각에 안 걸린다
    }
    await expect(page.getByTestId('game-over')).toBeVisible()
    await expect(page.getByTestId('bloom-rating')).toHaveAttribute('data-rating', '3')
    await expect(page.getByTestId('daily-streak')).toHaveText('1 day')
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    expect(await page.evaluate(() => localStorage.getItem('best:unblock'))).toBe('2')
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('unblock:progress')))!)).toEqual({ best: { 0: 2, 1: 5 }, cur: 0 })
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:unblock:daily')))!)).toEqual({ date: '2026-12-01', moves: DAILY_PAR[0] })
    await page.getByTestId('daily-back').click()
    await expect(page.getByTestId('solved')).toHaveText('2')
    await expect(page.getByTestId('daily-card-status')).toContainText(`Solved in ${DAILY_PAR[0]}`)
    await ctx.close()
  })
}

test('yahtzee: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/yahtzee')
  await expect(page.getByTestId('yahtzee-board')).toBeVisible()
})

test('mancala: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/mancala')
  await expect(page.getByTestId('mancala-board')).toBeVisible()
})

test('battleship: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/battleship')
  await expect(page.getByTestId('battleship-board')).toBeVisible()
})

test('kakuro: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/kakuro')
  await expect(page.getByTestId('kakuro-board')).toBeVisible()
})

test('beatline: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/beatline')
  await expect(page.getByTestId('beatline-board')).toBeVisible()
})

test('skew: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/skew')
  await expect(page.getByTestId('skew-board')).toBeVisible()
})

// #708: 키 처리가 보드 div에만 있어 보드를 클릭하기 전엔 ←/→·A/D가 먹지 않았다.
test('skew: 로드 직후 보드를 누르지 않고 ←로 기울기', async ({ page }) => {
  await page.goto('/skew')
  await expect(page.getByRole('button', { name: 'Tilt left' })).toBeEnabled() // 하이드레이션 끝
  const moves = page.getByTestId('moves')
  await expect(moves).toHaveText('30')
  await page.keyboard.press('ArrowLeft')
  await expect(moves).toHaveText('29')
})

test('turntile: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/turntile')
  await expect(page.getByTestId('turntile-board')).toBeVisible()
})

test('stakehouse: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/stakehouse')
  await expect(page.getByTestId('stakehouse-board')).toBeVisible()
})

test('grasp: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/grasp')
  await expect(page.getByTestId('grasp-board')).toBeVisible()
})

test('countcircle: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/countcircle')
  await expect(page.getByTestId('countcircle-board')).toBeVisible()
})

test('offbeat: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/offbeat')
  await expect(page.getByTestId('offbeat-board')).toBeVisible()
})

test('hogline: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/hogline')
  await expect(page.getByTestId('hogline-board')).toBeVisible()
})

test('prismbox: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/prismbox')
  await expect(page.getByTestId('prismbox-board')).toBeVisible()
})

test('gravwell: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/gravwell')
  await expect(page.getByTestId('gravwell-board')).toBeVisible()
})

test('loopgrid: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/loopgrid')
  await expect(page.getByTestId('loopgrid-board')).toBeVisible()
})

test('bisect: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/bisect')
  await expect(page.getByTestId('bisect-board')).toBeVisible()
})

test('slotter: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/slotter')
  await expect(page.getByTestId('slotter-board')).toBeVisible()
})

test('carousel: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/carousel')
  await expect(page.getByTestId('carousel-board')).toBeVisible()
})

test('gridlock: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/gridlock')
  await expect(page.getByTestId('gridlock-board')).toBeVisible()
})

test('bearing: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/bearing')
  await expect(page.getByTestId('bearing-board')).toBeVisible()
})

test('strata: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/strata')
  await expect(page.getByTestId('strata-board')).toBeVisible()
})

test('bankshot: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/bankshot')
  await expect(page.getByTestId('bankshot-board')).toBeVisible()
})

test('morse-relay: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/morse-relay')
  await expect(page.getByTestId('morse-relay-board')).toBeVisible()
})

test('morse-relay 도전 링크: 같은 판 + 배너 → Play solo로 해제', async ({ page }) => {
  const url = `/morse-relay?${challengeQuery({ seed: 123456789, score: 840, name: 'Minsu' })}`
  await page.goto(url)
  const banner = page.getByTestId('challenge-banner')
  await expect(banner).toContainText('Minsu')
  await expect(banner).toContainText('840')
  const word = await page.getByTestId('target-label').textContent()

  // 같은 링크를 다시 열면 같은 단어 — 도전자와 같은 판이라는 보장
  await page.goto(url)
  await expect(page.getByTestId('target-label')).toHaveText(word!)

  await page.getByTestId('challenge-leave').click()
  await expect(banner).toBeHidden()
  await expect(page).not.toHaveURL(/vs=/)
})

test('morse-relay 도전 링크: 깨진 링크는 일반 판으로 폴백', async ({ page }) => {
  await page.goto('/morse-relay?vs=zzz-1-000&n=x&ref=share')
  await expect(page.getByTestId('morse-relay-board')).toBeVisible()
  await expect(page.getByTestId('challenge-banner')).toHaveCount(0)
})

test('lagline: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/lagline')
  await expect(page.getByTestId('lagline-board')).toBeVisible()
})

test('lagline 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/lagline?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('lagline-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('acorn-hop: 로드 → 보드 표시 → 탭하면 탄이 줄고 위로 올라간다', async ({ page }) => {
  await page.goto('/acorn-hop')
  await expect(page.getByTestId('acornhop-board')).toBeVisible()
  await expect(page.getByTestId('acornhop-ammo')).toHaveAttribute('aria-label', '8 acorns left')
  await page.getByTestId('acornhop-board').click({ position: { x: 240, y: 300 } })
  await expect(page.getByTestId('acornhop-ammo')).toHaveAttribute('aria-label', '7 acorns left')
})

test('plop-landing: 로드 → 보드 표시 → 길게 눌렀다 놓으면 점프한다', async ({ page }) => {
  await page.goto('/plop-landing')
  const board = page.getByTestId('plop-board')
  await expect(board).toBeVisible()
  await expect(page.getByTestId('plop-landed')).toContainText('0')
  const box = (await board.boundingBox())!
  await page.mouse.move(box.x + 200, box.y + 400)
  await page.mouse.down()
  await page.waitForTimeout(650)
  await page.mouse.up()
  await page.waitForTimeout(2200)
  // 점프 결과가 났다: 착지했거나(섬 수 증가) 추락 오버레이가 떴다
  const over = await page.getByTestId('game-over').isVisible().catch(() => false)
  const landed = (await page.getByTestId('plop-landed').innerText()).replace(/\D/g, '')
  expect(over || Number(landed) >= 1).toBeTruthy()
})

test('recoil: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/recoil')
  await expect(page.getByTestId('recoil-board')).toBeVisible()
})

test('recoil 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/recoil?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('recoil-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('hunch: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/hunch')
  await expect(page.getByTestId('hunch-board')).toBeVisible()
})

test('hunch 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/hunch?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('hunch-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('fizzbeat: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/fizzbeat')
  await expect(page.getByTestId('fizzbeat-board')).toBeVisible()
})

test('fizzbeat 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/fizzbeat?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('fizzbeat-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('siteswap: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/siteswap')
  await expect(page.getByTestId('siteswap-board')).toBeVisible()
})

test('siteswap 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/siteswap?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('siteswap-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('shadowfit: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/shadowfit')
  await expect(page.getByTestId('shadowfit-board')).toBeVisible()
})

test('shadowfit 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/shadowfit?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('shadowfit-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('slosh: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/slosh')
  await expect(page.getByTestId('slosh-board')).toBeVisible()
})

test('slosh 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/slosh?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('slosh-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('polarity: 로드 → 보드 표시', async ({ page }) => {
  await page.goto('/polarity')
  await expect(page.getByTestId('polarity-board')).toBeVisible()
})

test('polarity 도전 링크: 배너 표시', async ({ page }) => {
  await page.goto(`/polarity?${challengeQuery({ seed: 424242, score: 120, name: 'Minsu' })}`)
  await expect(page.getByTestId('polarity-board')).toBeVisible()
  await expect(page.getByText(/Minsu/).first()).toBeVisible()
})

test('unblocked 랜딩: 로드 + 게임 그리드', async ({ page }) => {
  await page.goto('/unblocked')
  await expect(page.getByRole('heading', { name: 'Unblocked Games', level: 1 })).toBeVisible()
  await expect(page.locator('main a[href^="/"]:has(h3)').first()).toBeVisible()
})

test('daily 허브: 로드 + 데일리 게임 그리드', async ({ page }) => {
  await page.goto('/daily')
  await expect(page.getByRole('heading', { name: 'Free Daily Puzzle Games', level: 1 })).toBeVisible()
  // 데일리 게임 카드가 여러 개(Clusters/Quadle 등)
  await expect(page.locator('main a[href^="/"]:has(h3)').first()).toBeVisible()
})

test('스포트라이트: 게임 페이지에서 예고 카드가 보이고 .ics를 내려받는다', async ({ page }) => {
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()

  // 예고 카드는 게임 페이지 하단 DailyDock에 처음부터 있다(게임오버와 무관).
  await expect(page.getByTestId('spotlight-teaser')).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('spotlight-ics').click()
  const download = await downloadPromise

  expect(download.suggestedFilename()).toBe('quickminigames-daily.ics')
  const calendar = readFileSync(await download.path(), 'utf-8')
  expect(calendar).toContain('BEGIN:VCALENDAR')
  expect(calendar).toContain('RRULE:FREQ=DAILY')
  await expect(page.getByTestId('spotlight-ics-status')).toContainText('Download started')
})

test('스포트라이트: 홈에서 오늘의 스포트라이트가 공개된다', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('spotlight-reveal')).toBeVisible()
  await expect(page.getByTestId('spotlight-reveal')).toContainText("TODAY'S SPOTLIGHT")
})

for (const vp of [{ name: '390', width: 390, height: 844 }, { name: '1366', width: 1366, height: 768 }]) {
  test(`snake 종료 후 다음 게임 레일(${vp.name}px): 오버레이는 보드 안, 카드 2장, 가로 스크롤 없음, ?ref=next`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await page.goto('/snake')
    await expect(page.getByTestId('snake-board')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 10_000 })
    const [ov, board] = await Promise.all([
      page.getByTestId('game-over').boundingBox(),
      page.getByTestId('snake-board').boundingBox(),
    ])
    expect(ov!.x).toBeGreaterThanOrEqual(board!.x - 1)
    expect(ov!.x + ov!.width).toBeLessThanOrEqual(board!.x + board!.width + 1)
    await expect(page.getByTestId('overlay-next-game')).toHaveCount(1)
    await expect(page.locator('[data-testid^="next-rail-"]')).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByTestId('next-rail-same').click()
    await expect(page).toHaveURL(/ref=next/)
  })
}

// 카드 593: Play next 첫 칸 꽃담 기간(12-19~01-01, UTC 날짜) — 데일리를 안 한 첫 방문자가 snake를 끝내면 첫 칸·오버레이 Next가 꽃담 오늘 판.
for (const [iso, to] of [['2026-12-18T12:00:00Z', 'unblock'], ['2026-12-20T03:00:00Z', 'fence-garden'], ['2027-01-02T00:00:00Z', 'unblock']] as const) {
  test(`Play next 꽃담 기간(카드 593) ${iso.slice(0, 10)}: snake 첫 방문자 첫 칸 = ${to} 오늘 판`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(iso))
    await page.goto('/snake')
    await expect(page.getByTestId('snake-board')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 10_000 })
    const today = page.getByTestId('next-rail-today')
    await expect(today).toHaveAttribute('href', `/${to}?ref=next&daily=1`)
    await expect(page.getByTestId('overlay-next-game')).toHaveAttribute('href', `/${to}?ref=next&daily=1`)
    if (to === 'fence-garden') {
      await expect(today).toContainText('Daily garden')
      await today.click()
      await expect(page).toHaveURL(/\/fence-garden\?ref=next&daily=1$/)
      // 처음 온 사람은 시범 1/2가 먼저, Skip 한 번이면 세트 판이 아니라 오늘의 정원(홈 '오늘 호'와 같은 착지 — '오늘 판' 약속)
      await expect(page.getByTestId('fg-demo1')).toBeVisible()
      await page.getByRole('button', { name: 'Skip' }).click()
      await expect(page.getByTestId('fg-daily').getByRole('heading', { name: /^Daily garden #\d+$/ })).toBeVisible()
    }
  })
}

test('Slime Slide: 일일/연습 탭과 시도 수가 보이고 캔버스가 뜬다', async ({ page }) => {
  await page.goto('/slime-slide')
  await expect(page.getByRole('tab', { name: /Daily #/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Practice' })).toBeVisible()
  await expect(page.getByText(/3 tries left/)).toBeVisible()
  await expect(page.getByTestId('slime-canvas')).toBeVisible()
  // 연습은 고정 1스테이지(DECISIONS 11-19 말랑 v2 ③): 스테이지 선택 없이 First Light만, 시도 제한 없음
  await page.getByRole('tab', { name: 'Practice' }).click()
  await expect(page.getByRole('tab', { name: 'Practice' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('First Light')).toBeVisible()
  await expect(page.getByTestId('slime-canvas')).toBeVisible()
  await expect(page.getByText(/tries left/)).toHaveCount(0)
})

test('2048-animals: 진화 사다리는 animals에만, classic /2048에는 없다', async ({ page }) => {
  await page.goto('/2048-animals')
  await expect(page.getByTestId('board').getByTestId('tile').first()).toBeVisible()
  const ladder = page.getByTestId('evolution-ladder')
  await expect(ladder).toBeVisible()
  await expect(ladder).toHaveAttribute('aria-label', /Evolution: .*next: /)
  await page.goto('/2048')
  await expect(page.getByTestId('board').getByTestId('tile').first()).toBeVisible()
  await expect(page.getByTestId('evolution-ladder')).toHaveCount(0)
})

// 리뉴얼 R1: 아케이드 4종은 로드 즉시 시작하지 않고, 탭 숨김 시 멈춘 채 기다린다.
for (const [slug, board] of [
  ['pong', 'pong-board'],
  ['space-shooter', 'space-board'],
  ['tetris', 'tetris-board'],
  ['flappy', 'flappy-board'],
] as const) {
  test(`${slug}: 시작 게이트 — 3초 방치해도 진행 안 함, 시작 후 숨김 → Paused 유지`, async ({ page }) => {
    await page.goto(`/${slug}`)
    await expect(page.getByTestId(board)).toBeVisible()
    await expect(page.getByTestId('gate-ready')).toBeVisible()
    // 점수는 진행돼도 0일 수 있다(테트리스 낙하·flappy) → 판 자체도 본다
    const snap = async () =>
      slug === 'tetris'
        ? page.getByTestId('tetris-board').locator('> div').first().innerHTML()
        : page.getByTestId(board).evaluate((c) => (c as HTMLCanvasElement).toDataURL())
    const before = await page.getByTestId('game-shell-stats').innerText()
    const board0 = await snap()
    await page.waitForTimeout(3000)
    expect(await page.getByTestId('game-shell-stats').innerText()).toBe(before)
    await expect(page.getByTestId('gate-ready')).toBeVisible()
    if (slug !== 'space-shooter') expect(await snap()).toBe(board0) // 슈터는 대기 중에도 별이 흐른다(장식)
    await page.getByTestId('gate-start').click()
    await expect(page.getByTestId('gate-ready')).toHaveCount(0)
    await expect(page.getByTestId('gate-pause')).toBeVisible()
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(page.getByTestId('gate-paused')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.getByTestId('gate-paused')).toBeVisible() // 자동 재개 없음
    await page.getByTestId('gate-resume').click()
    await expect(page.getByTestId('gate-paused')).toHaveCount(0)
  })
}
