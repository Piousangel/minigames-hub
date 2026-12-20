import { expect, test, type Page } from '@playwright/test'

// 카드 780 Snake 1차(실제 빌드): 엔진은 130ms마다 한 칸(칸 표지 data-testid=snake-head 그대로), 화면 뱀은 그 사이를 이어 그린다.
// 부딪히면 결과 창 전에 부딪힌 자리 별이 먼저. 움직임 줄이기면 칸 단위 그대로. 판 안 광고 0 · 페이지 오류 0.

/** 진짜 rAF마다 [머리 칸 번호, 머리 그림 x, y]를 ms 동안 모은다. */
async function sampleHead(page: Page, ms: number) {
  return page.evaluate(
    (ms) =>
      new Promise<[number, number, number][]>((resolve) => {
        const out: [number, number, number][] = []
        const board = document.querySelector('[data-testid=snake-board]')!
        const cells = () => [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone')).slice(0, 400)
        const t0 = performance.now()
        const f = () => {
          const i = cells().findIndex((e) => (e as HTMLElement).dataset.testid === 'snake-head')
          const m = (document.querySelector('[data-testid=snake-head-art]')?.getAttribute('transform') ?? '').match(/translate\(([-\d.]+) ([-\d.]+)\)/)
          if (m) out.push([i, Number(m[1]), Number(m[2])])
          if (performance.now() - t0 < ms) requestAnimationFrame(f)
          else resolve(out)
        }
        requestAnimationFrame(f)
      }),
    ms,
  )
}

async function start(page: Page, mobile: boolean) {
  if (mobile) await page.getByRole('button', { name: 'Steer up' }).tap()
  else await page.keyboard.press('ArrowUp')
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`snake ${vp.width}×${vp.height}: 틱 사이 머리가 미끄러지고 칸 표지는 틱마다 한 칸, 부딪힌 자리 → 결과 창, 판 안 광고 0 (카드 780)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.addInitScript(() => localStorage.setItem('best:snake', '999'))
    await page.goto('/snake')
    const board = page.getByTestId('snake-board')
    await expect(board).toBeVisible()
    await expect(page.getByTestId('snake-head-art')).toHaveAttribute('transform', /translate\(10\.500 10\.500\)/)
    await start(page, vp.mobile)
    const s = await sampleHead(page, 700)
    // 한 칸(같은 머리 칸 번호) 동안 그림 자리가 여러 번 바뀐다 = 순간이동이 아니라 미끄러짐
    const perCell = new Map<number, Set<string>>()
    for (const [i, x, y] of s) perCell.set(i, (perCell.get(i) ?? new Set()).add(`${x},${y}`))
    expect(Math.max(...[...perCell.values()].map((v) => v.size))).toBeGreaterThanOrEqual(3)
    // 위로 가는 동안 x는 그대로, y는 줄기만(뒤로 튀지 않음)
    for (let k = 1; k < s.length; k++) {
      expect(s[k][1]).toBeCloseTo(10.5, 3)
      expect(s[k][2]).toBeLessThanOrEqual(s[k - 1][2] + 1e-6)
    }
    // 칸 표지는 틱마다 정확히 한 칸 위(20칸 = 한 줄)
    const idx = [...new Set(s.map(([i]) => i))]
    for (let k = 1; k < idx.length; k++) expect(idx[k - 1] - idx[k]).toBe(20)
    // 위 벽에 부딪힘: 별이 먼저, 결과 창은 그 뒤
    await expect(page.getByTestId('snake-crash-mark')).toBeVisible({ timeout: 5000 })
    await expect(page.getByTestId('game-over')).toHaveCount(0)
    await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 3000 })
    await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
    await expect(board.locator('ins.adsbygoogle, [data-ad-slot], iframe')).toHaveCount(0)
    expect(errors).toEqual([])
    await ctx.close()
  })
}

test('snake 움직임 줄이기: 머리 그림이 칸 중심에만 선다(보간 없음) (카드 780)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  await page.keyboard.press('ArrowUp')
  const s = await sampleHead(page, 500)
  expect(s.length).toBeGreaterThan(5)
  for (const [, x, y] of s) {
    expect(Math.abs(x - Math.floor(x) - 0.5)).toBeLessThan(1e-6)
    expect(Math.abs(y - Math.floor(y) - 0.5)).toBeLessThan(1e-6)
  }
  await expect(page.getByTestId('snake-body')).toHaveAttribute('data-progress', '0.00')
  await ctx.close()
})

// ── 카드 780 2차 ──

type TurnSample = { t: number; cell: number; prev: number; dir: string; x: number; y: number; a: number; ticks: number }
/**
 * 실제 브라우저에서 틱 안 두 번 꺾기: 엔진 틱(머리 칸이 옮겨 감) 뒤 `at`ms에 두 입력을 한꺼번에 넣고(같은 틱 안 보장),
 * 그 뒤 엔진 틱 3번 동안 매 프레임·매 커밋 [엔진 머리 칸, 직전 머리 칸, data-dir, 머리 그림 x·y·각]을 모은다.
 */
async function doubleTurn(page: Page, first: string, second: string, at: number, pad: boolean) {
  return page.evaluate(
    ([first, second, at, pad]) =>
      new Promise<{ samples: TurnSample[]; inputT: number; startDir: string }>((resolve) => {
        const board = document.querySelector('[data-testid=snake-board]')!
        const cells = () => [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone') && !e.matches('[role=alertdialog]')).slice(0, 400) as HTMLElement[]
        const head = () => {
          const cs = cells()
          const i = cs.findIndex((e) => e.dataset.testid === 'snake-head')
          return { i, dir: cs[i]?.dataset.dir ?? '' }
        }
        const KEYS: Record<string, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
        const press = (d: string) => {
          if (pad) (document.querySelector(`[aria-label="Steer ${d}"]`) as HTMLButtonElement).click()
          else window.dispatchEvent(new KeyboardEvent('keydown', { key: KEYS[d], bubbles: true }))
        }
        const samples: TurnSample[] = []
        let last = head().i
        let prev = last
        let ticks = 0
        let inputT = -1
        let startDir = ''
        const t0 = performance.now()
        const rec = () => {
          const h = head()
          if (h.i !== last) {
            prev = last
            last = h.i
            ticks++
            if (inputT < 0 && ticks === 1) {
              startDir = h.dir
              setTimeout(() => {
                inputT = performance.now() - t0
                press(first as string)
                press(second as string)
                rec()
              }, at as number)
            }
          }
          const m = (document.querySelector('[data-testid=snake-head-art]')?.getAttribute('transform') ?? '').match(/translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)/)
          if (m) samples.push({ t: performance.now() - t0, cell: h.i, prev, dir: h.dir, x: +m[1], y: +m[2], a: +m[3], ticks })
        }
        const mo = new MutationObserver(rec)
        mo.observe(board, { subtree: true, attributes: true, attributeFilter: ['data-testid', 'transform'] })
        const loop = () => {
          rec()
          if (ticks < 4 || inputT < 0) requestAnimationFrame(loop)
          else {
            mo.disconnect()
            resolve({ samples, inputT, startDir })
          }
        }
        requestAnimationFrame(loop)
      }),
    [first, second, at, pad] as const,
  )
}
const C = (i: number) => ({ x: (i % 20) + 0.5, y: Math.floor(i / 20) + 0.5 })
const DV: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const ANG: Record<string, number> = { right: 0, down: 90, left: 180, up: -90 }
const turnOf = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180
function distToSegment(h: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
  const vx = b.x - a.x
  const vy = b.y - a.y
  const L = vx * vx + vy * vy
  const t = L ? Math.max(0, Math.min(1, ((h.x - a.x) * vx + (h.y - a.y) * vy) / L)) : 0
  return Math.hypot(h.x - (a.x + vx * t), h.y - (a.y + vy * t))
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  for (const [first, second, at] of [
    ['left', 'down', 30],
    ['right', 'up', 105], // 틱 끝 무렵(1차는 머리가 다음 칸 가까이 갔다가 튀어 돌아와 꺾였다)
  ] as const) {
    test(`snake ${vp.width} 틱 안 두 번 꺾기 위→${first}→${second}(틱 ${at}ms): 엔진은 다음 틱 ${first}·그다음 ${second}, 화면 머리는 엔진이 정하는 칸을 넘지 않고 그 칸에서 같은 쪽으로 (카드 780 2차)`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.goto('/snake')
      await expect(page.getByTestId('snake-board')).toBeVisible()
      await start(page, vp.mobile)
      await page.waitForTimeout(300) // 위로 두 칸쯤
      const { samples, inputT, startDir } = await doubleTurn(page, first, second, at, vp.mobile)
      expect(startDir).toBe('up')
      // 엔진: 입력 뒤 첫 틱 = first, 둘째 틱 = second (틱 안 두 입력이 둘 다 산다)
      const after = samples.filter((s) => s.t > inputT)
      const tickDirs: string[] = []
      for (let k = 1; k < after.length; k++) if (after[k].cell !== after[k - 1].cell) tickDirs.push(after[k].dir)
      expect(tickDirs.slice(0, 2)).toEqual([first, second])
      // 화면: 모든 표본에서 머리 그림은 [직전 엔진 머리 칸 → 지금 엔진 머리 칸] 위(엔진이 다음 방향을 정하는 칸을 넘지 않는다).
      // 첫 틱을 보기 전 표본은 직전 칸을 모르니 뺀다.
      const known = samples.filter((s) => s.ticks >= 1)
      expect(known.length).toBeGreaterThan(20)
      for (const s of known) expect(distToSegment(s, C(s.prev), C(s.cell)), JSON.stringify(s)).toBeLessThan(0.02)
      // 입력 뒤 첫 틱 전까지: 위로만 간다(first·second 쪽으로 미리 휘지 않는다), 고개는 2프레임(≤40ms) 안에 first 쪽으로
      const pre = after.filter((s) => s.ticks === after[0].ticks)
      for (const s of pre) expect(s.x).toBeCloseTo(C(s.cell).x, 2)
      const look = pre.filter((s) => s.t <= inputT + 40)
      expect(look.length).toBeGreaterThan(0)
      expect(Math.sign(turnOf(ANG.up, look[look.length - 1].a))).toBe(Math.sign(turnOf(ANG.up, ANG[first])))
      expect(Math.abs(turnOf(ANG.up, look[look.length - 1].a))).toBeGreaterThan(5)
      // 첫 틱 뒤: first 쪽으로 움직인다(직전 칸 = 위로 간 칸)
      const t1 = after.filter((s) => s.ticks === after[0].ticks + 1)
      const d1 = DV[first]
      expect(t1.length).toBeGreaterThan(2)
      expect((t1[t1.length - 1].x - t1[0].x) * d1[0] + (t1[t1.length - 1].y - t1[0].y) * d1[1]).toBeGreaterThan(0.3)
      expect(errors).toEqual([])
      await ctx.close()
    })
  }
}

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 360, height: 740, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`snake ${vp.width}×${vp.height} 결과 창: 판 크기·D-pad 자리 그대로, 상자는 판 안(넘침 0), Try again이 보인다 (카드 780 D5)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    // 기록이 있어 결과 상자에 '기록 차이'·리더보드 제출 칸이 붙는 가장 긴 경우
    await page.addInitScript(() => localStorage.setItem('best:snake', '999'))
    await page.goto('/snake')
    const board = page.getByTestId('snake-board')
    await expect(board).toBeVisible()
    await page.waitForTimeout(700) // 판 등장 애니메이션
    const box = () => board.evaluate((el) => { const r = el.getBoundingClientRect(); return { y: Math.round(r.y), h: (el as HTMLElement).offsetHeight, w: (el as HTMLElement).offsetWidth } })
    const b0 = await box()
    const pad0 = vp.mobile ? (await page.getByRole('button', { name: 'Steer up' }).boundingBox())!.y : 0
    await start(page, vp.mobile)
    const over = page.getByTestId('game-over')
    await expect(over).toBeVisible({ timeout: 8000 })
    await expect(over.locator('form, [data-testid=overlay-submit-done]').first()).toBeVisible()
    await page.waitForTimeout(800)
    expect(await box()).toEqual(b0)
    if (vp.mobile) expect((await page.getByRole('button', { name: 'Steer up' }).boundingBox())!.y).toBe(pad0)
    const fit = await over.evaluate((root) => {
      const panel = root.querySelector('[data-overlay-panel]') as HTMLElement
      const btn = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Try again') as HTMLElement
      return {
        top: panel.offsetTop,
        bottom: panel.offsetTop + panel.offsetHeight,
        seat: (root as HTMLElement).clientHeight,
        scroll: panel.scrollHeight - panel.clientHeight,
        btnBottom: btn.offsetTop + btn.offsetHeight - panel.scrollTop,
        panelH: panel.clientHeight,
      }
    })
    expect(fit.top).toBeGreaterThanOrEqual(0)
    expect(fit.bottom).toBeLessThanOrEqual(fit.seat) // 판 밖으로 넘치지 않는다
    expect(fit.btnBottom).toBeLessThanOrEqual(fit.panelH) // Try again은 스크롤 없이 보인다
    if (vp.width !== 360) expect(fit.scroll).toBeLessThanOrEqual(1) // 390·1366은 상자가 판 안에 다 든다
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
    if (vp.mobile) {
      // 상자 위를 손가락으로 밀어도 페이지가 내려간다(상자가 넘치는 360은 상자 안이 먼저, 끝에 닿으면 페이지) — 결과 뒤 PLAY NEXT·리더보드로
      const cdp = await ctx.newCDPSession(page)
      const p = (await over.locator('[data-overlay-panel]').boundingBox())!
      const ys: number[] = [await page.evaluate(() => window.scrollY)]
      for (let i = 0; i < 3; i++) {
        await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(p.x + p.width / 2), y: Math.round(p.y + p.height / 2), xDistance: 0, yDistance: -150, gestureSourceType: 'touch', speed: 800 })
        await page.waitForTimeout(250)
        ys.push(await page.evaluate(() => window.scrollY))
      }
      expect(ys[0]).toBe(0)
      expect(ys.at(-1), `상자 위 터치 밀기 scrollY ${ys.join('→')}`).toBeGreaterThan(100)
      if (vp.width !== 360) expect(ys[1], '넘치지 않는 상자는 첫 밀기부터 페이지가 내려간다').toBeGreaterThan(50)
    }
    await ctx.close()
  })
}

