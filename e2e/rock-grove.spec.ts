import { expect, test, type Page } from '@playwright/test'
import { todayPuzzle } from '../src/lib/games/rockgrove/daily'
import { CHECK, SOLUTIONS, replay, type Layout } from '../src/lib/games/rockgrove/engine'
import { GROVE_EVENTS } from '../src/lib/games/rockgrove/events'
import { GOLDEN } from '../src/lib/games/rockgrove/golden'

// Rock Grove 공개 경로(/rock-grove, 카드 #711 PR-B — 12-23 공개). '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 게시 링크 첫 화면에 판 전체·Check·시작 전 기록 규칙 한 줄이 안 보임(360×640 접힘 포함 — #726 리뷰 ② 사소 교훈)
// ② 키보드로 재생한 골든 수 열의 화면 상태 해시가 엔진 골든과 다름(화면이 엔진과 다른 판·다른 수를 씀)
// ③ 확인 2번 뒤 새로 고침에 확인 횟수(= 점수)·놓은 칸이 리셋(D-1217-01 교훈, 카드 수락 기준) ④ Practice↔Today 왕복에 오늘 판 진행이 사라짐
// ⑤ UTC 자정을 넘기면 하던 판이 사라짐(#719 리뷰 ②) ⑥ 판에 포커스가 없을 때 Space가 페이지를 스크롤(#726 리뷰 ② 사소 교훈)
// ⑦ 공개 화면에 /tools 디버그 문구·한국어 ⑧ 게임판 안 광고 ⑨ 가로 넘침 ⑩ 조작 44px 미만 ⑪ 서버 HTML에 'Loading…' ⑫ 이벤트가 판마다 한 번이 아님.
const RULE = 'Every check counts today, even after a reload.'
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/
const DEBUG = ['비공개', 'prototype', '(internal)', '?day=', 'PR-A']
const DAY = new Date(`${GOLDEN.date}T12:00:00Z`) // 골든 날짜(UTC) 한낮 — 오늘의 판 = 골든 판
const FIRST_VPS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]
const ROCKS = new Set<number>(GOLDEN.rocks.map((k) => k.cell))

const root = (page: Page) => page.locator('[data-rock-grove]')
const grid = (page: Page) => page.locator('[data-rg-grid]')
const cell = (page: Page, c: number) => page.locator(`[data-rg-cell="${c}"]`)
const checkBtn = (page: Page) => page.locator('[data-rg-check]')
const checks = async (page: Page) => Number(await page.locator('[data-rg-checks]').getAttribute('data-rg-checks'))
const planted = (page: Page) =>
  page.locator('[data-rg-cell][aria-pressed="true"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-rg-cell'))))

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
  await page.goto('/rock-grove?ref=qa')
  await expect(root(page)).toHaveAttribute('data-rg-status', 'play')
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), '가로 넘침 0').toBeLessThanOrEqual(0)
}

async function controls44(page: Page) {
  for (const el of await page.locator('[data-rock-grove] button, [data-rock-grove] a').all()) {
    if (!(await el.isVisible())) continue
    const b = (await el.boundingBox())!
    expect(b.height, `${(await el.getAttribute('aria-label')) ?? (await el.innerText())} ≥44px`).toBeGreaterThanOrEqual(44)
  }
}

const focusedCell = (page: Page) => page.evaluate(() => Number(document.activeElement?.getAttribute('data-rg-cell') ?? -1))

/** 화살표로 target 칸까지 간다(바위는 화면이 건너뜀 — 실제 포커스를 읽어 가며 한 칸씩). */
async function arrowTo(page: Page, target: number) {
  for (let i = 0; i < 30; i++) {
    const at = await focusedCell(page)
    expect(at, '포커스가 판 칸').toBeGreaterThanOrEqual(0)
    if (at === target) return
    const [r, c, tr, tc] = [(at / 6) | 0, at % 6, (target / 6) | 0, target % 6]
    let key = r !== tr ? (tr > r ? 'ArrowDown' : 'ArrowUp') : tc > c ? 'ArrowRight' : 'ArrowLeft'
    if (r !== tr && c !== tc && ROCKS.has(tr * 6 + c)) key = tc > c ? 'ArrowRight' : 'ArrowLeft' // 세로로 가면 바위를 건너 지나침
    await page.keyboard.press(key)
  }
  throw new Error(`arrowTo ${target} 실패`)
}

