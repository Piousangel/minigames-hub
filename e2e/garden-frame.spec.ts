import { expect, test, type Page } from '@playwright/test'
import { GARDEN_BATCHES, GARDEN_ORIGINALS } from '../src/lib/games/gardenRollout'
import { NEON_PATTERN } from '../src/components/garden-hub/neonClasses'

/**
 * 리디자인 v2 R7 「정원 틀」 배치 게이트(계획서 3장 R7a~f).
 * 배치 게임마다: ① main[data-world="garden"] + 밤 정원 게임판 ② 로드 + 첫 입력(페이지 오류 0)
 * ③ 자동 대비 검사 — main 안의 보이는 글자 요소 전부, 글자색/뒤 배경 대비 ≥ 4.5(큰 글자 3.0), 실패 0
 * ④ D11 게임판 ↔ 게임 페이지 광고 ≥ 150px.
 *    광고가 꺼져 있으면(지금) AdSlot은 DOM이 없다 → 광고 바로 앞 표시 `[data-ad-after="game-incontent"]`(높이 0)의
 *    아랫변 + 40px(광고의 mt-10)을 광고 윗변으로 잰다. 켜진 빌드에선 실제 `ins.adsbygoogle` 상자를 잰다.
 * 새 배치는 gardenRollout.ts에 키만 늘리면 이 파일이 자동으로 검사한다.
 */

const AD_GAP = 150
const AD_MARGIN_TOP = 40

type ContrastFail = { text: string; fg: string; bg: string; ratio: number; need: number }

/** 페이지 안에서 실행: main 안 보이는 글자 요소의 대비를 잰다. */
async function contrastFailures(page: Page, rootSel = 'main[data-game-page]'): Promise<{ checked: number; skipped: number; fails: ContrastFail[] }> {
  return page.evaluate((rootSel) => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    type RGBA = [number, number, number, number]
    const toRGBA = (css: string): RGBA => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2], d[3] / 255]
    }
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3]
      return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]
    }
    const lum = (c: RGBA) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const ratio = (a: RGBA, b: RGBA) => {
      const x = lum(a)
      const y = lum(b)
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const hex = (c: RGBA) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

    /** 뒤 배경 후보(그라데이션은 색 멈춤마다 하나 — 가장 나쁜 것으로 판정). null = 그림 위(판정 불가 → 건너뜀) */
    const backgrounds = (el: Element): RGBA[] | null => {
      const layers: RGBA[] = []
      let base: RGBA[] = [toRGBA(getComputedStyle(document.body).backgroundColor)]
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n)
        if (cs.backgroundImage && cs.backgroundImage !== 'none') {
          if (cs.backgroundImage.includes('url(')) return null
          const stops = cs.backgroundImage.match(/(rgba?|oklab|oklch|color)\([^)]*\)/g)
          if (stops && stops.length) {
            const cols = stops.map(toRGBA).filter((c) => c[3] > 0)
            if (cols.length && cols.every((c) => c[3] === 1)) {
              base = cols
              break
            }
          }
        }
        const bg = toRGBA(cs.backgroundColor)
        if (bg[3] >= 1) {
          base = [bg]
          break
        }
        if (bg[3] > 0) layers.push(bg)
        if (n === document.body) break
      }
      return base.map((b) => layers.reduceRight((acc, l) => over(l, acc), b))
    }

    const main = document.querySelector(rootSel)!
    const fails: ContrastFail[] = []
    let checked = 0
    let skipped = 0 // 그림(url) 배경 위 글자 — 판정 불가, 개수를 보고한다
    for (const el of main.querySelectorAll<HTMLElement>('*')) {
      const own = [...el.childNodes]
        .filter((c) => c.nodeType === Node.TEXT_NODE)
        .map((c) => c.textContent ?? '')
        .join('')
        .trim()
      if (!/[\p{L}\p{N}]/u.test(own)) continue // 글자·숫자 없는 것(이모지·기호만)은 대비 대상 아님
      if (el.closest('svg, canvas, [disabled], [aria-disabled="true"]')) continue // 비활성 컨트롤은 WCAG 예외
      const r = el.getBoundingClientRect()
      if (r.width <= 1 || r.height <= 1) continue // sr-only
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden') continue
      let op = 1
      for (let n: HTMLElement | null = el; n; n = n.parentElement) op *= Number(getComputedStyle(n).opacity)
      if (op === 0) continue
      const bgs = backgrounds(el)
      if (!bgs) {
        skipped++
        continue
      }
      checked++
      const size = parseFloat(cs.fontSize)
      const bold = Number(cs.fontWeight) >= 700
      const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5
      const fgRaw = toRGBA(cs.color)
      let worst = Infinity
      let worstBg = bgs[0]
      for (const bg of bgs) {
        const fg = over([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * op], bg)
        const cr = ratio(fg, bg)
        if (cr < worst) {
          worst = cr
          worstBg = bg
        }
      }
      if (worst < need) {
        fails.push({ text: own.slice(0, 40), fg: cs.color, bg: hex(worstBg), ratio: Math.round(worst * 100) / 100, need })
      }
    }
    return { checked, skipped, fails }
  }, rootSel)
}

