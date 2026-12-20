/**
 * Flow 정원 톤 그림(카드 779 D6·D1): 종이 정원 판(GARDEN_PAPER_BOARD) 위의 따뜻한 흙·풀 화단,
 * 씨앗/꽃봉오리 끝점(잇기 전) → 5잎 꽃 끝점(이은 뒤·완성), 7색 정원 줄기·물길 팔레트.
 *
 * 화면 전용 — 엔진(src/lib/games/flow)·레벨 색 이름/순서·풀이 판정·점수·저장과 무관하다.
 * 7색 이름(cyan·magenta·lime·amber·purple·blue·red)과 레벨 순서는 그대로 두고,
 * 흙 칸 두 톤(CELL_LIGHT·CELL_DARK) 위에서 모든 색이 ≥3.5:1 대비와 뚜렷한 색상 간격을 유지하도록 잡았다.
 */
import { memo, type CSSProperties } from 'react'
import type { Cell, FlowState } from '@/lib/games/flow/engine'

/** SVG 단위(칸 하나) — GameFlow·FlowFx와 같은 좌표계 */
export const U = 100
export const cellCenter = (cell: Cell): [number, number] => [cell[1] * U + U / 2, cell[0] * U + U / 2]

/** 정원 화단 흙 칸(바둑판 2톤)과 칸 경계·나무 틀 색 */
export const GARDEN_BOARD = {
  frame: '#5b3a1e',
  cellLight: '#f4e8ca',
  cellDark: '#ebdcb7',
  gridLine: '#b79c70',
  speck: '#cbb389',
  grass: '#7ba65b',
  grassDark: '#5b8740',
  ink: '#3a2410',
  cream: '#fffaf0',
  sun: '#ffd966',
} as const

export interface FlowPalette {
  /** 파이프 주 색(흙 칸 두 톤 위 대비 ≥ 3.5:1) */
  fill: string
  /** 파이프·씨앗 외곽 깊은 색 */
  edge: string
  /** 파이프 위 햇살 결 */
  hi: string
  /** 끝점 꽃잎 밝은 톤 */
  petal: string
  /** 끝점 꽃 가운데 */
  heart: string
}

/**
 * 레벨 데이터의 파이프 색 7종(순서·이름 불변) + 예비 green.
 * 각 색은 색상환에 고르게 분포하며, 흙 바탕(#f4e8ca · #ebdcb7)에서 모두 ≥3.5:1 대비를 낸다.
 */
export const FLOW_PALETTE: Record<string, FlowPalette> = {
  cyan: { fill: '#0d7d82', edge: '#074e52', hi: '#7edce0', petal: '#2daab0', heart: '#ffd966' },
  magenta: { fill: '#be3572', edge: '#751c44', hi: '#f7a1c5', petal: '#e05c94', heart: '#ffd966' },
  lime: { fill: '#347d2d', edge: '#1d4c19', hi: '#9de082', petal: '#5dae4c', heart: '#fff6d6' },
  amber: { fill: '#9a6500', edge: '#5c3b00', hi: '#ffd966', petal: '#e09d1c', heart: '#5b3a1e' },
  purple: { fill: '#7145b5', edge: '#432475', hi: '#cab0f7', petal: '#946bd4', heart: '#ffd966' },
  blue: { fill: '#2b56c6', edge: '#18347c', hi: '#92b8fc', petal: '#527ee3', heart: '#ffd966' },
  red: { fill: '#c42824', edge: '#781613', hi: '#ff9b8c', petal: '#e34e44', heart: '#ffd966' },
  green: { fill: '#2c7a52', edge: '#184a31', hi: '#8ad4aa', petal: '#4da676', heart: '#ffd966' },
}

export const PIPE_COLOR_NAMES = ['cyan', 'magenta', 'lime', 'amber', 'purple', 'blue', 'red'] as const

const FALLBACK_PALETTE: FlowPalette = FLOW_PALETTE.cyan

export function pipePalette(color: string): FlowPalette {
  return FLOW_PALETTE[color] ?? FALLBACK_PALETTE
}

export const pipePaint = (color: string): string => pipePalette(color).fill

/** 종이 판 위 공용 글자 네온 색 보정(이 게임 판만 — 크림 위 가독성) */
export const NEON_ON_PAPER = {
  '--neon-cyan': '#127c8c',
  '--neon-magenta': '#a2386a',
  '--neon-lime': 'var(--garden-leaf-text)',
  '--neon-amber': '#875300',
  '--neon-purple': '#6a4aa5',
  '--neon-blue': '#2a5bc0',
  '--neon-red': 'var(--garden-coral-text)',
  '--neon-green': 'var(--garden-leaf-text)',
} as CSSProperties

