/**
 * Strata 그림(카드 825 2차 — 겉모습·정원 톤). '땅속 알뿌리 찾기': 숨은 모양 = 흙 속에 묻힌 알뿌리 덩이.
 * 화면에만 쓰인다: 엔진·시드·점수·저장과 무관하다. 판정(칸·층·단면)은 엔진 값이고 그림은 그 칸 안에 얹기만 한다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 안의 크림 카드. 추측 칸 = 흙 칸(안 판 켜: 갈색 흙 + 알갱이),
 *   판 켜(질의한 단면) = 밝은 단면 흙(가로 지층 줄) 위에 알뿌리 단면(자두색 동심원)을 그린다.
 * - 심은 칸 = 크림 알뿌리(잉크 윤곽·새싹·잔뿌리). 판 켜에서 단면 위에 심으면 자두색 고리 안 알뿌리(맞음),
 *   빈 단면 위에 심으면 산호 점선 고리(어긋남 — 보이는 단면과 다르다).
 * - 질의 버튼(모종삽 자리) = 안 판 켜는 짙은 흙 칩 + 번호, 판 켜는 그 단면의 작은 지도(자두색 점).
 * - 끝: 맞히면 심은 알뿌리마다 꽃이 핀다, 지면 정답 단면이 드러나고 틀리게 심은 알뿌리는 시든다.
 * 색은 정원 토큰(--garden-*)을 먼저 쓰고 토큰에 없는 흙·자두색만 여기 둔다. 다른 게임의 그림·캐릭터는 쓰지 않는다.
 *
 * 대비(판 요소 ≥3:1, e2e/strata.spec이 페이지 안에서 다시 잰다):
 * 알뿌리 단면(자두 #7b3b78) / 단면 흙(#f6e3bd) 6.08(지층 줄 위 4.80) · 심은 알뿌리(크림) / 안 판 흙(#a8784a) 3.51 ·
 * 안 판 흙 / 판 카드 크림 3.51 · 판 켜 흙 / 안 판 흙 3.05 · 칸 테두리 ink-soft / 단면 흙 5.18(줄 4.09) ·
 * 맞음 고리(자두) / 알뿌리 6.98 · 어긋남 고리(coral-text) / 단면 흙 4.45(줄 3.51) · 질의 칩 번호(크림) / 짙은 흙 칩 5.32 ·
 * 단면 지도 점(자두) / 단면 흙 6.08 · 지금 보는 층 칩 고리(coral-text) / 크림 5.11. strataArt.test.ts가 상수로 다시 잰다.
 */
import { memo } from 'react'

/** 안 판 흙(추측 칸 바탕) */
export const SOIL = '#a8784a'
const GRAIN_DARK = '#7d5530'
const GRAIN_LIGHT = '#c99c6b'
/** 질의 칩(안 판 켜) — 크림 번호 5.32:1 */
export const SOIL_CHIP = '#8a5a32'
/** 판 켜 단면 흙(질의로 드러난 켜) */
export const DUG = '#f6e3bd'
const STRATA_LINE = 'rgba(190, 146, 86, 0.32)'
/** 알뿌리 단면 */
export const PLUM = '#7b3b78'
const PLUM_RING = '#d9a3cf'
const PLUM_CORE = '#f6dcef'
/** 심은 알뿌리 */
export const BULB = '#fff3dc'
const BULB_SKIN = '#e2bf86'
const SPROUT = '#7cc26a'
const SPROUT_DEEP = '#3f7d34'
const PETAL = '#f28ab2'
const PETAL_ALT = '#ffb27a'
const STEEL = '#c3ccd2'
const WOOD = '#9c5b2c'

export const INK = 'var(--garden-ink)'
export const INK_SOFT = 'var(--garden-ink-soft)'
export const CORAL_TEXT = 'var(--garden-coral-text)'
export const LEAF_TEXT = 'var(--garden-leaf-text)'
export const ink = (pct: number) => `color-mix(in srgb, var(--garden-ink-deep) ${pct}%, transparent)`

