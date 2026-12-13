import { expect, test } from '@playwright/test'

// #302 Unblock 머리 정리: 숫자 칸(Moves·Par)과 Reset이 한 줄, 판 고르기 줄은 그 아래(xl에선 판 왼쪽 칸).
// 예전(#299)엔 칩이 360·390에서 3줄(머리 128px)로 흩어졌다. 판·전환 버튼 첫 화면 안, 가로 넘침 0, 데스크톱 판 폭 452px 그대로.
const init = () => {
  localStorage.setItem('unblock:progress', JSON.stringify({ best: { 0: 2, 1: 5 }, cur: 2 }))
  localStorage.setItem('best:unblock', '2')
  localStorage.setItem('best:unblock:streak', JSON.stringify({ lastDate: '2026-11-30', streak: 3, freezes: 0, maxStreak: 3 }))
}

for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`unblock ${vp.width}×${vp.height}: 머리 한 줄·판 첫 화면 안·가로 넘침 0, 'Garden streak' 한 용어 (#302)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'))
    await page.addInitScript(init)
    await page.goto('/unblock')
    await expect(page.getByTestId('target-block')).toBeVisible()
    for (const mode of ['levels', 'daily'] as const) {
      if (mode === 'daily') {
        await page.getByTestId('daily-toggle').click()
        await expect(page.getByTestId('unblock-board')).toHaveAttribute('data-mode', 'daily')
        await expect(page.getByTestId('daily-chip')).toContainText('Garden streak 3 days')
        await expect(page.getByTestId('daily-chip')).not.toContainText(/(^|[^n] )Streak/)
      }
      const header = (await page.getByTestId('game-shell-header').boundingBox())!
      expect(header.height, `${mode} 머리 높이`).toBeLessThanOrEqual(48)
      // 판·Undo 첫 화면 안. #359: 데스크톱 1366×768도 Undo·Prev·Next까지(예전엔 판까지만 — 버튼이 y 737~772로 경계에 걸렸다), 아래 여백 8px.
      const controls = [page.getByTestId('undo')]
      if (mode === 'levels') controls.push(page.getByRole('button', { name: 'Prev', exact: true }), page.getByRole('button', { name: 'Next', exact: true }))
      for (const [name, loc] of [
        ['daily-toggle', page.getByTestId('daily-toggle')],
        ['unblock-board', page.getByTestId('unblock-board')],
        ...controls.map((l, i) => [['undo', 'prev', 'next'][i], l] as const),
      ] as const) {
        const b = (await loc.boundingBox())!
        expect(b.y, `${mode} ${name}`).toBeGreaterThanOrEqual(0)
        expect(b.y + b.height, `${mode} ${name}`).toBeLessThanOrEqual(vp.mobile ? vp.height : vp.height - 8)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), mode).toBeLessThanOrEqual(vp.width)
      if (!vp.mobile) {
        expect(await page.getByTestId('unblock-board').evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(452)
        if (mode === 'levels') {
          // 데스크톱: 오늘의 정원 칸이 판 왼쪽, 첫 화면 안
          const card = (await page.getByTestId('daily-card').boundingBox())!
          const board = (await page.getByTestId('unblock-board').boundingBox())!
          expect(card.x + card.width).toBeLessThanOrEqual(board.x)
          expect(card.y + card.height).toBeLessThanOrEqual(vp.height)
          // #359: 조작 버튼 줄도 판 왼쪽 칸 안(넘쳐서 판 쪽으로 밀리지 않음), Tab 순서 = 화면 순서(버튼이 오늘의 정원 칸 위)
          const next = (await page.getByRole('button', { name: 'Next', exact: true }).boundingBox())!
          expect(next.x + next.width).toBeLessThanOrEqual(board.x)
          expect(next.y + next.height).toBeLessThanOrEqual(card.y)
        }
      }
    }
    await ctx.close()
  })
}

// #359 레벨 드롭다운: 42판(#361·#395) 이름이 고른 칸 안에 다 보인다(예전엔 '· par N'이 붙어 20판이 잘렸다 — PAR 칩에 이미 있음).
// 고른 글자 폭(같은 글꼴로 잰 값) ≤ 칸 안쪽 폭(clientWidth − 좌우 여백 − 펼침 화살표 20px). 모두 푼 상태(✓ 붙음)로 잰다.
for (const vp of [
  { width: 360, height: 740, mobile: true },
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  test(`unblock ${vp.width}: 레벨 드롭다운 42판 모두 잘림 0·가로 넘침 0 (#359)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.addInitScript(() => {
      const best: Record<number, number> = {}
      for (let i = 0; i < 42; i++) best[i] = 40
      localStorage.setItem('unblock:progress', JSON.stringify({ best, cur: 0 }))
    })
    await page.goto('/unblock')
    const select = page.getByTestId('level-select')
    await expect(select).toBeVisible()
    await expect(select.locator('option')).toHaveCount(42)
    // 웹 글꼴이 실제로 쓰였는지(시스템 글꼴 폴백이면 OS마다 폭이 달라 판정이 흔들린다 — CI 리눅스에서 15% 넓어 잘렸다)
    await page.evaluate(() => document.fonts.ready)
    expect(
      await select.evaluate((el) => {
        const fam = getComputedStyle(el).fontFamily.split(',')[0].trim()
        return !/^(ui-sans-serif|system-ui|sans-serif)$/.test(fam) && document.fonts.check(`16px ${fam}`)
      }),
      '드롭다운 글꼴 = 로드된 웹 글꼴',
    ).toBe(true)
    const cut = await select.evaluate((el) => {
      const s = el as HTMLSelectElement
      const cs = getComputedStyle(s)
      const ctx2d = document.createElement('canvas').getContext('2d')!
      ctx2d.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      const inner = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 20
      return Array.from(s.options)
        .map((o) => ({ text: o.text, w: Math.ceil(ctx2d.measureText(o.text).width), inner }))
        .filter((o) => o.w > o.inner)
    })
    expect(cut, JSON.stringify(cut)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}

