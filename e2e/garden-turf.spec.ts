import { expect, test, type Page } from '@playwright/test'
import { applyMove, cellSides, initialState, isOver, result, type TurfMove, type TurfState } from '../src/lib/games/gardenturf/engine'
import { chooseMove, mulberry32 } from '../src/lib/games/gardenturf/ai'

// Garden Turf — 내부 확인용 /tools/garden-turf(noindex)와 공개 /garden-turf(#294). "그럴듯하지만 틀린 결과"를 떨어뜨리는 검사:
// ① 엔진이 낸 수순(고정 시드)을 화면 탭·끌기로 끝까지 두면 결과 꽃 점수·넓이가 엔진 값과 같다 ② 컴퓨터가 첫 수에 응답한다
// ③ 되돌리기가 내 수 + 컴퓨터 수를 함께 되돌린다 ④ 끌었다 돌아오면 울타리가 서지 않는다 ⑤ 360·390·1366 첫 화면 안·가로 넘침 0·버튼 44px.
// 판 좌표: viewBox 388 = 테두리 12 + 칸 52×7 + 12 (TurfBoard.tsx).
const B = 388
const F = 12
const C = 52
const N = 7
const BOARD = 'Garden Turf board'
/** 게임 판 안만(첫 수 안내의 예시 판 그림에도 울타리·땅이 있다). */
const onBoard = (page: Page, sel: string) => page.getByRole('img', { name: BOARD }).locator(sel)

async function boardPt(page: Page, vx: number, vy: number) {
  const box = (await page.getByRole('img', { name: BOARD }).boundingBox())!
  const k = box.width / B
  return { x: box.x + vx * k, y: box.y + vy * k }
}
const cellPt = (page: Page, cell: number) => boardPt(page, F + (cell % N) * C + C / 2, F + Math.floor(cell / N) * C + C / 2)
const sidePt = (page: Page, cell: number, side: number) => {
  const r = Math.floor(cell / N)
  const c = cell % N
  const [x, y] = [
    [c + 0.5, r],
    [c + 1, r + 0.5],
    [c + 0.5, r + 1],
    [c, r + 0.5],
  ][side]
  return boardPt(page, F + x * C, F + y * C)
}
async function tap(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.up()
}
async function drag(page: Page, p: { x: number; y: number }, path: [number, number][]) {
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  for (const [dx, dy] of path) await page.mouse.move(p.x + dx, p.y + dy, { steps: 5 })
  await page.mouse.up()
}
const DIR: [number, number][] = [
  [0, -60],
  [60, 0],
  [0, 60],
  [-60, 0],
]

