import { describe, expect, it } from 'vitest'
import { mulberry32 } from '@/lib/measure/rng'
import { newMinesweeper, reveal, safeLeft } from './engine'
import { fmtClock, MS_ART_COLORS, nextGoal, nextMilestone, TIME_MILESTONES } from './garden'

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

describe('오답 검사 — 손그림 주된 면이 놓이는 칸 바탕 대비 4.5:1 이상', () => {
  // GameMinesweeper.tsx CLOSED_TILE / OPEN_TILE / EXPLODED_TILE(--garden-danger) 바탕색
  const CLOSED = '#7059ab'
  const OPEN = '#1b1536'
  const DANGER = '#ff5a4a'
  it.each([
    ['깃발 천 ↔ 닫힌 칸', MS_ART_COLORS.cream, CLOSED],
    ['깃발 천 ↔ 열린 칸(이긴 판 지뢰 자리)', MS_ART_COLORS.cream, OPEN],
    ['밤송이 가시 ↔ 열린 칸', MS_ART_COLORS.burrSpike, OPEN],
    ['밤송이 몸통 ↔ 열린 칸', MS_ART_COLORS.burrBody, OPEN],
    ['터진 밤송이 잉크 ↔ 터진 칸', MS_ART_COLORS.inkDeep, DANGER],
    ['틀린 깃발 X 크림 테 ↔ 닫힌 칸', MS_ART_COLORS.cream, CLOSED],
  ])('%s', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5)
  })
})
