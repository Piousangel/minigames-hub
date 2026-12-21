import { expect, test, type Page } from '@playwright/test'
import { createGame, runAngles } from '../src/lib/games/mossisle/engine'
import { MOSS_EVENTS } from '../src/lib/games/mossisle/events'
import { GOLDEN } from '../src/lib/games/mossisle/golden'

// Moss Isle 공개 경로(/moss-isle, 카드 #680 PR-B — 12-19 공개). '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 게시 링크 첫 화면에 판·궤도 고리 전체가 안 보임 ② 화면 포인터로 재생한 골든 각도 열의 화면 점수가 엔진 골든 점수와 다름
//    (화면이 엔진과 다른 각도·다른 날짜 큐를 씀) ③ 공개 화면에 /tools 디버그 문구·한국어 ④ 게임판 안 광고 ⑤ 가로 넘침
// ⑥ 판 안 버튼·링크 44px 미만 ⑦ 끝 화면에서 끝 원인 물체가 sticky 헤더 밑에 숨음(리뷰 #685 ④ — 1024×768에서 시트 때문에 판을 196px 끌어올림)
// ⑧ 오늘의 판 기록이 새로 고침에 사라짐(하루 1회 정책이 저장 없이 돎) ⑨ 이벤트가 판마다 한 번이 아님 ⑩ 서버 HTML에 'Loading…'
// ⑪ 끝 화면 자동 스크롤이 필요 이상 끌어내림 ⑫ 낮은 화면에서 판이 사라짐.
// ⑬ 기록 문구가 '첫 판'만 말함 — 실제 기록은 그날 처음 '끝낸' 판(D-1217-01) ⑭ 진행 중 Today를 다시 누르면 끝나지 않은 판이 새 판으로 바뀜(D-1217-01).
// ⑮ 다시 하기 판의 공유 줄이 기록 판과 같은 꼴(#726 리뷰 ② 1) ⑯ 오늘의 판 시작 전에 '첫 끝만 기록' 안내가 없음(리뷰 ② 3)
// ⑰ 판에 포커스가 없을 때 Space가 페이지를 스크롤(howToPlay 'Space drops' — 리뷰 ② 사소).
const RULE = 'Only your first finished game today counts.'
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/
const DEBUG = ['비공개', 'prototype', '(internal)', '?day=', 'PR-A']
const DAY = new Date(`${GOLDEN.date}T12:00:00Z`) // 골든 날짜(UTC) 한낮 — 오늘의 판 = 골든 큐
const FIRST_VPS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1024, height: 768 },
  { width: 1366, height: 768 },
]

const root = (page: Page) => page.locator('[data-moss-isle]')
const board = (page: Page) => page.locator('[data-moss-isle] canvas[role="application"]')

async function open(page: Page, hits?: { slug: string; event: string }[]) {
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
  await page.clock.setFixedTime(DAY)
  await page.goto('/moss-isle?ref=qa')
  await expect(root(page)).toHaveAttribute('data-moss-status', 'play')
}

/** 판 중심에서 a°(화면 y 아래 +, 270 = 위) 방향을 누르고 뗀다 — 화면의 조준 = 그 방향 정수 각도 */
async function tapAngle(page: Page, a: number) {
  const b = (await board(page).boundingBox())!
  const R = b.width * 0.42
  const x = b.x + b.width / 2 + Math.cos((a * Math.PI) / 180) * R
  const y = b.y + b.height / 2 + Math.sin((a * Math.PI) / 180) * R
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.up()
}

async function drops(page: Page) {
  return Number(await root(page).getAttribute('data-moss-drops'))
}

