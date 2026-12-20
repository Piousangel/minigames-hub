import { expect, test, type Page } from '@playwright/test'
import { COUNT_IN, PERIOD_START, TICK_MS } from '../src/lib/games/fizzbeat/engine'

// 카드 799 2차(실제 빌드): FizzBeat 판 = 종이 정원 판(크림 카드 + 정원 북 + 꽃 화단 패드). 판 글자 대비 ≥4.5(큰 글자 3)·판 요소 ≥3:1,
// 판 안 13px 미만 글자 0, 연속 배지가 생기고 사라져도 판·패드·머리 칸 자리 그대로, 결과 때 Best가 커지고 'Play again'이 돼도
// 머리 칸이 접히지 않아 판이 그대로(예전 1366 32px), 맞는 누름 = 패드 눌림·꽃잎 / 틀린 누름 = 꽃 숙임 / 창 밖 누름 = 반응 없음
// (움직임 줄이기면 빛만), 판 안 광고 0 · 페이지 오류 0.

/** 1단계 한 박(ms). 1단계는 시드와 무관하다(3·5, 1부터 +1, 66틱) — 박 j의 박 시각 = Start + (COUNT_IN + j) × BEAT */
const BEAT = PERIOD_START * TICK_MS

type Step = { at: number; press?: 'L' | 'R'; snap?: string }
type Snap = {
  name: string
  streak: boolean
  rects: Record<string, { x: number; y: number; w: number; h: number }>
  fx?: { transform: boolean; petals: number; any: number; faceKind: string | null }
  contrast?: Contrast
}
type Contrast = { parts: Record<string, number>; texts: Array<{ t: string; r: number; px: number }> }

/** 판 안 글자(보이는 것) 대비와 판 요소 대비를 재는 함수를 페이지에 둔다(window.__fbContrast) */
async function installProbes(page: Page) {
  await page.evaluate(() => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    const rgb = (css: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2], d[3]]
    }
    const lum = (c: number[]) => {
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
    const stopsOf = (el: Element): string[] => [...(getComputedStyle(el).backgroundImage.match(/rgba?\([^)]*\)/g) ?? [])]
    const w = window as unknown as Record<string, unknown>
    w.__fbContrast = () => {
      const board = document.querySelector<HTMLElement>('[data-testid=fizzbeat-board]')!
      const stops = stopsOf(board) // 판 바탕 크림 그라데이션 — 가장 나쁜 멈춤으로
      const worst = (c: string, bg = stops) => Math.min(...bg.map((s) => ratio(c, s)))
      const css = (sel: string, prop: string) => getComputedStyle(board.querySelector(sel)!).getPropertyValue(prop)
      const cap = (side: string) => board.querySelector(`[data-testid=pad-${side}] [data-fb-cap]`)!
      const parts = {
        ring: worst(css('.fb-drum > div[aria-hidden]', 'border-top-color')),
        rimEdge: worst(css('.fb-rim', 'stroke')),
        faceEdge: worst(css('[data-fb-face]', 'border-top-color')),
        boardEdge: worst(getComputedStyle(board).borderTopColor),
        livesEdge: worst(css('[data-testid=lives]', 'border-top-color')),
        padEdgeL: worst(getComputedStyle(cap('left')).borderTopColor, stopsOf(cap('left'))),
        padEdgeR: worst(getComputedStyle(cap('right')).borderTopColor, stopsOf(cap('right'))),
      }
      // 판 안 보이는 글자: 가장 가까운 칠한 조상(그라데이션이면 멈춤마다)과의 대비
      const texts: Array<{ t: string; r: number; px: number }> = []
      for (const el of board.querySelectorAll<HTMLElement>('*')) {
        const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!).join('').trim()
        if (!/[\p{L}\p{N}]/u.test(own) || el.closest('svg, [disabled]')) continue
        const r = el.getBoundingClientRect()
        if (r.width <= 1 || r.height <= 1) continue
        let bg: string[] = []
        for (let n: HTMLElement | null = el; n && !bg.length; n = n.parentElement) {
          const g = stopsOf(n)
          if (g.length) bg = g
          else if (rgb(getComputedStyle(n).backgroundColor)[3] === 255) bg = [getComputedStyle(n).backgroundColor]
        }
        texts.push({ t: own.slice(0, 24), r: worst(getComputedStyle(el).color, bg), px: parseFloat(getComputedStyle(el).fontSize) })
      }
      return { parts, texts }
    }
    w.__fbSeat = () => {
      const R = (q: string) => {
        const r = document.querySelector(q)!.getBoundingClientRect()
        return { x: Math.round(r.x * 2) / 2, y: Math.round(r.y * 2) / 2, w: Math.round(r.width * 2) / 2, h: Math.round(r.height * 2) / 2 }
      }
      return { board: R('[data-testid=fizzbeat-board]'), padL: R('[data-testid=pad-left]'), padR: R('[data-testid=pad-right]'), header: R('[data-testid=game-shell-header]') }
    }
  })
}

