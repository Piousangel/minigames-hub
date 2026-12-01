/** 말랑 미끄럼길 공통 타입. 좌표: 논리 390×560 보드, 원점 왼쪽 위, y는 아래로 증가. */
export type Pt = { x: number; y: number }
export type Seg = { a: Pt; b: Pt }
/** 축 정렬 직사각형(보드 좌표, x0<x1·y0<y1). 다중 선 스테이지의 선 금지 구역(강 위 등)에 쓴다. */
export type Rect = { x0: number; y0: number; x1: number; y1: number }

export const BOARD_W = 390
export const BOARD_H = 560

export interface Stage {
  id: string
  tier: 1 | 2 | 3
  /** 지형 선분(고정). 끝점은 반지름 0 원과 같이 처리된다. */
  terrain: Seg[]
  spawn: Pt
  acorns: [Pt, Pt, Pt]
  nest: Pt
  spikes: Pt[]
  /** 잉크 한도(px): 파이프라인 후 폴리라인 길이. */
  ink: number
  /** 튕기는 벽: 이 스테이지 `terrain`의 인덱스 목록. 반발계수가 높고 마찰이 없다(없으면 기존 계산 그대로). */
  bouncy?: number[]
  /** 젤리 선(6단계 Jelly Hollow): true면 **플레이어가 그은 선**의 선분이 튕기는 벽과 같은 계수(반발 0.85·마찰 0)로 튕긴다. 없으면 기존 계산 그대로(골든 비트 동일). */
  bouncyLines?: boolean
  // ── v3 다중 선 선택 필드(스펙 D-1). 엔진은 읽지 않는다(입력·서버 검증 전용) → 없는 스테이지는 결과가 비트 동일.
  /** 한 시도에 그을 수 있는 선 수 상한(기본 1). */
  maxLines?: number
  /** 시작에 필요한 최소 선 수(기본 1). 잉크는 남은 필수 선마다 MIN_LINE만큼 예약된다. */
  minLines?: number
  /** true면 손을 떼도 출발하지 않고 시작 ▶ 버튼으로 달린다(기본 false = 손 떼면 출발). */
  manualStart?: boolean
  /** 선 금지 구역(스폰 금지 원과 같은 규칙: 선분이 닿으면 그 점은 버린다). */
  banZones?: Rect[]
}

export type Outcome = 'nest' | 'spiked' | 'fell' | 'stalled' | 'timeout'

export interface SimResult {
  outcome: Outcome
  /** 먹은 도토리 수(0~3). 도착 못 해도 센다(점수는 도착 시만). */
  acorns: number
  /** 먹은 도토리 비트마스크. */
  acornMask: number
  steps: number
  /** 시뮬 중 중심이 둥지에 가장 가까웠던 거리(솔버 탐색용 근접도). */
  minNest: number
}

/** 물리 계수(기본값은 브리프 4-2 표). 강건성 시험(9조합)에서 바꾼다. */
export interface Physics {
  g: number
  e: number
  mu: number
}
export const DEFAULT_PHYSICS: Physics = { g: 900, e: 0.1, mu: 0.08 }

export const CONST = {
  DT: 1 / 120,
  MAX_STEPS: 1440,
  R: 14,
  D0: 16, // r + 반두께
  V_MAX: 800,
  ACORN_R: 24,
  NEST_R: 22,
  SPIKE_R: 26,
  FALL_Y: 600,
  FALL_X0: -40,
  FALL_X1: 430,
  STALL_V: 6,
  STALL_STEPS: 120, // 1초
  START_DELAY: 60, // 손을 뗀 뒤 0.5초
  MIN_LINE: 40,
  SPAWN_BAN_R: 34,
  BOUNCE_E1: 1.85, // 튕기는 벽의 1 + 반발계수(0.85)
} as const
