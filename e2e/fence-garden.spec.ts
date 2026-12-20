import { expect, test, type Page } from '@playwright/test'
import { DAILY_SEEDS } from '../src/lib/games/fencegarden/dailyPool'
import { applyMove, cellSides, hopGoal, initialState, legalMoves, reachable, solveHop, type HopMove, type HopState } from '../src/lib/games/fencegarden/engine'
import { R3_OPTS, generateHop } from '../src/lib/games/fencegarden/generator'
import { cutEdges, gardenPuzzleAt, leakPaths } from '../src/lib/games/fencegarden/garden'
import { NEW_SET_NOTE } from '../src/lib/games/fencegarden/progress'

// 꽃담 정원 slice-1 비공개 프로토(/tools/fence-garden, noindex) — "그럴듯하지만 틀린 결과"를 떨어뜨리는 검사:
// 화면은 그려지는데 ① 1번 판을 최소 3수로 실제로 못 풀거나 ② 판 밖으로 끈 울타리가 안 서거나 ③ 취소 제스처가 울타리를 세우거나
// ④ 실패 경로가 결과로 가거나 ⑤ 폰·노트북 첫 화면에서 판·버튼이 잘리는 경우.
// 판 좌표: viewBox 368 = 테두리 14 + 칸 68×5 + 14 (GardenBoard.tsx).
const B = 368
const F = 14
const C = 68
const BOARD = 'Fence Garden #1 board'
const TRIAL = 'Try-it garden'

async function cellPt(page: Page, label: string, cell: number) {
  const box = (await page.getByRole('img', { name: label }).boundingBox())!
  const k = box.width / B
  return { x: box.x + (F + (cell % 5) * C + C / 2) * k, y: box.y + (F + Math.floor(cell / 5) * C + C / 2) * k }
}
async function tap(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.up()
}
/** 누른 점에서 path 순서대로 끌고(각 점은 누른 점 기준 px) 뗀다. */
async function drag(page: Page, p: { x: number; y: number }, path: [number, number][]) {
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  for (const [dx, dy] of path) await page.mouse.move(p.x + dx, p.y + dy, { steps: 6 })
  await page.mouse.up()
}
const SIDE_PATH: [number, number][][] = [[[0, -60]], [[60, 0]], [[0, 60]], [[-60, 0]]]
/** 한 턴: 칸 탭(뛰기) → 그 칸에서 변 방향으로 끌어 울타리. */
async function turn(page: Page, label: string, m: HopMove) {
  await tap(page, await cellPt(page, label, m.to))
  await expect(page.getByTestId('fg-guide').last()).toContainText('Drag toward a side')
  await drag(page, await cellPt(page, label, m.to), SIDE_PATH[cellSides(5, m.to).indexOf(m.fence)])
}
const skip = (page: Page) => page.getByRole('button', { name: 'Skip' }).click()

// 1번 판(#372, 시드 6211 R3): 판 수순을 박지 않고 솔버·엔진에서 읽는다.
const ONE = gardenPuzzleAt(0)
const ONE_LINE = solveHop(ONE, 4).line!
const ONE_REACH = reachable(ONE, initialState(ONE)).length
/** 턴 한도를 다 쓰고 못 푸는 줄(중간 목표·갇힘 0) 중 끝에서 울타리 1개가 모자라고 덤불이 새는 첫 줄(깊이 우선, 결정적). */
function shortByOne(): HopMove[] {
  const p = ONE
  const go = (st: HopState, left: number): HopMove[] | null => {
    if (left === 0) return cutEdges(p, st)?.length === 1 && leakPaths(p, st).length > 0 ? [] : null
    for (const m of legalMoves(p, st)) {
      const next = applyMove(st, m)
      if (hopGoal(p, next) || (left > 1 && legalMoves(p, next).length === 0)) continue
      const rest = go(next, left - 1)
      if (rest) return [m, ...rest]
    }
    return null
  }
  return go(initialState(p), p.turns)!
}
const ONE_FAIL = shortByOne()
const ONE_FAIL_END = ONE_FAIL.reduce((st, m) => applyMove(st, m), initialState(ONE))

