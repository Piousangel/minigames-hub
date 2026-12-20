'use client'

/**
 * Snake 정원 그림(#272): 꽃·사과·결과 정원 지도. 정원 틀과 같은 갈색 잉크 외곽선 + 2톤 셀 셰이딩
 * (그림자 면 위에 왼쪽 위로 비킨 밝은 면을 얹어 오른쪽 아래에 그늘 테가 남는다). 에셋 파일 없이 SVG.
 */
import { useState, type CSSProperties } from 'react'
import { GRID, type Point } from '@/lib/games/snake/engine'
import { bloomScale } from './snakeFeel'

const INK = '#5b3a1e'
/** [꽃잎, 그늘, 가운데] — 먹은 순서대로 돌아가며 쓴다. */
const PALETTES: [string, string, string][] = [
  ['#ffa3b5', '#e0708a', '#ffd966'], // 분홍
  ['#c9b6f2', '#9b83d4', '#ffd966'], // 라벤더
  ['#ffb27a', '#e2844a', '#fff3dc'], // 살구
  ['#fff3dc', '#e9c99a', '#ffc933'], // 흰 데이지
  ['#ffd966', '#e0ad35', '#a0561b'], // 해바라기
]

const PETALS = 5
/** 지도 위 꽃 지름(칸 수). 한 칸(≈5px)이면 점으로 보여 2.4칸으로 크게 — 이웃 꽃과 겹치면 꽃밭처럼 보인다. */
const BLOOM = 2.4
const PETAL_GEOM = Array.from({ length: PETALS }, (_, i) => {
  const a = (i * 360) / PETALS
  const r = (a * Math.PI) / 180
  return { a, cx: 12 + 6.2 * Math.sin(r), cy: 12 - 6.2 * Math.cos(r) }
})

/** 24×24 좌표의 꽃 한 송이(<g>). */
export function FlowerShape({ palette = 0 }: { palette?: number }) {
  const [petal, shade, heart] = PALETTES[((palette % PALETTES.length) + PALETTES.length) % PALETTES.length]
  return (
    <g>
      {PETAL_GEOM.map((p, i) => (
        <ellipse key={`s${i}`} cx={p.cx} cy={p.cy} rx={4.1} ry={5.4} transform={`rotate(${p.a} ${p.cx} ${p.cy})`} fill={shade} stroke={INK} strokeWidth={1.5} />
      ))}
      {PETAL_GEOM.map((p, i) => (
        <ellipse key={`b${i}`} cx={p.cx - 0.75} cy={p.cy - 0.75} rx={2.9} ry={4.1} transform={`rotate(${p.a} ${p.cx - 0.75} ${p.cy - 0.75})`} fill={petal} />
      ))}
      <ellipse cx={10.6} cy={4.4} rx={0.9} ry={1.6} fill="#fffaf0" opacity={0.85} />
      <circle cx={12} cy={12} r={3.6} fill="#c98a25" stroke={INK} strokeWidth={1.4} />
      <circle cx={11.4} cy={11.4} r={2.5} fill={heart} />
      <circle cx={10.8} cy={10.7} r={0.7} fill="#fffaf0" opacity={0.9} />
    </g>
  )
}

/** 판 위 꽃 상자: 칸의 145%(가운데 맞춤) — 390에서 칸 88%(≈14px)는 점처럼 보였다(카드 780 D4). 이웃 칸으로 넘쳐 꽃밭처럼 겹친다. */
export const BUD_INSET = '-inset-[22.5%]'
/** 처음 필 때 튀는 꽃잎 수 */
const BURST = 6

/**
 * 판 위 먹은 자리 꽃. 꼬리가 비켜 처음 필 때(first)는 크게 톡 터지며 꽃잎 6장이 튀고 빛 고리가 퍼진다(카드 780 D4) —
 * 뱀이 다시 지나간 뒤 다시 필 때는 꽃만 톡. 빠른 연속 먹기(streak ≥ 1, 3초 내 2개 이상)면 꽃이 조금 더 크게 핀다(화면만, 저장 0).
 * first는 처음 붙을 때의 값만 쓴다(그 뒤 바뀌어도 진행 중인 연출을 끊지 않는다).
 * fresh=false(움직임 줄이기)면 정지 그림(배율 1).
 */
