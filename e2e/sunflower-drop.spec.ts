import { expect, test, type Page } from '@playwright/test'
import { gameMeta } from '../src/lib/games/gameMeta'
import { latestSlug, newSlugs } from '../src/lib/newGames'

// Sunflower Drop 공개 경로(/sunflower-drop, #655 — #421 시제품의 공개판, 12-14 공개). '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 게시 링크 첫 화면이 바로 판이 아님(판·당김 띠가 첫 화면 밖) ② 끈 입력이 엔진 점프로 안 바뀜(80°·12 → 1번에 핌)
// ③ 공개 화면에 /tools 디버그 문구·한국어가 남음 ④ 게임판 안 광고 ⑤ 390·1366 가로 넘침 ⑥ 홈 New 칸이 오늘 카드와 같은 게임
// ⑦ 모바일 터치로 최대 세기에 못 닿음 ⑧ 핀 뒤 Try again·Next garden이 첫 화면 밖 ⑨ 공개 당일 NEW 뱃지 없음(addedDate 자리표시).
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/
const DEBUG = ['숫자로 쏘기', '기록 복사', '시험판', 'prototype', '(internal)']

async function pull(page: Page, a: number, p: number) {
  const svg = (await page.getByTestId('drop-board').boundingBox())!
  const pad = (await page.getByTestId('drop-pad').boundingBox())!
  const unit = (10 * (svg.width / 15)) / 26 // SunflowerDrop.tsx unit()과 같은 식
  const L = p * unit
  const rad = (a * Math.PI) / 180
  const x0 = pad.x + pad.width / 2
  const y0 = pad.y + 8
  await page.mouse.move(x0, y0)
  await page.mouse.down()
  await page.mouse.move(x0 - Math.cos(rad) * L, y0 + Math.sin(rad) * L, { steps: 4 })
  await expect(page.getByTestId('drop-status')).toHaveText(`Angle ${a}° · Power ${p}`)
  await page.mouse.up()
}

// 핀·시듦 뒤 결과 버튼: 글자 한 줄 · 높이 44px 이상 · 첫 화면 안 · 띠 좌우 안(폰은 띠 위에 띄운 줄, lg는 띠 아래 줄 — 둘 다 띠 폭).
// 글자가 'Try / again' 두 줄로 접혀도 min-h-11이라 버튼 높이는 44px 그대로(20px×2 + 테두리 4)여서 높이로는 못 잡는다(리뷰 #689 ②) —
// 버튼 안 글자 범위 높이를 줄 높이(text-sm 20px)로 나눠 줄 수를 센다(한 줄 ≈ 0.9, 두 줄 ≈ 1.9).
async function expectResultButton(page: Page, name: string, vp: { width: number; height: number }) {
  const btn = page.getByRole('button', { name })
  const lines = await btn.evaluate((el) => {
    const r = document.createRange()
    r.selectNodeContents(el)
    return r.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)
  })
  expect(lines, `${name} 글자 한 줄(글 높이 ÷ 줄 높이)`).toBeLessThan(1.5)
  const b = (await btn.boundingBox())!
  const pad = (await page.getByTestId('drop-pad').boundingBox())!
  expect(b.height, `${name} ≥44px`).toBeGreaterThanOrEqual(44)
  expect(b.y + b.height, `${name} 첫 화면 안`).toBeLessThanOrEqual(vp.height)
  expect(b.x, `${name} 띠 왼쪽 끝 안`).toBeGreaterThanOrEqual(pad.x)
  expect(b.x + b.width, `${name} 띠 오른쪽 끝 안`).toBeLessThanOrEqual(pad.x + pad.width)
  // 상태 글(띠 위쪽)과 버튼이 겹치지 않는다
  const st = (await page.getByTestId('drop-status').boundingBox())!
  expect(st.y + st.height, `상태 글 아래 끝 ≤ ${name} 위 끝`).toBeLessThanOrEqual(b.y)
}

// #678 ①·③ 핀 뒤 화면 목록(폰 5 + 1366). 마지막 정원 검사도 같은 목록을 쓴다.
const AFTER_VPS = [
  { width: 390, height: 844 },
  { width: 412, height: 800 },
  { width: 390, height: 764 },
  { width: 390, height: 664 },
  { width: 360, height: 640 },
  { width: 1366, height: 768 },
]

