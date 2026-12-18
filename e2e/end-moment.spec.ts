import { expect, test, type Locator, type Page } from '@playwright/test'
import { challengeQuery } from '../src/lib/challenge'
import { createGameForSeed, seedWithDifficulty } from '../src/lib/games/recoil/engine'
import { createGame, judge, prevCard, reduce, type HunchState } from '../src/lib/games/hunch/engine'

/**
 * 카드 796~800 공통 1차: 끝나는 순간을 판 위에 먼저 보이고(결과 창은 그 뒤), 결과 창이 떠도 판 자리는 그대로.
 * ① 끝 표시가 보일 때 결과 창은 아직 없다 ② 결과 창이 떠도 판 크기·위치 그대로(예전: Recoil 282→544, Lagline 367→558,
 * FizzBeat 444→582) ③ 결과 상자는 판 안 ④ Hunch 360×740: 시험 버튼이 첫 화면 안, 예측에 들어가도 판 높이 그대로.
 */

type Box = { x: number; y: number; width: number; height: number }
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!

/** 끝 표시·결과 창이 처음 보인 프레임 시각과 그때 판 자리를 페이지 안 rAF로 잰다(부하가 커도 테스트 쪽 왕복 지연과 무관) */
const seatOf = (page: Page, sel: string) =>
  page.evaluate((b) => {
    const el = document.querySelector<HTMLElement>(b)!
    let y = 0
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
    return { y, h: el.offsetHeight }
  }, sel)

async function armWatch(page: Page, markSel: string, boardSel: string) {
  await page.evaluate(
    ([m, b]) => {
      // 배치 자리(offset — 하드 드롭 출렁임 같은 transform 연출은 빼고 판 자리만)
      const rect = () => {
        const el = document.querySelector<HTMLElement>(b)!
        const h = el.offsetHeight
        let y = 0
        for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
        return { y, h }
      }
      const w = { tMark: -1, tOverlay: -1, atMark: rect(), atOverlay: rect() }
      ;(window as unknown as { __endw: typeof w }).__endw = w
      const f = (t: number) => {
        if (w.tMark < 0 && document.querySelector(m)) {
          w.tMark = t
          w.atMark = rect()
        }
        if (w.tOverlay < 0 && document.querySelector('[data-overlay-panel]')) {
          w.tOverlay = t
          w.atOverlay = rect()
        }
        if (w.tOverlay < 0) requestAnimationFrame(f)
      }
      requestAnimationFrame(f)
    },
    [markSel, boardSel],
  )
}

/** 끝 표시 → (지연) → 결과 창: 그 사이 판 자리 불변, 결과 상자는 판 안 */
async function checkEnd(page: Page, boardSel: string, overlay: Locator, inside: Locator) {
  await expect(overlay).toBeVisible({ timeout: 60_000 })
  const w = await page.evaluate(() => (window as unknown as { __endw: { tMark: number; tOverlay: number; atMark: { y: number; h: number }; atOverlay: { y: number; h: number } } }).__endw)
  expect(w.tMark, '끝 표시가 먼저 보인다').toBeGreaterThanOrEqual(0)
  // 게임마다 끝 장면 700~1000ms(움직임 줄이기 아님) — 결과 창은 그 뒤
  expect(w.tOverlay - w.tMark, '끝 표시 → 결과 창 간격(ms)').toBeGreaterThanOrEqual(550)
  // 1px 미만(서브픽셀 반올림)은 같은 자리로 본다 — 예전 결과 창은 판을 60~260px 늘렸다
  expect(Math.abs(w.atOverlay.h - w.atMark.h), '결과 때 판 높이').toBeLessThanOrEqual(1)
  expect(Math.abs(w.atOverlay.y - w.atMark.y), '결과 때 판 위치').toBeLessThanOrEqual(1)
  await page.waitForTimeout(400) // 상자 등장 애니·공용 맞춤이 끝난 뒤에도
  const later = await seatOf(page, boardSel)
  expect(Math.abs(later.h - w.atMark.h), '결과 뒤 판 높이').toBeLessThanOrEqual(1)
  expect(Math.abs(later.y - w.atMark.y), '결과 뒤 판 위치').toBeLessThanOrEqual(1)
  const o = await box(overlay)
  const b = await box(inside)
  expect(o.y + o.height, '결과 상자 아래끝 ≤ 판 아래끝').toBeLessThanOrEqual(b.y + b.height + 4)
  expect(o.y, '결과 상자 위끝 ≥ 판 위끝').toBeGreaterThanOrEqual(b.y - 4)
  const sw = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(sw, '가로 넘침').toBeLessThanOrEqual(page.viewportSize()!.width)
}