/** 흙 알갱이 자리(%, 지름 px, 짙은/옅은) — 칸마다 같은 무늬면 주사위처럼 보여서 세 벌을 돌려 쓴다 */
const GRAINS: ReadonlyArray<ReadonlyArray<readonly [number, number, number, boolean]>> = [
  [[22, 28, 1.4, true], [70, 20, 1, false], [58, 58, 1.6, false], [30, 74, 1.1, true], [82, 78, 1.2, true]],
  [[40, 22, 1.2, false], [76, 40, 1.5, true], [18, 54, 1.3, false], [52, 80, 1.4, true], [64, 64, 0.9, true]],
  [[16, 18, 1, true], [48, 38, 1.5, false], [80, 26, 1.3, true], [26, 66, 1.5, false], [72, 84, 1.1, false]],
]

/** 안 판 흙 칸 배경(알갱이 다섯 + 흙, 위 밝은 띠·아래 그늘로 살짝 솟은 흙). variant = 칸 번호로 정한 무늬(0..2). */
export function soilBg(variant: number): string {
  const g = GRAINS[((variant % 3) + 3) % 3]
  return [
    ...g.map(([x, y, r, dark]) => `radial-gradient(circle at ${x}% ${y}%, ${dark ? GRAIN_DARK : GRAIN_LIGHT} 0 ${r}px, transparent ${r + 0.5}px)`),
    'linear-gradient(180deg, rgba(255, 236, 200, 0.22), transparent 30%, transparent 72%, rgba(70, 40, 16, 0.2))',
    SOIL,
  ].join(', ')
}
/** 미리 만든 세 벌(칸마다 문자열을 다시 만들지 않게). SOIL_BG = 흙 뚜껑 등 한 벌만 쓸 때 */
export const SOIL_BGS: readonly string[] = [soilBg(0), soilBg(1), soilBg(2)]
export const SOIL_BG = SOIL_BGS[0]

/** 칸 자리 → 흙 무늬 번호(위아래·옆 칸끼리 늘 다르게) */
export function soilVariant(row: number, col: number): number {
  return (row * 2 + col) % 3
}

/** 판 켜(단면) 칸 배경 — 가로 지층 줄 */
export const DUG_BG = `repeating-linear-gradient(180deg, transparent 0 6px, ${STRATA_LINE} 6px 7.5px), ${DUG}`

const SVG = 'block h-full w-full overflow-visible'

/** 심은 알뿌리(옆에서 본 크림 알뿌리 + 새싹 + 잔뿌리). viewBox -16..16. */
export const PlantedBulb = memo(function PlantedBulb({ wilted = false }: { wilted?: boolean }) {
  return (
    <svg viewBox="-16 -16 32 32" className={SVG} aria-hidden="true" data-art={wilted ? 'wilt' : 'bulb'}>
      <ellipse cx={0} cy={12} rx={8.5} ry={2} fill={ink(24)} />
      <g stroke={INK_SOFT} strokeWidth={1} strokeLinecap="round" fill="none">
        <path d="M-3 10.5 l-1.6 3" />
        <path d="M0 11 l0 3.2" />
        <path d="M3 10.5 l1.6 3" />
      </g>
      <path
        d="M0 -7 C5 -5.5 10 0 9 5 C8 9.5 3.5 11 0 11 C-3.5 11 -8 9.5 -9 5 C-10 0 -5 -5.5 0 -7 Z"
        fill={wilted ? '#e9dcc4' : BULB}
        stroke={INK}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <g stroke={BULB_SKIN} strokeWidth={1.1} fill="none" strokeLinecap="round">
        <path d="M-4 -3.5 C-6.2 0.5 -5.6 6 -3 9.4" />
        <path d="M4 -3.5 C6.2 0.5 5.6 6 3 9.4" />
      </g>
      <path d="M-2.2 -6.4 C-1.6 -9 -1 -10.2 0 -10.6 C1 -10.2 1.6 -9 2.2 -6.4" fill={BULB} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
      {wilted ? (
        <path d="M0 -10.4 C-1 -12.5 -3.5 -12.8 -6 -11 C-4 -10 -1.8 -9.8 0 -10.4 Z" fill="#b9a06e" stroke={INK} strokeWidth={0.9} />
      ) : (
        <g fill={SPROUT} stroke={INK} strokeWidth={0.95} strokeLinejoin="round">
          <path d="M0 -10.2 C-2.6 -12 -6.2 -12.4 -7.8 -15 C-4.4 -15.6 -1.4 -14 0 -10.2 Z" />
          <path d="M0 -10.2 C1.8 -13 4.4 -14.6 7 -15.6 C6 -12.4 3 -10.8 0 -10.2 Z" />
        </g>
      )}
    </svg>
  )
})

