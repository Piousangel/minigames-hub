/**
 * Lagline 그림(카드 797 2차 — 아트·정원 톤). 화면에만 쓰인다: 엔진·시드·점수·저장과 무관하다.
 * 판정은 그대로다 — 칸(5줄 × 박마다 한 줄)·벽·허들은 엔진 값이고, 그림은 그 칸 안에 얹기만 한다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 안의 흙밭. 다섯 고랑(흙) 사이 풀 띠(고정 한 겹), 박마다 한 줄씩 흙 빛이 번갈아(박 읽기),
 *   4박마다 가는 마디 선. 흙 위 자갈 두 알(줄이 내려오는 게 보이게, 판정 없음). 줄 바탕은 한 색 + 작은 요소라 박마다 다시 그려도 가볍다.
 * - 주인공: 정원 메뚜기 — 위에서 본 몸(머리가 앞), 접힌 뒷다리, 등 위 접힌 날개. 뛰면 날개가 펴진다.
 * - 벽 = 이끼 낀 돌담(돌 세 개), 허들 = 새싹 난 통나무. 색은 정원 토큰(--garden-*)을 먼저 쓰고 토큰에 없는 흙·돌·나무만 여기 둔다.
 *
 * 대비(판 요소 ≥3:1, 흙 #f3dfb3 / 번갈이 #efd8a8 / 4박 지연 줄 #e8d4c6 / 떨어질 줄 해바라기 띠 중 가장 낮은 값):
 * 돌 면 3.83 · 통나무 면 3.72 · 메뚜기 몸 3.50 · ink 윤곽 7.09 · 예고 고리·⤒(ink-soft) 4.57 · 떨어질 줄 테두리(leaf-text) 4.39 ·
 * 부딪힌 칸 고리(coral-text) 3.92 — e2e(lagline.spec)가 페이지 안에서 다시 잰다.
 */
import { memo } from 'react'

/** 흙(박 번갈이) — 대비 계산 기준 */
export const SOIL = '#f3dfb3'
export const SOIL_ALT = '#efd8a8'
/** 4박 지연 구간 줄(흙 + 라벤더) */
export const SOIL_LAG4 = '#e8d4c6'
/** 고랑 사이 풀 띠 */
const GRASS = '#b9dc9c'
const GRASS_EDGE = '#8fc177'
/** 4박 마디 선 */
const MEASURE = 'rgba(91, 58, 30, 0.2)'
/** 자갈 */
const PEBBLE = 'rgba(122, 86, 54, 0.32)'

export const STONE = '#71685b'
const STONE_HI = '#9d9282'
const STONE_LO = '#5e5649'
export const LOG = '#9c5b2c'
const LOG_END = '#e3b277'
const LOG_BARK = '#6e3c18'
const MOSS = '#8fc177'
export const HOPPER = '#3f7d34'
const HOPPER_HI = '#6aa857'
const HOPPER_WING = '#8cc472'
const WING_OPEN = 'rgba(201, 182, 242, 0.85)' // --garden-lavender 85%

const INK = 'var(--garden-ink)'
const ink = (pct: number) => `color-mix(in srgb, var(--garden-ink-deep) ${pct}%, transparent)`

/** 떨어질 줄(지금 누르면 실행되는 줄) — 해바라기 띠 + 잎색 점선 테두리 */
export const LANDING_FILL = 'color-mix(in srgb, var(--garden-sunflower) 55%, transparent)'
export const LANDING_EDGE = 'var(--garden-leaf-text)'
/** 예고 고리 */
export const PATH_INK = 'var(--garden-ink-soft)'
export const DANGER_INK = 'var(--garden-coral-text)'

/** 한 줄(박)의 흙 색: 박마다 번갈이, 4박 지연 구간은 라벤더 흙. 그라데이션 없이 한 색(줄은 박마다 다시 그려지므로 가볍게). */
export function rowSoil(opts: { alt: boolean; lag4: boolean }): string {
  return opts.lag4 ? SOIL_LAG4 : opts.alt ? SOIL_ALT : SOIL
}
/** 4박 마디 선·자갈 색(줄 안 작은 요소) */
export const MEASURE_INK = MEASURE
export const PEBBLE_INK = PEBBLE

/**
 * 다섯 고랑 사이 풀 띠(경계마다 4px, 가운데 1px 짙은 잎). 세로 띠라 줄과 같이 움직이지 않아도 똑같이 보여서
 * 흙밭 위 고정 한 겹으로 그린다(줄마다 그라데이션을 다시 그리지 않게). 칸 안쪽 여백(4px) 안이라 돌·통나무와 겹치지 않는다.
 */