/**
 * Reveal(스크롤 등장)까지 다 보이게 끝까지 한 번 내렸다가 올리고, 등장 페이드가 **끝난 뒤** 돌아온다(#554).
 * 예전엔 고정 400ms만 기다려 두 가지로 흔들렸다:
 * ① 등장이 늦게 시작되면(마지막 스크롤 단계·지연 50~250ms + 페이드 320ms > 400ms) 반쯤 투명한 카드를 쟀다
 *    — 조상 opacity 0.7이면 #875300/#fff3dc 5.85 → 3.1(run 48218316146).
 * ② 스크롤이 하이드레이션보다 빠르면 관찰자가 붙기 전에 지나가 섹션이 opacity 0으로 남았다(검사 0개).
 * 그래서 보이는 [data-reveal]이 전부 data-shown이 될 때까지 그 자리로 다시 스크롤하고, 진행 중인 CSS transition이
 * 모두 끝나기를 기다린다. 대비 기준·단언은 그대로다 — 측정 시점만 '멈춘 화면'으로 고정한다.
 */
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 40))
    }
  })
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const hidden = [...document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-shown="true"])')].filter(
            (el) => el.getClientRects().length > 0,
          )
          for (const el of hidden) {
            el.scrollIntoView({ block: 'center' })
            await new Promise((r) => setTimeout(r, 60))
          }
          return hidden.length
        }),
      { message: '스크롤 등장(Reveal)이 모두 보임', timeout: 15_000, intervals: [100, 250, 500] },
    )
    .toBe(0)
  await page.evaluate(async () => {
    scrollTo(0, 0)
    // data-shown 변경 → 스타일 계산 → transition 생성까지 두 프레임
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r))
    // CSS transition은 유한하다(무한 반복 CSS animation과 달리) — 지연(transition-delay) 포함 끝까지 기다린다
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished.catch(() => undefined)),
    )
  })
  await page.waitForTimeout(100)
}

async function adGap(page: Page): Promise<number> {
  return page.evaluate((margin) => {
    const board = document.querySelector('[data-garden-board]')!.getBoundingClientRect().bottom + scrollY
    const real = document.querySelector('ins.adsbygoogle')
    const adTop = real
      ? real.getBoundingClientRect().top + scrollY
      : document.querySelector('[data-ad-after="game-incontent"]')!.getBoundingClientRect().bottom + scrollY + margin
    return adTop - board
  }, AD_MARGIN_TOP)
}

const batchSlugs = Object.entries(GARDEN_BATCHES).flatMap(([batch, slugs]) => slugs.map((slug) => ({ batch, slug })))

