import { describe, expect, it } from 'vitest'
import { mulberry32 } from '@/lib/measure/rng'
import { newMinesweeper, reveal, safeLeft } from './engine'
import {
  fmtClock,
  MS_ART_COLORS,
  MS_BOARD_COLORS,
  MS_NUMBER_COLORS,
  nextGoal,
  nextMilestone,
  TIME_MILESTONES,
} from './garden'

// 오답 검사(#479): 리마스터 전 main(6820062) 엔진으로 뽑은 정답값. 같은 시드·같은 첫 클릭이면 지뢰 배치·숫자·남은 칸이 같아야 한다.
// 첫 클릭 규칙은 '누른 칸만 안전'(3×3 빈 터 보장 아님, D-1208-06 — 이 카드 범위 밖) — (4,4)가 1인 것이 그 증거.
const MAIN_ANSWERS = [
  {
    seed: 479,
    click: [4, 4],
    mines: ['1,0', '7,0', '5,1', '0,3', '1,3', '3,3', '6,4', '7,6', '1,7', '4,7'],
    left: 70,
    grid: '1*10112*1/11101*211/222121100/**2*11110/222111*10/000001221/1111111*1/1*11*1111/111111000',
  },
  {
    seed: 20261209,
    click: [0, 0],
    mines: ['2,0', '2,1', '0,3', '2,3', '0,4', '2,4', '5,4', '6,4', '1,7', '6,7'],
    left: 65,
    grid: '02*200000/02*200000/132200000/*4*212210/*4*21**10/121112210/111001110/1*1001*10/111001110',
  },
  {
    seed: 7,
    click: [8, 3],
    mines: ['0,0', '5,0', '1,2', '5,3', '2,4', '6,4', '1,5', '2,6', '6,6', '7,8'],
    left: 51,
    grid: '*1001*100/221011100/1*1011100/12211*210/12*112*10/1*3202220/12*101*10/011101221/0000001*1',
  },
] as const

describe('오답 검사 — 지뢰 배치·첫 클릭 규칙이 리마스터 전 main과 같다', () => {
  for (const a of MAIN_ANSWERS) {
    it(`seed ${a.seed}, 첫 클릭 (${a.click.join(',')})`, () => {
      const s = reveal(newMinesweeper(), a.click[0], a.click[1], mulberry32(a.seed))
      const mines: string[] = []
      s.grid.forEach((row, y) => row.forEach((c, x) => c.mine && mines.push(`${x},${y}`)))
      expect(mines).toEqual(a.mines)
      expect(safeLeft(s)).toBe(a.left)
      expect(s.grid.map((r) => r.map((c) => (c.mine ? '*' : String(c.adjacent))).join('')).join('/')).toBe(a.grid)
      expect(s.over).toBe(false)
    })
  }
})

describe('nextGoal — 결과 화면 다음 목표 한 줄', () => {
  it('첫 클리어·기록 경신이면 다음 시간 고개', () => {
    expect(nextGoal({ won: true, elapsed: 95, prevBest: null })).toBe('Next goal: clear under 01:30')
    expect(nextGoal({ won: true, elapsed: 95, prevBest: 120 })).toBe('Next goal: clear under 01:30')
    expect(nextGoal({ won: true, elapsed: 61, prevBest: 70 })).toBe('Next goal: clear under 01:00')
    expect(nextGoal({ won: true, elapsed: 60, prevBest: 70 })).toBe('Next goal: clear under 00:50')
    expect(nextGoal({ won: true, elapsed: 700, prevBest: null })).toBe('Next goal: clear under 10:00')
  })
  it('고개가 없을 만큼 빠르면 1초 줄이기, 1초 이하면 한 번 더', () => {
    expect(nextGoal({ won: true, elapsed: 4, prevBest: 9 })).toBe('Next goal: shave 1s off 00:04')
    expect(nextGoal({ won: true, elapsed: 1, prevBest: null })).toBe('Next goal: match 00:01 again')
    expect(nextGoal({ won: true, elapsed: 0, prevBest: null })).toBe('Next goal: match 00:00 again')
  })
  it('이겼지만 기록 미달(같은 시간 포함)이면 기록 아래로', () => {
    expect(nextGoal({ won: true, elapsed: 100, prevBest: 95 })).toBe('Next goal: under 01:35 for a new best')
    expect(nextGoal({ won: true, elapsed: 95, prevBest: 95 })).toBe('Next goal: under 01:35 for a new best')
  })
  it('지면 기록 기준(없으면 첫 클리어)', () => {
    expect(nextGoal({ won: false, elapsed: 30, prevBest: null })).toBe('Next goal: your first clear')
    expect(nextGoal({ won: false, elapsed: 30, prevBest: 95 })).toBe('Next goal: a clear under 01:35')
  })
  it('고개는 내림차순, nextMilestone은 t보다 작은 첫 고개', () => {
    expect([...TIME_MILESTONES].sort((a, b) => b - a)).toEqual([...TIME_MILESTONES])
    expect(nextMilestone(5)).toBeNull()
    expect(nextMilestone(6)).toBe(5)
    expect(fmtClock(605)).toBe('10:05')
  })
})

