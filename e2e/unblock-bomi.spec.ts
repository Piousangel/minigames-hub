import { expect, test } from '@playwright/test'

// #360 Unblock 주인공 = 우편 꿀벌 보미(D-1202-08) + 크림 종이 판. 회의 되돌림 조건(퍼즐 위원)을 검사로 둔다:
// ① 칸 밖 0px(모든 도형 + 선 굵기 절반이 viewBox 0..200×0..100 안, 날개 위 y≥4) ② 검정 0(HSL 명도 15% 미만 색 0개)
// ③ 갈색 줄 ≤ 몸 면적 40%(같은 SVG를 몸만/줄만 남겨 캔버스에 그려 픽셀로 잰다). 하나라도 실패하면 A안으로 되돌린다.
// 더해서 노랑은 판에서 보미만(다른 조각에 노랑 0), 크림 판 위 강조 숫자(MOVES·PAR·Solved) 대비 ≥ 4.5:1, 가로 넘침 0.
const VPS = [
  { width: 390, height: 844, mobile: true },
  { width: 1366, height: 768, mobile: false },
]
const init = () => localStorage.setItem('unblock:progress', JSON.stringify({ best: { 0: 2, 1: 5 }, cur: 2 }))

for (const vp of VPS) {
  test(`unblock ${vp.width}: 보미 — 칸 밖 0px·검정 0·갈색 줄 ≤ 40%·노랑은 보미만·가로 넘침 0 (#360)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.addInitScript(init)
    await page.goto('/unblock')
    const hero = page.getByTestId('target-block').locator('svg[data-art="hero"]')
    await expect(hero).toBeVisible()
    const r = await hero.evaluate(async (svg) => {
      const s = svg as SVGSVGElement
      const hsl = (hex: string) => {
        const v = hex.replace('#', '')
        const full = v.length === 3 ? v.replace(/./g, (c) => c + c) : v
        const [rr, gg, bb] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
        const max = Math.max(rr, gg, bb)
        const min = Math.min(rr, gg, bb)
        const l = (max + min) / 2
        const d = max - min
        const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
        let h = 0
        if (d) h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4
        return { h: (h * 60 + 360) % 360, s: sat, l }
      }
      const colors = new Set<string>()
      for (const el of s.querySelectorAll('*')) for (const a of ['fill', 'stroke']) {
        const v = el.getAttribute(a)
        if (v && v.startsWith('#')) colors.add(v.toLowerCase())
      }
      const dark = [...colors].filter((c) => hsl(c).l < 0.15)
      // 칸 밖: 화면 좌표 → viewBox 좌표(역 CTM), 선 굵기 절반을 더해 0..200×0..100 안인지. 몸 클립 안 도형은 몸 밖으로 못 나가므로 뺀다.
      const inv = s.getScreenCTM()!.inverse()
      const toVb = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(inv)
      const out: string[] = []
      let wingTop = Infinity
      for (const el of s.querySelectorAll('path, rect, ellipse, circle')) {
        if (el.closest('defs') || el.closest('[clip-path]')) continue
        const b = el.getBoundingClientRect()
        const p1 = toVb(b.left, b.top)
        const p2 = toVb(b.right, b.bottom)
        const cs = getComputedStyle(el)
        const half = cs.stroke && cs.stroke !== 'none' ? parseFloat(cs.strokeWidth) / 2 : 0
        const box = { x1: p1.x - half, y1: p1.y - half, x2: p2.x + half, y2: p2.y + half }
        if (box.x1 < -0.01 || box.y1 < -0.01 || box.x2 > 200.01 || box.y2 > 100.01) out.push(`${el.tagName} ${JSON.stringify(box)}`)
        if (el.closest('[data-part="wing"]')) wingTop = Math.min(wingTop, box.y1)
      }
      // 갈색 줄 비율: 같은 SVG를 '몸만'·'줄만(몸 클립 안)' 남겨 400×200 캔버스에 그리고 불투명 픽셀을 센다.
      const raster = async (keep: (el: Element) => boolean) => {
        const c = s.cloneNode(true) as SVGSVGElement
        c.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
        c.setAttribute('width', '400')
        c.setAttribute('height', '200')
        c.setAttribute('preserveAspectRatio', 'none')
        for (const el of [...c.querySelectorAll('path, rect, ellipse, circle')]) {
          if (el.closest('defs')) continue
          if (!keep(el)) el.remove()
          else {
            el.setAttribute('stroke', 'none')
            el.setAttribute('fill', '#000')
            el.removeAttribute('opacity')
          }
        }
        const img = new Image()
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c))
        await img.decode()
        const cv = document.createElement('canvas')
        cv.width = 400
        cv.height = 200
        const g = cv.getContext('2d')!
        g.drawImage(img, 0, 0, 400, 200)
        const d = g.getImageData(0, 0, 400, 200).data
        let n = 0
        for (let i = 3; i < d.length; i += 4) if (d[i] > 127) n++
        return n
      }
      const body = await raster((el) => el.getAttribute('data-part') === 'body')
      const stripes = await raster((el) => el.getAttribute('data-part') === 'stripe')
      const faceX = (() => {
        const f = s.querySelector('[data-part="face"]')!.getBoundingClientRect()
        return toVb(f.left, f.top).x
      })()
      const hat = s.querySelector('[data-part="hat"]')!
      const hatFills = [...hat.querySelectorAll('[fill]')].map((e) => e.getAttribute('fill')!.toLowerCase())
      return { dark, out, wingTop, ratio: stripes / body, faceX, hatFills, wings: s.querySelector('[data-part="wing"]')!.children.length }
    })
    expect(r.dark, '검정(HSL 명도 < 15%) 색').toEqual([])
    expect(r.out, '칸(viewBox) 밖으로 나간 도형').toEqual([])
    expect(r.wings, '날개 2장').toBe(2)
    expect(r.wingTop, '날개 위 끝 y').toBeGreaterThanOrEqual(4)
    expect(r.ratio, '갈색 줄 / 몸 면적').toBeLessThanOrEqual(0.4)
    expect(r.ratio, '줄이 실제로 그려짐').toBeGreaterThan(0.05)
    expect(r.faceX, '얼굴은 오른쪽 끝(출구 쪽)').toBeGreaterThanOrEqual(120)
    expect(r.hatFills, '우편 모자 = 원본 카키').toContain('#d9c08a')
    expect(r.hatFills.some((c) => /^#(e0533d|d93a32|ff0000|e8607a)$/.test(c)), '모자 빨강 0').toBe(false)
    // 노랑은 보미만: 다른 조각(통나무·자작나무·덤불·꽃 판자)에 노랑(색상 38~62°, 채도 ≥ 0.6, 명도 0.4~0.8) 0
    const yellow = await page.getByTestId('unblock-board').evaluate((board) => {
      const found: string[] = []
      for (const svg of board.querySelectorAll('[data-testid="block"] svg')) {
        for (const el of svg.querySelectorAll('[fill], [stroke]')) for (const a of ['fill', 'stroke']) {
          const v = el.getAttribute(a)
          if (!v || !/^#[0-9a-f]{6}$/i.test(v)) continue
          const [rr, gg, bb] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
          const max = Math.max(rr, gg, bb)
          const min = Math.min(rr, gg, bb)
          const l = (max + min) / 2
          const d = max - min
          if (!d) continue
          const s = d / (1 - Math.abs(2 * l - 1))
          let h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4
          h = (h * 60 + 360) % 360
          if (h >= 38 && h <= 62 && s >= 0.6 && l >= 0.4 && l <= 0.8) found.push(`${svg.getAttribute('data-art')} ${v}`)
        }
      }
      return [...new Set(found)]
    })
    expect(yellow, '보미 말고 노랑을 쓴 조각').toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })

  test(`unblock ${vp.width}: 크림 종이 판 — 강조 숫자(MOVES·PAR·Solved·연속)·강조 버튼 글자 대비 ≥ 4.5:1·가로 넘침 0 (#360)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile })
    const page = await ctx.newPage()
    await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'))
    await page.addInitScript(() => {
      localStorage.setItem('unblock:progress', JSON.stringify({ best: { 0: 2, 1: 5 }, cur: 2 }))
      localStorage.setItem('best:unblock:streak', JSON.stringify({ lastDate: '2026-11-30', streak: 3, freezes: 0, maxStreak: 3 }))
    })
    await page.goto('/unblock')
    await expect(page.locator('[data-garden-board]')).toHaveAttribute('data-garden-board', 'paper')
    await expect(page.getByTestId('target-block')).toBeVisible()
    const measure = () =>
      page.evaluate(() => {
        // 계산된 색은 oklab()·color-mix 결과로 올 수 있다 → 캔버스 1px에 칠해 sRGB(0~255)+알파로 읽는다
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
        const rgb = (c: string) => {
          cv.clearRect(0, 0, 1, 1)
          cv.fillStyle = c
          cv.fillRect(0, 0, 1, 1)
          const [r, g, b, a] = cv.getImageData(0, 0, 1, 1).data
          return [r, g, b, a / 255]
        }
        const lum = ([r, g, b]: number[]) => {
          const f = (v: number) => {
            const x = v / 255
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
          }
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
        }
        const ratio = (a: number[], b: number[]) => {
          const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
          return (x + 0.05) / (y + 0.05)
        }
        // 바탕: 가장 가까운 불투명 배경색(반투명이면 크림 종이 위에 섞어 본다), 판 배경 그라데이션 두 끝(#ffe6cc·#fffaf0) 중 나쁜 쪽도 함께
        const bgOf = (el: Element): number[][] => {
          for (let e: Element | null = el; e; e = e.parentElement) {
            const c = rgb(getComputedStyle(e).backgroundColor)
            const a = c[3]
            if (a > 0) {
              if (a >= 0.99) return [c.slice(0, 3)]
              return [
                [255, 230, 204],
                [255, 250, 240],
              ].map((p) => p.map((v, i) => v * (1 - a) + c[i] * a))
            }
          }
          return [
            [255, 230, 204],
            [255, 250, 240],
          ]
        }
        const nums = ['moves', 'par', 'solved', 'best-moves', 'streak']
          .map((id) => document.querySelector(`[data-testid="${id}"]`))
          .filter((el): el is Element => !!el)
          .map((el) => ({
            id: el.getAttribute('data-testid'),
            ratio: Math.min(...bgOf(el).map((bg) => ratio(rgb(getComputedStyle(el).color), bg))),
          }))
        // 강조색을 바탕으로 칠한 버튼(Reset·Next·Play 등): 글자 ↔ 버튼 바탕
        const buttons = [...document.querySelectorAll('[data-garden-board] .bg-accent')]
          .filter((el) => (el as HTMLElement).offsetParent !== null)
          .map((el) => ({
            id: `button ${(el.textContent ?? '').trim()}`,
            ratio: ratio(rgb(getComputedStyle(el).color), rgb(getComputedStyle(el).backgroundColor)),
          }))
        return [...nums, ...buttons]
      })
    const levels = await measure()
    expect(levels.map((x) => x.id)).toEqual(expect.arrayContaining(['moves', 'par', 'solved', 'button Reset']))
    for (const x of levels) expect(x.ratio, `${x.id} 대비`).toBeGreaterThanOrEqual(4.5)
    await page.getByTestId('daily-toggle').click()
    await expect(page.getByTestId('streak')).toBeVisible()
    // 오늘의 정원 화면의 'Levels' 전환 버튼: 크림 판 위에서 묻히지 않음(글자·바탕 대비 ≥ 4.5)
    const toggle = page.getByTestId('daily-toggle')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(toggle).toHaveCSS('background-color', 'rgb(91, 58, 30)') // 색 전환(transition)이 끝난 뒤 잰다
    const tc = await toggle.evaluate((el) => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
      const rgb = (c: string) => {
        cv.clearRect(0, 0, 1, 1)
        cv.fillStyle = c
        cv.fillRect(0, 0, 1, 1)
        return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3)
      }
      const lum = (c: number[]) => {
        const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const cs = getComputedStyle(el)
      const [a, b] = [lum(rgb(cs.color)), lum(rgb(cs.backgroundColor))].sort((p, q) => q - p)
      return (a + 0.05) / (b + 0.05)
    })
    expect(tc, 'Levels 전환 버튼 글자 대비').toBeGreaterThanOrEqual(4.5)
    // 강조 버튼 포커스 링이 종이 판 그림자 규칙에 덮이지 않는다
    await page.keyboard.press('Tab')
    const reset = page.getByRole('button', { name: 'Reset' })
    await reset.focus()
    expect(await reset.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
    // ring-2(+offset)는 퍼짐 그림자 '0px 0px 0px Npx'로 그려진다 — 종이 판 그림자(0 3px 0)로 덮이면 사라진다
    await expect.poll(() => reset.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px [1-9]/)
    const daily = await measure()
    expect(daily.map((x) => x.id)).toContain('streak')
    for (const x of daily) expect(x.ratio, `daily ${x.id} 대비`).toBeGreaterThanOrEqual(4.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
    await ctx.close()
  })
}
