/**
 * Gomoku 끝나는 순간(카드 828): 다섯 돌이 한 개씩 차례로 빛나고 그 줄 위로 선이 그어지는 장면을 먼저 보이고,
 * 결과 창은 RESULT_DELAY_MS 뒤. 화면 전용 순수 함수 — 엔진 winLine을 읽기만 한다(엔진·CPU·승수 저장 diff 0).
 */

/** 다섯 돌이 하나씩 켜지는 간격(ms) */
export const STONE_STEP_MS = 110
/** 선 긋기 시작(ms) — 마지막 돌이 켜질 무렵 */
export const LINE_DELAY_MS = 440
/** 선 긋기 길이(ms) — CSS gm-line과 같다 */
export const LINE_MS = 380

/** 끝 → 결과 창(ms). 선 긋기(440 + 380 = 820ms)가 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** winLine(오름차순 칸 번호)의 k번째 돌이 켜지는 지연(ms) */
export function stoneDelay(k: number): number {
  return k * STONE_STEP_MS
}

/** 줄 양 끝 칸의 격자 좌표(열 x, 행 y — 0부터). winLine은 엔진이 오름차순으로 준다 = 줄의 한쪽 끝에서 다른 끝. */
export function lineEnds(winLine: readonly number[], size: number): { x1: number; y1: number; x2: number; y2: number } | null {
  if (winLine.length < 2) return null
  const a = winLine[0]
  const b = winLine[winLine.length - 1]
  return { x1: a % size, y1: Math.floor(a / size), x2: b % size, y2: Math.floor(b / size) }
}

// ───────── 2차(카드 828): 판 크기·너그러운 터치·돌 놓는 손맛 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진 상태를 읽기만 하고, Math.random·Date를 쓰지 않아 같은 수면 같은 그림이 나온다.

/** 판 그림 단위: 줄 간격 = 1. 바깥 줄에서 판(나무 틀 바깥 끝)까지 EDGE_UNITS — 모서리 돌(반지름 0.45)이 나무 틀(0.3) 안쪽 끝에 닿는다.
 * 예전 판은 3.33% 여백 + 반 칸(≈1.04칸)이었다 */
export const EDGE_UNITS = 0.75

/** 판 한 변(그림 단위) = 줄 사이 (size - 1)칸 + 양쪽 끝 */
export function boardUnits(size: number): number {
  return size - 1 + 2 * EDGE_UNITS
}

/** k번째 줄(0부터)의 판 위 위치(%) — 돌·버튼·선이 모두 이 값으로 놓인다 */
export function pointPct(k: number, size: number): number {
  return ((EDGE_UNITS + k) / boardUnits(size)) * 100
}

/** 교차점 버튼 격자(한 칸 = 줄 간격, 칸 가운데 = 교차점)가 판 끝에서 들어간 비율(%) */
export function gridInsetPct(size: number): number {
  return ((EDGE_UNITS - 0.5) / boardUnits(size)) * 100
}

/** 교차점 한 칸(px) = 줄 간격. 390 판 374px이면 24.1px(예전 358px 판 22.3px) */
export function pointPitchPx(boardPx: number, size: number): number {
  return boardPx / boardUnits(size)
}

/**
 * 너그러운 판정: 판 안 아무 데나 누르면 가장 가까운 교차점(칸 번호). 판 끝의 나무 틀·여백을 눌러도 가장 가까운 바깥 줄 교차점이다
 * (예전에는 판 여백 3.33%가 죽은 자리였다). x·y는 판 왼쪽 위 기준 px, w·h는 판 크기. 판 밖이거나 크기가 0이면 null.
 * 점유 칸 옆으로 돌려 두지는 않는다 — 누른 자리에서 가장 가까운 교차점 하나만(오착 없음).
 */