const PANEL = '[data-overlay-panel]'

for (const vp of [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test.describe(`${vp.width}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(vp)
      await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
    })

    test('lagline: 부딪힌 칸 → 결과 창, 판 그대로', async ({ page }) => {
      await page.goto('/lagline')
      const board = page.getByTestId('lagline-board')
      await expect(board).toBeVisible()
      await armWatch(page, '[data-testid=lagline-death-mark]', '[data-testid=lagline-board]')
      await page.locator('body').click({ position: { x: 2, y: 2 } })
      await page.keyboard.press('ArrowDown') // 시작 — 손을 떼면 곧 벽
      await checkEnd(page, '[data-testid=lagline-board]', page.getByTestId('game-over').locator(PANEL), board)
    })

    test('fizzbeat: 끝 이름표 → 결과 창, 판 그대로', async ({ page }) => {
      await page.goto('/fizzbeat')
      const board = page.getByTestId('fizzbeat-board')
      await expect(board).toBeVisible()
      await armWatch(page, '[data-testid=fizzbeat-end-banner]', '[data-testid=fizzbeat-board]')
      await page.getByTestId('fizzbeat-start').click() // 손을 떼면 3번 놓쳐 끝
      await checkEnd(page, '[data-testid=fizzbeat-board]', page.getByTestId('game-over').locator(PANEL), board)
    })

    test('recoil: 멈춘 배 표시 → 결과 창, 판 그대로', async ({ page }) => {
      const seed = seedWithDifficulty(49380, 'normal')
      await page.goto(`/recoil?${challengeQuery({ seed, score: 900, name: 'Ana' })}`)
      const board = page.getByTestId('recoil-board')
      await expect(board.locator('svg').first()).toBeVisible()
      await armWatch(page, '[data-testid=recoil-end-label]', '[data-testid=recoil-board]')
      await board.focus()
      // 위·아래를 번갈아 쏴 속도를 0으로 — 탄을 다 쓰면 멈춘 채 끝
      const ammo = createGameForSeed(seed).config.ammo
      for (let i = 0; i < ammo; i++) {
        await page.keyboard.press(i % 2 === 0 ? 'ArrowUp' : 'ArrowDown')
        await page.keyboard.press('Space')
        await page.waitForTimeout(60) // 한 틱에 한 발(입력 큐 3칸) — 몰아 누르면 넘친 발이 버려져 짝이 어긋난다
      }
      await checkEnd(page, '[data-testid=recoil-board]', page.getByTestId('game-over').locator(PANEL), board)
    })

    test('hunch: 규칙 도장 → 결과 창, 판 그대로', async ({ page }) => {
      const seed = 424242
      await page.goto(`/hunch?${challengeQuery({ seed, score: 50, name: 'Ana' })}`)
      const board = page.getByTestId('hunch-board')
      await expect(board).toBeVisible()
      await armWatch(page, '[data-testid=hunch-end-stamp]', '[data-testid=hunch-board]')
      let s: HunchState = createGame(seed)
      const card = page.getByTestId('hunch-card').first()
      await card.click()
      await card.click()
      s = reduce(s, { type: 'play', index: 0 })
      // 일부러 계속 틀려 목숨 3개를 다 쓴다(같은 시드의 엔진으로 정답을 안다)
      for (let g = 0; g < 12 && s.phase !== 'lost' && s.phase !== 'won'; g++) {
        if (s.phase === 'test') {
          await page.getByTestId('hunch-predict').click()
          s = reduce(s, { type: 'predict' })
        } else {
          const accept = !judge(s.stages[s.stageIndex].ruleId, prevCard(s), s.probe!.id)
          await page.getByTestId(accept ? 'hunch-accept' : 'hunch-reject').click()
          s = reduce(s, { type: 'answer', accept })
        }
      }
      expect(s.phase).toBe('lost')
      await checkEnd(page, '[data-testid=hunch-board]', page.getByTestId('game-over').locator(PANEL), board)
    })

    test('falling blocks Classic: 막힌 칸 → 결과 창(판+옆 칸 안), 조작 줄 자리에 점수·다음 목표', async ({ page }) => {
      await page.goto('/tetris')
      const board = page.getByTestId('tetris-board')
      await expect(board).toBeVisible()
      await armWatch(page, '[data-testid=tetris-blocked]', '[data-testid=tetris-board]')
      await page.locator('body').click({ position: { x: 2, y: 2 } })
      await page.keyboard.press('Space')
      const mark = page.getByTestId('tetris-blocked')
      for (let i = 0; i < 80 && !(await mark.isVisible()); i++) await page.keyboard.press('Space')
      await checkEnd(page, '[data-testid=tetris-board]', page.getByTestId('game-over').locator(PANEL), page.getByTestId('tetris-result-seat'))
      const seat = await box(page.getByTestId('tetris-result-seat'))
      const b = await box(board)
      expect(seat.x, '결과 자리 왼끝(360에서 잘리던 곳)').toBeGreaterThanOrEqual(0)
      expect(seat.y + seat.height, '결과 자리 아래끝 ≤ 판 아래끝').toBeLessThanOrEqual(b.y + b.height + 4)
      const strip = await box(page.getByTestId('tetris-result-strip'))
      const o = await box(page.getByTestId('game-over').locator(PANEL))
      expect(o.y + o.height, '결과 상자가 아래 줄을 덮지 않는다').toBeLessThanOrEqual(strip.y + 1)
      await expect(page.getByTestId('tetris-next-goal')).toBeVisible()
      // 'Blocked!' 이름표는 연출이 끝난 뒤에도 판 가운데(이름표 애니메이션이 -translate-x-1/2를 덮어 오른쪽으로 밀리던 것)
      const mk = await box(mark)
      const label = await box(mark.locator('.tetris-blocked-label'))
      expect(Math.abs(label.x + label.width / 2 - (mk.x + mk.width / 2)), "'Blocked!' 이름표 가운데").toBeLessThanOrEqual(3)
    })
  })
}

test('hunch 360×740: 시험 버튼이 첫 화면 안, 예측에 들어가도 판 높이 그대로', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.route('**/api/**', (r) => r.fulfill({ status: 204, body: '' }))
  await page.goto('/hunch')
  const board = page.getByTestId('hunch-board')
  await expect(board).toBeVisible()
  const predict = page.getByTestId('hunch-predict')
  const p = await box(predict)
  expect(p.y + p.height, 'Predict 아래끝 ≤ 740').toBeLessThanOrEqual(740)
  const t = await box(page.getByRole('button', { name: 'Test card' }))
  expect(t.y + t.height, 'Test card 아래끝 ≤ 740').toBeLessThanOrEqual(740)
  const card = page.getByTestId('hunch-card').first()
  await card.click()
  await card.click()
  const before = await box(board)
  await expect(predict).toBeEnabled()
  await predict.click()
  await expect(page.getByTestId('hunch-accept')).toBeVisible()
  const during = await box(board)
  expect(during.height, '예측 때 판 높이').toBeCloseTo(before.height, 0)
  const a = await box(page.getByTestId('hunch-accept'))
  expect(a.y + a.height, 'Accept 아래끝 ≤ 740').toBeLessThanOrEqual(740)
})