test.describe('fence-garden', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
    { width: 1366, height: 768 },
  ]) {
    test(`첫 화면·1번 판이 ${vp.width}×${vp.height} 첫 화면 안, 가로 넘침 0, noindex`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await page.goto('/tools/fence-garden/')
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      await expect(page.getByTestId('fg-demo1')).toBeVisible()
      const next = (await page.getByRole('button', { name: 'Next: fence →' }).boundingBox())!
      expect(next.y + next.height).toBeLessThanOrEqual(vp.height)
      await skip(page)
      const board = (await page.getByRole('img', { name: BOARD }).boundingBox())!
      const restart = (await page.getByRole('button', { name: '↺ Restart' }).boundingBox())!
      expect(board.y).toBeGreaterThanOrEqual(0)
      expect(restart.y + restart.height).toBeLessThanOrEqual(vp.height)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      expect(errors).toEqual([])
    })
  }

  test('1번 판: 하늘색 칸 = reachable, 솔버 최소 해 3수 → 결과 시트 3 turns', async ({ page }) => {
    expect(ONE_LINE).toHaveLength(3)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/tools/fence-garden/')
    await skip(page)
    const board = page.getByRole('img', { name: BOARD })
    await expect(board.locator('[data-reach]')).toHaveCount(ONE_REACH)
    await expect(page.getByTestId('fg-turns').last()).toHaveText('Turn 1 of 5 · fewest 3')
    await turn(page, BOARD, ONE_LINE[0])
    await expect(board.locator('[data-fence="mine"]')).toHaveCount(1)
    await turn(page, BOARD, ONE_LINE[1])
    await turn(page, BOARD, ONE_LINE[2])
    await expect(page.getByRole('dialog', { name: 'Result' })).toBeVisible()
    await expect(page.getByTestId('fg-share')).toHaveText('Fence Garden #1 — 3 turns (fewest: 3)')
    await expect(page.getByText('Same as the fewest possible')).toBeVisible()
  })

  test('실패 경로 5수(엔진에서 찾은, 끝에서 울타리 1개 모자란 줄) → 실패 시트 One fence short, 결과 아님', async ({ page }) => {
    expect(ONE_FAIL).toHaveLength(5)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/tools/fence-garden/')
    await skip(page)
    const board = page.getByRole('img', { name: BOARD })
    for (const m of ONE_FAIL) await turn(page, BOARD, m)
    await expect(page.getByRole('dialog', { name: 'Out of turns' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'One fence short' })).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Result' })).toHaveCount(0)
    await expect(board.locator('[data-cut]')).toHaveCount(1)
    await expect(board.locator('[data-leak]')).toHaveCount(leakPaths(ONE, ONE_FAIL_END).length) // 1번 판 덤불 1개 → 1
    // Undo 1 → 턴 하나 되돌리면 다시 둘 수 있다
    await page.getByRole('button', { name: '↶ Undo 1' }).click()
    await expect(page.getByTestId('fg-turns').last()).toHaveText('Turn 5 of 5 · fewest 3')
  })

  test('입력 경계: 맨 아래 줄에서 판 밖으로 끌어도 아래 변이 서고, 처음 누른 점으로 돌아와 떼면 아무것도 안 선다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/tools/fence-garden/')
    await page.getByRole('button', { name: 'Next: fence →' }).click()
    await page.getByRole('button', { name: 'Try it (1 turn)' }).click()
    const board = page.getByRole('img', { name: TRIAL })
    const box = (await board.boundingBox())!
    // 뛰기 단계: 하늘색 칸에서 20px 미끄러지면 취소(뛰지 않음)
    await drag(page, await cellPt(page, TRIAL, 13), [[20, 0]])
    await expect(page.getByTestId('fg-guide').last()).toContainText('Tap a blue tile')
    // 말랑이 탭 = 0칸 뛰기 → ② 단계
    await tap(page, await cellPt(page, TRIAL, 12))
    await expect(page.getByTestId('fg-guide').last()).toContainText('Drag toward a side')
    // 취소: 오른쪽으로 60px 끌어 미리보기를 띄운 뒤 처음 누른 점 4px 안으로 돌아와 뗀다
    const p22 = await cellPt(page, TRIAL, 22)
    await page.mouse.move(p22.x, p22.y)
    await page.mouse.down()
    await page.mouse.move(p22.x + 60, p22.y, { steps: 6 })
    await expect(board.locator('[data-preview]')).toHaveCount(1)
    await page.mouse.move(p22.x + 4, p22.y, { steps: 6 })
    await page.mouse.up()
    await expect(board.locator('[data-fence="mine"]')).toHaveCount(0)
    await expect(page.getByTestId('fg-turns').last()).toHaveText('Turn 1 of 3 · fewest 1')
    // 판 밖: 맨 아래 줄(22)에서 아래로 판 밖까지 끌어 떼면 말랑이(12) 아래 변(id 12)
    const below = box.y + box.height + 30 - p22.y
    await drag(page, p22, [[0, below]])
    await expect(board.locator('[data-fence="mine"][data-edge="12"]')).toHaveCount(1)
    await expect(page.getByTestId('fg-turns').last()).toHaveText('Turn 2 of 3 · fewest 1')
  })
})

