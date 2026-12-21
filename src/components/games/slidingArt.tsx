/**
 * Sliding Puzzle 그림(카드 827 2차 — '정원 풍경 나무 조각').
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 위 따뜻한 나무 틀과 흙 빈칸 자리.
 * - 타일 1~15: 크림 나무 조각. 15조각이 제자리에 모이면 한 장의 정원 손그림(아침 하늘·나무·작은 오두막·나무 울타리·
 *   화단·물뿌리개·돌길·벤치)이 이어지고, 완성 시 빈칸에 16번째 모서리 조각(정원 석등·장미 덤불)이 채워진다.
 * - 제자리 조각은 그림 색이 살아나고, 제자리가 아닌 조각은 연한 나무 바탕 위 연필 선 그림이다.
 * - 숫자는 각 조각 왼쪽 위 모서리에 잉크 글자(≥4.5:1, 14px+)로 남겨 숫자로도 막힘없이 풀 수 있다.
 * - 화면 전용(엔진·섞기·이동 수·저장 키 diff 0, 다른 게임 캐릭터 미사용).
 */
import { memo, type CSSProperties } from 'react'
import { SIZE, type Direction } from '@/lib/games/sliding/engine'
import { SL_COLORS } from '@/lib/games/sliding/garden'
import { FEEL_MS, ROW_BLOOM_SPOTS } from './slidingFeel'

/** 나무 판 틀·테두리 */
export const TRAY = '#8c6239'
export const TRAY_EDGE = '#52341a'
/** 빈칸 흙 자리·반짝임 테두리 */
export const SOIL = '#5a3d24'
export const SOIL_EDGE = '#3a2410'
export const SOIL_PULSE = '#ffd966'

/** 나무 조각 바탕: 제자리(따뜻한 크림 나무) · 이동 중(연한 자작나무) */
export const TILE_IN = '#fff7e4'
export const TILE_OUT = '#f3e5c8'
/** 조각 테두리: 제자리(깊은 잉크·잎 강조) · 이동 중(나무 결) */
export const TILE_EDGE_IN = '#3a2410'
export const TILE_EDGE_OUT = '#6c4d2e'
/** 숫자 모서리 배지 바탕·잉크 글자(대비 ≥ 12:1) */
export const BADGE_BG = '#fffaf0'
export const BADGE_IN_BG = '#e8f5d6'
export const INK = '#3a2410'
/** 이동 중 조각 연필 선 색(TILE_OUT 위 대비 ≥ 3.5:1) */
export const PENCIL = '#6c4d2e'
/** 줄 완성 꽃·잎 색 */
export const BLOOM_PETAL = '#ffc933'
export const BLOOM_PINK = '#e87fa4'
export const BLOOM_HEART = '#7a4a22'
export const LEAF_DARK = '#3f7631'
export const LEAF_LIGHT = '#75b85f'

/** 종이 판 위 공용 글자 네온 색 보정(이 게임 판만) */
export const NEON_ON_PAPER: Record<string, string> = {
  '--neon-cyan': '#1d6a86',
  '--neon-magenta': '#a2386a',
  '--neon-lime': 'var(--garden-leaf-text)',
  '--neon-amber': '#875300',
  '--neon-purple': '#6a4aa5',
  '--neon-blue': '#3a57b0',
  '--neon-red': 'var(--garden-coral-text)',
  '--neon-green': 'var(--garden-leaf-text)',
}

/**
 * 400×400 한 장의 정원 풍경 손그림.
 * 각 조각(1..16)은 자기 원래 자리 `(homeCol*100, homeRow*100, 100, 100)`을 viewBox로 잘라 보여 준다.
 * `colored=true`(제자리·완성)이면 따뜻한 정원 채색, `colored=false`이면 연필 선 스케치.
 */
