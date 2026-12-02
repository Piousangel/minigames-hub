import { expect, test } from '@playwright/test'

// 오너 지적(12-02, #358): "블록이 내려올 때마다 행·열이 출렁출렁거린다".
// 조각이 떨어지는 동안 판 격자(칸 위치·크기)는 한 픽셀도 움직이면 안 된다.
// 원인이던 것: 격자 행이 auto 크기라 테두리 있는 칸(블록 1px·고스트 1.5px)이 든 행만 몇 px 커지고
// 나머지 행이 그만큼 줄어, 조각이 한 칸 내려올 때마다 모든 행 경계가 위아래로 밀렸다.
// 매 프레임(rAF) 모든 칸의 boundingClientRect를 판 기준으로 기록해, 첫 프레임 대비 최대 이동을 잰다.
// 애니메이션 중인 칸(고정 순간 팝 등 의도된 연출)은 그 프레임에서 뺀다 — 레이아웃 출렁임만 본다.
for (const vp of [
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]) {
  test(`tetris ${vp.width}: 조각 하강 중 격자 칸 위치·크기 변화 0px`, async ({ page }) => {
    await page.setViewportSize(vp)
    await page.goto('/tetris')
    const board = page.getByTestId('tetris-board')
    await expect(board).toBeVisible()
    await board.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    await page.keyboard.press('Space') // 시작(ready → running)

    // 기록 시작: 2.4초 동안 매 프레임 칸 사각형을 판 격자 기준으로 잰다.
    const record = page.evaluate(
      () =>
        new Promise<{ frames: number; maxShift: number; worst: string; rowSpread: number }>((resolve) => {
          // main(수정 전)에는 testid가 없어 구조 선택자로도 찾는다 — 오답 검사를 main에서 그대로 돌리려고.
          const grid = (document.querySelector('[data-testid="tetris-grid"]') ??
            document.querySelector('[data-testid="tetris-board"] > div.grid')) as HTMLElement
          const board = document.querySelector('[data-testid="tetris-board"]') as HTMLElement
          const gb0 = grid.getBoundingClientRect().y - board.getBoundingClientRect().y
          const cells = Array.from(grid.children) as HTMLElement[]
          const base: DOMRect[] = []
          const g0 = grid.getBoundingClientRect()
          cells.forEach((c) => {
            const r = c.getBoundingClientRect()
            base.push(new DOMRect(r.x - g0.x, r.y - g0.y, r.width, r.height))
          })
          let frames = 0
          let maxShift = 0
          let worst = ''
          let rowSpread = 0
          const t0 = performance.now()
          const step = () => {
            frames++
            const g = grid.getBoundingClientRect()
            // 격자 자체가 판 안에서 움직여도(판 전체 펄스·밀림) 출렁임이다
            const gb = Math.abs(g.y - board.getBoundingClientRect().y - gb0)
            if (gb > maxShift && grid.getAnimations().length === 0) {
              maxShift = gb
              worst = `grid frame ${frames}: Δ${gb.toFixed(2)}px`
            }
            const live = Array.from(grid.children) as HTMLElement[]
            const heights = new Set<number>()
            live.forEach((c, i) => {
              if (c.getAnimations().length > 0) return
              const r = c.getBoundingClientRect()
              heights.add(Math.round(r.height * 100) / 100)
              const b = base[i]
              const d = Math.max(
                Math.abs(r.x - g.x - b.x),
                Math.abs(r.y - g.y - b.y),
                Math.abs(r.width - b.width),
                Math.abs(r.height - b.height),
              )
              if (d > maxShift) {
                maxShift = d
                worst = `cell ${i} (row ${Math.floor(i / 10)}) frame ${frames}: Δ${d.toFixed(2)}px`
              }
            })
            const hs = [...heights]
            rowSpread = Math.max(rowSpread, Math.max(...hs) - Math.min(...hs))
            if (performance.now() - t0 < 2400) requestAnimationFrame(step)
            else resolve({ frames, maxShift, worst, rowSpread })
          }
          requestAnimationFrame(step)
        }),
    )
    // 기록 도중 조각을 몇 번 내려 하강·고정을 빠르게 겪게 한다(하드 드롭으로 다음 조각까지).
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(120)
    }
    await page.keyboard.press('Space')
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(120)
    }
    const r = await record
    expect(r.frames, '기록한 프레임 수').toBeGreaterThan(20)
    expect(r.maxShift, `칸 최대 이동 — ${r.worst}`).toBe(0)
    // 높이 차는 브라우저 레이아웃 단위(1/64px) 반올림만 허용한다 — main은 행마다 2~4px씩 달랐다.
    expect(r.rowSpread, '칸 높이가 전부 같다(행마다 높이가 다르면 출렁임)').toBeLessThan(0.05)
  })
}
