import { expect, test, type Page } from '@playwright/test'
import { anchorOfMove, colOf, dailyPuzzle, puzzleHash, replay, rotOfMove, rowOf, stateHash } from '../src/lib/games/seedplots/engine'
import { PLOTS_EVENTS } from '../src/lib/games/seedplots/events'
import { GOLDEN } from '../src/lib/games/seedplots/golden'

// Seed Plots 공개 경로(/seed-plots, 카드 #712 PR-B — 12-26 공개). '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 게시 링크 첫 화면에 화단 전체(돌 5)·든 모종·다음·시작 전 기록 규칙 한 줄이 안 보임(360×640 접힘 포함 — #726 리뷰 ② 사소 교훈, D-1217-03 재현 조건)
// ② 키보드로 재생한 골든 놓기 열의 화면 상태 해시·점수가 엔진 골든과 다름(화면이 엔진과 다른 판·다른 수를 씀)
// ③ 중간 새로 고침에 놓은 칸·점수가 리셋(D-1217-01 교훈, 카드 수락 기준) ④ Practice↔Today 왕복에 오늘 판 진행이 사라짐
// ⑤ UTC 자정을 넘기면 하던 판이 사라짐 ⑥ 판에 포커스가 없을 때 Space가 페이지를 스크롤(#726 리뷰 ② 사소 교훈) ⑦ 끌어 놓기가 심지 않음
// ⑧ 공개 화면에 /tools 디버그 문구·한국어 ⑨ 게임판 안 광고 ⑩ 가로 넘침 ⑪ 조작 44px 미만 ⑫ 서버 HTML에 'Loading…' ⑬ 이벤트가 판마다 한 번이 아님.
const RULE = 'One bed a day — every seedling you plant counts, even after a reload.'
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/
const DEBUG = ['비공개', 'prototype', '(internal)', '?day=', 'PR-A']
const DAY = new Date(`${GOLDEN.date}T12:00:00Z`) // 골든 날짜(UTC) 한낮 — 오늘의 판 = 골든 판
const FIRST_VPS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]

const root = (page: Page) => page.locator('[data-seed-plots]')
const board = (page: Page) => page.locator('[data-sp-board]')
const attr = async (page: Page, name: string) => (await root(page).getAttribute(`data-sp-${name}`))!

async function open(page: Page, hits?: { slug: string; event: string }[], { fixed = true } = {}) {
  await page.route('**/api/**', (r) => {
    const body = r.request().postData()
    if (hits && body) {
      try {
        const p = JSON.parse(body) as { slug: string; event: string }
        hits.push({ slug: p.slug, event: p.event })
      } catch {
        // 비콘 본문이 JSON이 아니면 무시
      }
    }
    return r.abort()
  })
  if (fixed) await page.clock.setFixedTime(DAY)
  await page.goto('/seed-plots?ref=qa')
  await expect(root(page)).toHaveAttribute('data-sp-status', 'play')
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), '가로 넘침 0').toBeLessThanOrEqual(0)
}

async function controls44(page: Page) {
  for (const el of await page.locator('[data-seed-plots] button, [data-seed-plots] a').all()) {
    if (!(await el.isVisible())) continue
    const b = (await el.boundingBox())!
    expect(b.height, `${(await el.getAttribute('aria-label')) ?? (await el.innerText())} ≥44px`).toBeGreaterThanOrEqual(44)
  }
}

/** 수 하나를 키보드로(화단에 포커스): R로 회전을 맞추고, 화살표로 기준 칸을 옮기고, Enter. 화면 값을 읽어 가며 한 번씩 누른다. */
async function playByKeys(page: Page, move: number) {
  const rot = async () => Number((await page.locator('[data-sp-held]').getAttribute('data-sp-held'))!.split(':')[2])
  const at = async () => Number(await board(page).getAttribute('data-sp-anchor'))
  for (let i = 0; i < 4 && (await rot()) !== rotOfMove(move); i++) await page.keyboard.press('r')
  const target = anchorOfMove(move)
  for (let i = 0; i < 8 && rowOf(await at()) !== rowOf(target); i++) await page.keyboard.press(rowOf(await at()) < rowOf(target) ? 'ArrowDown' : 'ArrowUp')
  for (let i = 0; i < 8 && colOf(await at()) !== colOf(target); i++) await page.keyboard.press(colOf(await at()) < colOf(target) ? 'ArrowRight' : 'ArrowLeft')
  expect(await at()).toBe(target)
  await page.keyboard.press('Enter')
}