const GardenScene = memo(function GardenScene({ colored }: { colored: boolean }) {
  const sky = colored ? '#f9efd8' : TILE_OUT
  const hillBack = colored ? '#c5dc9c' : '#ead9b7'
  const hillFront = colored ? '#99c46e' : '#e5d1ab'
  const sun = colored ? '#ffd966' : 'none'
  const cloud = colored ? '#fffdf6' : 'none'
  const treeCrown = colored ? '#5a9443' : 'none'
  const treeCrownHi = colored ? '#80b862' : 'none'
  const trunk = colored ? '#7c5330' : 'none'
  const roof = colored ? '#c95c3c' : 'none'
  const wall = colored ? '#fff5df' : 'none'
  const door = colored ? '#8c5630' : 'none'
  const win = colored ? '#9bd0e8' : 'none'
  const fence = colored ? '#f5e6c8' : 'none'
  const path = colored ? '#e0c69a' : 'none'
  const soilBed = colored ? '#8f643e' : 'none'
  const can = colored ? '#4a8ab0' : 'none'
  const bench = colored ? '#a66d3e' : 'none'
  const lantern = colored ? '#c8bca6' : 'none'
  const rose = colored ? '#e06c85' : 'none'
  const tulip = colored ? '#e87846' : 'none'
  const daisy = colored ? '#ffd966' : 'none'

  const stroke = colored ? INK : PENCIL
  const sw = colored ? 3.2 : 2.1

  return (
    <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {/* 하늘 바탕 */}
      <rect x="0" y="0" width="400" height="400" fill={sky} stroke="none" />

      <g opacity={colored ? 1 : 0.78}>
      {/* 1~4행(상단 하늘·구름·해) */}
      <g opacity={colored ? 1 : 0.9}>
        {/* 구름 (타일 1~2) */}
        <path
          d="M36 52 Q42 30 64 34 Q76 18 100 28 Q122 24 130 44 Q146 46 144 60 Q142 70 128 70 L46 70 Q30 70 36 52 Z"
          fill={cloud}
        />
        {/* 햇살·해 (타일 4 — 3·4 경계 x=300 안쪽으로 여유 있게 배치해 광선 잘림 방지) */}
        <circle cx="354" cy="46" r="22" fill={sun} />
        <path d="M322 46 L310 46 M354 78 L354 89 M331 69 L323 77 M377 69 L385 77 M331 23 L323 15 M377 23 L385 15" />
      </g>

      {/* 먼 언덕·가까운 언덕 (타일 5~12 가로지름) */}
      <path d="M0 175 Q110 120 220 165 T400 150 L400 400 L0 400 Z" fill={hillBack} />
      <path d="M0 225 Q130 185 260 218 T400 205 L400 400 L0 400 Z" fill={hillFront} />

      {/* 정원 사과나무 (타일 1·2·5·6 걸침) */}
      <path d="M96 220 L92 128 L112 128 L108 220 Z" fill={trunk} />
      <path d="M96 158 L70 132 M108 150 L134 126" fill="none" />
      <path
        d="M44 128 Q30 92 62 76 Q74 44 114 54 Q152 48 164 82 Q184 102 162 132 Q144 150 104 148 Q62 152 44 128 Z"
        fill={treeCrown}
      />
      {colored && (
        <path
          d="M66 96 Q84 74 116 80 Q138 78 148 98"
          fill="none"
          stroke={treeCrownHi}
          strokeWidth="6"
          opacity="0.7"
        />
      )}
      {/* 나무 열매 3개 */}
      <circle cx="72" cy="112" r="6" fill={tulip} />
      <circle cx="122" cy="96" r="6" fill={tulip} />
      <circle cx="144" cy="120" r="6" fill={tulip} />

      {/* 작은 정원 오두막 (타일 3·4·7·8·11·12 걸침) */}
      {/* 굴뚝 (타일 3) */}
      <rect x="234" y="64" width="22" height="44" rx="3" fill={roof} />
      {/* 굴뚝 연기 */}
      <path d="M245 56 Q238 42 250 32 Q262 22 252 12" fill="none" strokeDasharray={colored ? undefined : '4 4'} />
      {/* 오두막 벽 (타일 7·8·11·12) */}
      <rect x="218" y="142" width="144" height="122" rx="4" fill={wall} />
      {/* 지붕 (타일 3·4·7·8) */}
      <path d="M204 148 L290 78 L376 148 Z" fill={roof} />
      {/* 다락 둥근 창 (타일 7·8 경계) */}
      <circle cx="290" cy="122" r="14" fill={win} />
      <path d="M290 108 L290 136 M276 122 L304 122" />
      {/* 오두막 문 (타일 11) */}
      <path d="M244 264 L244 202 Q244 188 262 188 Q280 188 280 202 L280 264 Z" fill={door} />
      <circle cx="272" cy="228" r="3.5" fill={sun} />
      {/* 오두막 창 + 화분 상자 (타일 12) */}
      <rect x="304" y="182" width="40" height="36" rx="4" fill={win} />
      <path d="M324 182 L324 218 M304 200 L344 200" />
      <rect x="300" y="218" width="48" height="14" rx="3" fill={bench} />
      <circle cx="312" cy="215" r="5" fill={rose} />
      <circle cx="324" cy="213" r="5" fill={daisy} />
      <circle cx="336" cy="215" r="5" fill={rose} />

      {/* 나무 울타리 (타일 9·10·11 가로지름) */}
      <path d="M0 242 L226 242 M0 266 L226 266" strokeWidth={colored ? 5 : 3} />
      {[18, 52, 86, 120, 154, 188, 214].map((x) => (
        <path key={x} d={`M${x - 8} 282 L${x - 8} 230 L${x} 218 L${x + 8} 230 L${x + 8} 282 Z`} fill={fence} />
      ))}

      {/* 구불구불 돌길 (타일 11 → 14 → 15) */}
      <path
        d="M246 264 Q236 305 182 326 Q138 342 150 400 L224 400 Q216 356 262 332 Q296 314 282 264 Z"
        fill={path}
      />
      {/* 디딤돌 무늬 */}
      <ellipse cx="256" cy="292" rx="16" ry="9" fill={colored ? '#efe0be' : 'none'} />
      <ellipse cx="212" cy="326" rx="19" ry="10" fill={colored ? '#efe0be' : 'none'} />
      <ellipse cx="182" cy="366" rx="22" ry="11" fill={colored ? '#efe0be' : 'none'} />

      {/* 앞쪽 화단 + 물뿌리개 (타일 9·10·13) */}
      <path d="M0 324 Q65 304 128 334 L128 400 L0 400 Z" fill={soilBed} />
      {/* 튤립 3송이 (타일 9·10·13) */}
      {[
        { x: 34, y: 318, c: tulip },
        { x: 76, y: 310, c: daisy },
        { x: 112, y: 326, c: rose },
      ].map((f, i) => (
        <g key={i}>
          <path d={`M${f.x} ${f.y + 30} L${f.x} ${f.y}`} />
          <path d={`M${f.x} ${f.y + 18} Q${f.x - 14} ${f.y + 10} ${f.x - 12} ${f.y + 2}`} fill="none" />
          <circle cx={f.x} cy={f.y} r="10" fill={f.c} />
        </g>
      ))}
      {/* 물뿌리개 (타일 13) */}
      <rect x="44" y="348" width="38" height="30" rx="5" fill={can} />
      <path d="M82 362 L106 346 M103 340 L112 350" fill="none" />
      <path d="M44 354 Q28 354 28 366 Q28 376 44 374" fill="none" />

      {/* 정원 나무 벤치 (타일 15) */}
      <rect x="230" y="328" width="70" height="14" rx="3" fill={bench} />
      <rect x="226" y="348" width="78" height="12" rx="3" fill={bench} />
      <path d="M236 360 L236 384 M294 360 L294 384 M242 342 L242 348 M288 342 L288 348" />

      {/* 16번째 모서리 조각(타일 16 — 완성 시 채워짐): 석등 + 장미 덤불 */}
      <path
        d="M312 396 Q304 358 332 350 Q346 328 374 342 Q398 348 396 396 Z"
        fill={treeCrown}
      />
      <rect x="342" y="332" width="24" height="24" rx="3" fill={lantern} />
      <rect x="348" y="338" width="12" height="12" rx="2" fill={sun} />
      <path d="M334 332 L354 316 L374 332 Z" fill={lantern} />
      <rect x="349" y="356" width="10" height="26" rx="2" fill={lantern} />
      <circle cx="326" cy="374" r="7" fill={rose} />
      <circle cx="378" cy="370" r="7" fill={daisy} />
      <circle cx="364" cy="384" r="6" fill={rose} />
      </g>
    </g>
  )
})