export function nearestPoint(x: number, y: number, w: number, h: number, size: number): number | null {
  if (!(w > 0) || !(h > 0) || !(x >= 0) || !(y >= 0) || x > w || y > h) return null
  const n = boardUnits(size)
  const clamp = (v: number) => Math.max(0, Math.min(size - 1, Math.round(v)))
  const c = clamp((x / w) * n - EDGE_UNITS)
  const r = clamp((y / h) * n - EDGE_UNITS)
  return r * size + c
}

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 돌이 위에서 내려앉아 살짝 눌렸다 돌아오는 시간 */
  drop: 260,
  /** 내려앉은 자리 흙 고리가 퍼지는 시간 */
  ripple: 460,
  /** 흙 알갱이가 튀었다 떨어지는 시간 */
  dust: 380,
  /** 이미 돌이 있는 곳을 눌렀을 때 그 돌이 좌우로 흔들리는 시간 */
  shake: 280,
  /** 마지막 수 표시가 톡 켜지는 시간 */
  mark: 220,
  /** 이긴 돌 위 반짝이(돌이 켜진 뒤 SPARKLE_LAG_MS부터) */
  sparkle: 480,
  /** 내가 이긴 줄 둘레로 꽃잎이 퍼지는 시간 */
  petals: 900,
} as const

/** 이긴 돌이 켜진 뒤 그 돌 위 반짝이가 뜨기까지(ms) — 마지막 돌 반짝이도 결과 창 전에 끝난다(440 + 60 + 480 ≤ 1000) */
export const SPARKLE_LAG_MS = 60

/** 꽃잎이 터지는 시각(ms, 끝난 순간부터) — 선 긋기 한가운데. 결과 창(RESULT_DELAY_MS)이 뜰 때 거의 다 퍼져 있다 */
export const PETAL_DELAY_MS = LINE_DELAY_MS + 120

/** 돌 놓는 '딱' — 공용 'tick'(300Hz 삼각파 45ms)의 배율. 내 돌은 높고 맑게, 컴퓨터 돌은 조금 낮게(누가 놓았는지 소리로도) */
export const CLACK_PITCH = { me: 2.9, cpu: 2.3 } as const

/** 흙 알갱이 하나: 돌 가장자리(sx, sy)에서 나와 (dx, dy)까지 튄다(모두 돌 가운데 기준, 돌 지름 단위). r = 알갱이 반지름(돌 지름 단위) */
export interface DustBit {
  sx: number
  sy: number
  dx: number
  dy: number
  r: number
}

/** 알갱이가 나오는 거리(돌 지름 단위) — 돌 반지름(0.5)보다 조금 안쪽이라 돌 밑에서 튀어나오는 것처럼 보인다 */
export const DUST_FROM = 0.42

/**
 * 돌이 내려앉을 때 튀는 흙 알갱이 n개. 수 번호(moves)로 정해진다 — 같은 수면 같은 그림(난수 없음).
 * 돌 가장자리에서 나와 지름의 0.62~0.9까지 튀고, 끝은 조금 아래로(흙이 떨어진다). 알갱이 반지름은 지름의 0.075~0.115.
 */
export function dustBits(moves: number, n = 6): DustBit[] {
  const out: DustBit[] = []
  const turn = ((moves * 0.618034) % 1) * Math.PI * 2
  for (let k = 0; k < n; k++) {
    const a = turn + (k / n) * Math.PI * 2
    const far = 0.62 + (((moves + k * 7) * 37) % 11) / 36
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    out.push({
      sx: +(ux * DUST_FROM).toFixed(3),
      sy: +(uy * DUST_FROM).toFixed(3),
      dx: +(ux * far).toFixed(3),
      dy: +(uy * far + 0.1).toFixed(3),
      r: +(0.075 + ((k + moves) % 3) * 0.02).toFixed(3),
    })
  }
  return out
}

/** 내가 이긴 줄 둘레 꽃잎(줄 가운데 기준, 칸 단위 거리·각도). 같은 줄이면 같은 그림 */
export function petalBits(n = 12): { angle: number; dist: number; delay: number }[] {
  return Array.from({ length: n }, (_, k) => ({
    angle: +((k / n) * 360 + (k % 2 ? 14 : -8)).toFixed(1),
    dist: +(1.9 + (k % 3) * 0.55).toFixed(2),
    delay: (k % 4) * 40,
  }))
}
