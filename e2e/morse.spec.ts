import { expect, test, type Locator, type Page } from '@playwright/test'

// 카드 824 2차(실제 빌드): Morse Relay = 종이 정원 우편 송신대(나무 받침·놋쇠 종 키·크림 쪽지·종이 리본 씨앗/새싹 도장),
// 판 안 13px 미만 글자 0, 글자 대비 ≥4.5:1 · 요소 대비 ≥3:1, 콤보·단어 길이 변화에도 키 y 변화 0,
// 단어 완성(씨앗 봉투)·틀림(잉크 얼룩·키 흔들림), 끝 장면 ≥700ms 뒤 cozy peek 결과 창(판 높이 변화 0),
// 390 터치 마지막 목숨 '틀린 누름' 유령 클릭 재현 0/3, 움직임 줄이기 시 연출 0, 판 안 광고 0, 오류 0.

type Box = { x: number; y: number; width: number; height: number }
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!

async function readBoardState(page: Page) {
  return page.evaluate(() => {
    const sym = (t: string | null | undefined) =>
      [...(t ?? '')].filter((c) => c === '•' || c === '—').map((c) => (c === '•' ? '.' : '-'))
    const letters = [...document.querySelectorAll<HTMLElement>('[data-testid=target-letter]')]
    const cur = letters.findIndex((l) => l.dataset.status === 'current')
    const pat = (i: number) => sym(letters[i]?.nextElementSibling?.textContent)
    return {
      word: document.querySelector('[data-testid=target-label]')?.textContent ?? '',
      wpm: Number(document.querySelector('[data-testid=wpm]')?.textContent ?? 0),
      lives: document.querySelector('[data-testid=lives]')?.getAttribute('aria-label') ?? '',
      cur,
      n: letters.length,
      patterns: letters.map((_, i) => pat(i)),
      pattern: cur >= 0 ? pat(cur) : [],
      next: cur >= 0 ? pat(cur + 1) : [],
      entered: sym(document.querySelector('[data-testid=entered-pattern]')?.textContent).length,
    }
  })
}

async function measureContrast(page: Page) {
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
    const board = document.querySelector<HTMLElement>('[data-testid=morse-relay-board]')!
    const deskPaper = getComputedStyle(board).backgroundColor
    const letters = [...board.querySelectorAll<HTMLElement>('[data-testid=target-letter]')]
    const letterRatios = letters.map((el) => ratio(getComputedStyle(el).color, getComputedStyle(el).backgroundColor))
    const keyLabel = board.querySelector<HTMLElement>('[data-part=key-label]')!
    const keyLabelRatio = ratio(getComputedStyle(keyLabel).color, getComputedStyle(keyLabel).backgroundColor)
    const levelEl = board.querySelector<HTMLElement>('[data-testid=level]')!
    const levelRatio = ratio(getComputedStyle(levelEl).color, deskPaper)
    return {
      minLetterContrast: Math.min(...letterRatios),
      keyLabelContrast: keyLabelRatio,
      levelContrast: levelRatio,
    }
  })
}

async function holdSpace(page: Page, ms: number) {
  await page.keyboard.down('Space')
  await page.waitForTimeout(ms)
  await page.keyboard.up('Space')
}