test.describe('sunflower-drop', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`sunflower-drop 공개 경로 ${vp.width}: 첫 화면에 판·당김 띠, 끌어서 80°·12 → 핌, 디버그·한국어 0, 광고 0, 가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.route('**/api/**', (r) => r.abort())
      await page.setViewportSize(vp)
      await page.goto('/sunflower-drop?ref=qa')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/sunflower-drop$/)
      await expect(page.getByTestId('drop-label')).toHaveText('Garden 1 of 5 · First Pot')
      for (const id of ['drop-board', 'drop-pad']) {
        const box = (await page.getByTestId(id).boundingBox())!
        expect(box.y + box.height, `${id} 첫 화면 안`).toBeLessThanOrEqual(vp.height)
      }
      // 카드 761 D4: 위쪽 빈 하늘 줄을 viewBox에서 덜어 판을 키웠다 — 1366 판 폭 420px 이상(전 307), 390은 정원 번호 줄까지 첫 화면 안(전엔 밖)
      const board = (await page.getByTestId('drop-board').boundingBox())!
      if (vp.width === 1366) expect(board.width, '1366 판 폭').toBeGreaterThanOrEqual(420)
      else {
        const nav = (await page.getByTestId('drop-gardens').boundingBox())!
        expect(nav.y + nav.height, '390 정원 번호 줄 첫 화면 안').toBeLessThanOrEqual(vp.height)
      }
      await pull(page, 80, 12)
      await expect(page.getByTestId('drop-status')).toHaveText('Planted in 1 jump! The sunflower is blooming.')
      await expect(page.locator('[data-testid="drop-board"] [data-kind="sun"]')).toHaveAttribute('data-verdict', 'bloom')
      // 카드 761 D1: 핀 순간 판 위 큰 글자(상태 줄 문구는 그대로)
      await expect(page.getByTestId('drop-cheer')).toHaveText('Bloomed in 1 jump!')
      const next = (await page.getByRole('button', { name: 'Next garden' }).boundingBox())!
      expect(next.height).toBeGreaterThanOrEqual(44)
      // ⑧ 핀 뒤 다음 행동 버튼이 스크롤 없이 보인다(리뷰 #665 ② 비차단 1 — 1366×768에서 757~801로 잘렸다)
      for (const name of ['Try again', 'Next garden']) {
        const b = (await page.getByRole('button', { name }).boundingBox())!
        expect(b.y + b.height, `${name} 첫 화면 안`).toBeLessThanOrEqual(vp.height)
      }
      const text = await page.locator('main').innerText()
      expect(HANGUL.test(text), '공개 화면 한국어 0').toBe(false)
      for (const d of DEBUG) expect(text).not.toContain(d)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      expect(errors).toEqual([])
    })
  }

  // ⑦ 모바일 터치(CDP 실제 터치 → Pointer Events): 띠 가운데를 누르고 화면 아래 끝까지 끌면 최대 세기 15(리뷰 #665 ②).
  // 고치기 전엔 세기 환산이 판 폭에만 묶여 390×844 12, 412×800·390×664 7에서 멈췄다 — 정원 1은 11+, 2·3은 13+, 4는 14+가 필요해 모바일에서 못 깸.
  for (const vp of [
    { width: 390, height: 844 },
    { width: 412, height: 800 },
    { width: 390, height: 664 },
    { width: 360, height: 640 }, // 작은 안드로이드 — 고치기 전엔 판 폭 하한(260px) 때문에 띠가 첫 화면 밖(570~666)이라 가운데에서 11
    { width: 390, height: 764 }, // 390×844 폰에서 주소창 몫(≈80px)만큼 줄어든 첫 화면
  ]) {
    test.describe(`터치 ${vp.width}×${vp.height}`, () => {
      test.use({ viewport: vp, hasTouch: true, isMobile: true })
      test(`sunflower-drop 터치 ${vp.width}×${vp.height}: 띠 가운데를 누르고 화면 아래 끝까지 끌면 Power 15`, async ({ page }) => {
        await page.route('**/api/**', (r) => r.abort())
        await page.goto('/sunflower-drop?ref=qa')
        await expect(page.getByTestId('drop-status')).toHaveText(/^Press here/)
        // 판 크기 식이 svh(주소창이 보이는 첫 화면 높이)를 쓴다 — 에뮬레이션은 svh = vh라 값으로만 확인할 수 있다
        expect(await page.getByTestId('drop-root').evaluate((e) => getComputedStyle(e).getPropertyValue('--drop-vh').trim())).toBe('100svh')
        const pad = (await page.getByTestId('drop-pad').boundingBox())!
        const x = Math.round(pad.x + pad.width / 2)
        const y0 = Math.round(pad.y + pad.height / 2)
        const y1 = vp.height - 1
        expect(pad.y + pad.height, '띠 전체가 첫 화면 안').toBeLessThanOrEqual(vp.height)
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] })
        const steps = 6
        for (let i = 1; i <= steps; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / steps }] })
        }
        await expect(page.getByTestId('drop-status')).toHaveText('Angle 90° · Power 15')
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        // 놓으면 보이던 그 조준(90°·15)으로 점프 — 남은 점프가 하나 줄었다
        await expect(page.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '2 of 3 jumps left')
      })
    })
  }

  // #678 ①·③: 폰에서 핀 뒤 Next garden이 첫 화면 밖(위 8px만 보임 — 스크롤해야 다음 정원), 정원 번호 버튼이 360·390×664에서 38.6·42.6px.
  // 핌은 키보드 조준(처음 80°·9 → ↑×3 = 80°·12, Enter)으로 만든다 — 끌기 환산과 무관하게 같은 점프.
  for (const vp of AFTER_VPS) {
    test(`sunflower-drop 핀 뒤 ${vp.width}×${vp.height}: Next garden·Try again 전체가 첫 화면 안·글자 한 줄, 정원 번호 버튼 44px 이상`, async ({ page }) => {
      await page.route('**/api/**', (r) => r.abort())
      await page.setViewportSize(vp)
      await page.goto('/sunflower-drop?ref=qa')
      for (let i = 1; i <= 5; i++) {
        const g = (await page.getByRole('button', { name: new RegExp(`^Garden ${i}:`) }).boundingBox())!
        expect(Math.min(g.width, g.height), `정원 ${i} 버튼 ≥44px`).toBeGreaterThanOrEqual(44)
      }
      const pad = page.getByTestId('drop-pad')
      await pad.focus()
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp')
      await expect(page.getByTestId('drop-status')).toHaveText('Angle 80° · Power 12')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('drop-status')).toHaveText('Planted in 1 jump! The sunflower is blooming.')
      // 360×640: 띄운 줄 폭이 두 버튼 한 줄 폭보다 좁아 둘 다 두 줄로 접혔다(리뷰 #689 ②)
      for (const name of ['Next garden', 'Try again']) await expectResultButton(page, name, vp)
      expect(await page.evaluate(() => window.scrollY), '스크롤 0').toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    })
  }

  // 리뷰 #689 ②: 마지막 정원(5)을 피운 게임 끝 화면 — 'That was the last garden…' 글이 버튼과 같은 줄에 남아 Try again을 70~94px로 줄여
  // 두 줄로 접었다(6개 화면 모두). 안내 글은 띠 아래 제 줄에 둔다 — 띠 안 버튼 옆에 두면 좁은 폰에서 4줄로 늘어 상태 글과 겹친다.
  // 핌: 정원 5 → 키보드 78°·12(처음 80°·9 → →×2, ↑×3, Enter) — boards.ts 엔진으로 한 번에 피는 조준(77~78°·12~13 덩어리 가운데).
  for (const vp of AFTER_VPS) {
    test(`sunflower-drop 마지막 정원 핀 뒤 ${vp.width}×${vp.height}: Try again 글자 한 줄·첫 화면 안, 안내 글은 띠 아래 제 줄(가로 넘침 0)`, async ({ page }) => {
      await page.route('**/api/**', (r) => r.abort())
      await page.setViewportSize(vp)
      await page.goto('/sunflower-drop?ref=qa')
      await page.getByRole('button', { name: /^Garden 5:/ }).click()
      await expect(page.getByTestId('drop-label')).toHaveText(/^Garden 5 of 5 · /)
      await page.evaluate(() => window.scrollTo(0, 0))
      const pad = page.getByTestId('drop-pad')
      await pad.focus()
      for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight')
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp')
      await expect(page.getByTestId('drop-status')).toHaveText('Angle 78° · Power 12')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('drop-status')).toHaveText('Planted in 1 jump! The sunflower is blooming.')
      await expect(page.getByRole('button', { name: 'Next garden' })).toHaveCount(0)
      await expectResultButton(page, 'Try again', vp)
      const note = page.getByTestId('drop-last')
      await expect(note).toHaveText('That was the last garden. Replay any garden below.')
      const n = (await note.boundingBox())!
      const p = (await pad.boundingBox())!
      const t = (await page.getByRole('button', { name: 'Try again' }).boundingBox())!
      expect(n.y, '안내 글은 띠 아래').toBeGreaterThanOrEqual(p.y + p.height)
      expect(n.y, '안내 글은 Try again 아래').toBeGreaterThanOrEqual(t.y + t.height)
      expect(await note.evaluate((el) => el.scrollWidth - el.clientWidth), '안내 글 잘림 0').toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => window.scrollY), '스크롤 0').toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    })
  }

  // 카드 761 D7 — 정원별 카메라(viewBox만)·전환·마무리. ① 카메라가 바뀌면서 같은 손가락 끌기가 다른 각도·세기가 됨(판 요소 크기·위치가 정원마다 달라짐)
  // ② 확대하다 가장 높은 블록·해바라기·화분·말랑이가 판 밖으로 잘림 ③ 정원 전환 덮개가 안 걷히거나 줄인 움직임에서도 덮음 ④ 마무리 장면 버튼이 판 밖·44px 미만.
  for (const vp of [
    { width: 390, height: 844, touch: true },
    { width: 1366, height: 768, touch: false },
  ]) {
    test.describe(`카메라 ${vp.width}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch })
      test(`sunflower-drop 카메라 ${vp.width}: 정원마다 viewBox가 달라도 판 요소 상자·같은 끌기 → 같은 각도·세기, 가장 높은 블록·말랑이 잘림 0, 블록이 예전보다 크다`, async ({ page }) => {
        await page.route('**/api/**', (r) => r.abort())
        await page.emulateMedia({ reducedMotion: 'reduce' }) // 전환 덮개 없이 바로(입력 비교만)
        await page.goto('/sunflower-drop?ref=qa')
        const cdp = vp.touch ? await page.context().newCDPSession(page) : null
        const drag = async (dx: number, dy: number) => {
          const pad = (await page.getByTestId('drop-pad').boundingBox())!
          const x = Math.round(pad.x + pad.width / 2)
          const y = Math.round(pad.y + pad.height * 0.3)
          if (cdp) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx / 2, y: y + dy / 2 }] })
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] })
          } else {
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x + dx, y + dy, { steps: 3 })
          }
          const text = await page.getByTestId('drop-status').innerText()
          // 놓지 않고 Esc 대신 아주 짧게 되돌려 취소(점프 0)
          if (cdp) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          } else {
            await page.mouse.move(x, y)
            await page.mouse.up()
          }
          return text
        }
        const board = page.getByTestId('drop-board')
        const box0 = (await board.boundingBox())!
        const cell0 = box0.width / 15 // 예전(15칸 폭) 한 칸
        const views = new Set<string>()
        const reads: string[][] = []
        for (let g = 1; g <= 5; g++) {
          await page.getByRole('button', { name: new RegExp(`^Garden ${g}:`) }).click()
          await page.evaluate(() => window.scrollTo(0, 0))
          const box = (await board.boundingBox())!
          expect([box.x, box.y, box.width, box.height], `정원 ${g} 판 요소 상자 그대로`).toEqual([box0.x, box0.y, box0.width, box0.height])
          views.add((await board.getAttribute('viewBox'))!)
          reads.push([await drag(-18, 70), await drag(30, 45), await drag(-55, 20)])
          await expect(page.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '3 of 3 jumps left')
          // 잘림 0: 모든 블록·해바라기·말랑이 상자가 판 요소 안
          for (const el of await page.locator('[data-testid="drop-board"] [data-kind], [data-testid="drop-mallang"] image').all()) {
            const b = (await el.boundingBox())!
            expect(b.y, `정원 ${g} 위 잘림`).toBeGreaterThanOrEqual(box.y - 0.5)
            expect(b.y + b.height, `정원 ${g} 아래 잘림`).toBeLessThanOrEqual(box.y + box.height + 0.5)
            expect(b.x).toBeGreaterThanOrEqual(box.x - 0.5)
            expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
          }
          // 블록은 예전보다 크다(정원 3·4 ≥1.08배, 나머지 ≥1.15배). 블록 그림 상자 = 칸 0.9 + 외곽선 0.06 = 0.96칸
          const blk = (await page.locator('[data-testid="drop-board"] [data-kind="block"]').first().boundingBox())!
          expect(blk.height / (cell0 * 0.96), `정원 ${g} 블록 확대`).toBeGreaterThanOrEqual(g === 3 || g === 4 ? 1.075 : 1.145)
          // 카드 761 D8: 블록 화면 크기는 D7(정원 1·2 1.176·3·4 1.085·5 1.284배) 아래로 줄지 않는다, 탑 꼭대기 꽃 위로 판 높이 5% 넘게 빈다
          expect(blk.height / (cell0 * 0.96), `정원 ${g} 블록 D7 이상`).toBeGreaterThanOrEqual(g === 3 || g === 4 ? 1.09 : g === 5 ? 1.29 : 1.18)
          const sun = (await page.locator('[data-testid="drop-board"] [data-kind="sun"]').first().boundingBox())!
          expect((sun.y - box.y) / box.height, `정원 ${g} 꽃 위 여백`).toBeGreaterThanOrEqual(0.05)
          // 가까운 배경: 판과 같은 카메라, 판 뒤(구름 앞), 나비 둘 이상, 누름을 가로채지 않음
          const decor = page.locator('[data-layer="decor"]')
          expect(await decor.getAttribute('viewBox')).toBe(await board.getAttribute('viewBox'))
          expect(await decor.locator('[data-decor="butterfly"]').count()).toBeGreaterThanOrEqual(2)
          expect(await decor.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
        }
        expect(views.size, '카메라가 정원마다 실제로 다르다(1·2만 같은 탑)').toBe(4)
        for (let g = 1; g < 5; g++) expect(reads[g], `정원 ${g + 1} 끌기 = 정원 1 끌기`).toEqual(reads[0])
        expect(reads[0].every((t) => /^Angle \d+° · Power \d+$/.test(t))).toBe(true)
      })
    })
  }

  test('sunflower-drop 정원 전환: 다른 정원 = 구름 덮개(정원 번호·이름) → 1.3초 안에 걷힘, 같은 정원 다시 = 없음, 줄인 움직임 = 없음(390)', async ({ page }) => {
    await page.route('**/api/**', (r) => r.abort())
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/sunflower-drop?ref=qa')
    await page.getByRole('button', { name: /^Garden 4:/ }).click()
    const curtain = page.getByTestId('drop-curtain')
    await expect(curtain).toHaveAttribute('data-garden', '4')
    await expect(page.getByTestId('drop-curtain-number')).toHaveText('4')
    await expect(curtain).toContainText('Layer Cake')
    await expect(curtain).toHaveCount(0, { timeout: 2000 })
    await page.getByRole('button', { name: /^Garden 4:/ }).click()
    await expect(curtain).toHaveCount(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('button', { name: /^Garden 2:/ }).click()
    await expect(page.getByTestId('drop-label')).toHaveText('Garden 2 of 5 · Two Tiles Over')
    await expect(curtain).toHaveCount(0)
  })

  // 마무리: 다섯 정원을 키보드로 피운다(정원마다 한 번에 피는 조준). 줄인 움직임이라 바로 뜬다.
  for (const vp of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
    { width: 1366, height: 768 },
  ]) {
    test(`sunflower-drop 마무리 ${vp.width}×${vp.height}: 다섯 정원을 다 피우면 꽃밭·결과·Play again(44px, 판 안, 첫 화면 안), Play again → 정원 1`, async ({ page }) => {
      await page.route('**/api/**', (r) => r.abort())
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize(vp)
      await page.goto('/sunflower-drop?ref=qa')
      const BLOOM: [number, number][] = [
        [80, 12],
        [76, 14],
        [99, 13],
        [80, 14],
        [78, 12],
      ]
      const pad = page.getByTestId('drop-pad')
      for (let g = 0; g < 5; g++) {
        await page.getByRole('button', { name: new RegExp(`^Garden ${g + 1}:`) }).click()
        await page.evaluate(() => window.scrollTo(0, 0))
        await pad.focus()
        await page.keyboard.press('ArrowUp')
        await page.keyboard.press('ArrowDown')
        const m = /Angle (\d+)° · Power (\d+)/.exec(await page.getByTestId('drop-status').innerText())!
        const [a0, p0] = [Number(m[1]), Number(m[2])]
        const [a, p] = BLOOM[g]
        for (let i = a0; i < a; i++) await page.keyboard.press('ArrowLeft')
        for (let i = a0; i > a; i--) await page.keyboard.press('ArrowRight')
        for (let i = p0; i < p; i++) await page.keyboard.press('ArrowUp')
        for (let i = p0; i > p; i--) await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('drop-status')).toHaveText('Planted in 1 jump! The sunflower is blooming.')
      }
      const fin = page.getByTestId('drop-finale')
      await expect(fin).toBeVisible()
      await expect(fin.getByRole('heading')).toHaveText('All 5 gardens in bloom!')
      await expect(page.getByTestId('drop-finale-result')).toHaveText('5 jumps in all · 5 of 5 in one jump')
      const b = (await page.getByRole('button', { name: 'Play again' }).boundingBox())!
      const bd = (await page.getByTestId('drop-board').boundingBox())!
      expect(b.height).toBeGreaterThanOrEqual(44)
      expect(b.y).toBeGreaterThanOrEqual(bd.y)
      expect(b.y + b.height).toBeLessThanOrEqual(Math.min(bd.y + bd.height, vp.height))
      // 결과 글이 판 폭 안(넘침 0) · 꽃 다섯 송이 패가 판 안
      expect(await page.getByTestId('drop-finale-result').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      for (const t of await fin.locator('[data-finale-garden]').all()) {
        const tb = (await t.boundingBox())!
        expect(tb.y + tb.height).toBeLessThanOrEqual(bd.y + bd.height + 0.5)
      }
      expect(await page.evaluate(() => window.scrollY), '스크롤 0').toBe(0)
      await page.getByRole('button', { name: 'Play again' }).click()
      await expect(fin).toHaveCount(0)
      await expect(page.getByTestId('drop-label')).toHaveText('Garden 1 of 5 · First Pot')
    })
  }

  // 시계는 addedDate가 아니라 실제 공개일 기준(리뷰 #665 ① — addedDate 자리표시 12-17이면 공개 당일 NEW가 안 붙는데 addedDate에 맞춘 시계는 못 잡았다).
  // #680: New 칸 slug는 latestSlug(gameMeta) 파생값으로 본다 — latestSlug는 시각을 보지 않아(addedDate 최대) 12-19 신작(Moss Isle)이 들어오면
  // 'New 칸 = sunflower-drop' 고정 단언이 깨진다. 대신 Sunflower Drop은 NEW 목록(newSlugs)·카드 NEW 뱃지에 남는지로 본다. 홈 NEW 2칸 UI는 범위 밖.
  // 둘째 시계 = 덮어쓰기 끝(12-17 00:00 KST)과 New 칸 게임 공개일(addedDate 00:00 UTC) 중 늦은 쪽 — 공개 전 시각의 가짜 상황을 피한다.
  test('sunflower-drop 홈 New 칸: 공개 당일(12-14 09:00 KST) 카드에 NEW 뱃지, 덮어쓰기 끝 뒤 New 칸 = latestSlug·Sunflower Drop은 NEW 목록에 남음, 오늘 카드와 같은 게임이 아니다(390)', async ({ page }) => {
    await page.route('**/api/**', (r) => r.abort())
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.setFixedTime(new Date('2026-12-14T09:00:00+09:00'))
    await page.goto('/?ref=qa')
    // 게임 목록 씨앗 카드(SeedCard: 링크 옆 NewBadge) — 자리표시 12-17이면 12-14엔 뱃지가 없다
    await expect(page.locator('div:has(> a[href="/sunflower-drop"]) [data-testid="new-badge"]')).toHaveText('New')
    const latest = latestSlug(gameMeta)!
    const at = new Date(Math.max(Date.parse('2026-12-17T00:00:00+09:00'), Date.parse(`${gameMeta[latest]!.addedDate!}T00:00:00Z`)))
    expect(newSlugs(at.getTime()), 'sunflower-drop ∈ newSlugs').toContain('sunflower-drop')
    await page.clock.setFixedTime(at)
    await page.goto('/?ref=qa')
    await expect(page.locator('div:has(> a[href="/sunflower-drop"]) [data-testid="new-badge"]')).toHaveText('New')
    const link = page.getByTestId('hero-new')
    await expect(link).toHaveAttribute('data-slug', latest)
    await expect(link).toHaveAttribute('href', `/${latest}?ref=hero-new`)
    await expect(page.getByTestId('hero-new-label')).toHaveText('New')
    const box = (await link.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(844)
    expect(await page.getByTestId('today-play').getAttribute('href')).not.toContain(latest)
  })
})