/**
 * 페이지 안에서 Start를 누르고, 박 시각(박 번호 at, 소수면 박 사이)마다 패드를 누르거나 자리·대비를 잰다.
 * 시각은 페이지 시계(setTimeout)로 맞춰 테스트 쪽 왕복 지연과 무관하다. 판정 창은 1단계 ±120ms(12틱)라 +15ms 누름은 넉넉히 안이다.
 */
async function playScript(page: Page, steps: Step[], untilBeat: number): Promise<Snap[]> {
  return page.evaluate(
    ([steps, untilBeat, BEAT, COUNT]) =>
      new Promise<Snap[]>((done) => {
        const w = window as unknown as { __fbSeat: () => Snap['rects']; __fbContrast: () => Contrast }
        const out: Snap[] = []
        const t0 = performance.now()
        ;(document.querySelector('[data-testid=fizzbeat-start]') as HTMLElement).click()
        const at = (beat: number) => (COUNT + beat) * BEAT + 15 - (performance.now() - t0)
        for (const s of steps) {
          setTimeout(() => {
            const snap: Snap = { name: s.snap ?? `press ${s.at} ${s.press}`, streak: !!document.querySelector('[data-testid=streak]'), rects: w.__fbSeat() }
            if (s.press) {
              const pad = document.querySelector(s.press === 'L' ? '[data-testid=pad-left]' : '[data-testid=pad-right]')!
              const before = new Set(pad.getAnimations({ subtree: true }))
              pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }))
              const a = pad.getAnimations({ subtree: true }).filter((x) => !before.has(x))
              const faceKind = document.querySelector('.fb-face-fx')?.getAttribute('data-kind') ?? null
              // 틀린 누름 직후 errorFlash 흔들림 중에도 패드 좌표가 움직이지 않는지 다시 잰다
              snap.rects = w.__fbSeat()
              snap.fx = {
                any: a.length,
                transform: a.some((x) => (x.effect as KeyframeEffect).getKeyframes().some((k) => 'transform' in k)),
                petals: a.filter((x) => ((x.effect as KeyframeEffect).target as Element | null)?.hasAttribute('data-fb-petal')).length,
                faceKind,
              }
            } else snap.contrast = w.__fbContrast()
            out.push(snap)
          }, at(s.at))
        }
        setTimeout(() => done(out), at(untilBeat))
      }),
    [steps, untilBeat, BEAT, COUNT_IN] as const,
  )
}

const checkContrast = (c: Contrast, where: string) => {
  for (const [k, v] of Object.entries(c.parts)) expect(v, `${where} 판 요소 ${k}`).toBeGreaterThanOrEqual(3)
  for (const t of c.texts) expect(t.r, `${where} 글자 '${t.t}'`).toBeGreaterThanOrEqual(t.px >= 24 ? 3 : 4.5)
  expect(c.texts.filter((t) => t.px < 13), `${where} 판 안 13px 미만 글자`).toEqual([])
}