test('snake 390 판 위 꽃: 칸보다 크게(1.4칸 이상), 처음 필 때만 꽃잎 연출 (카드 780 D4)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  // 사과 자리를 정한다: 무작위 0.99 → 첫 사과 (16,19). 아래로 (10,19) → 오른쪽 (16,19)에서 먹고 → 위로.
  await page.addInitScript(() => {
    Math.random = () => 0.99
  })
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  // 틱(130ms) 안에 꺾어야 하므로 페이지 안에서 머리 칸을 보고 바로 누른다
  await page.evaluate(() => {
    const board = document.querySelector('[data-testid=snake-board]')!
    const cells = () => [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone') && !e.matches('[role=alertdialog]')).slice(0, 400) as HTMLElement[]
    const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
    let step = 0
    new MutationObserver(() => {
      const i = cells().findIndex((e) => e.dataset.testid === 'snake-head')
      if (step === 0 && i === 390) {
        key('ArrowRight')
        step = 1
      } else if (step === 1 && i === 396) {
        key('ArrowUp')
        step = 2
      }
    }).observe(board, { subtree: true, attributes: true, attributeFilter: ['data-testid'] })
    key('ArrowDown')
  })
  await expect(page.getByTestId('score')).toHaveText(/1/, { timeout: 4000 })
  // 꼬리가 (16,19)를 비키면 꽃이 처음 핀다(꽃잎 연출 1번)
  const bud = page.getByTestId('snake-bud')
  await expect(bud).toHaveCount(1, { timeout: 3000 })
  await expect(page.getByTestId('snake-bloom-burst')).toHaveCount(1)
  await expect(bud).toHaveAttribute('data-first', '')
  const size = await bud.evaluate((svg) => {
    const cell = svg.closest('[data-testid=snake-board] > div')! as HTMLElement
    return { bud: svg.getBoundingClientRect().width, cell: cell.offsetWidth }
  })
  expect(size.bud / size.cell).toBeGreaterThanOrEqual(1.4)
  await ctx.close()
})

