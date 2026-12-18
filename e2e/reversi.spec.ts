import { expect, test, type Page } from '@playwright/test'

// #672 Reversi 정원 리마스터 — 칩 44px(Hc)·두 자리 점수 도구줄 한 줄·결정적 결과 3종(main과 같은 디스크 수)·정원 판 대비.
// 결정적 규칙(#481 채점): hard · Math.random=()=>0 · 합법 수 DOM 순서에서 패 0 · 승 5 % len · 무 (4n+3) % len.
type Rule = 'lose' | 'win' | 'tie'
const WIDTHS = [360, 390, 1440] as const

async function boot(page: Page, width: number) {
  await page.setViewportSize({ width, height: width < 640 ? 844 : 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Math.random = () => 0
  })
  await page.goto('/reversi?ref=qa')
  await expect(page.getByTestId('reversi-board')).toBeVisible()
}

async function playOut(page: Page, rule: Rule) {
  const result = page.locator('[data-testid^="reversi-result-"]')
  let n = 0
  for (let guard = 0; guard < 200; guard++) {
    if (await result.count()) break
    const cells = page.locator('[data-testid="reversi-board"] [role="gridcell"][aria-label$="play here"]:not([disabled])')
    const len = await cells.count()
    if (len === 0) {
      await page.waitForTimeout(150)
      continue
    }
    const i = rule === 'lose' ? 0 : rule === 'win' ? 5 % len : (4 * n + 3) % len
    await cells.nth(i).click()
    n++
    await page.waitForTimeout(60)
  }
  await expect(result).toBeVisible()
  return result
}

for (const width of WIDTHS) {
  test(`reversi ${width}: 난이도 칩 높이 ≥44, 두 자리 점수에서 도구줄 한 줄`, async ({ page }) => {
    await boot(page, width)
    for (const name of ['easy', 'medium', 'hard']) {
      const chip = page.getByRole('button', { name, exact: true })
      const box = await chip.boundingBox()
      expect(box!.height, name).toBeGreaterThanOrEqual(44)
      // 다른 버튼(소리·New Game)에 가려지지 않고 실제로 눌린다(390에서 도구줄에 넣었을 때 가려졌던 회귀)
      await chip.click({ timeout: 3000 })
      await expect(chip).toHaveAttribute('aria-pressed', 'true')
    }
    // #696 칩 3개 한 줄(세로 중심 1px 안)·내 색 표시가 첫 화면 안
    const chipMids = await page.getByTestId('reversi-difficulty').locator('button').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return r.top + r.height / 2
      }),
    )
    expect(chipMids).toHaveLength(3)
    expect(Math.max(...chipMids) - Math.min(...chipMids)).toBeLessThanOrEqual(1)
    const legend = await page.getByTestId('reversi-colors').boundingBox()
    expect(legend!.y + legend!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
    await page.getByRole('button', { name: 'hard', exact: true }).click()
    await playOut(page, 'lose')
    const stats = page.getByTestId('game-shell-stats')
    // 결과(25–39) — 두 자리 점수에서도 칩(Wins·You·CPU·난이도)이 같은 줄: 세로 중심이 1px 안에서 같다(높이는 칩마다 다름)
    const mids = await stats.locator(':scope > *').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return r.top + r.height / 2
      }),
    )
    expect(Math.max(...mids) - Math.min(...mids), JSON.stringify(mids)).toBeLessThanOrEqual(1)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('reversi 390: 결정적 결과 3종 = main(25–39 · 36–28 · 32–32), 무승부는 draw 덮개', async ({ page }) => {
  test.setTimeout(90_000) // 세 판을 끝까지 두므로 기본 30초보다 길게(병렬 부하에서 1회 시간 초과)
  await boot(page, 390)
  await playOut(page, 'lose')
  await expect(page.getByTestId('reversi-margin')).toHaveText('25–39 · Lost by 14 discs')
  await page.getByRole('button', { name: 'Try again' }).click()
  await playOut(page, 'win')
  await expect(page.getByTestId('reversi-margin')).toHaveText('36–28 · Won by 8 discs')
  await expect(page.getByTestId('reversi-compare')).toHaveText('Last game: lost by 14')
  await page.getByRole('button', { name: 'New Game' }).last().click()
  await playOut(page, 'tie')
  await expect(page.getByTestId('reversi-margin')).toHaveText('32–32 · Dead even')
  await expect(page.getByTestId('reversi-record')).toHaveText('Record 1W · 1L · 1D')
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('reversi')).sort())
  expect(keys).toEqual(['best:reversi', 'stats:reversi'])
})