/** 5잎 꽃 기하(중심 0,0 기준, 반지름 U 기준) */
const PETAL_ANGLES = [0, 72, 144, 216, 288] as const

/** 고정 배치용 해시(칸 번호 → 0..1, 난수 없음) */
function hash01(n: number): number {
  let a = (n * 2654435761) >>> 0
  a = (Math.imul(a ^ (a >>> 15), 2246822519) >>> 0) ^ (a >>> 13)
  return (a >>> 0) / 4294967296
}

/**
 * 빈 칸 흙·풀 결 SVG 레이어(카드 779 D6).
 * 판 크기가 같으면 다시 그리지 않는다(memo) — 4배 CPU에서도 첫 끌기 프레임에 영향 0.
 */
export const FlowSoilTexture = memo(function FlowSoilTexture({ size }: { size: number }) {
  const W = size * U
  const motifs: { key: string; cx: number; cy: number; kind: 'grass' | 'pebble'; rot: number; scale: number }[] = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const idx = r * size + c
      const h1 = hash01(idx * 17 + size * 31 + 7)
      const h2 = hash01(idx * 29 + size * 13 + 3)
      const ox = c * U
      const oy = r * U
      // 칸마다 작은 흙 알갱이(모서리 쪽이라 파이프·끝점을 가리지 않는다)
      motifs.push({
        key: `p-${idx}`,
        cx: ox + (h1 < 0.5 ? 18 + h1 * 18 : 72 + (h1 - 0.5) * 18),
        cy: oy + (h2 < 0.5 ? 18 + h2 * 18 : 74 + (h2 - 0.5) * 16),
        kind: 'pebble',
        rot: Math.round(h1 * 160),
        scale: 0.85 + h2 * 0.35,
      })
      // 약 절반 칸에 옅은 풀잎 싹(구석 쪽)
      if ((r + c) % 2 === 0 || h1 > 0.62) {
        motifs.push({
          key: `g-${idx}`,
          cx: ox + (h2 < 0.5 ? 20 + h2 * 14 : 78 - (h2 - 0.5) * 14),
          cy: oy + (h1 < 0.5 ? 80 - h1 * 12 : 22 + (h1 - 0.5) * 12),
          kind: 'grass',
          rot: Math.round((h2 - 0.5) * 24),
          scale: 0.9 + h1 * 0.25,
        })
      }
    }
  }

  return (
    <svg
      data-testid="flow-soil-texture"
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${W} ${W}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {motifs.map((m) =>
        m.kind === 'pebble' ? (
          <g key={m.key} transform={`translate(${m.cx.toFixed(1)} ${m.cy.toFixed(1)}) rotate(${m.rot}) scale(${m.scale.toFixed(2)})`} opacity={0.55}>
            <ellipse rx={5.2} ry={3.4} fill={GARDEN_BOARD.speck} />
            <circle cx={9} cy={5} r={2.2} fill={GARDEN_BOARD.speck} />
          </g>
        ) : (
          <g key={m.key} transform={`translate(${m.cx.toFixed(1)} ${m.cy.toFixed(1)}) rotate(${m.rot}) scale(${m.scale.toFixed(2)})`} opacity={0.48}>
            <path d="M0 0 Q-5 -9 -9 -13 M0 0 Q0 -10 1 -15 M0 0 Q5 -8 9 -11" fill="none" stroke={GARDEN_BOARD.grass} strokeWidth={2.6} strokeLinecap="round" />
            <path d="M-2 0 Q1 -7 4 -10" fill="none" stroke={GARDEN_BOARD.grassDark} strokeWidth={1.6} strokeLinecap="round" />
          </g>
        ),
      )}
    </svg>
  )
})

/**
 * 끝점 모양(카드 779 D6):
 * - 잇기 전(connected=false): 씨앗/꽃봉오리(물방울 씨앗 + 작은 떡잎 두 장 + 잉크 윤곽 + 하이라이트)
 * - 이은 뒤(connected=true): 5잎 꽃이 핀 모양(색 꽃잎 + 밝은 꽃심 + 바깥 고리)
 */