for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`fizzbeat ${vp.width}×${vp.height}: 종이 판·대비·첫 화면 겹침 0·연속 배지 자리 고정·누름 연출·3단계 안내·판 안 광고 0 (카드 799)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/fizzbeat')
    const board = page.getByTestId('fizzbeat-board')
    await expect(page.getByTestId('fizzbeat-start')).toBeVisible()
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')
    await expect(page.getByTestId('fizzbeat-guide').locator('li')).toHaveCount(3)
    await installProbes(page)
    const first = await page.evaluate(() => (window as unknown as { __fbContrast: () => Contrast }).__fbContrast())
    checkContrast(first, '첫 화면')
    // 첫 화면 'Space to start'와 북 테·패드 겹침 0(모바일은 숨김, 1366은 판정 줄에 분리)
    const readyOverlap = await page.evaluate(() => {
      const hint = document.querySelector<HTMLElement>('[data-testid=fizzbeat-ready-hint]')
      const drum = document.querySelector<HTMLElement>('.fb-drum')!
      const padL = document.querySelector<HTMLElement>('[data-testid=pad-left]')!
      if (!hint) return 0
      const hr = hint.getBoundingClientRect()
      if (hr.width === 0 || hr.height === 0) return 0
      const dr = drum.getBoundingClientRect()
      const pr = padL.getBoundingClientRect()
      const o1 = Math.max(0, Math.min(hr.bottom, dr.bottom) - Math.max(hr.top, dr.top))
      const o2 = Math.max(0, Math.min(hr.bottom, pr.bottom) - Math.max(hr.top, pr.top))
      return Math.max(o1, o2)
    })
    expect(readyOverlap, '첫 화면 북 테·패드와 시작 안내 겹침').toBe(0)
    const before = await page.evaluate(() => (window as unknown as { __fbSeat: () => Snap['rects'] }).__fbSeat())

    // 박 0·1(쉼) → 박 2(3 = LEFT)·4(5 = RIGHT) 맞힘 → 박 4.6(창 밖) 누름 → 박 5(6 = LEFT)에 RIGHT(틀림 → 연속 끊김)
    const snaps = await playScript(
      page,
      [
        { at: 1.6, snap: 'streak-on' },
        { at: 2, press: 'L' },
        { at: 4, press: 'R' },
        { at: 4.6, snap: 'streak-5' },
        { at: 4.62, press: 'L' },
        { at: 5, press: 'R' },
        { at: 5.05, snap: 'during-shake' },
        { at: 5.4, snap: 'streak-off' },
      ],
      5.5,
    )
    const by = (n: string) => snaps.find((s) => s.name === n)!
    expect(by('streak-on').streak, '쉼 둘 뒤 연속 배지').toBe(true)
    expect(by('streak-off').streak, '틀린 뒤 배지 사라짐').toBe(false)
    for (const n of ['streak-on', 'streak-5', 'during-shake', 'streak-off']) {
      expect(by(n).rects, `${n}: 판·패드·머리 칸 자리(오답 흔들림 포함)`).toEqual(before)
    }
    checkContrast(by('streak-5').contrast!, '연속 배지·맞힘')
    checkContrast(by('streak-off').contrast!, '틀림')
    // 맞는 누름 = 패드 면 내려앉음 + 꽃잎 여섯 + 북면 즉시 누른 쪽 색 물듦, 창 밖 누름 = 반응 없음, 틀린 누름 = 꽃 숙임(꽃잎 없음)
    expect(by('press 2 L').fx).toMatchObject({ transform: true, petals: 6, faceKind: 'tap-L' })
    expect(by('press 4 R').fx).toMatchObject({ transform: true, petals: 6, faceKind: 'tap-R' })
    expect(by('press 4.62 L').fx).toMatchObject({ any: 0, transform: false, petals: 0 })
    expect(by('press 5 R').fx).toMatchObject({ transform: true, petals: 0, faceKind: 'wrong' })
    await expect(page.getByTestId('judgment')).toContainText('6 wanted L')
    await expect(page.getByTestId('lives')).toHaveAttribute('aria-label', 'Lives: 2')

    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })

  test(`fizzbeat ${vp.width}×${vp.height}: 신기록·큰 Best 결과에서도 판 자리 고정·상자 첫 화면 안·판 안 13px 미만 0·리더보드 아래 분리 (카드 799)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    // 최고 기록이 여섯 자리이고 아직 리더보드에 제출하지 않은 상태 — 리더보드 제출 폼이 뜨더라도 판 아래 줄로 분리되어 판이 늘지 않는다
    await ctx.addInitScript(() => localStorage.setItem('best:fizzbeat', '987654'))
    const page = await ctx.newPage()
    await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    await page.goto('/fizzbeat')
    await expect(page.getByTestId('fizzbeat-start')).toBeVisible()
    await expect(page.getByTestId('best')).toHaveText('987654')
    await installProbes(page)
    const seat = () => page.evaluate(() => (window as unknown as { __fbSeat: () => Snap['rects'] }).__fbSeat())
    const before = await seat()
    await page.getByTestId('fizzbeat-start').click() // 손을 떼면 3번 놓쳐 끝
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible()
    await page.waitForTimeout(400)
    const after = await seat()
    expect(after.header, '머리 칸').toEqual(before.header)
    expect(after.board, '판 자리').toEqual(before.board)
    const resCheck = await page.evaluate(() => {
      const board = document.querySelector('[data-testid=fizzbeat-board]')!.getBoundingClientRect()
      const lives = document.querySelector('[data-testid=lives]')!.getBoundingClientRect()
      const panel = document.querySelector('[data-overlay-panel]')!.getBoundingClientRect()
      const small: string[] = []
      const w = document.createTreeWalker(document.querySelector('[data-overlay-panel]')!, NodeFilter.SHOW_TEXT)
      const seen = new Set<Element>()
      let n: Node | null
      while ((n = w.nextNode())) {
        const t = (n.textContent ?? '').trim()
        const el = n.parentElement
        if (!t || !el || seen.has(el)) continue
        seen.add(el)
        const fs = parseFloat(getComputedStyle(el).fontSize)
        if (fs < 13) small.push(`${fs}px:${t}`)
      }
      return {
        panelTopAboveLivesBottom: panel.top >= lives.bottom - 1,
        panelInsideBoard: panel.bottom <= board.bottom + 2,
        panelInViewport: panel.bottom <= window.innerHeight,
        small,
        lbInPanel: !!document.querySelector('[data-overlay-panel] [data-testid=overlay-leaderboard]'),
        lbInStrip: !!document.querySelector('[data-testid=result-strip] [data-testid=overlay-leaderboard]'),
        docW: document.documentElement.scrollWidth,
      }
    })
    expect(resCheck.panelTopAboveLivesBottom, '결과 상자가 판 안 HUD(목숨) 아래에 놓인다').toBe(true)
    expect(resCheck.panelInsideBoard, '결과 상자가 판 안에 든다').toBe(true)
    expect(resCheck.panelInViewport, '결과 상자가 첫 화면 안에 든다').toBe(true)
    expect(resCheck.small, '결과 상자 안 13px 미만 글자').toEqual([])
    expect(resCheck.lbInPanel, '결과 상자 안 리더보드 중복 없음').toBe(false)
    expect(resCheck.lbInStrip, '판 아래 결과 줄에 리더보드 분리').toBe(true)
    expect(resCheck.docW).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