/** 규칙을 지키고 바위를 비운 배치 중 답·피할 배치가 아닌 첫째 — 두 번째 (틀린) 확인용. */
function otherLayout(avoid: Layout[]): Layout {
  const p = todayPuzzle(GOLDEN.date)
  const same = (a: Layout, b: Layout) => a.every((r, i) => r === b[i])
  return SOLUTIONS.find((l) => p.rocks.every((k) => !((l[(k.cell / 6) | 0] >> k.cell % 6) & 1)) && !same(l, p.solution) && avoid.every((a) => !same(l, a)))!
}
const cellsOf = (l: Layout) => Array.from({ length: 36 }, (_, c) => c).filter((c) => (l[(c / 6) | 0] >> c % 6) & 1)

test.describe('rock-grove', () => {
  for (const vp of FIRST_VPS) {
    test(`rock-grove 첫 화면 ${vp.width}×${vp.height}: 판 전체·Check·시작 전 한 줄이 첫 화면 안, 조작 44px, 디버그·한국어 0, 광고 0, 가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await open(page)
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/rock-grove$/)
      await expect(page.locator('h1')).toHaveText('Rock Grove')
      await expect(root(page)).toHaveAttribute('data-rg-mode', 'daily')
      await expect(root(page)).toHaveAttribute('data-rg-puzzle', GOLDEN.puzzleHash)
      const g = (await grid(page).boundingBox())!
      const header = (await page.locator('header').first().boundingBox())!
      expect(g.y, '판 위 끝이 헤더 아래').toBeGreaterThanOrEqual(header.y + header.height)
      expect(g.y + g.height, '판 아래 끝(칸 계수기 포함) 첫 화면 안').toBeLessThanOrEqual(vp.height)
      expect(g.x).toBeGreaterThanOrEqual(0)
      expect(g.x + g.width).toBeLessThanOrEqual(vp.width)
      const c0 = (await cell(page, 0).boundingBox())!
      expect(Math.min(c0.width, c0.height), '칸 ≥ 44px').toBeGreaterThanOrEqual(44)
      const chk = (await checkBtn(page).boundingBox())!
      // 낮은 화면(360×640)은 판 전체·규칙 칩·기록 규칙 줄까지가 첫 화면(칸 44px 하한), Check·모드 줄은 그 아래 — 카드 기준은 '판 전체'
      if (vp.height >= 720) expect(chk.y + chk.height, 'Check 첫 화면 안').toBeLessThanOrEqual(vp.height)
      else expect(chk.y, 'Check는 판 아래').toBeGreaterThanOrEqual(g.y + g.height)
      // 시작 전 기록 규칙 한 줄 — 판·Check와 겹침 0, 첫 화면 안(360×640 포함)
      const rule = page.locator('[data-rg-rule]')
      await expect(rule).toHaveText(RULE)
      await expect(rule).toBeVisible()
      const r = (await rule.boundingBox())!
      const overlaps = (a: { x: number; y: number; width: number; height: number }) =>
        r.x < a.x + a.width && a.x < r.x + r.width && r.y < a.y + a.height && a.y < r.y + r.height
      expect(overlaps(g), '안내 줄이 판과 겹치지 않음').toBe(false)
      expect(overlaps(chk), '안내 줄이 Check와 겹치지 않음').toBe(false)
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

  test('rock-grove 서버 HTML: Loading… 0, 제목·첫 문단·JSON-LD VideoGame', async ({ request }) => {
    const html = await (await request.get('/rock-grove')).text()
    expect(html).not.toContain('Loading…')
    expect(html).toContain('<title>Rock Grove — Free Daily Tree Placement Logic Puzzle</title>')
    expect(html).toContain('Rock Grove is a daily tree placement logic puzzle')
    expect(html).toMatch(/"@type":"VideoGame","name":"Rock Grove"/)
  })

  // ② 오답 검사: 골든 수 열을 키보드(화살표·Space·Tab·Enter)로 재생 → 화면 data-rg-state = 엔진 골든 상태 해시, 확인 2번·완성.
  // 바위 탭·닫힌 확인·끝난 뒤 탭은 화면에서 누를 수 없는 수라 건너뛴다(엔진도 무시). 이벤트는 판마다 한 번씩, 새로 고치면 끝난 그대로·이벤트 재전송 0.
  test('rock-grove 골든 키보드 재생(1366): 상태 해시 = 엔진 골든·확인 2·완성, 포커스 흐름, 결과 시트·공유·이벤트 각 1회, 새로 고침에 끝난 그대로', async ({ page, context }) => {
    test.setTimeout(90_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 1366, height: 768 })
    const hits: { slug: string; event: string }[] = []
    await open(page, hits)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    await page.keyboard.press('ArrowRight') // 본문 포커스 → 판 칸으로(심기 0)
    expect(await focusedCell(page)).toBeGreaterThanOrEqual(0)
    expect(await planted(page)).toEqual([])
    const p = todayPuzzle(GOLDEN.date)
    for (let i = 0; i < GOLDEN.moves.length; i++) {
      const m = GOLDEN.moves[i]
      const before = replay(p, GOLDEN.moves.slice(0, i))
      if (before.status === 'solved' || ROCKS.has(m)) continue
      if (m === CHECK) {
        if (!(await checkBtn(page).isEnabled())) continue
        await page.keyboard.press('Tab')
        await expect(checkBtn(page)).toBeFocused()
        await page.keyboard.press('Enter')
        if (replay(p, GOLDEN.moves.slice(0, i + 1)).status === 'solved') break
        // 틀린 확인 뒤: 같은 배치 Check는 닫히고 포커스는 판 칸
        await expect(checkBtn(page)).toBeDisabled()
        expect(await focusedCell(page), '틀린 확인 뒤 포커스 = 판 칸').toBeGreaterThanOrEqual(0)
        await expect(page.locator('[data-rg-message]')).toHaveText(`${GOLDEN.firstWrong} trees are wrong. Move some and check again.`)
        continue
      }
      await arrowTo(page, m)
      await page.keyboard.press('Space')
    }
    await expect(root(page)).toHaveAttribute('data-rg-status', 'solved')
    await expect(root(page)).toHaveAttribute('data-rg-state', GOLDEN.stateHash)
    expect(await checks(page)).toBe(GOLDEN.checks)
    await expect(page.getByRole('heading', { name: 'The grove is complete!' })).toBeFocused()
    const sheet = page.locator('[data-rg-result]')
    await expect(sheet.locator('[data-rg-share]')).toHaveText(`Rock Grove ${GOLDEN.date} · 🌲 ${GOLDEN.checks} checks`)
    await sheet.getByRole('button', { name: 'Copy' }).click()
    await expect(sheet.getByRole('button', { name: 'Copied' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Copied' }).click() // 두 번째 Copy는 이벤트 0
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`Rock Grove ${GOLDEN.date} · 🌲 ${GOLDEN.checks} checks\nhttps://quickminigames.site/rock-grove?ref=share-copy`)
    await expect(sheet.getByRole('link', { name: 'Fence Garden' })).toHaveAttribute('href', '/fence-garden')
    await expect(sheet.getByRole('link', { name: 'Sprout Sums' })).toHaveAttribute('href', '/sprout-sums')
    const s = (await sheet.boundingBox())!
    expect(s.y + 40, '시트 윗부분 첫 화면 안').toBeLessThanOrEqual(768)
    await controls44(page)
    await noOverflow(page)
    const grove = () => hits.filter((h) => h.slug === 'rock-grove' && (GROVE_EVENTS as readonly string[]).includes(h.event)).map((h) => h.event)
    await expect.poll(() => [...grove()].sort()).toEqual(['finish', 'grove_first_check', 'grove_start', 'result_sheet', 'share_copy'])
    expect(grove().indexOf('grove_start')).toBeLessThan(grove().indexOf('grove_first_check'))
    const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('best:rock-grove')))!)
    expect(stored.daily.date).toBe(GOLDEN.date)
    // 새로 고침: 끝난 오늘의 판 그대로(확인 횟수 = 기록), 이벤트 재전송 0
    const n = hits.length
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-rg-status', 'solved')
    await expect(root(page)).toHaveAttribute('data-rg-state', GOLDEN.stateHash)
    await expect(page.locator('[data-rg-share]')).toHaveText(`Rock Grove ${GOLDEN.date} · 🌲 ${GOLDEN.checks} checks`)
    await page.waitForTimeout(300)
    expect(hits.slice(n).filter((h) => h.slug === 'rock-grove' && (GROVE_EVENTS as readonly string[]).includes(h.event))).toEqual([])
  })

  // ③④ 카드 수락 기준: 확인 2번 뒤 새로 고침 → 확인 횟수·놓은 칸 같음. Practice↔Today 왕복에도 같음.
  test('rock-grove 새로 고침 복원(390): 확인 2번 뒤 새로 고쳐도 확인 횟수·놓은 칸·상태 같음, Practice↔Today 왕복도 같음', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    for (const m of GOLDEN.moves.slice(0, 17)) {
      if (m === CHECK) {
        if (await checkBtn(page).isEnabled()) await checkBtn(page).click()
      } else if (!ROCKS.has(m)) await cell(page, m).click()
    }
    expect(await checks(page)).toBe(1)
    // 두 번째 (틀린) 확인: 규칙을 지키는 다른 배치로 바꿔 확인
    const now = await planted(page)
    const next = cellsOf(otherLayout([replay(todayPuzzle(GOLDEN.date), GOLDEN.moves.slice(0, 17)).rows]))
    for (const c of [...now.filter((c) => !next.includes(c)), ...next.filter((c) => !now.includes(c))]) await cell(page, c).click()
    await expect(checkBtn(page)).toBeEnabled()
    await checkBtn(page).click()
    expect(await checks(page)).toBe(2)
    await expect(root(page)).toHaveAttribute('data-rg-status', 'play')
    const state = await root(page).getAttribute('data-rg-state')
    const cells = await planted(page)
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-rg-status', 'play')
    expect(await checks(page), '새로 고침 뒤 확인 횟수 그대로').toBe(2)
    expect(await planted(page), '새로 고침 뒤 놓은 칸 그대로').toEqual(cells)
    await expect(root(page)).toHaveAttribute('data-rg-state', state!)
    await page.getByRole('button', { name: 'Practice', exact: true }).click()
    await expect(root(page)).toHaveAttribute('data-rg-mode', 'practice')
    await expect(page.locator('[data-rg-rule]'), '연습에는 기록 규칙 줄 없음').toHaveCount(0)
    await page.getByRole('button', { name: 'Today', exact: true }).click()
    await expect(root(page)).toHaveAttribute('data-rg-state', state!)
    expect(await checks(page)).toBe(2)
  })

  // ⑤ #719 리뷰 ②: 탭을 연 채 UTC 자정을 넘겨도 하던 판·확인 횟수 그대로(새 날 판은 다시 열 때).
  test('rock-grove UTC 자정(390): 23:59:50에 하던 판이 자정 뒤에도 그대로, 다시 열면 새 날 판', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install({ time: new Date(`${GOLDEN.date}T23:59:50Z`) })
    await open(page, undefined, { fixed: false })
    for (const m of GOLDEN.moves.slice(2, 17)) {
      if (m === CHECK) await checkBtn(page).click()
      else await cell(page, m).click()
    }
    expect(await checks(page)).toBe(1)
    const state = await root(page).getAttribute('data-rg-state')
    await page.clock.runFor(30_000) // 자정 넘김 — useTodayUTC 타이머가 새 날짜를 읽는다
    expect(await page.evaluate(() => new Date().toISOString().slice(0, 10))).not.toBe(GOLDEN.date)
    await expect(root(page)).toHaveAttribute('data-rg-puzzle', GOLDEN.puzzleHash)
    await expect(root(page)).toHaveAttribute('data-rg-state', state!)
    expect(await checks(page)).toBe(1)
    await page.reload()
    await expect(root(page)).not.toHaveAttribute('data-rg-puzzle', GOLDEN.puzzleHash)
    expect(await checks(page), '새 날 판은 처음부터').toBe(0)
  })

  // ⑥ 판에 포커스가 없을 때 Space = 판 칸으로 포커스만(스크롤 0·심기 0), 다음 Space가 그 칸에 심는다. 버튼 포커스면 버튼 몫 그대로.
  test('rock-grove 본문 포커스 키(390): Space → 판 칸 포커스·스크롤 0·심기 0, 다음 Space = 심기, 버튼 포커스 Space = 버튼', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    const y0 = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('Space')
    expect(await page.evaluate(() => window.scrollY), 'Space로 페이지가 스크롤되지 않음').toBe(y0)
    const at = await focusedCell(page)
    expect(at).toBeGreaterThanOrEqual(0)
    expect(await planted(page)).toEqual([])
    await page.keyboard.press('Space')
    expect(await planted(page)).toEqual([at])
    await page.getByRole('button', { name: 'Practice', exact: true }).focus()
    await page.keyboard.press('Space')
    await expect(root(page)).toHaveAttribute('data-rg-mode', 'practice')
  })
})