test.describe('정원 틀 배치(R7)', () => {
  test.describe.configure({ timeout: 60_000 })

  for (const { batch, slug } of batchSlugs) {
    test(`[${batch}] ${slug}: 로드·첫 입력·대비·광고 150px (390·1440)`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      // 리액션은 /api 가 없는 정적 서버에선 숨는다 → 정원 스타일까지 검사하려고 응답을 흉내 낸다
      await page.route('**/api/reactions**', (route) =>
        route.fulfill({ json: { counts: { '🔥': 12, '😂': 3, '😭': 1, '💀': 0 } } }),
      )
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        await page.goto(`/${slug}`)
        const main = page.locator('main[data-game-page]')
        await expect(main).toHaveAttribute('data-world', 'garden')
        const board = page.locator('[data-garden-board]')
        await expect(board).toBeVisible()
        // 게임 청크가 들어와 판이 그려졌다(로딩 자리 420px 펄스가 아닌 실제 게임)
        await expect(board.locator('.animate-pulse')).toHaveCount(0, { timeout: 15_000 })
        await expect(page.getByTestId('reactions')).toBeVisible()
        // 가로 스크롤 없음
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} 가로 스크롤`).toBe(true)

        await settle(page)
        const { checked, skipped, fails } = await contrastFailures(page)
        test.info().annotations.push({ type: 'contrast', description: `${slug} ${width}: 검사 ${checked} · 그림 위 건너뜀 ${skipped}` })
        expect(checked, '검사한 글자 요소 수').toBeGreaterThan(20)
        expect(fails, `${slug} ${width} 대비 실패`).toEqual([])

        expect(await adGap(page), `${slug} ${width} 게임판 ↔ 광고`).toBeGreaterThanOrEqual(AD_GAP)
      }

      // 첫 입력: 게임판 가운데(대부분 보드 칸·시작 버튼 자리 — 맨 앞 버튼은 흔히 🔊 음소거라 쓰지 않는다)를 누르고
      // 방향키·스페이스 — 페이지 오류 없이 판이 살아 있다. 게임별 상태 변화는 smoke.spec.ts의 개별 테스트가 본다.
      const boardEl = page.locator('[data-garden-board]')
      const box = (await boardEl.boundingBox())!
      // force: 판 자식(칸·버튼)이 클릭을 받는 것이 정상이라 가로채기 검사를 끈다(스크롤은 Playwright가 맞춘다)
      await boardEl.click({ position: { x: box.width / 2, y: box.height / 2 }, force: true })
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Space')
      await page.waitForTimeout(300)
      await expect(page.locator('[data-garden-board]')).toBeVisible()
      expect(errors, `${slug} 페이지 오류`).toEqual([])
    })
  }

  // R7f로 배치 밖 게임이 0개가 됐다(gardenRollout.test.ts '전 게임 정원 틀'). 예전 '배치 밖 = 어두운 바탕' 검사(ticker 기준)는
  // 오리지널 방 검사로 바꾼다: 오리지널은 틀 매핑이 없고, 정원 틀 페이지에서도 전역 토큰은 그대로다(D7).
  test('오리지널 방은 틀 매핑 없음(어두운 바탕·main 토큰 그대로), 정원 틀 페이지도 전역 토큰은 그대로', async ({ page }) => {
    await page.goto('/plop-landing')
    await expect(page.locator('main[data-game-page]')).toHaveAttribute('data-world', 'garden-room')
    await expect(page.locator('[data-garden-board]')).toHaveCount(0)
    // 정원 틀 페이지는 body가 크림(paper) — 오리지널 방은 예전 어두운 바탕
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(8, 8, 15)')
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('main')!).getPropertyValue('--neon-cyan').trim())).toBe('#22d3ee')
    await page.goto('/breakout')
    await expect(page.locator('main[data-game-page]')).toHaveAttribute('data-world', 'garden')
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--neon-cyan').trim())).toBe('#22d3ee')
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  })

  // R8: 하단 '관련 게임'은 네온 GameCard 대신 정원 카드 — 오리지널 방(어두운 바탕) 위에서도 같은 크림 카드
  test('오리지널 3종 하단 관련 게임 = 정원 카드(네온 0·대비·하트 44px·가로 스크롤 0, 390·1440)', async ({ page }) => {
    const related = 'section[aria-labelledby="related-games"]'
    for (const slug of GARDEN_ORIGINALS) {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        await page.goto(`/${slug}`)
        await settle(page)
        await expect(page.locator(`${related} a[href^="/"]`)).toHaveCount(6)
        const neon = await page.evaluate(
          ([sel, src]) => {
            const re = new RegExp(src, 'g')
            const hits = new Set<string>()
            for (const el of document.querySelectorAll(`${sel}, ${sel} *`)) for (const m of (el.getAttribute('class') ?? '').matchAll(re)) hits.add(m[1])
            return [...hits]
          },
          [related, NEON_PATTERN.source] as const,
        )
        expect(neon, `${slug} ${width} 관련 게임 네온 클래스`).toEqual([])
        const { checked, fails } = await contrastFailures(page, related)
        expect(checked, '검사한 글자 요소 수').toBeGreaterThan(12)
        expect(fails, `${slug} ${width} 관련 게임 대비 실패`).toEqual([])
        // 가로 넘침: 이 섹션(카드·하트 포함)이 화면 폭 안에 있는가. 페이지 전체 scrollWidth는 보지 않는다 —
        // acorn-hop 390은 CI(리눅스 글꼴)에서 게임 위 도구 줄(↻ 버튼)이 원래 넘친다(R8 밖, main도 같음).
        const overflow = await page.evaluate((sel) => {
          const out: string[] = []
          for (const el of document.querySelectorAll<HTMLElement>(`${sel}, ${sel} *`)) {
            const r = el.getBoundingClientRect()
            if (r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5)) out.push(`${el.tagName} ${Math.round(r.left)}~${Math.round(r.right)}`)
          }
          return out
        }, related)
        expect(overflow, `${slug} ${width} 관련 게임 가로 넘침`).toEqual([])
        // 즐겨찾기 하트: 보이는 36px + 누르는 영역 44px(hit-44 ::after) — 가운데에서 ±21px 지점이 하트를 맞힌다
        const heart = page.locator(`${related} button[aria-label^="Add "]`).first()
        await heart.scrollIntoViewIfNeeded()
        const hit = await heart.evaluate((btn) => {
          const r = btn.getBoundingClientRect()
          const cx = r.left + r.width / 2
          const cy = r.top + r.height / 2
          return [[-21, 0], [21, 0], [0, -21], [0, 21]].every(([dx, dy]) => btn.contains(document.elementFromPoint(cx + dx, cy + dy)))
        })
        expect(hit, `${slug} ${width} 하트 44px`).toBe(true)
      }
    }
  })

  // R8: 예전엔 정원 스코프의 `.neon-box` box-shadow 덮어쓰기가 Tailwind focus 링(box-shadow)까지 덮어 키보드 포커스가 안 보였다.
  // 정원 카드로 바꾸며 링이 보이게 됐다(의도된 변화) — 다시 덮이지 않게 고정한다.
  test('관련 게임 카드: 키보드 포커스 링이 보인다(정원 틀 2048, 오리지널 plop-landing)', async ({ page }) => {
    for (const slug of ['2048', 'plop-landing']) {
      await page.goto(`/${slug}`)
      const link = page.locator('section[aria-labelledby="related-games"] a[href^="/"]').first()
      await link.scrollIntoViewIfNeeded()
      const rest = await link.evaluate((el) => getComputedStyle(el).boxShadow)
      await page.keyboard.press('Shift') // 키보드 사용 상태로 — 이후 focus()는 :focus-visible
      await link.focus()
      expect(await link.evaluate((el) => el.matches(':focus-visible')), `${slug} :focus-visible`).toBe(true)
      // garden-jelly의 box-shadow 전환(140ms)이 끝난 값 — ring-2 + offset-2 = 4px 확산
      await expect.poll(() => link.evaluate((el) => getComputedStyle(el).boxShadow), { message: `${slug} 포커스 링` }).toContain('0px 0px 0px 4px')
      expect(await link.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe(rest)
    }
  })

  test('오리지널 3종은 자기 방(정원 틀 매핑 없음)', async ({ page }) => {
    for (const slug of GARDEN_ORIGINALS) {
      await page.goto(`/${slug}`)
      await expect(page.locator('main[data-game-page]')).toHaveAttribute('data-world', 'garden-room')
      await expect(page.locator('[data-garden-board]')).toHaveCount(0)
    }
  })
})

/**
 * 빈 리더보드·댓글 접기(#730). 7일 점수 등록 1·댓글 0인데 게임 쪽마다 본문(About) 앞에 빈 칸 2개가 있었다.
 * 기록·댓글 0 → 머리 줄 하나씩(누르면 펼침), 1건 이상 → 지금 화면 그대로. 블록 순서·광고 표식은 그대로.
 * 기준값: 바꾸기 전 main 빌드, 390×844 /2048(기록 0·댓글 0 목) — Share 머리 1295px · About 머리 1843px(차 548px).
 */
const SHARE_TO_ABOUT_BEFORE = 548
const ORDER_2048 = ['Share this game', 'Weekly Top 10', 'Comments', 'About 2048', 'How to play', 'Strategy & tips', 'FAQ', 'ad-after:game-incontent', 'More games']

async function mockWidgets(page: Page, data: { top: { name: string; score: number }[]; comments: { name: string; text: string; createdAt: number }[] }) {
  // /api/** 라이브 호출 0 — 이 쪽이 부르는 것을 전부 목으로 받는다(정적 서버엔 Worker가 없다)
  await page.route('**/api/leaderboard**', (route) => route.fulfill({ json: { week: '2026-W51', top: data.top } }))
  await page.route('**/api/comments**', (route) => route.fulfill({ json: { comments: data.comments } }))
  await page.route('**/api/reactions**', (route) => route.fulfill({ json: { counts: { '🔥': 0, '😂': 0, '😭': 0, '💀': 0 } } }))
}

/** main 안 h2 + 광고 표식의 문서 순서, Share·About 머리 위치(문서 기준), 가로 넘침 */
async function widgetLayout(page: Page) {
  return page.evaluate(() => {
    const top = (el: Element | undefined) => (el ? Math.round(el.getBoundingClientRect().top + scrollY) : NaN)
    const nodes = [...document.querySelectorAll('main h2, main [data-ad-after], main ins.adsbygoogle')]
    const label = (el: Element) => (el.matches('h2') ? el.textContent!.trim() : el.matches('[data-ad-after]') ? `ad-after:${el.getAttribute('data-ad-after')}` : 'ad-slot')
    const h2s = nodes.filter((el) => el.matches('h2'))
    return {
      order: nodes.map(label),
      share: top(h2s.find((h) => h.textContent!.startsWith('Share'))),
      about: top(h2s.find((h) => h.textContent!.startsWith('About'))),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }
  })
}

test.describe('빈 리더보드·댓글 접기(#730)', () => {
  test('기록 0·댓글 0: 머리 줄 하나씩, 390 About이 200px 넘게 위로, 가로 넘침 0, 블록·광고 표식 순서 그대로', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }) // Reveal 이동 애니메이션 없이 제자리 위치를 잰다
    await mockWidgets(page, { top: [], comments: [] })
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
      const lb = page.waitForResponse('**/api/leaderboard**')
      await page.goto('/2048')
      await lb
      const board = page.locator('section[aria-labelledby="leaderboard"]')
      const comments = page.getByTestId('comments')
      await expect(board).toHaveAttribute('data-board', 'collapsed')
      await expect(comments).toHaveAttribute('data-comments', 'collapsed')
      await expect(board.getByRole('button', { name: 'Show board' })).toHaveAttribute('aria-expanded', 'false')
      await expect(comments.getByRole('button', { name: 'Leave a comment' })).toHaveAttribute('aria-expanded', 'false')
      await expect(page.getByText('No comments yet')).toHaveCount(0)
      await expect(page.getByText(/then submit it to the board/)).toHaveCount(0)
      // 접힌 칸은 한 줄(누르는 자리 44px)
      for (const sec of [board, comments]) expect((await sec.boundingBox())!.height, `${width} 접힌 칸 높이`).toBeLessThanOrEqual(48)
      await settle(page)
      const m = await widgetLayout(page)
      expect(m.overflow, `${width} 가로 넘침`).toBe(false)
      expect(m.order, `${width} 블록·광고 표식 순서`).toEqual(ORDER_2048)
      if (width === 390) expect(m.about - m.share, '390 Share 머리 → About 머리').toBeLessThanOrEqual(SHARE_TO_ABOUT_BEFORE - 200)
      expect(await adGap(page), `${width} 게임판 ↔ 광고`).toBeGreaterThanOrEqual(AD_GAP)
      for (const root of ['section[aria-labelledby="leaderboard"]', '[data-testid="comments"]']) {
        const { checked, fails } = await contrastFailures(page, root)
        expect(checked, `${width} ${root} 검사한 글자`).toBeGreaterThanOrEqual(2) // 머리 + 버튼
        expect(fails, `${width} ${root} 접힌 칸 대비`).toEqual([])
      }
    }
  })

  test('기록·댓글 1건 이상이면 지금 화면 그대로(표·안내·폼·목록, 접기 버튼 없음)', async ({ page }) => {
    await mockWidgets(page, {
      top: [{ name: 'Ann', score: 4096 }, { name: 'Bo', score: 2048 }],
      comments: [{ name: 'Cy', text: 'merge corners first', createdAt: 1 }],
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/2048')
    const board = page.locator('section[aria-labelledby="leaderboard"]')
    await expect(board.getByRole('listitem')).toHaveCount(2)
    await expect(board).not.toHaveAttribute('data-board')
    await expect(board.getByText('Play to set a score, then submit it to the board.')).toBeVisible()
    await expect(board.getByRole('button', { name: /board/ })).toHaveCount(0)
    const comments = page.getByTestId('comments')
    await expect(comments.getByText('merge corners first')).toBeVisible()
    await expect(comments.getByLabel('Your comment')).toBeVisible()
    await expect(comments).not.toHaveAttribute('data-comments')
    await expect(comments.getByRole('button', { name: 'Leave a comment' })).toHaveCount(0)
    expect((await widgetLayout(page)).order).toEqual(ORDER_2048)
  })
})

/**
 * #731 게임 칸 오류 경계 — 실제 빌드에서 배포 사이 지워진 게임 청크(404)를 받는 탭. 경계가 없으면(main) ChunkLoadError가 루트까지
 * 올라가 쪽 전체가 'Application error' 한 줄이 된다(h1·About·FAQ도 DOM에서 사라짐). 경계가 있으면 게임 칸만 대체 화면이고,
 * 자동 새로고침은 탭당 1회(두 번째 실패는 버튼만). CI 스모크 목록에 이미 있는 이 파일에 둔다(ci.yml 변경 0, D-1212-02).
 * /api/**는 전부 가로챈다(운영·로컬 어디에도 기록 0).
 */
test.describe('게임 칸 오류 경계(#731)', () => {
  test('게임 청크 404: About·FAQ 본문이 남고 게임 칸만 대체 화면, Application error 0, 자동 새로고침 1회', async ({ page }) => {
    const hits: Record<string, unknown>[] = []
    await page.route('**/api/**', async (route) => {
      if (route.request().url().includes('/api/hit')) {
        try {
          hits.push(JSON.parse(route.request().postData() ?? '{}'))
        } catch {
          // 모양이 다른 비콘은 무시
        }
        return route.fulfill({ status: 204, body: '' })
      }
      return route.fulfill({ status: 404, body: '' })
    })
    // 첫 HTML이 가리키는 청크(런타임·레이아웃·쪽)는 그대로, 그 밖(= 게임 dynamic import 청크)은 404 — 옛 런타임이 지운 게임 청크를 받는 상황
    const html = await (await page.request.get('/2048')).text()
    const initial = new Set([...html.matchAll(/static\/chunks\/([^"'\\\s]+?\.js)/g)].map((m) => decodeURIComponent(m[1])))
    expect(initial.size).toBeGreaterThan(3)
    const blocked: string[] = []
    await page.route('**/_next/static/chunks/**', (route) => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/_next\/static\/chunks\//, ''))
      if (initial.has(rel)) return route.fallback()
      blocked.push(rel)
      return route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><title>404</title>' })
    })
    const docs: string[] = []
    page.on('request', (r) => {
      if (r.isNavigationRequest() && r.frame() === page.mainFrame()) docs.push(r.url())
    })

    await page.goto('/2048')
    // 첫 실패 → 탭당 1회 자동 새로고침 → 다시 404 → 이번엔 버튼만
    await expect.poll(() => docs.length).toBe(2)
    await page.waitForLoadState('load')
    const fallback = page.getByTestId('game-error')
    await expect(fallback).toBeVisible()
    await expect(fallback).toHaveAttribute('role', 'alert')
    await expect(fallback).toContainText('This game failed to load')
    // 포커스 조건(#736 F2 — 남의 포커스 안 뺏기·userActivation.hasBeenActive)은 컴포넌트 테스트가 본다. Playwright의 evaluate·locator 호출이
    // 사용자 활성화로 잡혀 여기서는 로드 직후 상태를 재현할 수 없다.
    await expect(fallback.getByRole('button', { name: 'Reload' })).toBeVisible()
    expect(blocked.length).toBeGreaterThan(0)
    await page.waitForTimeout(1500)
    expect(docs).toHaveLength(2) // 무한 새로고침 0

    // 본문은 경계 밖이라 그대로
    await expect(page.getByRole('heading', { level: 1, name: '2048' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'About 2048' })).toBeVisible()
    const faq = page.getByRole('heading', { level: 3, name: 'Is the new tile always a 2?' })
    await faq.scrollIntoViewIfNeeded()
    await expect(faq).toBeVisible()
    await expect(page.getByText('Application error')).toHaveCount(0)
    expect(await page.content()).not.toContain('Application error')

    // game_error 비콘: 쪽마다 1건(새로고침 앞뒤 2건까지), 오류 종류만(메시지·스택 0), 새 엔드포인트 0(/api/hit 재사용)
    await expect.poll(() => hits.filter((h) => h.event === 'game_error').length).toBeGreaterThan(0)
    for (const h of hits.filter((x) => x.event === 'game_error')) {
      expect(h).toEqual({ slug: '2048', event: 'game_error', vid: expect.any(String), tag: 'ChunkLoadError' })
    }
    expect(await page.evaluate(() => sessionStorage.getItem('game-error:reloaded'))).toBe('1')
  })
})