test('fizzbeat 움직임 줄이기: 맞는 누름에 내려앉음·꽃잎 없이 빛만, 판정은 같고 종료 시 결과 창 지연 0ms (카드 799)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/fizzbeat')
  await expect(page.getByTestId('fizzbeat-start')).toBeVisible()
  await installProbes(page)
  await page.evaluate(() => {
    const w = { tOver: -1, tOverlay: -1 }
    ;(window as unknown as { __rmEnd: typeof w }).__rmEnd = w
    const f = (t: number) => {
      const b = document.querySelector<HTMLElement>('[data-testid=fizzbeat-board]')
      if (w.tOver < 0 && b?.dataset.status === 'over') w.tOver = t
      if (w.tOverlay < 0 && document.querySelector('[data-overlay-panel]')) w.tOverlay = t
      if (w.tOverlay < 0) requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
  })
  const snaps = await playScript(page, [{ at: 2, press: 'L' }], 2.6)
  expect(snaps[0].fx!.any, '빛(불투명도) 애니메이션은 있다').toBeGreaterThan(0)
  expect(snaps[0].fx).toMatchObject({ transform: false, petals: 0, faceKind: 'tap-L' })
  await expect(page.getByTestId('judgment')).toContainText('3')
  await expect(page.getByTestId('judgment')).not.toContainText('wanted')
  // 남은 박은 놓쳐서 종료 → 움직임 줄이기에서는 결과 창 지연이 0ms(첫 다음 프레임 이내)
  await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 30_000 })
  const rmEnd = await page.evaluate(() => (window as unknown as { __rmEnd: { tOver: number; tOverlay: number } }).__rmEnd)
  expect(rmEnd.tOverlay - rmEnd.tOver, 'reduced-motion 결과 창 지연(ms)').toBeLessThanOrEqual(80)
  await ctx.close()
})