// ── 카드 780 마감: 빠른 연속 먹기 꽃 키우기 · 두 번째 입력 눈동자 반응 · Daily 결과 판 높이 고정 ──

test('snake 390 빠른 연속 먹기(3초 내 2개): 두 번째 꽃이 첫 꽃보다 실제로 더 크게 핀다 (카드 780 D4)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  // score 0일 때(초기·첫 먹기) Math.random=0 → 첫 사과 (0,0)·두 번째 사과 (4,0), score ≥ 1일 때(두 번째 먹기) 0.99 → 세 번째 사과 (19,19)로 두 꽃을 가리지 않는다.
  await page.addInitScript(() => {
    Math.random = () => (Number(document.querySelector('[data-testid=score]')?.textContent || 0) >= 1 ? 0.99 : 0)
  })
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  await page.evaluate(() => {
    const board = document.querySelector('[data-testid=snake-board]')!
    const cells = () => [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone') && !e.matches('[role=alertdialog]')).slice(0, 400) as HTMLElement[]
    const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
    let step = 0
    new MutationObserver(() => {
      const i = cells().findIndex((e) => e.dataset.testid === 'snake-head')
      if (step === 0 && i === 10) {
        key('ArrowLeft') // (10,0) → (0,0)
        step = 1
      } else if (step === 1 && i === 0) {
        key('ArrowDown') // (0,0) 먹음 → (0,1)
        step = 2
      } else if (step === 2 && i === 20) {
        key('ArrowRight') // (0,1) → (4,1)
        step = 3
      } else if (step === 3 && i === 24) {
        key('ArrowUp') // (4,1) → (4,0) 먹기(3초 내 두 번째!)
        step = 4
      } else if (step === 4 && i === 4) {
        key('ArrowRight') // (4,0)에서 오른쪽으로 빠져나와 꼬리가 두 꽃을 모두 비킨다
        step = 5
      }
    }).observe(board, { subtree: true, attributes: true, attributeFilter: ['data-testid'] })
    key('ArrowUp')
  })
  await expect(page.getByTestId('score')).toHaveText(/2/, { timeout: 6000 })
  const buds = page.getByTestId('snake-bud')
  await expect(buds).toHaveCount(2, { timeout: 4000 })
  const widths = await page.evaluate(() => {
    const board = document.querySelector('[data-testid=snake-board]')!
    const cells = [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone') && !e.matches('[role=alertdialog]')).slice(0, 400)
    const first = cells[0].querySelector('[data-testid=snake-bud]') as SVGElement
    const fast = cells[4].querySelector('[data-testid=snake-bud]') as SVGElement
    return {
      firstW: first.getBoundingClientRect().width,
      fastW: fast.getBoundingClientRect().width,
      fastStreak: fast.getAttribute('data-streak'),
    }
  })
  expect(widths.fastStreak).toBe('1')
  expect(widths.fastW).toBeGreaterThan(widths.firstW * 1.1)
  await ctx.close()
})

test('snake 390 한 틱 안 두 번째 방향 입력: 눈동자가 다음 틱 전에 즉시 바뀐다 (카드 780 마감)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await page.goto('/snake')
  await expect(page.getByTestId('snake-board')).toBeVisible()
  await start(page, true)
  await page.waitForTimeout(280) // 위로 진행 중
  const res = await page.evaluate(
    () =>
      new Promise<{ before: string; after1: string; after2: string }>((resolve) => {
        const board = document.querySelector('[data-testid=snake-board]')!
        const cells = () => [...board.children].filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone') && !e.matches('[role=alertdialog]')).slice(0, 400) as HTMLElement[]
        const headIdx = () => cells().findIndex((e) => e.dataset.testid === 'snake-head')
        const pupil = () => document.querySelector('[data-testid=snake-pupil]')?.getAttribute('transform') ?? ''
        const tap = (d: string) => (document.querySelector(`[aria-label="Steer ${d}"]`) as HTMLButtonElement).click()
        const startIdx = headIdx()
        const mo = new MutationObserver(() => {
          if (headIdx() === startIdx) return
          mo.disconnect()
          // 새 틱 직후: 130ms 여유 안에 두 입력을 넣고 각 커밋 직후 눈동자를 읽는다
          const before = pupil()
          tap('left')
          requestAnimationFrame(() => {
            const after1 = pupil()
            tap('down')
            requestAnimationFrame(() => {
              const after2 = pupil()
              resolve({ before, after1, after2 })
            })
          })
        })
        mo.observe(board, { subtree: true, attributes: true, attributeFilter: ['data-testid'] })
      }),
  )
  expect(res.before).toBe('translate(0.00 0.00)')
  expect(res.after1).toBe('translate(0.00 -0.06)')
  expect(res.after2).toBe('translate(-0.05 -0.06)')
  await ctx.close()
})