export const GRASS_STRIPES = `repeating-linear-gradient(90deg, ${GRASS} 0 1px, ${GRASS_EDGE} 1px 2px, transparent 2px calc(20% - 2px), ${GRASS_EDGE} calc(20% - 2px) calc(20% - 1px), ${GRASS} calc(20% - 1px) 20%)`

const STONES: ReadonlyArray<ReadonlyArray<string>> = [
  // 모양 0: 뒤 둘 + 앞 하나
  ['M3 22 C2 13 6 8 13 8 C21 8 24 13 23 22 Z', 'M37 21 C36 11 41 6 48 6 C55 6 58 12 57 21 Z', 'M17 24 C16 13 22 9 30 9 C38 9 43 14 42 24 Z'],
  // 모양 1: 앞 둘 + 뒤 하나
  ['M16 20 C15 10 21 5 29 5 C37 5 43 10 42 20 Z', 'M2 24 C1 14 7 10 15 10 C23 10 28 15 27 24 Z', 'M32 24 C31 14 37 10 45 10 C53 10 58 15 58 24 Z'],
]
const STONE_FILLS = [STONE, STONE_LO, STONE]

/** 돌담(벽 칸). viewBox 60×26을 칸에 맞춰 늘린다 — 윤곽은 늘어나지 않는 선. */
export const StoneWall = memo(function StoneWall({ variant }: { variant: 0 | 1 }) {
  const stones = STONES[variant]
  return (
    <svg data-testid="lagline-wall" viewBox="0 0 60 26" preserveAspectRatio="none" className="block h-full w-full overflow-visible" aria-hidden="true">
      <ellipse cx={30} cy={24.5} rx={29} ry={2.4} fill={ink(22)} />
      {stones.map((d, i) => (
        <g key={i}>
          <path data-part="stone" d={d} fill={STONE_FILLS[i]} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke={STONE_HI} strokeWidth={1.2} strokeDasharray="7 60" strokeDashoffset={-4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {/* 이끼 한 줌 */}
      <path d={variant === 0 ? 'M8 11 Q12 7 17 10 Q14 12 8 11 Z' : 'M22 8 Q27 3 33 7 Q28 9 22 8 Z'} fill={MOSS} stroke={INK} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
    </svg>
  )
})

/** 통나무 허들. 칸 높이의 45%. */
export const LogHurdle = memo(function LogHurdle() {
  return (
    <svg data-testid="lagline-hurdle" viewBox="0 0 60 16" preserveAspectRatio="none" className="block h-full w-full overflow-visible" aria-hidden="true">
      <rect x={4} y={5} width={53} height={10} rx={5} fill={ink(22)} />
      <rect x={2} y={2} width={54} height={11} rx={5.5} fill={LOG} stroke={INK} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
      <g stroke={LOG_BARK} strokeWidth={1.1} strokeLinecap="round" vectorEffect="non-scaling-stroke">
        <line x1={10} y1={5.5} x2={19} y2={5.5} />
        <line x1={24} y1={9.5} x2={35} y2={9.5} />
        <line x1={38} y1={5} x2={45} y2={5} />
      </g>
      <ellipse cx={52.5} cy={7.5} rx={3.4} ry={5} fill={LOG_END} stroke={INK} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      <ellipse cx={52.5} cy={7.5} rx={1.4} ry={2.2} fill="none" stroke={LOG} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
      {/* 새싹 */}
      <path d="M17 2.5 Q14 -2 10 -1.5 Q12 2 17 2.5 Z M17 2.5 Q19 -2.5 23 -2 Q21 1.5 17 2.5 Z" fill={MOSS} stroke={INK} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
    </svg>
  )
})

/**
 * 정원 메뚜기(위에서 본 몸, 머리가 위). 28×32 단위로 그리고(w·h px로 늘림) 더듬이는 그림 위로 조금 나간다.
 * legs = 박마다 번갈아 딛는 앞·가운데 다리(0/1), open = 날개 펼침(공중), wingMs = 점프 길이(있으면 뜬 동안만 펴지는 애니메이션,
 * 없으면 그 박 내내 펼친 채 — 움직임 줄이기), dizzy = 부딪힌 눈.
 */
export const Hopper = memo(function Hopper({ w = 28, h = 32, legs, open, wingMs, dizzy }: { w?: number; h?: number; legs: 0 | 1; open: boolean; wingMs: number | null; dizzy: boolean }) {
  const s = legs ? 1 : -1
  return (
    <svg data-testid="lagline-hopper" viewBox="-14 -16 28 32" width={w} height={h} className="block overflow-visible" aria-hidden="true">
      {/* 펼친 날개(공중) — 몸 아래 겹 */}
      <g data-wings={open ? 'open' : 'closed'} style={open && wingMs ? { animation: `lg-wings ${wingMs}ms linear both` } : { opacity: open ? 1 : 0 }}>
        <ellipse cx={-7.5} cy={3} rx={4.2} ry={9.5} transform="rotate(-38 -7.5 3)" fill={WING_OPEN} stroke={INK} strokeWidth={0.8} />
        <ellipse cx={7.5} cy={3} rx={4.2} ry={9.5} transform="rotate(38 7.5 3)" fill={WING_OPEN} stroke={INK} strokeWidth={0.8} />
        <path d="M-4 -1 L-11 9 M4 -1 L11 9" stroke={INK} strokeWidth={0.6} strokeOpacity={0.5} fill="none" />
      </g>
      {/* 앞·가운데 다리(박마다 번갈아) */}
      <g stroke={INK} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={`M-3.5 -5 L-8 ${-8 + s} L-9 ${-11 + s}`} />
        <path d={`M3.5 -5 L8 ${-8 - s} L9 ${-11 - s}`} />
        <path d={`M-4 -1 L-9 ${0 - s} L-10.5 ${-2 - s}`} />
        <path d={`M4 -1 L9 ${0 + s} L10.5 ${-2 + s}`} />
      </g>
      {/* 접힌 뒷다리(넓적다리 + 정강이) */}
      {[-1, 1].map((side) => (
        <g key={side}>
          <ellipse cx={side * 6.4} cy={6} rx={2.4} ry={6.6} transform={`rotate(${side * -18} ${side * 6.4} 6)`} fill={HOPPER} stroke={INK} strokeWidth={1.1} />
          <path d={`M${side * 8.8} 11.5 L${side * 5.4} 15.2`} stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
        </g>
      ))}
      {/* 몸 + 등 위 접힌 날개 */}
      <ellipse data-part="body" cx={0} cy={3} rx={5.3} ry={10} fill={HOPPER} stroke={INK} strokeWidth={1.4} />
      <path d="M0 -4 C-3.6 0 -3.4 8 -0.6 13 L0.6 13 C3.4 8 3.6 0 0 -4 Z" fill={HOPPER_WING} stroke={INK} strokeWidth={0.8} />
      <path d="M0 -3 L0 12" stroke={INK} strokeWidth={0.6} strokeOpacity={0.55} />
      {/* 머리 */}
      <circle cx={0} cy={-8.6} r={4.9} fill={HOPPER_HI} stroke={INK} strokeWidth={1.4} />
      {/* 더듬이 */}
      <path d="M-1.6 -12.8 Q-4 -18 -8 -19 M1.6 -12.8 Q4 -18 8 -19" stroke={INK} strokeWidth={1.1} strokeLinecap="round" fill="none" />
      {/* 눈(앞을 봄) / 부딪히면 X */}
      {dizzy ? (
        <g stroke={INK} strokeWidth={1.2} strokeLinecap="round">
          <path d="M-4.2 -11 L-1.8 -8.6 M-1.8 -11 L-4.2 -8.6" />
          <path d="M1.8 -11 L4.2 -8.6 M4.2 -11 L1.8 -8.6" />
        </g>
      ) : (
        <g>
          <ellipse cx={-2.8} cy={-9.6} rx={1.9} ry={2.2} fill="#fff8ea" stroke={INK} strokeWidth={0.8} />
          <ellipse cx={2.8} cy={-9.6} rx={1.9} ry={2.2} fill="#fff8ea" stroke={INK} strokeWidth={0.8} />
          <circle cx={-2.6} cy={-10.4} r={1} fill={INK} />
          <circle cx={2.6} cy={-10.4} r={1} fill={INK} />
        </g>
      )}
      {/* 볼 */}
      <ellipse cx={-3.6} cy={-6.2} rx={1.3} ry={0.8} fill="#ffb27a" opacity={0.9} />
      <ellipse cx={3.6} cy={-6.2} rx={1.3} ry={0.8} fill="#ffb27a" opacity={0.9} />
    </svg>
  )
})