async function touchHoldKey(page: Page, key: Locator, ms: number) {
  const b = await box(key)
  const x = Math.round(b.x + b.width / 2)
  const y = Math.round(b.y + b.height / 2)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, radiusX: 10, radiusY: 10, force: 1, id: 1 }],
  })
  await page.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await cdp.detach()
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`morse-relay ${vp.width}×${vp.height}: 종이 송신대·대비·13px·키 y 고정·단어 완성/틀림·지연 결과·광고 0 (카드 824 2차)`, async ({
    browser,
  }) => {
    test.setTimeout(90_000)
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/morse-relay')

    const board = page.getByTestId('morse-relay-board')
    const key = page.getByTestId('telegraph-key')
    await expect(board).toBeVisible()
    await expect(key).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')

    // 대비 검사: 글자 ≥4.5:1
    const contrast = await measureContrast(page)
    expect(contrast.minLetterContrast, 'letter note contrast').toBeGreaterThanOrEqual(4.5)
    expect(contrast.keyLabelContrast, 'key label contrast').toBeGreaterThanOrEqual(4.5)
    expect(contrast.levelContrast, 'level text contrast').toBeGreaterThanOrEqual(4.5)

    // 판 안 13px 미만 글자 0
    const small = await board.evaluate((b) =>
      [...b.querySelectorAll('*')]
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 1)
        .map((e) => `${parseFloat(getComputedStyle(e).fontSize)}:${e.textContent!.trim().slice(0, 12)}`)
        .filter((t) => parseFloat(t) < 13),
    )
    expect(small).toEqual([])

    // 첫 화면 안에 판이 다 들어옴
    const boardBox0 = await box(board)
    expect(boardBox0.y + boardBox0.height).toBeLessThanOrEqual(vp.height)
    const keyY0 = (await box(key)).y

    await page.locator('body').click({ position: { x: 2, y: 2 } })

    // 1) 첫 단어를 바르게 쳐서 콤보 0→1→2+ 상승 + 종이 리본 도장 + 단어 완성 씨앗 봉투 확인
    const U = 200
    const s0 = await readBoardState(page)
    for (let li = 0; li < s0.n; li++) {
      const pat = s0.patterns[li]
      const isLastLetter = li === s0.n - 1
      for (let si = 0; si < pat.length; si++) {
        await holdSpace(page, pat[si] === '.' ? U : 3 * U)
        expect(Math.abs((await box(key)).y - keyY0), '콤보 증가 중 키 y 고정').toBeLessThanOrEqual(1)
        const isLastSym = si === pat.length - 1
        if (isLastLetter && isLastSym) break
        await page.waitForTimeout(isLastSym ? 3 * U : U * 0.7)
      }
    }
    await expect(board.locator('[data-fx=seed-envelope]')).toBeVisible({ timeout: 3000 })
    // 다음 단어로 넘어갈 때까지 대기(nextWord가 wpm을 0으로 초기화하고 봉투를 닫는다)
    await expect(page.getByTestId('level')).toHaveText('Level 2', { timeout: 3000 })
    await expect(board.locator('[data-fx=seed-envelope]')).toHaveCount(0, { timeout: 3000 })
    await expect(page.getByTestId('wpm')).toHaveText('0', { timeout: 3000 })
    expect(Math.abs((await box(key)).y - keyY0), '다음 단어(길이 변화) 후 키 y 고정').toBeLessThanOrEqual(1)

    // 2) 둘째 단어부터 일부러 틀려 잉크 얼룩·키 흔들림 + 끝 장면(≥700ms) → cozy 결과 창 + 판 높이 변화 0 확인
    let sawBlot = false
    let endAt = 0
    let failed = ''
    for (let i = 0; i < 60; i++) {
      if (await page.getByTestId('morse-end-mark').isVisible()) {
        endAt = await page.evaluate(() => performance.now())
        break
      }
      const s = await readBoardState(page)
      expect(Math.abs((await box(key)).y - keyY0), '틀림/콤보 0 복귀 중 키 y 고정').toBeLessThanOrEqual(1)
      if (s.cur < 0) {
        await page.waitForTimeout(200)
        continue
      }
      if (s.wpm === 0) {
        await holdSpace(page, s.pattern[0] === '.' ? U : 3 * U)
        failed = ''
        await page.waitForTimeout(120)
        continue
      }
      const here = `${s.word}:${s.cur}`
      const wrongHold = (expected: '.' | '-' | undefined) => holdSpace(page, expected === '.' ? 3 * U : 120)
      if (failed === here || s.entered >= s.pattern.length) {
        await page.waitForTimeout(3 * U)
        await wrongHold(s.next[0])
        failed = `${s.word}:${s.cur + 1}`
      } else {
        await wrongHold(s.pattern[s.entered])
        failed = here
      }
      if (await board.locator('[data-fx=ink-blot]').isVisible()) sawBlot = true
      await page.waitForTimeout(120)
    }

    expect(sawBlot, '틀림 시 잉크 얼룩 표시').toBe(true)
    await expect(page.getByTestId('morse-end-mark')).toBeVisible()
    await expect(board).toHaveAttribute('data-end', '')

    // 결과 창은 끝 장면 ≥700ms 뒤에 등장
    const panel = page.getByTestId('game-over').locator('[data-overlay-panel]')
    await expect(panel).toBeVisible({ timeout: 4000 })
    const overlayAt = await page.evaluate(() => performance.now())
    if (endAt > 0) expect(overlayAt - endAt, '결과 창 지연(ms)').toBeGreaterThanOrEqual(650)

    // 결과 창 표시 후 판 높이 변화 0, 결과 상자는 판 안
    await page.waitForTimeout(350)
    const boardBox1 = await box(board)
    expect(Math.abs(boardBox1.height - boardBox0.height), '결과 때 판 높이 변화 0').toBeLessThanOrEqual(1)
    const panelBox = await box(panel)
    expect(panelBox.y, '결과 상자 위끝 ≥ 판 위끝').toBeGreaterThanOrEqual(boardBox1.y - 4)
    expect(panelBox.y + panelBox.height, '결과 상자 아래끝 ≤ 판 아래끝').toBeLessThanOrEqual(
      boardBox1.y + boardBox1.height + 4,
    )

    // 판 안 광고 0, 페이지 오류 0
    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('morse-relay 390 터치 유령 클릭 0/3: 마지막 목숨 틀린 터치 누름 후 결과 창이 3회 모두 남는다 (카드 824 M2)', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))

  const U = 200
  for (let trial = 1; trial <= 3; trial++) {
    await page.goto('/morse-relay')
    const key = page.getByTestId('telegraph-key')
    await expect(key).toBeVisible()

    let failed = ''
    for (let i = 0; i < 60; i++) {
      if (await page.getByTestId('morse-end-mark').isVisible()) break
      const s = await readBoardState(page)
      if (s.cur < 0) {
        await page.waitForTimeout(200)
        continue
      }
      if (s.wpm === 0) {
        await touchHoldKey(page, key, s.pattern[0] === '.' ? U : 3 * U)
        failed = ''
        await page.waitForTimeout(120)
        continue
      }
      const here = `${s.word}:${s.cur}`
      const wrongTouch = (expected: '.' | '-' | undefined) => touchHoldKey(page, key, expected === '.' ? 3 * U : 120)
      if (failed === here || s.entered >= s.pattern.length) {
        await page.waitForTimeout(3 * U)
        await wrongTouch(s.next[0])
        failed = `${s.word}:${s.cur + 1}`
      } else {
        await wrongTouch(s.pattern[s.entered])
        failed = here
        await page.waitForTimeout(120)
      }
    }

    // 마지막 터치 직후 새 판으로 리셋되지 않고 끝 장면 → 결과 창이 남아야 한다
    await expect(page.getByTestId('morse-end-mark'), `trial ${trial}: end mark visible`).toBeVisible()
    await expect(page.getByTestId('lives'), `trial ${trial}: lives stayed 0`).toHaveAttribute('aria-label', 'Lives: 0')
    await expect(page.getByTestId('game-over'), `trial ${trial}: game-over stayed visible`).toBeVisible({
      timeout: 3000,
    })
    // 500ms 더 지나도 유령 클릭으로 닫히지 않음
    await page.waitForTimeout(500)
    await expect(page.getByTestId('game-over'), `trial ${trial}: no ghost restart`).toBeVisible()
  }
  await ctx.close()
})

