import { expect, test, type Page } from '@playwright/test'
import { VINES, isJumpVine, solve } from '../src/lib/games/sproutsums/engine'
import { dailyBoard } from '../src/lib/games/sproutsums/daily'

// Sprout Sums 공개 경로(/sprout-sums, #388 PR-B) — '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 페이지는 뜨는데 화단·꼬리표가 첫 화면에 안 보이거나 잘림 ② 공개 경로가 ?day=로 다른 날 판을 열어 줌
// ③ 새로고침으로 시든 잎이 되살아남(저장 키 sprout-sums:daily:v1) ④ 게임판 안 광고 ⑤ 390·1366 가로 넘침.
const DAY = '2026-12-07'
const board = dailyBoard(DAY)
const wrong = VINES.map((v, i) => ({ v, i })).filter((x) => !solve(board).includes(x.i) && !isJumpVine(x.v)).map((x) => [...x.v])
const down = (page: Page, c: number) => page.getByTestId(`sprout-pot-${c}`).dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true })

test.describe('sprout-sums', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`sprout-sums 공개 경로 ${vp.width}: 첫 화면·?day 무시·새로고침 저장·광고 0·가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.clock.setFixedTime(new Date(`${DAY}T03:00:00Z`))
      await page.setViewportSize(vp)
      await page.goto('/sprout-sums?day=2026-12-12')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/sprout-sums$/)
      await page.getByTestId('sprout-tutorial-skip').click()
      // 공개 경로는 ?day를 무시하고 오늘(12-07, #5) 판을 연다
      await expect(page.getByTestId('sprout-label')).toHaveText('Sprout Sums · #5 · Mon')
      const bed = (await page.getByTestId('sprout-bed').boundingBox())!
      expect(bed.y + bed.height).toBeLessThanOrEqual(vp.height)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      for (const c of wrong[0]) await down(page, c)
      await expect(page.getByTestId('sprout-wilts')).toHaveAttribute('aria-label', '1 of 3 leaves wilted')
      await page.reload()
      await expect(page.getByTestId('sprout-wilts')).toHaveAttribute('aria-label', '1 of 3 leaves wilted')
      expect(errors).toEqual([])
    })
  }

  // #432: 공개 경로 화단이 정원 틀의 '밤 정원' 남보라 규칙을 받아 채점받은 /tools(크림 종이)와 다르게 나왔다.
  // 화단(sprout-bed)에서 위로 올라가 처음 칠해진 배경(색·그라데이션)을 계산된 값으로 읽어, 모든 색이 밝은 크림 계열인지 본다.
  // 화분 라벨은 /tools와 같은 글꼴·굵기(900)여야 한다(밤 규칙을 빼면 Figtree로 바뀌어 '−4'가 가늘어진다).
  const bedLook = (page: Page) =>
    page.evaluate(() => {
      let el: HTMLElement | null = document.querySelector('[data-testid="sprout-bed"]')
      let paint = ''
      while (el) {
        const cs = getComputedStyle(el)
        const img = cs.backgroundImage !== 'none' ? cs.backgroundImage : ''
        const col = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent' ? cs.backgroundColor : ''
        if (img || col) {
          paint = `${img} ${col}`
          break
        }
        el = el.parentElement
      }
      const colors = [...paint.matchAll(/rgba?\(([^)]+)\)/g)].map((m) => m[1].split(',').slice(0, 3).map((x) => Number(x.trim())))
      const tag = document.querySelector('[data-testid="sprout-bed"] [data-tag]')!
      const t = getComputedStyle(tag)
      return { paint, colors, fontFamily: t.fontFamily, fontWeight: t.fontWeight }
    })
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`sprout-sums 공개 경로 ${vp.width}: 화단 배경이 /tools와 같은 크림 계열·화분 라벨 글꼴 같음 (#432)`, async ({ page }) => {
      await page.route('**/api/**', (r) => r.abort()) // 라이브 분석·집계 요청을 보내지 않는다
      await page.clock.setFixedTime(new Date(`${DAY}T03:00:00Z`))
      await page.setViewportSize(vp)
      await page.goto('/tools/sprout-sums?day=2026-12-07')
      await page.getByTestId('sprout-tutorial-skip').click()
      const tools = await bedLook(page)
      await page.goto('/sprout-sums') // 같은 origin이라 튜토리얼은 이미 넘긴 상태(저장 키 공유)
      await expect(page.getByTestId('sprout-bed')).toBeVisible()
      const live = await bedLook(page)
      for (const look of [tools, live]) {
        expect(look.colors.length, look.paint).toBeGreaterThan(0)
        // 크림 계열: 세 채널 모두 밝고(≥180) 파랑이 빨강보다 크지 않다(남보라 #241c4a·#2e2342는 여기서 떨어진다)
        for (const [r, g, b] of look.colors) {
          expect(Math.min(r, g, b), look.paint).toBeGreaterThanOrEqual(180)
          expect(b, look.paint).toBeLessThanOrEqual(r)
        }
      }
      expect(live.fontWeight).toBe('900')
      expect(live.fontFamily).toBe(tools.fontFamily)
      expect(live.fontFamily).not.toContain('font-ui')
      expect(live.fontFamily.toLowerCase()).not.toContain('figtree')
    })
  }

  // #446(D-1203-16, 라이브 실측): 1366 시작 문장 'Find 3 vines…'가 768 경계에 걸림(아래 777), 390 실패 시트가 화면 ~61%·화단 100%를 덮는데
  // 문구는 'lettered on the bed', 시트 '1 days in a row'. 판정은 상자 기하: 시트∩화단 > 0이면 안내가 시트를 닫는 법을 말해야 하고,
  // 닫은 뒤 놓친 덩굴 글자(A) 배지가 화단 안에서 맨 위(elementFromPoint)로 보여야 한다.
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`sprout-sums 공개 경로 ${vp.width}: 시작 문장 첫 화면 안, 실패 시트 안내 = 화단 가림과 일치, 연속 단수 (#446)`, async ({ page }) => {
      await page.route('**/api/**', (r) => r.abort())
      await page.clock.setFixedTime(new Date(`${DAY}T03:00:00Z`))
      await page.setViewportSize(vp)
      await page.goto('/sprout-sums')
      await page.getByTestId('sprout-tutorial-skip').click()
      const flash = page.getByTestId('sprout-flash')
      await expect(flash).toHaveText(/^Find \d vines? that make \d+\.$/)
      const textBottom = await flash.evaluate((el) => {
        const r = document.createRange()
        r.selectNodeContents(el)
        return r.getBoundingClientRect().bottom
      })
      expect(textBottom).toBeLessThanOrEqual(vp.height)
      for (const v of wrong.slice(0, 3)) {
        for (const c of v) await down(page, c)
        await page.waitForTimeout(1300)
      }
      const sheet = page.getByTestId('sprout-result')
      await expect(sheet).toBeVisible({ timeout: 5000 })
      const cover = await page.evaluate(() => {
        const a = document.querySelector('[data-testid="sprout-result"] > div')!.getBoundingClientRect()
        const b = document.querySelector('[data-testid="sprout-bed"]')!.getBoundingClientRect()
        return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      })
      if (vp.width === 390) expect(cover).toBeGreaterThan(0) // 전제: 폰에선 시트가 화단을 덮는다
      if (cover > 0) await expect(sheet.getByTestId('sprout-result-missed-hint')).toContainText('Back to the garden')
      await expect(sheet.getByTestId('sprout-result-streak')).toHaveText('1')
      await expect(sheet.locator('dt')).toHaveText('day in a row')
      await sheet.getByRole('button', { name: 'Back to the garden' }).click()
      await expect(sheet).toHaveCount(0)
      const badge = page.getByTestId('sprout-bed').locator('[data-badge]').first()
      await expect(badge).toHaveText('A')
      const onTop = await badge.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return !!hit?.closest('[data-testid="sprout-bed"]')
      })
      expect(onTop).toBe(true)
    })
  }
})