export function SnakeBud({ palette, fresh, first = false, streak = 0, testId }: { palette: number; fresh: boolean; first?: boolean; streak?: number; testId?: string }) {
  const [burst] = useState(first)
  const petal = PALETTES[((palette % PALETTES.length) + PALETTES.length) % PALETTES.length][0]
  const boom = fresh && burst
  const scale = fresh ? bloomScale(streak) : 1
  const spread = streak > 0 ? 25 : 22
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute ${BUD_INSET}`}
      style={scale > 1 ? { transform: `scale(${scale})` } : undefined}
    >
      <svg
        viewBox="0 0 24 24"
        data-testid={testId}
        data-first={boom ? '' : undefined}
        data-streak={streak > 0 ? String(streak) : undefined}
        className="h-full w-full overflow-visible"
      >
        <g className={fresh ? (boom ? 'snake-bloom-first' : 'anim-bloom') : undefined}>
          <FlowerShape palette={palette} />
        </g>
        {/* 꽃 위에 그린다 — 꽃이 1.32배로 부풀 때 그 밑에 깔려 안 보이지 않게(꽃잎은 꽃 밖 22~25단위 ≈ 1.3~1.5칸까지 튄다) */}
        {boom && (
          <g data-testid="snake-bloom-burst">
            <circle cx={12} cy={12} r={streak > 0 ? 10 : 9} fill="none" className="snake-bloom-ring stroke-garden-sun" strokeWidth={streak > 0 ? 2.8 : 2.4} />
            {Array.from({ length: BURST }, (_, i) => {
              const a = ((i + 0.5) / BURST) * Math.PI * 2 + palette
              const style = { '--dx': `${(Math.cos(a) * spread).toFixed(1)}px`, '--dy': `${(Math.sin(a) * spread).toFixed(1)}px`, '--rot': `${(i * 67) % 180}deg` } as CSSProperties
              return (
                <g key={i} transform="translate(12 12)">
                  <ellipse rx={2.7} ry={4.1} fill={petal} stroke={INK} strokeWidth={0.9} className="snake-bloom-petal" style={style} />
                </g>
              )
            })}
          </g>
        )}
      </svg>
    </span>
  )
}

/** 사과 한 알(24×24 좌표의 <g>) — 판 칸 사과와, 엔진이 먹었지만 화면 머리가 닿기 전 그 칸에 그려 두는 사과(SnakeFx)가 같이 쓴다. */
export function AppleShape() {
  return (
    <g>
      <path d="M12.4 7.6 C12.6 5.4 13.4 3.8 15 2.6" fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M13.6 5.2 C15.6 2.6 19.6 2.8 20.6 4.2 C18.8 6.6 15.6 6.8 13.6 5.2 Z" fill="#7cc26a" stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
      <path
        d="M12 7.4 C9 5.6 3.6 6.6 3.6 13 C3.6 18.6 7.4 22 10 22 C11 22 11.4 21.4 12 21.4 C12.6 21.4 13 22 14 22 C16.6 22 20.4 18.6 20.4 13 C20.4 6.6 15 5.6 12 7.4 Z"
        fill="#b3431f"
        stroke={INK}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <path
        d="M11.6 8.6 C9 7.2 5 8.2 5 13 C5 17.2 7.6 19.8 9.8 20.2 C14.6 19.6 18.4 16.6 18.6 12.4 C18.6 8.2 14.4 7.2 11.6 8.6 Z"
        fill="#e8643f"
      />
      <ellipse cx={7.9} cy={11.2} rx={1.3} ry={2.3} transform="rotate(25 7.9 11.2)" fill="#fff3dc" opacity={0.9} />
    </g>
  )
}

/** 판 위 사과(먹이). 둥근 몸 + 꼭지 + 잎, 셀 셰이딩. */
export function SnakeApple() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-full w-full overflow-visible">
      <AppleShape />
    </svg>
  )
}

/**
 * 결과 정원 지도: 이번 판에 먹은 칸마다 꽃이 핀 20×20 잔디. 마지막 뱀 자리는 옅은 길로.
 * animate=false(모션 줄이기)면 정지 그림.
 */
export function GardenMap({ blooms, trail, animate, size = 112 }: { blooms: Point[]; trail: Point[]; animate: boolean; size?: number }) {
  const pts = trail.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(' ')
  return (
    <svg
      viewBox={`-0.6 -0.6 ${GRID + 1.2} ${GRID + 1.2}`}
      width={size}
      height={size}
      role="img"
      aria-label={`Your garden: ${blooms.length} ${blooms.length === 1 ? 'flower' : 'flowers'}`}
      data-testid="snake-garden-map"
      data-blooms={blooms.length}
      className="shrink-0"
    >
      <defs>
        <pattern id="snake-lawn" width={2} height={2} patternUnits="userSpaceOnUse">
          <rect width={2} height={2} fill="#e6f2c8" />
          <rect width={1} height={1} fill="#d8eab4" />
          <rect x={1} y={1} width={1} height={1} fill="#d8eab4" />
        </pattern>
      </defs>
      <rect x={-0.3} y={-0.3} width={GRID + 0.6} height={GRID + 0.6} rx={1.6} fill="url(#snake-lawn)" stroke={INK} strokeWidth={0.6} />
      {trail.length > 1 && (
        <polyline points={pts} fill="none" stroke="#4f8a3c" strokeOpacity={0.45} strokeWidth={0.7} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {blooms.map((p, i) => {
        const style: CSSProperties | undefined = animate ? { animationDelay: `${Math.min(i * 70, 1400)}ms` } : undefined
        return (
          <g key={i} transform={`translate(${p.x + 0.5 - BLOOM / 2} ${p.y + 0.5 - BLOOM / 2}) scale(${BLOOM / 24})`}>
            <g data-testid="snake-garden-bloom" className={animate ? 'anim-bloom' : undefined} style={style}>
              <FlowerShape palette={i} />
            </g>
          </g>
        )
      })}
    </svg>
  )
}