// WCAG 상대 휘도 대비
function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe('오답 검사(#544) — 크림 종이 판 대비(컴포넌트와 같은 상수 import)', () => {
  const OPEN_SURFACES = [
    ['열린 칸 기본(#fff3dc)', MS_BOARD_COLORS.openTile],
    ['열린 칸 교차(#f8e8ca)', MS_BOARD_COLORS.openTileAlt],
  ] as const
  const CLOSED_SURFACES = [
    ['닫힌 칸 기본', MS_BOARD_COLORS.closedTile],
    ['닫힌 칸 교차', MS_BOARD_COLORS.closedTileAlt],
    ['닫힌 칸 hover', MS_BOARD_COLORS.closedTileHover],
  ] as const

  it('숫자 1~8 각각 열린 칸(기본·교차) 대비 ≥ 4.5:1', () => {
    for (let n = 1; n <= 8; n++) {
      const fg = MS_NUMBER_COLORS[n]
      expect(fg, `숫자 ${n} 색 존재`).toMatch(/^#[0-9a-f]{6}$/i)
      for (const [label, bg] of OPEN_SURFACES) {
        expect(contrast(fg, bg), `숫자 ${n} (${fg}) ↔ ${label} (${bg})`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('닫힌 칸 ↔ 열린 칸 대비 ≥ 3.0:1 (모든 바둑판 조합·hover 포함)', () => {
    for (const [cLabel, closed] of CLOSED_SURFACES) {
      for (const [oLabel, open] of OPEN_SURFACES) {
        expect(contrast(closed, open), `${cLabel} (${closed}) ↔ ${oLabel} (${open})`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })

  it.each([
    ['깃발 천 ↔ 닫힌 칸 기본', MS_ART_COLORS.cream, MS_BOARD_COLORS.closedTile],
    ['깃발 천 ↔ 닫힌 칸 교차', MS_ART_COLORS.cream, MS_BOARD_COLORS.closedTileAlt],
    ['깃발 천 ↔ 닫힌 칸 hover', MS_ART_COLORS.cream, MS_BOARD_COLORS.closedTileHover],
    ['밤송이 가시 ↔ 열린 칸 기본', MS_ART_COLORS.burrSpike, MS_BOARD_COLORS.openTile],
    ['밤송이 가시 ↔ 열린 칸 교차', MS_ART_COLORS.burrSpike, MS_BOARD_COLORS.openTileAlt],
    ['밤송이 몸통 ↔ 열린 칸 기본', MS_ART_COLORS.burrBody, MS_BOARD_COLORS.openTile],
    ['밤송이 몸통 ↔ 열린 칸 교차', MS_ART_COLORS.burrBody, MS_BOARD_COLORS.openTileAlt],
    ['터진 밤송이 잉크 ↔ 터진 칸', MS_ART_COLORS.inkDeep, MS_BOARD_COLORS.explodedTile],
    ['틀린 깃발 X 크림 테 ↔ 닫힌 칸 기본', MS_ART_COLORS.cream, MS_BOARD_COLORS.closedTile],
    ['틀린 깃발 X 크림 테 ↔ 닫힌 칸 교차', MS_ART_COLORS.cream, MS_BOARD_COLORS.closedTileAlt],
  ])('손그림 주된 면 ≥ 4.5:1 — %s', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5)
  })

  it('모드 스위치·cozy 결과 카드 강조 글자 대비 ≥ 4.5:1', () => {
    expect(contrast(MS_ART_COLORS.ink, MS_BOARD_COLORS.switchTrack)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(MS_ART_COLORS.inkDeep, MS_BOARD_COLORS.switchActive)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(MS_BOARD_COLORS.winBadgeInk, MS_BOARD_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(MS_BOARD_COLORS.goalInk, MS_BOARD_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
  })
})