test('morse-relay 390 리본 12도장: 최신 도장·hold preview 우측 잘림 0, 점→대시 전환 시 좌우 흔들림 0 (카드 824 2차)', async ({
  browser,
}) => {
  test.setTimeout(60_000)
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/morse-relay')

  const key = page.getByTestId('telegraph-key')
  await expect(key).toBeVisible()
  await page.locator('body').click({ position: { x: 2, y: 2 } })

  // 속도 맞춤(U=140ms) 후 혼합 점/대시 12개 도장을 연속으로 찍는다(첫 오답 뒤 failed 상태에서는 같은 글자 안에서 목숨 차감 없이 도장 누적)
  const U = 140
  const s0 = await readBoardState(page)
  await holdSpace(page, s0.pattern[0] === '.' ? U : 3 * U)
  await page.waitForTimeout(80)
  const s1 = await readBoardState(page)
  const firstWrong = (s1.pattern[s1.entered] ?? '.') === '.' ? '-' : '.'
  await holdSpace(page, firstWrong === '.' ? 90 : 3 * U)
  await page.waitForTimeout(80)

  for (let i = 0; i < 10; i++) {
    const sym: '.' | '-' = i % 2 === 0 ? '-' : '.'
    await holdSpace(page, sym === '.' ? 90 : 3 * U)
    await page.waitForTimeout(80)
  }

  const stamps = page.locator('[data-part=ribbon-track] [data-stamp]:not([data-stamp-kind=preview])')
  await expect(stamps).toHaveCount(12)

  // 누른 채(점 구간) → 마지막 도장과 hold preview가 모두 390px 리본 트랙 경계 안에 온전히 존재
  await page.keyboard.down('Space')
  await page.waitForTimeout(70)
  const track = page.locator('[data-part=ribbon-track]')
  const lastStamp = stamps.nth(11)
  const preview = page.locator('[data-part=ribbon-track] [data-stamp-kind=preview]')
  await expect(preview).toHaveAttribute('data-stamp', 'seed')

  const trackBox = await box(track)
  const lastDotBox = await box(lastStamp)
  const previewDotBox = await box(preview)
  expect(lastDotBox.x, '12번째 도장 왼끝 ≥ 리본 왼끝').toBeGreaterThanOrEqual(trackBox.x - 0.5)
  expect(lastDotBox.x + lastDotBox.width, '12번째 도장 오른끝 ≤ 리본 오른끝').toBeLessThanOrEqual(
    trackBox.x + trackBox.width + 0.5,
  )
  expect(previewDotBox.x, '점 preview 왼끝 ≥ 리본 왼끝').toBeGreaterThanOrEqual(trackBox.x - 0.5)
  expect(previewDotBox.x + previewDotBox.width, '점 preview 오른끝 ≤ 리본 오른끝').toBeLessThanOrEqual(
    trackBox.x + trackBox.width + 0.5,
  )

  // 계속 눌러 대시 경계(2*U = 280ms)를 넘겨 sprout로 전환 → 여전히 리본 안 + 직전 도장 좌우 흔들림 0px
  await page.waitForTimeout(2 * U + 60)
  await expect(preview).toHaveAttribute('data-stamp', 'sprout')
  const lastDashBox = await box(lastStamp)
  const previewDashBox = await box(preview)
  expect(previewDashBox.x, '대시 preview 왼끝 ≥ 리본 왼끝').toBeGreaterThanOrEqual(trackBox.x - 0.5)
  expect(previewDashBox.x + previewDashBox.width, '대시 preview 오른끝 ≤ 리본 오른끝').toBeLessThanOrEqual(
    trackBox.x + trackBox.width + 0.5,
  )
  expect(Math.abs(lastDashBox.x - lastDotBox.x), '점→대시 전환 시 리본 좌우 흔들림 0px').toBeLessThanOrEqual(0.5)

  await page.keyboard.up('Space')
  await ctx.close()
})