for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`snake Daily ${vp.width}×${vp.height} 결과 창: 판 높이·D-pad 고정, 상자는 판 안(넘침 0) (카드 780 D5)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    // 오늘 더 높은 기록이 있는 경우('best today 12' 줄 포함) — Daily 결과 상자가 가장 긴 경우
    await page.addInitScript(() => {
      const today = new Date().toISOString().slice(0, 10)
      localStorage.setItem('best:snake:daily', JSON.stringify({ date: today, score: 12 }))
      localStorage.setItem('best:snake:streak', JSON.stringify({ lastDate: today, streak: 3 }))
    })
    await page.goto('/snake?ref=qa&daily=1')
    const board = page.getByTestId('snake-board')
    await expect(board).toBeVisible()
    await expect(page.getByTestId('daily-toggle')).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(700)
    const box = () => board.evaluate((el) => ({ h: (el as HTMLElement).offsetHeight, w: (el as HTMLElement).offsetWidth }))
    const b0 = await box()
    const pad0 = vp.mobile ? (await page.getByRole('button', { name: 'Steer up' }).boundingBox())!.y : 0
    await start(page, vp.mobile)
    const over = page.getByTestId('game-over')
    await expect(over).toBeVisible({ timeout: 8000 })
    await expect(page.getByTestId('snake-daily-result')).toBeVisible()
    await page.waitForTimeout(700)
    expect(await box()).toEqual(b0)
    if (vp.mobile) expect((await page.getByRole('button', { name: 'Steer up' }).boundingBox())!.y).toBe(pad0)
    const fit = await over.evaluate((root) => {
      const panel = root.querySelector('[data-overlay-panel]') as HTMLElement
      return {
        top: panel.offsetTop,
        bottom: panel.offsetTop + panel.offsetHeight,
        seat: (root as HTMLElement).clientHeight,
        scroll: panel.scrollHeight - panel.clientHeight,
      }
    })
    expect(fit.top).toBeGreaterThanOrEqual(0)
    expect(fit.bottom).toBeLessThanOrEqual(fit.seat)
    expect(fit.scroll).toBeLessThanOrEqual(1)
    await ctx.close()
  })
}
