import { describe, expect, it } from 'vitest'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { H, LAUNCH_Y, S, W } from '@/lib/games/dusksling/engine'
import { BOARD_MAX_W, boardHeight, boardWidth, CROP_TOP, RESERVE_PX, VIEW_BOX, VIEW_ROWS } from './layout'

// 카드 761 D4 — 판 구도·크기(표시만). 떨어뜨리는 것: ① 덜어 낸 위쪽 줄에 판 내용(턱·블록·해바라기)이 잘림
// ② 1366×768 판 폭 420px 미만(진단 307px) ③ 390×844에서 정원 번호 줄이 첫 화면 밖 ④ CSS 식과 계산 식이 어긋남.
describe('Sunflower Drop 판 크기', () => {
  it('viewBox는 위쪽 4줄만 덜고(15×14) 가로 15칸은 그대로', () => {
    expect(VIEW_BOX).toBe(`0 ${CROP_TOP} ${W} ${VIEW_ROWS}`)
    expect([CROP_TOP, VIEW_ROWS, W]).toEqual([4, 14, 15])
  })

  it('모든 판의 턱·몸 윗변이 보이는 줄 안이고 위로 한 줄 이상 남는다(핌 튀기 1.25배 자리)', () => {
    for (const b of DROP_BOARDS) {
      const tops = [...b.fixed.map(([, y]) => y + 1), ...b.bodies.flatMap((s) => s.cells.map(([, y]) => y + 1))]
      expect(H - Math.max(...tops), b.id).toBeGreaterThanOrEqual(CROP_TOP + 1)
    }
    expect(H - LAUNCH_Y / S).toBeGreaterThan(CROP_TOP)
  })

  it('CSS max-width 식 = boardWidth 식(같은 상수)', () => {
    expect(BOARD_MAX_W).toBe(`min(448px, max(180px, calc((var(--drop-vh) - ${RESERVE_PX}px) * 15 / 14)))`)
  })

  it('1366×768: 판 폭 420px 이상(진단 307px), 판 높이는 예전과 같은 자리(화면 − 370)', () => {
    const w = boardWidth(1366, 768)
    expect(w).toBeGreaterThanOrEqual(420)
    expect(boardHeight(w)).toBeCloseTo(768 - RESERVE_PX, 5)
  })

  it('390×844: 폭이 먼저 차서(358px) 판이 낮아지고, 판 위 틀 250 + 판 + 띠 104 + 힌트 2줄 44 + 번호 줄 52가 844 안', () => {
    const w = boardWidth(390 - 32, 844)
    expect(w).toBe(358)
    expect(250 + boardHeight(w) + 8 + 96 + 44 + 8 + 44).toBeLessThanOrEqual(844)
  })

  it('작은 폰(360×640·390×664): 판 높이 = 화면 − 370 그대로라 당김 띠 자리는 예전과 같다', () => {
    for (const [vw, vh] of [
      [360, 640],
      [390, 664],
    ]) {
      expect(boardHeight(boardWidth(vw - 32, vh))).toBeCloseTo(vh - RESERVE_PX, 5)
    }
  })
})