test('morse-relay 움직임 줄이기: stamp·envelope·ink-blot·key-shake 애니메이션 전부 꺼짐 (카드 824 2차)', async ({
  browser,
}) => {
  test.setTimeout(60_000)
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/morse-relay')

  const board = page.getByTestId('morse-relay-board')
  const key = page.getByTestId('telegraph-key')
  await expect(key).toBeVisible()
  await page.locator('body').click({ position: { x: 2, y: 2 } })

  // 현재 글자 펄스 애니메이션 꺼짐 확인
  const curAnim = await page
    .locator('[data-testid=target-letter][data-status=current]')
    .evaluate((el) => getComputedStyle(el).animationName)
  expect(curAnim).toBe('none')

  // 1) 첫 단어를 바르게 완성 → stamp 및 seed-envelope 애니메이션 모두 none
  const U = 200
  const s0 = await readBoardState(page)
  for (let li = 0; li < s0.n; li++) {
    const pat = s0.patterns[li]
    const isLastLetter = li === s0.n - 1
    for (let si = 0; si < pat.length; si++) {
      await holdSpace(page, pat[si] === '.' ? U : 3 * U)
      if (li === 0 && si === 0) {
        const stamp = board.locator('[data-stamp]').first()
        await expect(stamp).toBeVisible()
        expect(await stamp.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
      }
      const isLastSym = si === pat.length - 1
      if (isLastLetter && isLastSym) break
      await page.waitForTimeout(isLastSym ? 3 * U : U * 0.7)
    }
  }
  const envAnim = await page.waitForFunction(
    () => {
      const el = document.querySelector<HTMLElement>('[data-testid=morse-relay-board] [data-fx=seed-envelope]')
      return el ? getComputedStyle(el).animationName : null
    },
    undefined,
    { timeout: 3000 },
  )
  expect(await envAnim.jsonValue()).toBe('none')

  // 2) 다음 단어에서 오답 입력 → ink-blot 애니메이션 none, key-shake 미적용
  await expect(page.getByTestId('level')).toHaveText('Level 2', { timeout: 3000 })
  await expect(board.locator('[data-fx=seed-envelope]')).toHaveCount(0, { timeout: 3000 })
  await expect(page.getByTestId('wpm')).toHaveText('0', { timeout: 3000 })
  const s2 = await readBoardState(page)
  await holdSpace(page, s2.patterns[0][0] === '.' ? U : 3 * U)
  await page.waitForTimeout(120)
  const expected = s2.patterns[0][1] ?? '.'
  await holdSpace(page, expected === '.' ? 3 * U : 100)

  const blotAnim = await page.waitForFunction(
    () => {
      const el = document.querySelector<HTMLElement>('[data-testid=morse-relay-board] [data-fx=ink-blot]')
      return el ? getComputedStyle(el).animationName : null
    },
    undefined,
    { timeout: 3000 },
  )
  expect(await blotAnim.jsonValue()).toBe('none')
  await expect(key).not.toHaveAttribute('data-fx', 'key-shake')
  const keyInnerAnim = await key.locator('> div').evaluate((el) => getComputedStyle(el).animationName)
  expect(keyInnerAnim).toBe('none')
  await ctx.close()
})