/** 알뿌리 단면(위에서 자른 자두색 동심원). small = 맞음 고리(알뿌리 뒤에 깔 때 바깥 고리만 굵게). */
export const BulbSection = memo(function BulbSection({ ring = false }: { ring?: boolean }) {
  return (
    <svg viewBox="-16 -16 32 32" className={SVG} aria-hidden="true" data-art={ring ? 'ring' : 'section'}>
      <circle r={13} fill={PLUM} stroke={INK} strokeWidth={1.3} />
      {!ring && (
        <>
          <circle r={9.8} fill="none" stroke={PLUM_RING} strokeWidth={1.7} />
          <circle r={6.4} fill="none" stroke={PLUM_RING} strokeWidth={1.5} />
          <circle r={3.1} fill={PLUM_CORE} />
        </>
      )}
      {ring && <circle r={10.2} fill={DUG} />}
    </svg>
  )
})

/** 맞힌 판의 꽃(알뿌리에서 줄기·잎·꽃잎 다섯). 줄마다 색을 번갈아. */
export const Bloom = memo(function Bloom({ alt = false }: { alt?: boolean }) {
  const petal = alt ? PETAL_ALT : PETAL
  return (
    <svg viewBox="-16 -16 32 32" className={SVG} aria-hidden="true" data-art="bloom">
      <ellipse cx={0} cy={11.6} rx={7} ry={3.4} fill={BULB} stroke={INK} strokeWidth={1.3} />
      <path d="M0 10 C0 5 0.6 1 0 -4" stroke={SPROUT_DEEP} strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M0 6 C3.6 2.6 6.8 3.6 8.2 0.6 C4.4 -0.4 1.4 1.8 0 6 Z" fill={SPROUT} stroke={INK} strokeWidth={0.9} />
      <path d="M0 4 C-3 1.4 -6 2.4 -7.4 -0.2 C-4 -1.2 -1.2 0.4 0 4 Z" fill={SPROUT} stroke={INK} strokeWidth={0.9} />
      <g transform="translate(0 -7)">
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={0} cy={-4.6} rx={3.5} ry={4.8} fill={petal} stroke={INK} strokeWidth={0.9} transform={`rotate(${a})`} />
        ))}
        <circle r={3} fill="var(--garden-sunflower)" stroke={INK} strokeWidth={0.9} />
      </g>
    </svg>
  )
})

/** 어긋남(빈 단면 위에 심음)·시듦(진 판, 정답 아닌 자리) 표시: 산호 ×. 칸 오른쪽 위 작은 원. */
export function CrossBadge() {
  return (
    <svg viewBox="-8 -8 16 16" className="block h-full w-full" aria-hidden="true" data-art="cross">
      <circle r={7} fill="var(--garden-cream)" stroke={CORAL_TEXT} strokeWidth={1.6} />
      <path d="M-3 -3 L3 3 M3 -3 L-3 3" stroke={CORAL_TEXT} strokeWidth={1.8} strokeLinecap="round" />
    </svg>
  )
}

