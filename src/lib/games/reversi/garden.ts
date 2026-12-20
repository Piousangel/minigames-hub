/**
 * Reversi 정원 리마스터(#672, D-1210-07 ③④) — 정원 판 색과 결과 덮개 문구.
 * 기록(`best:reversi` = {w,l,d})은 **읽기만** 한다. 새 저장 키·점수 체계·엔진 변경 0.
 * '지난 판'은 이 탭에서 방금 끝난 판(메모리)만 본다 — 저장하지 않는다.
 */

/**
 * 정원 판 색 — 흙 화단 틀 위 이끼 잔디 칸, 밤흙 디스크(플레이어)·크림 디스크(컴퓨터).
 * 대비 테스트(garden.test.ts)가 칸 ↔ 디스크·합법 점 ≥3:1을 다시 잰다(채점 때 어두운 디스크 ↔ 칸 1.55:1).
 */
export const RV_COLORS = {
  /** 칸 사이 틈·판 테두리(흙) = --garden-ink-deep */
  bed: '#3a2410',
  /** 칸 바탕(마른 이끼 — #786: 채도 높은 '당구대 초록' #558f41을 정원 세이지로) */
  cell: '#7a8a4c',
  /** 잔디 깎은 줄무늬 — (행+열) 홀수 칸. cell과 같은 대비 밴드 */
  cellAlt: '#738446',
  /** 둘 수 있는 칸 hover */
  cellHover: '#84944f',
  /** 판 바깥 테두리(크림 나무틀) — 칸 사이 틈은 흙(bed) 그대로 */
  frame: '#e9cf9c',
  /** 플레이어 디스크(밤흙) */
  dark: '#2a1a0c',
  /** 컴퓨터 디스크(크림) = --garden-cream */
  light: '#fff3dc',
  /** 크림 디스크 아래 그늘 = --garden-cream-shade */
  lightShade: '#f3d9aa',
  /** 합법 수 점 — 내 디스크와 같은 밤흙(놓일 색을 미리 보여 준다) */
  dot: '#2a1a0c',
  /** 모서리 표시·끝판 다수 쪽 테두리 = --garden-sunflower */
  mark: '#ffd966',
} as const

/** WCAG 상대 휘도 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** WCAG 대비비 */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export type Outcome = 'w' | 'l' | 'd'

export interface WinRecord {
  w: number
  l: number
  d: number
}

/** 이번 판 디스크 차(플레이어 기준 부호): 36–28 → +8, 25–39 → −14 */
export function marginOf(dark: number, light: number): number {
  return dark - light
}

export function outcomeOf(margin: number): Outcome {
  return margin > 0 ? 'w' : margin < 0 ? 'l' : 'd'
}

const discs = (n: number): string => `${n} disc${n === 1 ? '' : 's'}`

/** 결과 첫 줄: 'Won by 8 discs' · 'Lost by 14 discs' · 'Dead even' */
export function marginLine(margin: number): string {
  if (margin > 0) return `Won by ${discs(margin)}`
  if (margin < 0) return `Lost by ${discs(-margin)}`
  return 'Dead even'
}

function pastTense(margin: number): string {
  if (margin > 0) return `won by ${margin}`
  if (margin < 0) return `lost by ${-margin}`
  return 'a draw'
}

/**
 * 지난 판 대비 한 줄. 같은 결과 연속이면 차이가 좁아졌는지·벌어졌는지, 결과가 바뀌면 지난 판을 적는다.
 * 지난 판이 없으면(이 탭의 첫 판) null — 줄을 그리지 않는다.
 */
export function compareLine(prev: number | null, now: number): string | null {
  if (prev === null) return null
  const a = outcomeOf(prev)
  const b = outcomeOf(now)
  if (a === b && b !== 'd') {
    const gp = Math.abs(prev)
    const gn = Math.abs(now)
    if (gn === gp) return `Same gap as last game (${pastTense(prev)})`
    if (b === 'l') return gn < gp ? `${gp - gn} closer than last game (${pastTense(prev)})` : `${gn - gp} wider than last game (${pastTense(prev)})`
    return gn > gp ? `${gn - gp} bigger than last game (${pastTense(prev)})` : `${gp - gn} smaller than last game (${pastTense(prev)})`
  }
  if (a === 'd' && b === 'd') return 'Another draw — like last game'
  return `Last game: ${pastTense(prev)}`
}

/**
 * 끝난 판 디스크 세기 순서(#786) — 행 우선으로 판 위 디스크를 하나씩 센다.
 * `n`개까지 셌을 때 색별 개수. n ≥ 전체면 판의 최종 개수와 같다.
 */
export function tallyAt(board: readonly (readonly ('D' | 'L' | null)[])[], n: number): { D: number; L: number } {
  let D = 0
  let L = 0
  let seen = 0
  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue
      if (seen >= n) return { D, L }
      seen++
      if (cell === 'D') D++
      else L++
    }
  }
  return { D, L }
}

/** 판 위 디스크 개수 */
export function discTotal(board: readonly (readonly ('D' | 'L' | null)[])[]): number {
  let t = 0
  for (const row of board) for (const cell of row) if (cell) t++
  return t
}

/** 누적 전적 한 줄(읽기만): 'Record 3W · 2L · 1D' */
export function recordLine(r: WinRecord): string {
  return `Record ${r.w}W · ${r.l}L · ${r.d}D`
}