/** 기본 각도(위)로 Space 연타 — 놓을 때마다 실제로 놓였는지(또는 끝났는지) 기다린다. 오늘의 판 골든 날짜는 6개째 안팎에서 고리 끝. */
async function spamUntilOver(page: Page, { focus = true } = {}) {
  if (focus) await board(page).focus()
  for (let i = 0; i < 30; i++) {
    if ((await root(page).getAttribute('data-moss-status')) !== 'play') break
    const before = await drops(page)
    await page.keyboard.press('Space')
    await expect
      .poll(async () => (await root(page).getAttribute('data-moss-status')) !== 'play' || (await drops(page)) > before, { timeout: 10_000 })
      .toBe(true)
  }
  await expect(root(page)).toHaveAttribute('data-moss-status', 'over')
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), '가로 넘침 0').toBeLessThanOrEqual(0)
}

async function controls44(page: Page) {
  for (const el of await page.locator('[data-moss-isle] button, [data-moss-isle] a').all()) {
    if (!(await el.isVisible())) continue
    const b = (await el.boundingBox())!
    expect(b.height, `${await el.innerText()} ≥44px`).toBeGreaterThanOrEqual(44)
  }
}

test.describe('moss-isle', () => {
  for (const vp of FIRST_VPS) {
    test(`moss-isle 첫 화면 ${vp.width}×${vp.height}: 판·궤도 고리 전체가 첫 화면 안, 조작 44px, 디버그·한국어 0, 광고 0, 가로 넘침 0`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.setViewportSize(vp)
      await open(page)
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/moss-isle$/)
      await expect(page.locator('h1')).toHaveText('Moss Isle')
      await expect(root(page)).toHaveAttribute('data-moss-mode', 'daily')
      const b = (await board(page).boundingBox())!
      const header = (await page.locator('header').first().boundingBox())!
      expect(b.y, '판 위 끝이 헤더 아래').toBeGreaterThanOrEqual(header.y + header.height)
      expect(b.y + b.height, '판 아래 끝(궤도 고리 전체) 첫 화면 안').toBeLessThanOrEqual(vp.height)
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(vp.width)
      expect(b.width, '판 폭').toBeGreaterThanOrEqual(300)
      // ⑯ 시작 전 '첫 끝만 기록' 한 줄 — 판을 밀어내지 않음(판 아래, ≥1024는 모드 줄 가운데), 판·버튼과 겹침 0
      const rule = page.locator('[data-moss-rule]:visible') // 폰 = 판 아래 · ≥1024 = 모드 줄 가운데(둘 중 하나만 보임)
      await expect(rule).toHaveText(RULE)
      await expect(rule).toBeVisible()
      const r = (await rule.boundingBox())!
      const overlaps = (a: { x: number; y: number; width: number; height: number }) =>
        r.x < a.x + a.width && a.x < r.x + r.width && r.y < a.y + a.height && a.y < r.y + r.height
      expect(overlaps(b), '안내 줄이 판과 겹치지 않음').toBe(false)
      for (const name of ['Today', 'Practice']) expect(overlaps((await page.getByRole('button', { name, exact: true }).boundingBox())!), `안내 줄이 ${name}와 겹치지 않음`).toBe(false)
      if (vp.width < 1024) expect(r.y, '폰: 판 아래(판을 밀어내지 않음)').toBeGreaterThanOrEqual(b.y + b.height)
      else expect(r.y + r.height, '≥1024: 판 위 모드 줄 안(판을 밀어내지 않음)').toBeLessThanOrEqual(b.y)
      if (vp.height >= 768) expect(r.y + r.height, '안내 줄 첫 화면 안').toBeLessThanOrEqual(vp.height)
      // 카드 728: ≥1024 첫 화면(1024·1366×768)에서 합치기 길과 조작 안내까지 접힘 안
      if (vp.width >= 1024 && vp.height >= 768) {
        const guide = (await page.locator('[data-moss-isle] > p:last-of-type').boundingBox())!
        expect(guide.y + guide.height, '합치기 길·조작 안내 첫 화면 안').toBeLessThanOrEqual(vp.height)
      }
      await expect(board(page)).toHaveCSS('touch-action', 'none')
      await controls44(page)
      const text = await page.locator('main').innerText()
      expect(HANGUL.test(text), '공개 화면 한국어 0').toBe(false)
      for (const d of DEBUG) expect(text).not.toContain(d)
      await expect(page.locator('[data-garden-board] ins.adsbygoogle, [data-garden-board] [data-ad-slot]')).toHaveCount(0)
      await noOverflow(page)
      expect(errors).toEqual([])
    })
  }

  test('moss-isle 서버 HTML: Loading… 0, 제목·첫 문단·JSON-LD VideoGame', async ({ request }) => {
    const html = await (await request.get('/moss-isle')).text()
    expect(html).not.toContain('Loading…')
    expect(html).toContain('<title>Moss Isle — Free Daily Merge Puzzle Game Online</title>')
    expect(html).toContain('Moss Isle is a daily merge puzzle')
    expect(html).toContain('the same 30 pieces in the same order')
    expect(html).toMatch(/"@type":"VideoGame","name":"Moss Isle"/)
  })

  // ② 오답 검사: 골든 각도 30개를 실제 포인터로 재생 → 화면 data-moss-score = 엔진 골든 점수(268), 완주.
  // ⑧ 그날 첫 끝이 best:moss-isle에 남고, 새로 고친 뒤 오늘의 판은 'replay, not recorded'. ⑨ 이벤트는 판마다 한 번씩.
  test('moss-isle 골든 재생(390): 화면 점수 = 엔진 골든 268·완주, 결과 시트·공유·기록 1회, 이벤트 각 1회, 새로 고치면 replay', async ({ page, context }) => {
    test.setTimeout(120_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 390, height: 844 })
    const hits: { slug: string; event: string }[] = []
    await open(page, hits)
    for (let i = 0; i < GOLDEN.angles.length; i++) {
      await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(i)
      await tapAngle(page, GOLDEN.angles[i])
    }
    await expect(root(page)).toHaveAttribute('data-moss-status', GOLDEN.status, { timeout: 15_000 })
    await expect(root(page)).toHaveAttribute('data-moss-score', String(GOLDEN.score))
    const sheet = page.locator('[data-moss-sheet]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-moss-share]')).toHaveText(`Moss Isle ${GOLDEN.date} · 🌼 ${GOLDEN.score}`)
    await expect(sheet.locator('[data-moss-record]')).toHaveAttribute('data-moss-record', 'recorded')
    // ⑬ 끝나기 전 그만둔 판은 세지 않는다 — 문구도 '처음 끝낸 판'(FAQ registry 'Only your first finished game of the day'와 같은 뜻)
    await expect(sheet.locator('[data-moss-record]')).toHaveText("Today's score is set — only your first finished game each day counts.")
    await sheet.getByRole('button', { name: 'Copy' }).click()
    await expect(sheet.getByRole('button', { name: 'Copied' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Copied' }).click() // 두 번째 Copy는 이벤트 0
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`Moss Isle ${GOLDEN.date} · 🌼 ${GOLDEN.score}\nhttps://quickminigames.site/moss-isle?ref=share-copy`)
    await expect(sheet.getByRole('link', { name: 'Sunflower Drop' })).toHaveAttribute('href', '/sunflower-drop')
    await expect(sheet.getByRole('link', { name: 'Fence Garden' })).toHaveAttribute('href', '/fence-garden')
    await controls44(page)
    const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!)
    expect(stored).toEqual({ date: GOLDEN.date, score: GOLDEN.score, best: GOLDEN.best, status: 'done' })
    // 게임 이벤트만(사이트 공용 pageview·next_seen 등은 제외) — 판마다 한 번씩.
    // finish·result_sheet는 같은 틱에 연달아 나가 요청 도착 순서가 보장되지 않으므로 정렬해 비교한다(각 1회·두 번째 Copy 0회 단언은 그대로).
    // 몇 초 떨어져 나가는 start → first_merge 순서는 따로 지킨다.
    const moss = () => hits.filter((h) => h.slug === 'moss-isle' && (MOSS_EVENTS as readonly string[]).includes(h.event)).map((h) => h.event)
    await expect.poll(() => [...moss()].sort()).toEqual(['finish', 'moss_first_merge', 'moss_start', 'result_sheet', 'share_copy'])
    expect(moss().indexOf('moss_start')).toBeLessThan(moss().indexOf('moss_first_merge'))
    // 새로 고침: 같은 날 오늘의 판은 다시 하기(기록 안 됨) — 기록은 첫 끝 그대로, 저장된 결과·Copy도 복원
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-moss-status', 'play')
    await expect(page.locator('[data-moss-isle]').getByText('30 left · replay, not recorded')).toBeVisible()
    await expect(page.locator('[data-moss-rule]'), '다시 하기 판에는 첫 끝 안내 대신 replay 칩').toHaveCount(0)
    const savedBar = page.locator('[data-moss-saved]')
    await expect(savedBar).toBeVisible()
    await expect(savedBar.locator('[data-moss-saved-share]')).toHaveText(`Moss Isle ${GOLDEN.date} · 🌼 ${GOLDEN.score}`)
    await savedBar.getByRole('button', { name: 'Copy' }).click()
    await expect(savedBar.getByRole('button', { name: 'Copied' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `Moss Isle ${GOLDEN.date} · 🌼 ${GOLDEN.score}\nhttps://quickminigames.site/moss-isle?ref=share-copy`,
    )
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!).score).toBe(GOLDEN.score)
  })

  // ⑱ #710 오답 검사: 오늘의 판 10개 놓고 새로 고침 → 남은 20·점수 같음·Resumed → 나머지 20개 골든 끝 268 recorded, moss_start 1회.
  //    stateHash는 단언하지 않는다(회의 측정: 복원 50판 점수·물체 50/50 일치, tick은 7/50 다름).
  test('moss-isle 이어 하기(390): 10개 놓고 새로 고침 → 남은 20·점수 동일·Resumed → 골든 끝 268 recorded, moss_start 1회', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 390, height: 844 })
    const hits: { slug: string; event: string }[] = []
    await open(page, hits)
    const expected10 = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles.slice(0, 10)).score
    for (let i = 0; i < 10; i++) {
      await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(i)
      await tapAngle(page, GOLDEN.angles[i])
    }
    await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(10)
    await expect(root(page)).toHaveAttribute('data-moss-score', String(expected10), { timeout: 10_000 })
    const scoreBefore = await root(page).getAttribute('data-moss-score')
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!)).toEqual({
      date: GOLDEN.date,
      status: 'play',
      angles: [...GOLDEN.angles.slice(0, 10)],
    })

    // 새로 고침 → 20 left · 점수 동일 · Resumed 문구 1줄
    await page.reload()
    await expect(root(page)).toHaveAttribute('data-moss-status', 'play')
    expect(await drops(page)).toBe(10)
    await expect(root(page).getByText('20 left')).toBeVisible()
    await expect(page.locator('[data-moss-resumed]')).toHaveText('Resumed')
    await expect(root(page)).toHaveAttribute('data-moss-score', scoreBefore!)

    // 나머지 20개 이어 놓기 → 골든 최종 268 · recorded · 기존 4필드 덮어씀
    for (let i = 10; i < GOLDEN.angles.length; i++) {
      await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(i)
      await tapAngle(page, GOLDEN.angles[i])
    }
    await expect(root(page)).toHaveAttribute('data-moss-status', GOLDEN.status, { timeout: 15_000 })
    await expect(root(page)).toHaveAttribute('data-moss-score', String(GOLDEN.score))
    const sheet = page.locator('[data-moss-sheet]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-moss-record]')).toHaveAttribute('data-moss-record', 'recorded')
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!)).toEqual({
      date: GOLDEN.date,
      score: GOLDEN.score,
      best: GOLDEN.best,
      status: 'done',
    })
    const moss = () => hits.filter((h) => h.slug === 'moss-isle' && (MOSS_EVENTS as readonly string[]).includes(h.event)).map((h) => h.event)
    await expect.poll(() => moss().filter((e) => e === 'moss_start').length).toBe(1)
    await expect.poll(() => [...moss()].sort()).toEqual(['finish', 'moss_first_merge', 'moss_start', 'result_sheet'])
  })

  // ⑲ #710 옛 4필드 값 호환: 이미 끝낸 날 4필드 값을 가진 브라우저에서 그날 기록 유지 + 결과·Copy 복원 + replay 공유 줄 (replay)
  test('moss-isle 옛 4필드 값 유지(390): 그날 기록 소실 0, 재방문 결과·Copy 복원, replay 공유 줄에 (replay)', async ({ page, context }) => {
    test.setTimeout(90_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 390, height: 844 })
    const legacy = { date: GOLDEN.date, score: 150, best: 4, status: 'over' as const }
    await page.addInitScript((val) => {
      if (!localStorage.getItem('best:moss-isle')) localStorage.setItem('best:moss-isle', JSON.stringify(val))
    }, legacy)
    await open(page)
    await expect(root(page).getByText('30 left · replay, not recorded')).toBeVisible()
    const savedBar = page.locator('[data-moss-saved]')
    await expect(savedBar.locator('[data-moss-saved-share]')).toHaveText(`Moss Isle ${GOLDEN.date} · 🍄 150`)
    await spamUntilOver(page)
    const sheet = page.locator('[data-moss-sheet]')
    await expect(sheet.locator('[data-moss-record]')).toHaveAttribute('data-moss-record', 'replay')
    await expect(sheet.locator('[data-moss-share]')).toContainText('(replay)')
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!)).toEqual(legacy)
  })

  // ⑮ 리뷰 ② 재현: Today 끝냄 → Replay today → 끝냄 → Copy. 기록 판 공유는 그대로, 다시 하기 판 공유·클립보드에는 (replay).
  test('moss-isle 다시 하기 판 공유(390): 기록 판 줄은 그대로, 다시 하기 판 줄·Copy에 (replay), 기록은 첫 끝 그대로', async ({ page, context }) => {
    test.setTimeout(90_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    await spamUntilOver(page)
    const sheet = page.locator('[data-moss-sheet]')
    await expect(sheet.locator('[data-moss-record]')).toHaveAttribute('data-moss-record', 'recorded')
    const first = await sheet.locator('[data-moss-share]').innerText()
    expect(first).toMatch(new RegExp(`^Moss Isle ${GOLDEN.date} · \\S+ \\d+$`))
    const recorded = JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!)
    await sheet.getByRole('button', { name: 'Replay today' }).click()
    await expect(root(page)).toHaveAttribute('data-moss-status', 'play')
    await expect(page.locator('[data-moss-rule]')).toHaveCount(0)
    await spamUntilOver(page)
    await expect(sheet.locator('[data-moss-record]')).toHaveAttribute('data-moss-record', 'replay')
    const score = await root(page).getAttribute('data-moss-score')
    await expect(sheet.locator('[data-moss-share]')).toHaveText(new RegExp(`^Moss Isle ${GOLDEN.date} · \\S+ ${score} \\(replay\\)$`))
    await sheet.getByRole('button', { name: 'Copy' }).click()
    await expect(sheet.getByRole('button', { name: 'Copied' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      new RegExp(`^Moss Isle ${GOLDEN.date} · \\S+ ${score} \\(replay\\)\\nhttps://quickminigames\\.site/moss-isle\\?ref=share-copy$`),
    )
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('best:moss-isle')))!), '기록은 첫 끝 그대로').toEqual(recorded)
  })

  // ⑰ 판에 포커스가 없을 때 Space = 놓기(페이지 스크롤 0). 버튼에 포커스가 있으면 Space는 그 버튼 몫 그대로.
  test('moss-isle Space(390): 포커스 없음 → 놓기·스크롤 0, 버튼 포커스 → 버튼 동작 그대로', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    const y0 = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('Space')
    await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(1)
    expect(await page.evaluate(() => window.scrollY), 'Space로 페이지가 스크롤되지 않음').toBe(y0)
    await page.getByRole('button', { name: 'Practice', exact: true }).focus()
    await page.keyboard.press('Space')
    await expect(root(page)).toHaveAttribute('data-moss-mode', 'practice')
    expect(await drops(page), '버튼 Space는 놓기로 가로채지 않음').toBe(0)
  })

  // ⑭ D-1217-01 + #710: 오늘의 판을 하다가 Today를 다시 눌러도 판이 그대로이고, Today → Practice → Today 왕복도 진행을 복원한다(남은 개수 유지 · moss_start 1회).
  test('moss-isle 진행 중 Today 다시 누름·Practice 왕복(390): 남은 개수·놓은 수 유지, Today 복귀 시 복원·moss_start 1회', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const hits: { slug: string; event: string }[] = []
    await open(page, hits)
    for (let i = 0; i < 3; i++) {
      await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(i)
      await tapAngle(page, GOLDEN.angles[i])
    }
    await expect.poll(() => drops(page), { timeout: 10_000 }).toBe(3)
    const today = page.getByRole('button', { name: 'Today', exact: true })
    await today.click()
    await expect(root(page)).toHaveAttribute('data-moss-status', 'play')
    await expect(root(page)).toHaveAttribute('data-moss-mode', 'daily')
    expect(await drops(page), 'Today 다시 누름 뒤 놓은 수 그대로').toBe(3)
    await expect(root(page).getByText('27 left')).toBeVisible()
    await page.getByRole('button', { name: 'Practice', exact: true }).click()
    await expect(root(page)).toHaveAttribute('data-moss-mode', 'practice')
    await today.click()
    await expect(root(page)).toHaveAttribute('data-moss-mode', 'daily')
    await expect(root(page)).toHaveAttribute('data-moss-status', 'play')
    expect(await drops(page), 'Practice → Today 복귀 시 놓은 수 유지').toBe(3)
    await expect(root(page).getByText('27 left')).toBeVisible()
    await expect(page.locator('[data-moss-resumed]')).toHaveText('Resumed')
    expect(hits.filter((h) => h.slug === 'moss-isle' && h.event === 'moss_start')).toHaveLength(1)
  })

  // ⑦ 리뷰 #685 ④ + 카드 728: 위로만 쌓아 고리 위쪽에서 끝낸 판 — 끝 원인 물체(판 위쪽)가 sticky 헤더 밑으로 숨지 않고 첫 화면 안.
  // ≥1024(1024·1366·1440)는 결과 시트가 정원 액자 안에서 판 오른쪽 옆(액자 테두리·화면 안, 판과 겹침 0)이라 시트 전체도 첫 화면 안.
  // 폰은 시트 윗부분이 첫 화면 안(나머지는 사람이 내려 봄).
  for (const vp of [...FIRST_VPS, { width: 1440, height: 900 }]) {
    test(`moss-isle 끝 화면 ${vp.width}×${vp.height}: 끝 원인 물체가 헤더 밑에 숨지 않음, 시트는 액자 안·판을 덮지 않음, 가로 넘침 0`, async ({ page }) => {
      await page.setViewportSize(vp)
      await open(page)
      await spamUntilOver(page)
      const sheet = page.locator('[data-moss-sheet]')
      await expect(sheet).toBeVisible()
      await expect(sheet.locator('[data-moss-cause]')).toContainText('came to rest past the dashed ring')
      const culprit = (await page.locator('[data-moss-culprit]').boundingBox())!
      const b = (await board(page).boundingBox())!
      const header = (await page.locator('header').first().boundingBox())!
      expect(culprit.y, '원인 물체가 판 위쪽(위로만 쌓은 판)').toBeLessThan(b.y + b.height / 2)
      expect(culprit.y, '원인 물체 위 끝이 sticky 헤더 아래').toBeGreaterThanOrEqual(header.y + header.height)
      expect(culprit.y + culprit.height, '원인 물체 첫 화면 안').toBeLessThanOrEqual(vp.height)
      const s = (await sheet.boundingBox())!
      const frame = (await page.locator('[data-garden-board]').boundingBox())!
      if (vp.width >= 1024) {
        expect(s.x, '시트는 판 오른쪽 옆').toBeGreaterThanOrEqual(b.x + b.width)
        expect(s.x, '시트 왼쪽 끝이 정원 액자 안').toBeGreaterThanOrEqual(frame.x)
        expect(s.x + s.width, '시트 오른쪽 끝이 정원 액자 안').toBeLessThanOrEqual(frame.x + frame.width)
        expect(s.x + s.width, '시트 오른쪽 끝 화면 안').toBeLessThanOrEqual(vp.width)
        expect(s.y, '시트 위 끝 헤더 아래').toBeGreaterThanOrEqual(header.y + header.height)
        expect(s.y + s.height, '시트 전체 첫 화면 안').toBeLessThanOrEqual(vp.height)
        for (const name of ['Practice', 'Replay today']) {
          const btn = (await sheet.getByRole('button', { name }).boundingBox())!
          expect(btn.y + btn.height, `${name} 첫 화면 안`).toBeLessThanOrEqual(vp.height)
        }
      } else {
        expect(s.y, '시트는 판 아래(판을 덮지 않음)').toBeGreaterThanOrEqual(b.y + b.height)
        expect(s.y, '시트 윗부분 첫 화면 안').toBeLessThan(vp.height)
      }
      await controls44(page)
      await noOverflow(page)
    })
  }

  // ⑪ 끝 화면 자동 스크롤은 필요한 만큼만: 판 위 끝이 헤더 밑 36px까지 올라간 채 끝나면 판 위 끝 = scroll-padding-top까지만 내린다
  //    (시트가 다 보여도 그 이상 올리면 판 아래 고리가 밀려남 — 코드 리뷰 지적).
  test('moss-isle 끝 화면 자동 스크롤 1366×768: 헤더 밑으로 들어간 판은 위 끝만 맞추고 더 끌어내리지 않음', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    await open(page)
    const header = (await page.locator('header').first().boundingBox())!
    const pad = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))
    // 포커스가 스크롤을 바꾸지 않게 preventScroll로 먼저 잡고, 판 위 끝을 헤더 밑 36px로 올린 뒤 연타
    await page.evaluate(() => document.querySelector<HTMLCanvasElement>('[data-moss-isle] canvas[role="application"]')!.focus({ preventScroll: true }))
    const top0 = (await board(page).boundingBox())!.y
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: 'instant' }), top0 - (header.y + header.height - 36))
    expect((await board(page).boundingBox())!.y, '끝나기 전 판 위 끝이 헤더 밑').toBeLessThan(header.y + header.height)
    await spamUntilOver(page, { focus: false })
    await expect(page.locator('[data-moss-sheet]')).toBeVisible()
    const b = (await board(page).boundingBox())!
    expect(b.y, '판 위 끝 = scroll-padding-top(헤더 아래)').toBeGreaterThanOrEqual(header.y + header.height)
    expect(Math.abs(b.y - pad), '더 끌어내리지 않음').toBeLessThanOrEqual(2)
    expect(b.y + b.height, '판 아래 끝 첫 화면 안').toBeLessThanOrEqual(768)
  })

  // ⑫ 낮은 화면(폰 가로 844×390)에서도 판이 사라지지 않음 — 판 폭 상한(100svh − 300px)의 하한 280px.
  test('moss-isle 폰 가로 844×390: 판 폭 ≥ 280px, 가로 넘침 0', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await open(page)
    expect((await board(page).boundingBox())!.width, '판 폭').toBeGreaterThanOrEqual(280)
    await noOverflow(page)
  })
})