/**
 * 이동 방향 화살표 배지 위치.
 * 좌상단 숫자 배지(left-1 top-1, 360px 타일 72×72에서 우측 ~33px·하단 ~27px)와
 * 겹치거나 맞닿지 않도록 위쪽(up)은 우상단, 왼쪽(left)은 좌하단 안전 영역에 배치한다.
 */
export const CUE_POSITION: Record<Direction, string> = {
  up: 'right-1 top-1',
  down: 'bottom-1 left-1/2 -translate-x-1/2',
  left: 'bottom-1 left-1',
  right: 'right-1 top-1/2 -translate-y-1/2',
}

const CUE_ROTATE: Record<Direction, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
}

/**
 * 타일 한 조각(1..15 또는 완성 시 16).
 * 자기 원래 자리(homeRow, homeCol)의 정원 풍경 100×100 영역을 보여 준다.
 */
export const TileArt = memo(function TileArt({
  value,
  inPlace,
  showNumber = true,
  movable = false,
  slideDir = null,
  solvedArt = false,
  reduced = false,
}: {
  value: number
  inPlace: boolean
  showNumber?: boolean
  movable?: boolean
  slideDir?: Direction | null
  solvedArt?: boolean
  reduced?: boolean
}) {
  const home = value - 1
  const hr = Math.floor(home / SIZE)
  const hc = home % SIZE
  const boxShadow = solvedArt
    ? 'none'
    : movable
      ? `inset 0 0 0 2px ${SL_COLORS.movableRing}, 0 2px 0 ${TRAY_EDGE}`
      : inPlace
        ? `inset 0 0 0 2px ${TILE_EDGE_IN}, 0 2px 0 ${TRAY_EDGE}`
        : `inset 0 0 0 1.5px ${TILE_EDGE_OUT}, 0 2px 0 ${TRAY_EDGE}`

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${solvedArt ? 'rounded-none' : 'rounded-[9px]'} ${
        reduced ? '' : 'transition-[border-radius,box-shadow] duration-300'
      }`}
      style={{
        background: inPlace ? TILE_IN : TILE_OUT,
        boxShadow,
      }}
      data-part={inPlace ? 'tile-in' : 'tile-out'}
    >
      <svg
        viewBox={`${hc * 100} ${hr * 100} 100 100`}
        className="pointer-events-none block h-full w-full"
        aria-hidden="true"
        data-part="tile-scene"
      >
        <GardenScene colored={inPlace} />
      </svg>
      {/* 제자리 조각 나무 테두리 광택 (완성 일러스트 합체 시 제거) */}
      {inPlace && !solvedArt && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2px] rounded-[7px] border border-white/50"
        />
      )}
      {/* 빈칸 인접 이동 가능 타일 방향 어포던스(SVG 화살표 배지) */}
      {movable && slideDir && !solvedArt && (
        <span
          aria-hidden="true"
          data-part="movable-cue"
          data-cue-dir={slideDir}
          className={`pointer-events-none absolute flex h-4 w-4 items-center justify-center rounded-full ${CUE_POSITION[slideDir]}`}
          style={{
            background: SL_COLORS.movableCueBg,
            boxShadow: `0 0 0 1.5px ${SL_COLORS.movableCueBorder}, 0 1px 2px rgba(58,36,16,0.28)`,
          }}
        >
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" focusable="false">
            <path
              d="M2.5 7.5 L6 4 L9.5 7.5"
              fill="none"
              stroke={SL_COLORS.movableCueInk}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform={`rotate(${CUE_ROTATE[slideDir]} 6 6)`}
            />
          </svg>
        </span>
      )}
      {/* 모서리 숫자 배지(14px+, 잉크 글자 대비 ≥ 12:1, 선화와 분리되는 크림 외곽 링, 완성 시 페이드아웃) */}
      {showNumber && (
        <span
          data-part="tile-num"
          data-badge-hidden={solvedArt ? 'true' : undefined}
          className={`pointer-events-none absolute left-1 top-1 flex min-w-[24px] items-center justify-center rounded-md px-1.5 py-0.5 text-sm font-bold leading-none tabular-nums sm:text-[15px] ${
            reduced ? '' : 'transition-opacity duration-300'
          } ${solvedArt ? 'opacity-0' : 'opacity-100'}`}
          style={{
            background: inPlace ? BADGE_IN_BG : BADGE_BG,
            color: INK,
            boxShadow: `0 0 0 1.5px ${inPlace ? LEAF_DARK : TILE_EDGE_OUT}, 0 0 0 3px ${inPlace ? TILE_IN : TILE_OUT}, 0 1px 2px rgba(58,36,16,0.22)`,
          }}
        >
          {value}
        </span>
      )}
    </div>
  )
})

/** 빈칸 흙 자리 배경(16칸 중 비어 있는 칸 밑에 깔림) */
export const SoilSlot = memo(function SoilSlot({ pulsed }: { pulsed: boolean }) {
  return (
    <div
      data-part="soil-slot"
      data-pulsed={pulsed ? '' : undefined}
      className={`relative h-full w-full rounded-[9px] ${pulsed ? 'sl-soil-pulse' : ''}`}
      style={{
        background: SOIL,
        boxShadow: `inset 0 2px 5px ${SOIL_EDGE}`,
      }}
    >
      <svg
        viewBox="0 0 40 40"
        className="pointer-events-none h-full w-full opacity-35"
        aria-hidden="true"
      >
        <circle cx="11" cy="14" r="1.4" fill="#b98b5a" />
        <circle cx="28" cy="11" r="1.1" fill="#b98b5a" />
        <circle cx="19" cy="27" r="1.6" fill="#b98b5a" />
        <circle cx="31" cy="29" r="1.2" fill="#b98b5a" />
      </svg>
    </div>
  )
})

/** 한 줄(1~4, 5~8, 9~12, 13~15) 완성 시 그 줄을 따라 피는 작은 꽃 4송이 */
export function RowFlowers({
  row,
  animate,
}: {
  row: number
  animate: boolean
}) {
  const topPct = ((row + 0.5) / SIZE) * 100
  return (
    <div
      aria-hidden="true"
      data-fx="row-bloom"
      data-row={row}
      className="pointer-events-none absolute left-0 right-0 z-[4] h-0"
      style={{ top: `${topPct}%` }}
    >
      {ROW_BLOOM_SPOTS.map((leftPct, k) => (
        <svg
          key={k}
          viewBox="-14 -14 28 28"
          className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 overflow-visible"
          style={
            {
              left: `${leftPct}%`,
              animation: animate
                ? `sl-row-bloom ${FEEL_MS.rowBloom}ms cubic-bezier(.25,1.4,.4,1) ${k * 45}ms both`
                : undefined,
            } as CSSProperties
          }
        >
          {[0, 1, 2, 3, 4].map((p) => (
            <ellipse
              key={p}
              cx="0"
              cy="-6"
              rx="3.4"
              ry="4.6"
              transform={`rotate(${p * 72})`}
              fill={k % 2 === 0 ? BLOOM_PETAL : BLOOM_PINK}
              stroke={INK}
              strokeWidth="1.4"
            />
          ))}
          <circle r="3.4" fill={BLOOM_HEART} stroke={INK} strokeWidth="1.2" />
        </svg>
      ))}
    </div>
  )
}