/**
 * 단면 작은 지도(질의 칩·진 판 정답 미리보기). grid = [row][col], 알뿌리 칸은 자두색 둥근 네모.
 * 바탕은 단면 흙 + 지층 줄 두 개(장식).
 */
export const MiniSlice = memo(function MiniSlice({ grid, testId }: { grid: boolean[][]; testId?: string }) {
  const n = grid.length
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="block h-full w-full" aria-hidden="true" data-testid={testId} shapeRendering="geometricPrecision">
      <rect x={0} y={0} width={n} height={n} fill={DUG} />
      {/* 지층 줄(장식) — 빈 단면 칩도 '판 흙'으로 읽히게 */}
      <path d={`M0 ${n * 0.34} H${n} M0 ${n * 0.68} H${n}`} stroke={STRATA_LINE} strokeWidth={n * 0.05} />
      {grid.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} data-on="" x={c + 0.07} y={r + 0.07} width={0.86} height={0.86} rx={0.26} fill={PLUM} /> : null,
        ),
      )}
    </svg>
  )
})

/** 모종삽(질의 남은 수 옆) */
export function Trowel({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M2.6 21.4 C2.4 16.6 5.2 12.6 9 11.4 L12.6 15 C11.4 18.8 7.4 21.6 2.6 21.4 Z" fill={STEEL} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      <path d="M5.4 18.6 L9.6 14.4" stroke="#9aa5ac" strokeWidth={1.1} strokeLinecap="round" />
      <path d="M11 13 L14.6 9.4" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M14.2 9.8 L20 4" stroke={INK} strokeWidth={5.4} strokeLinecap="round" />
      <path d="M14.2 9.8 L20 4" stroke={WOOD} strokeWidth={3.4} strokeLinecap="round" />
    </svg>
  )
}

/** 새싹 칸(틀린 제출 뒤 겹침 정도 막대). grown = 새싹, 아니면 흙 둔덕만. */
export const SproutSlot = memo(function SproutSlot({ grown }: { grown: boolean }) {
  return (
    <svg viewBox="-8 -8 16 16" className="block h-full w-full overflow-visible" aria-hidden="true" data-grown={grown ? '' : undefined}>
      <path d="M-7 8 C-6.4 3.6 -3.6 2.4 0 2.4 C3.6 2.4 6.4 3.6 7 8 Z" fill={SOIL} stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
      {grown && (
        <>
          <path d="M0 5 L0 -1.5" stroke={SPROUT_DEEP} strokeWidth={1.6} strokeLinecap="round" />
          <path d="M0 -0.5 C-1.8 -3.4 -4.8 -3.6 -6 -6.2 C-2.8 -6.8 -0.8 -4.2 0 -0.5 Z" fill={SPROUT} stroke={INK} strokeWidth={0.8} />
          <path d="M0 -1 C1.4 -4 4 -5.4 6 -6.6 C5.6 -3.2 3 -1.6 0 -1 Z" fill={SPROUT} stroke={INK} strokeWidth={0.8} />
        </>
      )}
    </svg>
  )
})

/** 맞힌 판에서 흙판이 갈라지는 금(판 위 한 겹, 잠깐 보였다 사라진다) */
export function SoilCracks() {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-full w-full" aria-hidden="true">
      <g fill="none" stroke={ink(55)} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke">
        <path d="M2 38 L16 44 L24 36 L38 46 L50 40" vectorEffect="non-scaling-stroke" />
        <path d="M50 40 L62 52 L74 46 L86 58 L98 54" vectorEffect="non-scaling-stroke" />
        <path d="M50 40 L46 58 L54 70 L48 86 L52 98" vectorEffect="non-scaling-stroke" />
        <path d="M24 36 L20 20 L28 8" vectorEffect="non-scaling-stroke" />
        <path d="M74 46 L80 28 L92 20" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  )
}