test.describe('seed-plots', () => {
  for (const vp of FIRST_VPS) {
    test(`seed-plots 첫 화면 ${vp.width}×${vp.height}: 화단 전체·돌 5·시작 전 한 줄이 첫 화면 안, 든 모종·다음(높이 ≥720), 조작 44px, 디버그·한국어 0, 광고 0, 가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await open(page)
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/seed-plots$/)
      await expect(page.locator('h1')).toHaveText('Seed Plots')
      await expect(root(page)).toHaveAttribute('data-sp-mode', 'daily')
      await expect(root(page)).toHaveAttribute('data-sp-puzzle', GOLDEN.puzzleHash)
      const b = (await board(page).boundingBox())!
      const header = (await page.locator('header').first().boundingBox())!
      expect(b.y, '화단 위 끝이 헤더 아래').toBeGreaterThanOrEqual(header.y + header.height)
      expect(b.y + b.height, '화단 아래 끝 첫 화면 안').toBeLessThanOrEqual(vp.height)
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(vp.width)
      const c0 = (await page.locator('[data-sp-cell="0"]').boundingBox())!
      expect(Math.min(c0.width, c0.height), '칸 ≥ 44px').toBeGreaterThanOrEqual(44)
      // 재현 조건(D-1217-03): 돌 5 · 든 모종 1 · 다음 1 · 색 화단. 3칸 트레이 0(든 1 + 다음 1뿐), 빈 8×8 판 0(7×7 + 돌)
      await expect(page.locator('[data-sp-cell]')).toHaveCount(49)
      await expect(page.locator('[data-sp-v="4"]')).toHaveCount(5)
      for (const s of await page.locator('[data-sp-v="4"]').all()) expect((await s.boundingBox())!.y + 10).toBeLessThanOrEqual(vp.height)
      await expect(page.locator('[data-sp-held]')).toHaveCount(1)
      await expect(page.locator('[data-sp-next]')).toHaveCount(1)
      const held = (await page.locator('[data-sp-held]').boundingBox())!
      const next = (await page.locator('[data-sp-next]').boundingBox())!
      if (vp.height >= 720) {
        expect(held.y + held.height, '든 모종 첫 화면 안').toBeLessThanOrEqual(vp.height)
        expect(next.y + next.height, '다음 첫 화면 안').toBeLessThanOrEqual(vp.height)
      } else expect(held.y, '낮은 화면: 든 모종은 화단 바로 아래').toBeGreaterThanOrEqual(b.y + b.height)
      // 시작 전 기록 규칙 한 줄 — 화단·든 모종과 겹침 0, 첫 화면 안(360×640 포함)
      const rule = page.locator('[data-sp-rule]')
      await expect(rule).toHaveText(RULE)
      await expect(rule).toBeVisible()
      const r = (await rule.boundingBox())!
      const overlaps = (a: { x: number; y: number; width: number; height: number }) =>
        r.x < a.x + a.width && a.x < r.x + r.width && r.y < a.y + a.height && a.y < r.y + r.height
      expect(overlaps(b), '안내 줄이 화단과 겹치지 않음').toBe(false)
      expect(overlaps(held), '안내 줄이 든 모종과 겹치지 않음').toBe(false)
      expect(r.y + r.height, '안내 줄 첫 화면 안').toBeLessThanOrEqual(vp.height)
      await controls44(page)
      const text = await page.locator('main').innerText()
      expect(HANGUL.test(text), '공개 화면 한국어 0').toBe(false)
      for (const d of DEBUG) expect(text).not.toContain(d)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      await noOverflow(page)
      expect(errors).toEqual([])
    })
  }

  test('seed-plots 서버 HTML: Loading… 0, 제목·첫 문단·JSON-LD VideoGame', async ({ request }) => {
    const html = await (await request.get('/seed-plots')).text()
    expect(html).not.toContain('Loading…')
    expect(html).toContain('<title>Seed Plots — Free Daily Puzzle: Plant Seedlings, Harvest Rows</title>')
    expect(html).toContain('Seed Plots is a daily garden puzzle')
    expect(html).toMatch(/"@type":"VideoGame","name":"Seed Plots"/)
  })

  // ② 오답 검사: 골든 놓기 열(validMoves 24수)을 키보드(R·화살표·Enter)로 재생 → 화면 data-sp-state·score = 엔진 골든(338d254e·175).
  // 이벤트는 판마다 한 번씩, 새로 고치면 끝난 그대로·이벤트 재전송 0.
  test('seed-plots 골든 키보드 재생(1366): 상태 해시·점수 = 엔진 골든, 결과 시트 포커스·공유·이벤트 각 1회, 새로 고침에 끝난 그대로', async ({ page, context }) => {
    test.setTimeout(120_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 1366, height: 768 })
    const hits: { slug: string; event: string }[] = []
    await open(page, hits)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    await page.keyboard.press('ArrowRight') // 본문 포커스 → 화단으로(심기 0)
    await expect(board(page)).toBeFocused()
    expect(await attr(page, 'placed')).toBe('0')
    for (const m of GOLDEN.validMoves) await playByKeys(page, m)
    await expect(root(page)).toHaveAttribute('data-sp-status', 'done')
    await expect(root(page)).toHaveAttribute('data-sp-state', GOLDEN.stateHash)
    await expect(root(page)).toHaveAttribute('data-sp-score', String(GOLDEN.score))
    await expect(page.getByRole('heading', { name: 'Every seedling is planted!' })).toBeFocused()
    const sheet = page.locator('[data-sp-result]')
    const line = `Seed Plots ${GOLDEN.date} · 🌸 ${GOLDEN.score} points · ${GOLDEN.harvests} lines`
    await expect(sheet.locator('[data-sp-share]')).toHaveText(line)
    await sheet.getByRole('button', { name: 'Copy' }).click()
    await expect(sheet.getByRole('button', { name: 'Copied' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Copied' }).click() // 두 번째 Copy는 이벤트 0
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${line}\nhttps://quickminigames.site/seed-plots?ref=share-copy`)
    await expect(sheet.getByRole('link', { name: 'Garden Turf' })).toHaveAttribute('href', '/garden-turf')
    await expect(sheet.getByRole('link', { name: 'Sprout Sums' })).toHaveAttribute('href', '/sprout-sums')
    const s = (await sheet.boundingBox())!
    expect(s.y + 40, '시트 윗부분 첫 화면 안').toBeLessThanOrEqual(768)
    await controls44(page)
    await noOverflow(page)
    const plots = () => hits.filter((h) => h.slug === 'seed-plots' && (PLOTS_EVENTS as readonly string[]).includes(h.event)).map((h) => h.event)
    await expect.poll(() => [...plots()].sort()).toEqual(['finish', 'plots_first_clear', 'plots_start', 'result_sheet', 'share_copy'])
    expect(plots().indexOf('plots_start')).toBeLessThan(plots().indexOf('plots_first_clear'))
    const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('best:seed-plots')))!)
    expect(stored).toEqual({ v: 1, daily: { date: GOLDEN.date, moves: [...GOLDEN.validMoves] }, practice: null })
    // 새로 고침: 끝난 오늘의 판 그대로(점수 = 기록), 이벤트 재전송 0
    const n = hits.length
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-sp-status', 'done')
    await expect(root(page)).toHaveAttribute('data-sp-state', GOLDEN.stateHash)
    await expect(page.locator('[data-sp-share]')).toHaveText(line)
    await page.waitForTimeout(300)
    expect(hits.slice(n).filter((h) => h.slug === 'seed-plots' && (PLOTS_EVENTS as readonly string[]).includes(h.event))).toEqual([])
  })

  // ③④⑦ 카드 수락 기준: 중간 새로 고침 → 같은 진행·점수. Practice↔Today 왕복에도 같음. 끌어 놓기 한 번은 실제 포인터로.
  test('seed-plots 새로 고침 복원(390): 끌어 놓기·탭 두 번·키보드로 7수 → 새로 고쳐도 놓은 칸·점수·상태 같음, Practice↔Today 왕복도 같음', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    // 첫 수(1칸 조각, 기준 칸 = 골든 첫 수): 든 모종을 실제 포인터로 그 칸 위에 끌어 놓는다
    const target = (await page.locator(`[data-sp-cell="${anchorOfMove(GOLDEN.validMoves[0])}"]`).boundingBox())!
    const held = (await page.locator('[data-sp-held]').boundingBox())!
    await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 })
    await page.mouse.up()
    await expect(root(page)).toHaveAttribute('data-sp-placed', '1')
    // 둘째 수(회전 0): 칸을 두 번 탭
    const second = page.locator(`[data-sp-cell="${anchorOfMove(GOLDEN.validMoves[1])}"]`)
    expect(rotOfMove(GOLDEN.validMoves[1])).toBe(0)
    await second.click()
    await expect(root(page)).toHaveAttribute('data-sp-placed', '1')
    await second.click()
    await expect(root(page)).toHaveAttribute('data-sp-placed', '2')
    // 나머지는 키보드
    await board(page).focus()
    for (const m of GOLDEN.validMoves.slice(2, 7)) await playByKeys(page, m)
    const p = dailyPuzzle(GOLDEN.date)
    const want = replay(p, GOLDEN.validMoves.slice(0, 7))
    await expect(root(page)).toHaveAttribute('data-sp-state', stateHash(p, want))
    await expect(root(page)).toHaveAttribute('data-sp-score', String(want.score))
    expect(want.score).toBeGreaterThan(0)
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-sp-status', 'play')
    await expect(root(page), '새로 고침 뒤 상태 그대로').toHaveAttribute('data-sp-state', stateHash(p, want))
    await expect(root(page)).toHaveAttribute('data-sp-score', String(want.score))
    await expect(root(page)).toHaveAttribute('data-sp-placed', '7')
    await page.getByRole('button', { name: 'Practice', exact: true }).click()
    await expect(root(page)).toHaveAttribute('data-sp-mode', 'practice')
    await expect(page.locator('[data-sp-rule]'), '연습에는 기록 규칙 줄 없음').toHaveCount(0)
    await page.getByRole('button', { name: 'Today', exact: true }).click()
    await expect(root(page)).toHaveAttribute('data-sp-state', stateHash(p, want))
  })

  // ⑤ 탭을 연 채 UTC 자정을 넘겨도 하던 판·점수 그대로(새 날 판은 다시 열 때).
  test('seed-plots UTC 자정(390): 23:59:50에 하던 판이 자정 뒤에도 그대로, 다시 열면 새 날 판', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install({ time: new Date(`${GOLDEN.date}T23:59:50Z`) })
    await open(page, undefined, { fixed: false })
    await board(page).focus()
    for (const m of GOLDEN.validMoves.slice(0, 5)) await playByKeys(page, m)
    const state = await attr(page, 'state')
    expect(await attr(page, 'score')).toBe('21')
    await page.clock.runFor(30_000) // 자정 넘김 — useTodayUTC 타이머가 새 날짜를 읽는다
    expect(await page.evaluate(() => new Date().toISOString().slice(0, 10))).not.toBe(GOLDEN.date)
    await expect(root(page)).toHaveAttribute('data-sp-puzzle', GOLDEN.puzzleHash)
    await expect(root(page)).toHaveAttribute('data-sp-state', state)
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-sp-puzzle', puzzleHash(dailyPuzzle('2026-12-27')))
    await expect(root(page), '새 날 판은 처음부터').toHaveAttribute('data-sp-placed', '0')
  })

  // ⑥ 판에 포커스가 없을 때 Space = 화단으로 포커스만(스크롤 0·심기 0), 다음 Space가 심는다. 버튼 포커스면 버튼 몫 그대로.
  test('seed-plots 본문 포커스 키(390): Space → 화단 포커스·스크롤 0·심기 0, 다음 Space = 심기, 버튼 포커스 Space = 버튼', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    const y0 = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('Space')
    expect(await page.evaluate(() => window.scrollY), 'Space로 페이지가 스크롤되지 않음').toBe(y0)
    await expect(board(page)).toBeFocused()
    expect(await attr(page, 'placed')).toBe('0')
    await page.keyboard.press('Space')
    await expect(root(page)).toHaveAttribute('data-sp-placed', '1')
    await page.getByRole('button', { name: 'Practice', exact: true }).focus()
    await page.keyboard.press('Space')
    await expect(root(page)).toHaveAttribute('data-sp-mode', 'practice')
  })
})