test('reversi 390: 정원 판 대비 — 칸 ↔ 어두운 디스크·합법 점 ≥3:1(계산값)', async ({ page }) => {
  await boot(page, 390)
  const ratio = await page.evaluate(() => {
    const rgb = (s: string) => (s.match(/\d+/g) ?? []).slice(0, 3).map(Number)
    const lum = ([r, g, b]: number[]) =>
      [r, g, b]
        .map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
    const cr = (a: number[], b: number[]) => {
      const x = lum(a)
      const y = lum(b)
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const board = document.querySelector('[data-testid="reversi-board"]')!
    const dark = board.querySelector('[data-rv-disc="dark"]') as HTMLElement
    const dot = board.querySelector('[data-rv-dot]') as HTMLElement
    const cellOf = (el: HTMLElement) => getComputedStyle(el.closest('[role="gridcell"]') as HTMLElement).backgroundColor
    return {
      dark: cr(rgb(getComputedStyle(dark).backgroundColor), rgb(cellOf(dark))),
      dot: cr(rgb(getComputedStyle(dot).backgroundColor), rgb(cellOf(dot))),
    }
  })
  expect(ratio.dark).toBeGreaterThanOrEqual(3)
  expect(ratio.dot).toBeGreaterThanOrEqual(3)
})

test('reversi 390: Hard 2연패 뒤 Try Medium → Medium 새 판, 저장 키 그대로(#696)', async ({ page }) => {
  test.setTimeout(90_000)
  await boot(page, 390)
  await playOut(page, 'lose')
  await expect(page.getByTestId('reversi-suggest')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await playOut(page, 'lose')
  const take = page.getByRole('button', { name: 'Try Medium' })
  await expect(take).toBeVisible()
  const box = await take.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(36)
  await take.click()
  await expect(page.getByRole('button', { name: 'medium', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-testid^="reversi-result-"]')).toHaveCount(0)
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('reversi')).sort())
  expect(keys).toEqual(['best:reversi', 'stats:reversi'])
})

// 카드 786 끝난 판 복기 — 오답 검사: 같은 시드 Hard 한 판(패 규칙)을 끝까지 둔 뒤 덮개를 접으면 판 64칸이 전부 보이고
// 판 위 디스크 수 = 결과 숫자(25–39), 다시 열 수 있다. 360·390은 결과·접은 판 모두 가로 넘침 0, 390은 판 전체가 첫 화면 안.
// 접은 덮개는 DOM에 남고(공용 덮개의 판당 1회 효과를 되풀이하지 않게) 감싸개만 hidden이라 '안 보임'으로 확인한다.
// 포커스(리뷰 B): 접으면 Show result, 다시 열면 덮개 첫 버튼(Try again).
for (const width of [360, 390, 1366] as const) {
  test(`reversi ${width}: View board로 덮개 접기 → 64칸·디스크 수 = 결과 숫자 → 다시 열기(#786)`, async ({ page }) => {
    test.setTimeout(60_000)
    await boot(page, width)
    await playOut(page, 'lose')
    await expect(page.getByTestId('reversi-margin')).toHaveText('25–39 · Lost by 14 discs')
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await noOverflow()
    await page.getByRole('button', { name: 'View board' }).click()
    await expect(page.locator('[data-testid^="reversi-result-"]')).toBeHidden()
    await expect(page.getByTestId('reversi-show-result')).toBeFocused()
    const board = page.getByTestId('reversi-board')
    await expect(board.locator('[role="gridcell"]')).toHaveCount(64)
    await expect(board.locator('[data-rv-disc="dark"]')).toHaveCount(25)
    await expect(board.locator('[data-rv-disc="light"]')).toHaveCount(39)
    // 판 위를 덮는 것이 없다: 네 모서리 칸 중심을 찍으면 그 칸 자신이 나온다
    for (const i of [0, 7, 56, 63]) {
      const hit = await board.locator('[role="gridcell"]').nth(i).evaluate((el) => {
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return !!top && (top === el || el.contains(top))
      })
      expect(hit, `cell ${i}`).toBe(true)
    }
    await noOverflow()
    if (width === 390) {
      const box = await board.boundingBox()
      expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
    }
    await page.getByTestId('reversi-show-result').click()
    await expect(page.getByTestId('reversi-result-lose')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
    await expect(page.getByTestId('reversi-margin')).toHaveText('25–39 · Lost by 14 discs')
  })
}

// 카드 786 메인 리뷰 후속: 390 결과 때 판 상자(덮개 자리) 높이 = 두는 중 높이. 'View board'를 세로로 쌓았을 때는
// 결과 상자가 판보다 커져 판 상자가 약 45px 늘고 아래가 밀렸다 — 주 버튼 옆 한 줄로 두어 판 자리를 고정한다.
for (const rule of ['lose', 'win', 'tie'] as const) {
  test(`reversi 390: 결과 때 판 자리 그대로 — 첫 판 ${rule} 결과에서 판 상자 높이 ±1px(카드 786)`, async ({ page }) => {
    test.setTimeout(60_000)
    await boot(page, 390)
    const seat = page.getByTestId('reversi-board').locator('..')
    const playing = (await seat.boundingBox())!.height
    await playOut(page, rule)
    const atResult = (await seat.boundingBox())!.height
    expect(Math.abs(atResult - playing), `${playing} → ${atResult}`).toBeLessThanOrEqual(1)
  })
}

test('reversi 390: 모션 켬 — 마지막 수 뒤 판 위 세기가 먼저, ≥600ms 뒤 결과 덮개(카드 786)', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    Math.random = () => 0
  })
  await page.goto('/reversi?ref=qa')
  await expect(page.getByTestId('reversi-board')).toBeVisible()
  const result = page.locator('[data-testid^="reversi-result-"]')
  const tally = page.getByTestId('reversi-tally')
  // 모션 켬: CPU 수마다 620ms라 대기 고리가 길다 — 상한을 넉넉히(시간은 test.setTimeout이 막는다)
  for (let guard = 0; guard < 1000; guard++) {
    if ((await tally.count()) || (await result.count())) break
    const cells = page.locator('[data-testid="reversi-board"] [role="gridcell"][aria-label$="play here"]:not([disabled])')
    const len = await cells.count()
    if (len === 0) {
      await page.waitForTimeout(100)
      continue
    }
    await cells.nth(0).click()
    await page.waitForTimeout(60)
  }
  await expect(tally).toBeVisible()
  const t0 = Date.now()
  await expect(result).toHaveCount(0)
  // 최종 숫자는 TALLY_HOLD(400ms) 동안만 보인다 — expect 재시도 간격(최대 1초)·두 단언 사이 틈에 놓치지 않게 한 번에, 프레임마다 확인
  await page.waitForFunction(() => /You 25[\s\S]*CPU 39/.test(document.querySelector('[data-testid="reversi-tally"]')?.textContent ?? ''))
  await expect(page.getByTestId('reversi-result-lose')).toBeVisible()
  expect(Date.now() - t0).toBeGreaterThanOrEqual(500)
  await expect(tally).toHaveCount(0)
})