// 공개 /fence-garden(#289): 정식 게임 페이지 — 색인 대상·첫 화면 안·1→2판 이어하기·새로고침 복원·결과 시트·게임판 안 광고 0.
test.describe('fence-garden 공개 페이지', () => {
  for (const vp of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height}: 시범·판·Restart 첫 화면 안, 가로 넘침 0, 1번 판 3수 → 결과 → Next garden → 2번 판, 새로고침 복원`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await page.goto('/fence-garden')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/fence-garden$/)
      await expect(page.getByTestId('fg-demo1')).toBeVisible()
      const next = (await page.getByRole('button', { name: 'Next: fence →' }).boundingBox())!
      expect(next.y + next.height).toBeLessThanOrEqual(vp.height)
      // 스크롤 없이 Skip(클릭이 스크롤을 바꾸지 않게 DOM으로)
      await page.getByRole('button', { name: 'Skip' }).evaluate((b: HTMLButtonElement) => b.click())
      await expect(page.getByRole('button', { name: /Garden 1 of 12/ })).toBeVisible()
      expect(await page.evaluate(() => scrollY)).toBe(0)
      const board = (await page.getByRole('img', { name: BOARD }).boundingBox())!
      const restart = (await page.getByRole('button', { name: '↺ Restart' }).boundingBox())!
      expect(board.y).toBeGreaterThanOrEqual(0)
      expect(restart.y + restart.height).toBeLessThanOrEqual(vp.height)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      // 게임판 안 광고 0
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)

      for (const m of ONE_LINE) await turn(page, BOARD, m)
      const sheet = page.getByRole('dialog', { name: 'Result' })
      await expect(sheet).toBeVisible()
      await expect(page.getByTestId('fg-share')).toHaveText('Fence Garden #1 — 3 turns (fewest: 3)')
      const nextGarden = page.getByRole('button', { name: 'Next garden' })
      await expect(nextGarden).toBeInViewport()
      await nextGarden.click()
      await expect(page.getByRole('button', { name: /Garden 2 of 12/ })).toBeVisible()
      await expect(page.getByRole('img', { name: 'Fence Garden #2 board' })).toBeVisible()
      await expect(page.locator('[data-garden-dot="0"]')).toHaveAttribute('data-state', 'done')

      await page.reload()
      await expect(page.getByRole('button', { name: /Garden 2 of 12/ })).toBeVisible()
      await expect(page.getByTestId('fg-demo1')).toHaveCount(0)
      // #372 저장 v2: 기록·지금 판은 :sets에 시드로, v1 키(:set)는 쓰지 않는다
      expect(await page.evaluate(() => localStorage.getItem('best:fence-garden:set'))).toBeNull()
      expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:fence-garden:sets')))!)).toMatchObject({ v: 2, cur: 6391, best: { 6211: 3 } })
      expect(errors).toEqual([])
    })
  }

  // #372 이관: 옛 세트 기록(v1 키)이 있는 사람 — 열린 판 수 그대로, '새 정원 12판' 안내가 머리 부제 자리에 첫 화면 안 1회, 새로고침 뒤 0회, v1 키 바이트 그대로.
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height}: v1 보유자 → 세트 2번 판 · '새 정원 12판' 안내 첫 화면 안 1회 · 새로고침 뒤 0 · v1 키 그대로`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      // v1 키는 게임이 없는 같은 출처 주소에서 심는다. 게임 페이지에서 심고 새로고침하면, 첫 마운트가 v2(:sets)를 먼저 쓴 경우 이관이 돌지 않아 안내가 안 뜬다(CI에서 흔들림).
      await page.goto('/robots.txt')
      const v1Raw = JSON.stringify({ v: 1, cur: 1, best: [3, null, null, null, null, null, null, null, null, null, null, null] })
      await page.evaluate((raw) => localStorage.setItem('best:fence-garden:set', raw), v1Raw)
      expect(await page.evaluate(() => localStorage.getItem('best:fence-garden:sets'))).toBeNull()
      await page.goto('/fence-garden')
      await expect(page.getByTestId('fg-demo1')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /Garden 2 of 12/ })).toBeVisible()
      const note = page.getByTestId('fg-goal')
      await expect(note).toHaveText(NEW_SET_NOTE)
      await expect(note).toBeInViewport({ ratio: 1 })
      await expect(page.locator('[data-garden-dot="0"]')).toHaveAttribute('data-state', 'open') // 옛 턴을 새 판 기록으로 옮기지 않음
      expect(await page.evaluate(() => localStorage.getItem('best:fence-garden:set'))).toBe(v1Raw)
      expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:fence-garden:sets')))!)).toMatchObject({ v: 2, notice: false })
      await page.reload()
      await expect(page.getByRole('button', { name: /Garden 2 of 12/ })).toBeVisible()
      await expect(page.getByTestId('fg-goal')).not.toHaveText(NEW_SET_NOTE)
      await expect(page.getByText(NEW_SET_NOTE)).toHaveCount(0)
      expect(await page.evaluate(() => localStorage.getItem('best:fence-garden:set'))).toBe(v1Raw)
      expect(errors).toEqual([])
    })
  }
})