// #359 GOAL 띠(공용 ObjectiveBanner): 구분점 '·'와 조작 글리프가 목표 글의 마지막 줄에 붙는다(따로 떨어진 줄·칸 0),
// 끄는 조작(drag) 글리프는 이모지(✋)가 아닌 ink SVG. Unblock + GOAL 띠가 있는 다른 게임 4개.
for (const vp of [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]) {
  for (const slug of ['unblock', 'flow', 'word-search', 'snake', 'minesweeper']) {
    test(`GOAL 띠 ${slug} ${vp.width}: '·'·글리프가 글 마지막 줄에 붙음·이모지 ✋ 0·가로 넘침 0 (#359)`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
      const page = await ctx.newPage()
      await page.goto(`/${slug}`)
      const banner = page.getByTestId('objective')
      await expect(banner).toBeVisible()
      const r = await banner.evaluate((el) => {
        const glyph = el.querySelector('[data-testid="controls-glyph"]')!
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        let lastText: Text | null = null
        let dot: Text | null = null
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n as Text
          const v = t.data.trim()
          if (!v || glyph.contains(t)) continue
          if (v === '·') dot = t
          else if (v.toLowerCase() !== 'goal') lastText = t
        }
        const range = document.createRange()
        const end = lastText!.data.trimEnd().length
        range.setStart(lastText!, end - 1)
        range.setEnd(lastText!, end)
        const line = range.getBoundingClientRect()
        const mid = (b: DOMRect) => b.top + b.height / 2
        const onLine = (b: DOMRect) => mid(b) >= line.top && mid(b) <= line.bottom
        const g = glyph.getBoundingClientRect()
        let dotOk = true
        if (dot) {
          const dr = document.createRange()
          dr.selectNodeContents(dot)
          dotOk = onLine(dr.getBoundingClientRect())
        }
        return { glyphOk: onLine(g), dotOk, gap: Math.round(g.left - line.right), text: glyph.textContent ?? '' }
      })
      expect(r.glyphOk, `글리프가 마지막 줄 밖 ${JSON.stringify(r)}`).toBe(true)
      expect(r.dotOk, `'·'가 마지막 줄 밖 ${JSON.stringify(r)}`).toBe(true)
      expect(r.gap, '글리프가 글 끝에서 떨어져 있다').toBeLessThanOrEqual(32)
      expect(r.text).not.toContain('✋')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
      await ctx.close()
    })
  }
}