/** 화면으로 수 하나: 말 탭 → 칸 탭(제자리면 같은 말 다시) → 울타리(손잡이 탭, 또는 말 칸에서 끌기). */
async function playMove(page: Page, s: TurfState, m: TurfMove, useDrag: boolean) {
  const from = s.pieces[m.piece]
  await tap(page, await cellPt(page, from))
  await expect(page.getByTestId('gt-play')).toHaveAttribute('data-phase', 'move')
  await tap(page, await cellPt(page, m.to))
  await expect(page.getByTestId('gt-play')).toHaveAttribute('data-phase', 'fence')
  const side = cellSides(N, m.to).indexOf(m.fence)
  if (useDrag) await drag(page, await cellPt(page, m.to), [DIR[side]])
  else await tap(page, await sidePt(page, m.to, side))
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

test.describe('garden-turf', () => {
  for (const vp of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`모드 선택·판이 ${vp.width}×${vp.height} 첫 화면 안, 가로 넘침 0, 버튼 44px, noindex`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await page.goto('/tools/garden-turf/')
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      await expect(page.getByTestId('gt-rules')).toBeVisible()
      const cpuBtn = (await page.getByRole('button', { name: 'Play the computer' }).boundingBox())!
      expect(cpuBtn.y + cpuBtn.height).toBeLessThanOrEqual(vp.height)
      await noOverflow(page)
      for (const b of await page.getByTestId('gt-menu').getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await page.getByRole('button', { name: '2 players · one device' }).click()
      const board = (await page.getByRole('img', { name: BOARD }).boundingBox())!
      const restart = (await page.getByRole('button', { name: '↺ Restart' }).boundingBox())!
      expect(board.y).toBeGreaterThanOrEqual(0)
      expect(restart.y + restart.height).toBeLessThanOrEqual(vp.height)
      for (const b of await page.getByTestId('gt-play').getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await noOverflow(page)
      expect(errors).toEqual([])
    })
  }

  test('2인: 고정 시드 수순을 화면으로 끝까지 두면 결과 꽃 점수·넓이 = 엔진 값', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/tools/garden-turf/')
    await page.getByRole('button', { name: '2 players · one device' }).click()
    const play = page.getByTestId('gt-play')
    const rng = mulberry32(5)
    let s = initialState()
    let i = 0
    while (!isOver(s)) {
      const m = chooseMove(s, 'normal', { rng })!
      await playMove(page, s, m, i % 3 === 2)
      s = applyMove(s, m)
      i++
      await expect(play).toHaveAttribute('data-ply', String(s.ply))
    }
    const r = result(s)
    await expect(page.getByTestId('gt-result')).toHaveText(r.winner === null ? "It's a draw" : `${r.winner === 0 ? 'Mallang' : 'Tori'} wins!`)
    await expect(page.getByTestId('gt-final-0')).toHaveText(String(r.score[0]))
    await expect(page.getByTestId('gt-final-1')).toHaveText(String(r.score[1]))
    // 색칠된 땅 칸 수 = 넓이(동점 가르기 값)
    await expect(onBoard(page, '[data-turf="0"]')).toHaveCount(r.tiles[0])
    await expect(onBoard(page, '[data-turf="1"]')).toHaveCount(r.tiles[1])
    const again = (await page.getByRole('button', { name: 'Again', exact: true }).boundingBox())!
    expect(again.y + again.height).toBeLessThanOrEqual(844)
    await page.getByRole('button', { name: 'Again', exact: true }).click()
    await expect(play).toHaveAttribute('data-ply', '0')
  })

  test('컴퓨터(보통): 내 첫 수에 2초 안에 응답, 되돌리기는 두 수를 함께 되돌린다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/tools/garden-turf/')
    await page.getByRole('radio', { name: 'Normal' }).click()
    await page.getByRole('button', { name: 'Play the computer' }).click()
    const play = page.getByTestId('gt-play')
    const s = initialState()
    const m: TurfMove = { piece: 0, to: s.pieces[0] + N, fence: cellSides(N, s.pieces[0] + N)[2]! }
    await playMove(page, s, m, false)
    await expect(play).toHaveAttribute('data-ply', /^[12]$/)
    await expect(play).toHaveAttribute('data-ply', '2', { timeout: 2000 })
    await expect(play).toHaveAttribute('data-turn', '0')
    await expect(onBoard(page, '[data-fresh]')).toHaveCount(1)
    await page.getByRole('button', { name: '↶ Undo' }).click()
    await expect(play).toHaveAttribute('data-ply', '0')
    await expect(onBoard(page, '[data-fence]')).toHaveCount(0)
  })

  test('울타리: 끌었다 누른 곳으로 돌아와 떼면 서지 않고, Move back은 이동을 취소', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/tools/garden-turf/')
    await page.getByRole('button', { name: '2 players · one device' }).click()
    const play = page.getByTestId('gt-play')
    const s = initialState()
    await tap(page, await cellPt(page, s.pieces[0]))
    await tap(page, await cellPt(page, s.pieces[0] + 1))
    await expect(play).toHaveAttribute('data-phase', 'fence')
    await drag(page, await cellPt(page, s.pieces[0] + 1), [
      [60, 0],
      [0, 0],
    ])
    await expect(play).toHaveAttribute('data-ply', '0')
    await expect(onBoard(page, '[data-fence]')).toHaveCount(0)
    await page.getByRole('button', { name: '↶ Move back' }).click()
    await expect(play).toHaveAttribute('data-phase', 'pick')
    await expect(onBoard(page, `[data-piece="0"]`)).toHaveAttribute('data-cell', String(s.pieces[0]))
  })
})

/** 고정 시드 2인 한 판을 화면으로 끝까지 두고 엔진 결과를 돌려준다. beforeLast = 마지막 수 직전에 부른다(카드 770 끝 순간 관찰). */
async function playDuoGame(page: Page, seed: number, beforeLast?: () => Promise<void>) {
  const play = page.getByTestId('gt-play')
  const rng = mulberry32(seed)
  let s = initialState()
  let i = 0
  while (!isOver(s)) {
    const m = chooseMove(s, 'normal', { rng })!
    if (beforeLast && isOver(applyMove(s, m))) await beforeLast()
    await playMove(page, s, m, i % 3 === 2)
    s = applyMove(s, m)
    i++
    await expect(play).toHaveAttribute('data-ply', String(s.ply))
  }
  return { s, r: result(s) }
}