// 카드 768 D3·D4·D5: 결과 시트는 판 끝 연출 뒤(마지막 울타리 직후엔 없다), md 이상 판 ≥ 420px·첫 화면 안·끝나는 순간 판 이동 0(전: 336px, 끝날 때 두 칸으로 바뀌며 뜀),
// 폰은 첫 화면과 끝 화면 모두 판 전체가 보인다(끝 화면: 판 아래끝 ≤ 시트 위끝, 판 위는 사이트 머리 아래).
test.describe('fence-garden 카드 768 판 크기·결과 지연', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    test(`${vp.width}×${vp.height}: 판 크기·첫 화면 안, 1번 판 3수 → 연출 중 시트 0 → 결과, 끝 화면에서 판 전체가 보임`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await page.goto('/fence-garden')
      await page.getByRole('button', { name: 'Skip' }).evaluate((b: HTMLButtonElement) => b.click())
      const board = page.getByRole('img', { name: BOARD })
      await expect(board).toBeVisible()
      const first = (await board.boundingBox())!
      expect(first.y).toBeGreaterThanOrEqual(0)
      expect(first.y + first.height).toBeLessThanOrEqual(vp.height)
      if (vp.width >= 768) expect(first.width).toBeGreaterThanOrEqual(420)
      for (const m of ONE_LINE) await turn(page, BOARD, m)
      const sheet = page.getByRole('dialog', { name: 'Result' })
      await expect(sheet).toHaveCount(0) // 마지막 울타리 직후: 물결·꽃·점프를 보는 중
      await expect(page.getByTestId('fg-status')).toHaveAttribute('data-result', 'fewest')
      await expect(sheet).toBeVisible()
      await page.waitForTimeout(700) // 시트 올라오기·판 올리기(부드러운 스크롤)가 끝나게
      const end = (await board.boundingBox())!
      const s = (await sheet.boundingBox())!
      if (vp.width >= 768) {
        expect(end).toEqual(first) // 끝나는 순간 판 이동 0
        expect(s.x).toBeGreaterThanOrEqual(end.x + end.width) // 결과 카드는 판 오른쪽(판을 안 덮음)
        expect(s.y + s.height).toBeLessThanOrEqual(vp.height)
      } else {
        expect(end.y).toBeGreaterThanOrEqual(56) // 사이트 머리(56px) 아래
        expect(end.y + end.height).toBeLessThanOrEqual(s.y) // 시트가 판 아랫줄을 덮지 않음
      }
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      expect(errors).toEqual([])
    })
  }
})