export function FlowEndpointGlyph({
  x,
  y,
  color,
  connected,
  solved,
  decorative = false,
}: {
  x: number
  y: number
  color: string
  connected: boolean
  solved: boolean
  decorative?: boolean
}) {
  const pal = pipePalette(color)
  if (connected || solved) {
    return (
      <g
        data-endpoint-state={decorative ? undefined : solved ? 'bloomed' : 'linked'}
        data-endpoint-color={decorative ? undefined : color}
        transform={`translate(${x} ${y})`}
      >
        {/* 연결 완료 부드러운 고리 */}
        <circle r={U * 0.43} fill="none" stroke={pal.fill} strokeWidth={U * 0.05} opacity={solved ? 0.55 : 0.36} />
        {/* 5잎 정원 꽃 */}
        {PETAL_ANGLES.map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <ellipse cx={0} cy={-U * 0.21} rx={U * 0.135} ry={U * 0.175} fill={pal.fill} stroke={GARDEN_BOARD.ink} strokeWidth={U * 0.032} />
            <ellipse cx={-U * 0.025} cy={-U * 0.225} rx={U * 0.07} ry={U * 0.105} fill={pal.petal} />
          </g>
        ))}
        {/* 꽃심 */}
        <circle r={U * 0.135} fill={pal.heart} stroke={GARDEN_BOARD.ink} strokeWidth={U * 0.03} />
        <circle cx={-U * 0.035} cy={-U * 0.035} r={U * 0.045} fill={GARDEN_BOARD.cream} opacity={0.9} />
      </g>
    )
  }

  return (
    <g data-endpoint-state="seed" data-endpoint-color={color} transform={`translate(${x} ${y})`}>
      {/* 작은 떡잎 두 장 */}
      <path
        d="M-3 -24 C-14 -36 -25 -32 -23 -20 C-18 -14 -8 -15 -3 -20 Z"
        fill="#69b354"
        stroke={GARDEN_BOARD.ink}
        strokeWidth={U * 0.028}
        strokeLinejoin="round"
      />
      <path
        d="M3 -24 C14 -36 25 -32 23 -20 C18 -14 8 -15 3 -20 Z"
        fill="#82c968"
        stroke={GARDEN_BOARD.ink}
        strokeWidth={U * 0.028}
        strokeLinejoin="round"
      />
      {/* 씨앗 몸통(아래 둥글고 위 살짝 뾰족한 꽃봉오리·씨앗 실루엣) */}
      <path
        d="M0 -28 C18 -20 30 -4 28 13 C26 27 14 34 0 34 C-14 34 -26 27 -28 13 C-30 -4 -18 -20 0 -28 Z"
        fill={pal.fill}
        stroke={GARDEN_BOARD.ink}
        strokeWidth={U * 0.036}
        strokeLinejoin="round"
      />
      {/* 씨앗 안쪽 2톤 하이라이트 */}
      <path
        d="M-4 -18 C-14 -12 -20 0 -18 12 C-16 20 -9 24 -2 24 C8 22 14 14 14 4 C14 -6 6 -14 -4 -18 Z"
        fill={pal.petal}
        opacity={0.45}
      />
      <ellipse cx={-9} cy={-3} rx={4.8} ry={9.5} transform="rotate(18 -9 -3)" fill={GARDEN_BOARD.cream} opacity={0.72} />
      <circle cx={-7} cy={12} r={2.8} fill={GARDEN_BOARD.cream} opacity={0.55} />
    </g>
  )
}

/**
 * 푸는 순간 끝점에서 피어오르는 축하 꽃송이(FlowCelebration 전용 <g>).
 * 겹쳐 그린 레이어라 애니메이션 밖에서는 투명.
 */
export function FlowBloomBurstGlyph({ x, y, color }: { x: number; y: number; color: string }) {
  const pal = pipePalette(color)
  return (
    <g transform={`translate(${x} ${y})`}>
      {PETAL_ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <ellipse cx={0} cy={-U * 0.27} rx={U * 0.145} ry={U * 0.21} fill={pal.petal} stroke={GARDEN_BOARD.ink} strokeWidth={U * 0.03} />
          <ellipse cx={-U * 0.02} cy={-U * 0.29} rx={U * 0.06} ry={U * 0.11} fill={GARDEN_BOARD.cream} opacity={0.55} />
        </g>
      ))}
      <circle r={U * 0.15} fill={GARDEN_BOARD.sun} stroke={GARDEN_BOARD.ink} strokeWidth={U * 0.03} />
      <circle cx={-U * 0.04} cy={-U * 0.04} r={U * 0.05} fill={GARDEN_BOARD.cream} opacity={0.92} />
    </g>
  )
}

/** 빈 칸/채운 칸의 정원 배경 스타일(GameFlow 그리드 칸 전용) */
export function flowCellBackground(r: number, c: number, owner: string | null): string {
  const base = (r + c) % 2 === 0 ? GARDEN_BOARD.cellLight : GARDEN_BOARD.cellDark
  if (!owner) return base
  const pal = pipePalette(owner)
  return `color-mix(in srgb, ${pal.fill} 18%, ${base})`
}

/** 레벨의 색 순서를 유지하며 모든 파이프 색이 팔레트에 정의됐는지 확인용 */
export function pairColors(state: FlowState): string[] {
  return state.pairs.map((p) => p.color)
}