// 공개 /garden-turf(#294): 색인 대상·모드 선택 첫 화면·첫 수 안내·결과(꽃 점수·넓이 = 엔진 값, 공유 문구)·판의 꽃 9송이·Restart 확인·게임판 안 광고 0.
test.describe('garden-turf 공개 페이지', () => {
  for (const vp of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height}: 색인 대상, 모드 선택·판·Restart 첫 화면 안, 가로 넘침 0, 버튼 44px, 첫 수 안내, 게임판 광고 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await page.goto('/garden-turf')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/garden-turf$/)
      const ld = await page.locator('script[type="application/ld+json"]').allTextContents()
      expect(ld.some((t) => t.includes('"VideoGame"') && t.includes('Garden Turf') && t.includes('MultiPlayer'))).toBe(true)
      expect(ld.some((t) => t.includes('"FAQPage"'))).toBe(true)
      await expect(page.getByTestId('gt-menu')).toBeVisible()
      for (const name of ['2 players · one device', 'Play the computer']) {
        const b = (await page.getByRole('button', { name }).boundingBox())!
        expect(b.y + b.height, name).toBeLessThanOrEqual(vp.height)
      }
      await noOverflow(page)
      for (const b of await page.getByTestId('gt-menu').getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      await page.getByRole('button', { name: '2 players · one device' }).click()
      expect(await page.evaluate(() => scrollY)).toBe(0)
      await expect(page.getByTestId('gt-coach')).toBeVisible()
      // 정원 고유 규칙(#331): 판에 꽃 9송이, 첫 수 전에는 '추정' 줄을 보이지 않는다
      await expect(onBoard(page, '[data-flower]')).toHaveCount(9)
      await expect(page.locator('[data-testid^="gt-near-"]')).toHaveCount(0)
      const board = (await page.getByRole('img', { name: BOARD }).boundingBox())!
      const restart = (await page.getByRole('button', { name: '↺ Restart' }).boundingBox())!
      expect(board.y).toBeGreaterThanOrEqual(0)
      expect(board.y + board.height).toBeLessThanOrEqual(vp.height)
      expect(restart.y + restart.height).toBeLessThanOrEqual(vp.height)
      for (const b of await page.getByTestId('gt-play').getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await noOverflow(page)
      expect(errors).toEqual([])
    })
  }

  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height} 2인 한 판: 결과 꽃 점수·넓이 = 엔진 값, 승패 한 줄·공유 문구, Copy·Again·Change mode 첫 화면 안, 푸터가 덮지 않음`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize(vp)
      await page.goto('/garden-turf')
      await page.getByRole('button', { name: '2 players · one device' }).click()
      const { r } = await playDuoGame(page, 5)
      await expect(page.getByTestId('gt-result')).toHaveText(r.winner === null ? "It's a draw" : `${r.winner === 0 ? 'Mallang' : 'Tori'} wins!`)
      await expect(page.getByTestId('gt-final-0')).toHaveText(String(r.score[0]))
      await expect(page.getByTestId('gt-final-1')).toHaveText(String(r.score[1]))
      await expect(onBoard(page, '[data-turf="0"]')).toHaveCount(r.tiles[0])
      await expect(onBoard(page, '[data-turf="1"]')).toHaveCount(r.tiles[1])
      // 영역 꽃 수 표: 편별 합 = 점수(꽃)
      for (const p of [0, 1]) {
        const sizes = await onBoard(page, `[data-region-label][data-owner="${p}"]`).evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-size'))))
        expect(sizes.reduce((a, b) => a + b, 0)).toBe(r.score[p])
      }
      await expect(page.getByTestId('gt-share')).toHaveText(`Garden Turf · Mallang ${r.score[0]}–${r.score[1]} Tori`)
      await expect(page.getByTestId('gt-verdict')).toBeVisible()
      for (const name of ['Copy', 'Again', 'Change mode']) {
        const btn = page.getByRole('button', { name, exact: true })
        await btn.scrollIntoViewIfNeeded()
        const b = (await btn.boundingBox())!
        expect(b.height, name).toBeGreaterThanOrEqual(44)
        expect(b.y + b.height, name).toBeLessThanOrEqual(vp.height)
        // 버튼 가운데를 사이트 푸터 등 다른 요소가 덮지 않는다
        const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent ?? '', [b.x + b.width / 2, b.y + b.height / 2])
        expect(top, name).toContain(name)
      }
      await page.getByRole('button', { name: 'Change mode', exact: true }).click()
      await expect(page.getByTestId('gt-menu')).toBeVisible()
    })
  }

  // 카드 770: 끝나는 순간 판 SVG가 새로 만들어져(끝 분기가 다른 트리) 말·꽃 그림이 한 프레임 비었다. 결과 머리는 승패 연출 뒤에 뜬다.
  test('390 2인 한 판: 끝나는 순간 판 SVG·말·꽃 그림이 그대로(빠짐 0), 결과 머리는 마지막 수 600ms 뒤 이후', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/garden-turf')
    await page.getByRole('button', { name: '2 players · one device' }).click()
    await playDuoGame(page, 5, () =>
      page.evaluate(() => {
        const w = { removed: 0, replaced: 0, lastUp: 0, resultAt: 0 }
        ;(window as unknown as { __w: typeof w }).__w = w
        document.addEventListener('pointerup', () => (w.lastUp = performance.now()), true)
        const svg = document.querySelector('svg[aria-label="Garden Turf board"]')!
        svg.setAttribute('data-mark', '770')
        new MutationObserver((recs) => {
          for (const r of recs) {
            for (const n of r.removedNodes) {
              if (!(n instanceof Element)) continue
              if (n.matches('svg[aria-label="Garden Turf board"]') || n.querySelector('svg[aria-label="Garden Turf board"]')) w.replaced++
              w.removed += [...(n.matches('image') ? [n] : []), ...n.querySelectorAll('image')].filter((i) => !i.closest('[data-fx]')).length
            }
            for (const n of r.addedNodes) if (!w.resultAt && n instanceof Element && (n.matches('[data-testid="gt-result"]') || n.querySelector('[data-testid="gt-result"]'))) w.resultAt = performance.now()
          }
        }).observe(document.body, { subtree: true, childList: true })
      }),
    )
    await expect(page.getByTestId('gt-result')).toBeVisible()
    const w = await page.evaluate(() => (window as unknown as { __w: { removed: number; replaced: number; lastUp: number; resultAt: number } }).__w)
    expect(w.replaced).toBe(0)
    expect(w.removed).toBe(0)
    expect(w.resultAt - w.lastUp).toBeGreaterThanOrEqual(600)
    await expect(page.locator('svg[aria-label="Garden Turf board"][data-mark="770"]')).toHaveCount(1)
  })

  test('컴퓨터(보통): 내 첫 수에 2초 안에 응답, Restart는 확인을 거친다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/garden-turf')
    await page.getByRole('radio', { name: 'Normal' }).click()
    await page.getByRole('button', { name: 'Play the computer' }).click()
    const play = page.getByTestId('gt-play')
    const s = initialState()
    const m: TurfMove = { piece: 0, to: s.pieces[0] + N, fence: cellSides(N, s.pieces[0] + N)[2]! }
    await playMove(page, s, m, false)
    await expect(play).toHaveAttribute('data-ply', '2', { timeout: 2000 })
    await expect(page.getByTestId('gt-coach')).toHaveCount(0)
    await page.getByRole('button', { name: '↺ Restart' }).click()
    const confirm = page.getByRole('dialog', { name: 'Restart this game?' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Keep playing' }).click()
    await expect(play).toHaveAttribute('data-ply', '2')
    await page.getByRole('button', { name: '↺ Restart' }).click()
    await confirm.getByRole('button', { name: 'Restart', exact: true }).click()
    await expect(play).toHaveAttribute('data-ply', '0')
  })

  // #433(D-1203-12·16): 'YOUR TURN' 배지가 내 이름 글자를 덮고, 1366 상대 카드가 'Tori · Nor'로 잘리고,
  // 390 첫 수 안내 알약(rounded-full이 3~4줄로 접힘)의 둥근 모서리가 '1/3'의 1·'move'의 m을 깎았다.
  // 판정은 글자 상자 기하로: 배지∩이름 글자 = 0, 이름 줄 scrollWidth ≤ clientWidth, 알약 글자 상자 네 귀퉁이가 안쪽 둥근 사각형 안.
  const turfHud = (page: Page) =>
    page.evaluate(() => {
      const tag = document.querySelector('[data-testid="gt-turn-tag"]')!
      const name = tag.closest('[data-side]')!.querySelector('p')!
      const rg = document.createRange()
      rg.selectNodeContents(name)
      const a = tag.getBoundingClientRect()
      const b = rg.getBoundingClientRect()
      const badgeOverName = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      const clippedNames = [...document.querySelectorAll('[data-testid="gt-score"] [data-side] p:first-of-type')]
        .filter((p) => p.scrollWidth > p.clientWidth)
        .map((p) => p.textContent)
      const step = document.querySelector<HTMLElement>('[data-testid="gt-coach-step"]')
      const cut: string[] = []
      if (step?.offsetParent) {
        const r = step.getBoundingClientRect()
        const cs = getComputedStyle(step)
        const bw = parseFloat(cs.borderLeftWidth)
        const ir = Math.max(0, Math.min(parseFloat(cs.borderTopLeftRadius), r.width / 2, r.height / 2) - bw)
        const [x0, y0, x1, y1] = [r.left + bw, r.top + bw, r.right - bw, r.bottom - bw]
        const inside = (x: number, y: number) => {
          if (x < x0 - 0.5 || x > x1 + 0.5 || y < y0 - 0.5 || y > y1 + 0.5) return false
          const cx = Math.min(Math.max(x, x0 + ir), x1 - ir)
          const cy = Math.min(Math.max(y, y0 + ir), y1 - ir)
          return Math.hypot(x - cx, y - cy) <= ir + 0.5
        }
        const walk = document.createTreeWalker(step, NodeFilter.SHOW_TEXT)
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const t = n.textContent ?? ''
          for (let i = 0; i < t.length; i++) {
            if (!t[i].trim()) continue
            const c = document.createRange()
            c.setStart(n, i)
            c.setEnd(n, i + 1)
            for (const q of c.getClientRects()) {
              const k = q.height * 0.2 // 위아래 반행간은 빼고 글자 몸통만
              if (![[q.left, q.top + k], [q.right, q.top + k], [q.left, q.bottom - k], [q.right, q.bottom - k]].every(([x, y]) => inside(x, y))) cut.push(t[i])
            }
          }
        }
      }
      return { badgeOverName, clippedNames, cut: cut.join(''), coach: !!step?.offsetParent }
    })
  for (const vp of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height} 컴퓨터(보통): 차례 배지가 이름을 가리지 않고, 상대 이름 전체, 첫 수 안내 알약 글자 안 잘림 (#433)`, async ({ page }) => {
      await page.setViewportSize(vp)
      await page.goto('/garden-turf')
      await page.getByRole('radio', { name: 'Normal' }).click()
      await page.getByRole('button', { name: 'Play the computer' }).click()
      const play = page.getByTestId('gt-play')
      await expect(page.getByTestId('gt-turn-tag')).toHaveText('your turn')
      const first = await turfHud(page)
      expect(first.coach).toBe(vp.width < 1024) // 폰만 알약(lg:hidden)
      expect(first).toMatchObject({ badgeOverName: 0, clippedNames: [], cut: '' })
      // 알약이 가장 길어지는 둘째 걸음(말을 고른 뒤)과 컴퓨터 응답 뒤
      const s = initialState()
      const m: TurfMove = { piece: 0, to: s.pieces[0] + N, fence: cellSides(N, s.pieces[0] + N)[2]! }
      await tap(page, await cellPt(page, s.pieces[0]))
      await expect(play).toHaveAttribute('data-phase', 'move')
      expect(await turfHud(page)).toMatchObject({ badgeOverName: 0, clippedNames: [], cut: '' })
      await tap(page, await cellPt(page, m.to))
      await tap(page, await sidePt(page, m.to, cellSides(N, m.to).indexOf(m.fence)))
      await expect(play).toHaveAttribute('data-ply', '2', { timeout: 2000 })
      await expect(page.getByTestId('gt-turn-tag')).toHaveText('your turn')
      expect(await turfHud(page)).toMatchObject({ badgeOverName: 0, clippedNames: [] })
      await noOverflow(page)
    })
  }

  test('색인: sitemap·llms.txt·홈에 /garden-turf, /tools/garden-turf는 noindex + robots 차단', async ({ page, request }) => {
    // sitemap.xml은 색인(index) — 게임 URL은 sitemap-games.xml에 있다(#355 분할). 색인이 games 사이트맵을 가리키는지도 본다
    const index = await (await request.get('/sitemap.xml')).text()
    expect(index).toMatch(/<loc>[^<]*\/sitemap-games\.xml<\/loc>/)
    const sitemap = await (await request.get('/sitemap-games.xml')).text()
    expect(sitemap).toMatch(/<loc>[^<]*\/garden-turf<\/loc>/)
    for (const f of ['/sitemap.xml', '/sitemap-games.xml', '/sitemap-pages.xml', '/sitemap-guides.xml']) {
      expect(await (await request.get(f)).text()).not.toContain('/tools/garden-turf')
    }
    const llms = await (await request.get('/llms.txt')).text()
    expect(llms).toMatch(/\[Garden Turf\]\([^)]*\/garden-turf\)/)
    expect(llms).not.toContain('/tools/garden-turf')
    const robots = await (await request.get('/robots.txt')).text()
    expect(robots).toMatch(/Disallow: \/tools\//)
    await page.goto('/')
    expect(await page.locator('a[href="/garden-turf"]').count()).toBeGreaterThan(0)
    await page.goto('/tools/garden-turf/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/garden-turf$/)
  })
})