// 오늘의 정원(#322): 돌아온 사람(1번 판 깸) 기준 — Daily 버튼·판·Restart 첫 화면 안, 가로 넘침 0, 최소 해 → 결과·연속 1, 새로고침 뒤 완료 표시.
// 시계를 2026-12-10 12:00 UTC(출시일 = DAILY_EPOCH, 목요일)로 고정 = Daily #1 = 풀 슬롯 3(ANCHOR 12-07 월 + 3). 최소 해는 solveHop으로.
test.describe('fence-garden 오늘의 정원', () => {
  const DIRS: [number, number][][] = [[[0, -60]], [[60, 0]], [[0, 60]], [[-60, 0]]]
  const SLOT = 3
  const DAILY_P = generateHop(DAILY_SEEDS[SLOT], R3_OPTS)
  const DAILY_MIN = solveHop(DAILY_P, 4).min!
  const LINE: [number, number][] = solveHop(DAILY_P, 4).line!.map((m) => [m.to, cellSides(5, m.to).indexOf(m.fence)])
  const DAILY = 'Daily garden #1 board'
  for (const vp of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height}: Daily → 판·Restart 첫 화면 안, 최소 해 → 연속 1·공유, 세트 진행 그대로, 새로고침 뒤 완료`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'))
      await page.setViewportSize(vp)
      await page.goto('/fence-garden')
      const setRaw = JSON.stringify({ v: 1, cur: 1, best: [3, null, null, null, null, null, null, null, null, null, null, null] })
      await page.evaluate((raw) => localStorage.setItem('best:fence-garden:set', raw), setRaw)
      await page.reload()
      const chip = page.getByTestId('fg-today')
      await expect(chip).toHaveAttribute('data-done', 'false')
      await expect(chip).toBeInViewport()
      await chip.evaluate((b: HTMLButtonElement) => b.click())
      await expect(page.getByRole('button', { name: 'Daily garden #1' })).toHaveCount(0) // 제목은 판 고르기 버튼이 아님
      await expect(page.getByRole('heading', { name: 'Daily garden #1' })).toBeVisible()
      await expect(page.getByTestId('fg-daily-ribbon')).toHaveText('Daily · Dec 10')
      const board = (await page.getByRole('img', { name: DAILY }).boundingBox())!
      const restart = (await page.getByTestId('fg-daily').getByRole('button', { name: '↺ Restart' }).boundingBox())!
      expect(board.y).toBeGreaterThanOrEqual(0)
      expect(restart.y + restart.height).toBeLessThanOrEqual(vp.height)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)

      for (const [cell, side] of LINE) {
        const p = await cellPt(page, DAILY, cell)
        await tap(page, p)
        await expect(page.getByTestId('fg-daily').getByTestId('fg-guide')).toContainText('Drag toward a side')
        await drag(page, p, DIRS[side])
      }
      await expect(page.getByRole('dialog', { name: 'Result' })).toBeVisible()
      await expect(page.getByTestId('fg-share')).toHaveText(`Fence Garden Daily #1 — ${DAILY_MIN} turns (fewest: ${DAILY_MIN})`)
      await expect(page.getByTestId('fg-streak')).toContainText('1-day streak')
      await expect(page.getByText(/\d+-day streak/)).toHaveCount(1) // D-1202-04 ① 연속은 결과 띠 한 곳
      await expect(page.getByTestId('fg-next')).toHaveText('next garden in 12h 0m')
      // D-1202-04 ⑤ 결과 때 판 머리가 반투명 사이트 머리(64px) 뒤로 들어가지 않고, 결과 시트 버튼은 화면 안
      const top = await page.getByTestId('fg-daily').evaluate((el) => el.getBoundingClientRect().top)
      expect(top).toBeGreaterThanOrEqual(vp.width >= 768 ? 64 : -Infinity)
      await expect(page.getByRole('button', { name: 'Copy result' })).toBeInViewport()
      // D-1202-12 ⑤ 1366×768 결과 첫 화면: Practice가 화면 안(완전히), 판 ≥280px
      if (vp.width >= 768) {
        await expect(page.getByRole('button', { name: /Practice again/ })).toBeInViewport({ ratio: 1 })
        const over = (await page.getByRole('img', { name: DAILY }).boundingBox())!
        expect(over.width).toBeGreaterThanOrEqual(280)
        expect(over.y + over.height).toBeLessThanOrEqual(vp.height)
      }
      const back = page.getByRole('button', { name: '12 gardens', exact: true })
      await expect(back).toBeInViewport()
      expect(await page.evaluate(() => localStorage.getItem('best:fence-garden:set'))).toBe(setRaw)
      expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:fence-garden:daily')))!)).toEqual({ date: '2026-12-10', turns: DAILY_MIN })
      await back.click()
      await expect(page.getByRole('button', { name: /Garden 2 of 12/ })).toBeVisible()
      await expect(page.getByTestId('fg-today')).toHaveAttribute('data-done', 'true')
      await expect(page.getByTestId('fg-today')).toHaveText('Today ✓ · 12h 0m')
      await page.reload()
      await expect(page.getByTestId('fg-today')).toHaveAttribute('data-done', 'true')
      expect(errors).toEqual([])
    })
  }
  // #643: 홈 '오늘의 퍼즐' 링크(?ref=hero-today&daily=1)로 처음 온 사람 — 시범 Skip 한 번이면 세트 1번 판이 아니라 오늘의 정원, 한 판 끝까지.
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`${vp.width}×${vp.height}: 처음 온 사람 ?daily=1 → 시범 Skip → 오늘의 정원 첫 화면 안 → 최소 해 → 결과·기록`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'))
      await page.setViewportSize(vp)
      await page.goto('/fence-garden?ref=hero-today&daily=1')
      await expect(page.getByTestId('fg-demo1')).toBeVisible()
      await skip(page)
      await expect(page.getByRole('heading', { name: 'Daily garden #1' })).toBeVisible()
      const restart = (await page.getByTestId('fg-daily').getByRole('button', { name: '↺ Restart' }).boundingBox())!
      expect(restart.y + restart.height).toBeLessThanOrEqual(vp.height)
      for (const [cell, side] of LINE) {
        const p = await cellPt(page, DAILY, cell)
        await tap(page, p)
        await expect(page.getByTestId('fg-daily').getByTestId('fg-guide')).toContainText('Drag toward a side')
        await drag(page, p, DIRS[side])
      }
      await expect(page.getByRole('dialog', { name: 'Result' })).toBeVisible()
      expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:fence-garden:daily')))!)).toEqual({ date: '2026-12-10', turns: DAILY_MIN })
      expect(await page.evaluate(() => localStorage.getItem('best:fence-garden:set'))).toBeNull() // 세트 진행은 건드리지 않는다
      expect(errors).toEqual([])
    })
  }
})
