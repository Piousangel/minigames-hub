/**
 * Gomoku 그림(카드 828 2차 — 판·돌 겉모습). 화면에만 쓰인다: 엔진·CPU·승수·저장과 무관하다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 위에 놓인 '정원 흙 판' — 꿀빛 나무 틀(나뭇결·모서리 못) 안의 고운 흙 바닥,
 *   짙은 갈색 잉크 고랑(손으로 그은 듯 살짝 휜 15줄)과 화점 다섯. 흙 알갱이 점은 고정 배치(난수 없음)라 늘 같은 그림이다.
 * - 돌: 검은 돌 = 숯빛 조약돌, 흰 돌 = 크림 조개빛 조약돌. 둘 다 왼쪽 위 광택·아래 그림자로 둥글게 보이고, 흰 돌은 잉크 윤곽이 한 겹 있다.
 * - 색은 정원 토큰(--garden-*)을 먼저 쓰고, 토큰에 없는 나무·흙·돌 색만 여기 둔다.
 *
 * 대비(판 요소 ≥3:1 — 흙 바닥 가운데 SOIL_HI·가장자리 SOIL_LO 둘 다에 대해, gomokuFeel.test.ts가 잰다):
 * 검은 돌 면 3.40~3.79(테두리 4.14~4.61) · 흰 돌 면 3.56~3.97(테두리 3.11~3.47) · 고랑·화점 3.62~4.04 · 조준 줄(크림) 3.67~4.10 ·
 * 생각 중 이름표 글자(ink/cream) 9.24. 예전 네온 밤 판 위 검은 돌은 1.11~1.94였다.
 */
import { memo, type CSSProperties } from 'react'
import { EDGE_UNITS, boardUnits, petalBits } from './gomokuFeel'

/** 흙 바닥 가운데·가장자리(대비 계산 기준) */
export const SOIL_HI = '#a3754b'
export const SOIL_LO = '#9b6d44'
/** 나무 틀 위·아래 */
const WOOD_HI = '#dcae74'
const WOOD_LO = '#c28b52'
const WOOD_GRAIN = '#9c6a3c'
/** 고랑(격자)·화점 — 짙은 흙 잉크 */
export const FURROW = '#2e1c0c'

/** 돌 색: 광택(hi)·면(body — 돌 대부분)·테두리(rim — 바깥 가는 띠). 면·테두리 모두 흙 바닥과 ≥3:1 */
export const STONE = {
  black: { hi: '#6a625a', body: '#2a2420', rim: '#16120f' },
  white: { hi: '#ffffff', body: '#f7f0e2', rim: '#ece1ca' },
} as const

/** 돌 면 그림(배경) — 광택은 작은 원(16%)에서 면으로 빨리 넘어가 돌 대부분은 body 색이다 */
export function stoneBackground(color: 1 | 2): string {
  const c = color === 1 ? STONE.black : STONE.white
  return `radial-gradient(circle at 34% 28%, ${c.hi} 0%, ${c.body} 34%, ${c.body} 78%, ${c.rim} 100%)`
}

/** 돌 그림자·윤곽(box-shadow) — 아래로 떨어지는 그림자 + 흰 돌은 잉크 윤곽, 검은 돌은 아래 반사광 */
export function stoneShadow(color: 1 | 2): string {
  return color === 1
    ? '0 2px 0 rgba(46,28,12,0.5), 0 3px 6px rgba(46,28,12,0.35), inset 0 -2px 3px rgba(255,240,220,0.1)'
    : '0 2px 0 rgba(46,28,12,0.45), 0 3px 6px rgba(46,28,12,0.3), inset 0 0 0 1px rgba(58,36,16,0.5), inset 0 -2px 3px rgba(150,110,60,0.25)'
}

/** 고정 배치 흙 알갱이(가운데 흙 바닥 안) — 같은 수열이라 늘 같은 그림 */
const SPECKS = (() => {
  const n = boardUnits(15)
  let a = 0x2f6b4f
  const next = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0
    return a / 4294967296
  }
  return Array.from({ length: 130 }, (_, k) => ({
    x: +(0.45 + next() * (n - 0.9)).toFixed(3),
    y: +(0.45 + next() * (n - 0.9)).toFixed(3),
    r: +(0.025 + next() * 0.035).toFixed(3),
    light: k % 3 === 0,
  }))
})()

/** 판 틀 두께(그림 단위) */
const FRAME = 0.3

/** 손으로 그은 듯 살짝 휜 줄 하나(k번째, 가로면 h) — 휨은 줄 번호로 정해진 ±0.03칸 */
function furrowPath(k: number, size: number, horizontal: boolean): string {
  const a = EDGE_UNITS
  const b = EDGE_UNITS + size - 1
  const p = EDGE_UNITS + k
  const w1 = (((k * 13) % 7) - 3) / 100
  const w2 = (((k * 29 + 3) % 7) - 3) / 100
  const third = (size - 1) / 3
  return horizontal
    ? `M${a} ${p}C${(a + third).toFixed(2)} ${(p + w1).toFixed(3)} ${(b - third).toFixed(2)} ${(p + w2).toFixed(3)} ${b} ${p}`
    : `M${p} ${a}C${(p + w2).toFixed(3)} ${(a + third).toFixed(2)} ${(p + w1).toFixed(3)} ${(b - third).toFixed(2)} ${p} ${b}`
}

/** 화점(15줄 판: 3·7·11번 줄이 만나는 다섯 곳) */
function starPoints(size: number): [number, number][] {
  const q = Math.round((size - 1) / 4) - 1 // 15 → 3
  const m = (size - 1) / 2
  return [
    [q, q],
    [size - 1 - q, q],
    [m, m],
    [q, size - 1 - q],
    [size - 1 - q, size - 1 - q],
  ]
}

/** 판 바탕: 나무 틀·흙 바닥·고랑·화점. 판마다 같아서 한 번만 그린다(memo). */
export const BoardArt = memo(function BoardArt({ size }: { size: number }) {
  const n = boardUnits(size)
  const inner = n - 2 * FRAME
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" data-testid="gomoku-board-art">
      <defs>
        <linearGradient id="gm-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={WOOD_HI} />
          <stop offset="1" stopColor={WOOD_LO} />
        </linearGradient>
        <radialGradient id="gm-soil" cx="0.5" cy="0.45" r="0.72">
          <stop offset="0" stopColor={SOIL_HI} />
          <stop offset="1" stopColor={SOIL_LO} />
        </radialGradient>
      </defs>
      {/* 나무 틀 + 나뭇결 */}
      <rect x="0" y="0" width={n} height={n} rx="0.42" fill="url(#gm-wood)" />
      <g fill="none" stroke={WOOD_GRAIN} strokeWidth="0.028" strokeLinecap="round" opacity="0.55">
        <path d={`M0.5 0.1Q${n / 3} 0.16 ${n / 2} 0.09T${n - 0.5} 0.12`} />
        <path d={`M0.9 0.21Q${n / 3} 0.25 ${n * 0.6} 0.2T${n - 0.9} 0.22`} />
        <path d={`M0.5 ${n - 0.1}Q${n / 3} ${n - 0.16} ${n / 2} ${n - 0.09}T${n - 0.5} ${n - 0.12}`} />
        <path d={`M0.1 0.6Q0.16 ${n / 3} 0.09 ${n / 2}T0.12 ${n - 0.6}`} />
        <path d={`M${n - 0.1} 0.6Q${n - 0.16} ${n / 3} ${n - 0.09} ${n / 2}T${n - 0.12} ${n - 0.6}`} />
      </g>
      {/* 모서리 못 */}
      {[
        [0.15, 0.15],
        [n - 0.15, 0.15],
        [0.15, n - 0.15],
        [n - 0.15, n - 0.15],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="0.075" fill="#7a5636" />
          <circle cx={x - 0.02} cy={y - 0.025} r="0.025" fill="#f3d9aa" />
        </g>
      ))}
      {/* 흙 바닥 + 안쪽 그림자 띠 */}
      <rect x={FRAME} y={FRAME} width={inner} height={inner} rx="0.24" fill="url(#gm-soil)" stroke="var(--garden-ink-deep)" strokeWidth="0.05" />
      <rect x={FRAME + 0.05} y={FRAME + 0.05} width={inner - 0.1} height={inner - 0.1} rx="0.2" fill="none" stroke="rgba(46,28,12,0.18)" strokeWidth="0.09" />
      <g>
        {SPECKS.map((s, k) => (
          <circle key={k} cx={s.x} cy={s.y} r={s.r} fill={s.light ? '#c4976a' : '#7d5232'} opacity={s.light ? 0.45 : 0.4} />
        ))}
      </g>
      {/* 고랑(격자) — 바깥 줄은 조금 굵게 */}
      <g fill="none" stroke={FURROW} strokeLinecap="round" data-testid="gomoku-grid">
        {Array.from({ length: size }, (_, k) => (
          <path key={`h${k}`} d={furrowPath(k, size, true)} strokeWidth={k === 0 || k === size - 1 ? 0.08 : 0.05} />
        ))}
        {Array.from({ length: size }, (_, k) => (
          <path key={`v${k}`} d={furrowPath(k, size, false)} strokeWidth={k === 0 || k === size - 1 ? 0.08 : 0.05} />
        ))}
      </g>
      <g fill={FURROW}>
        {starPoints(size).map(([c, r]) => (
          <circle key={`${c}-${r}`} cx={EDGE_UNITS + c} cy={EDGE_UNITS + r} r="0.11" />
        ))}
      </g>
    </svg>
  )
})

/** 이긴 줄 색: 내 줄(2인용은 이긴 쪽) 해바라기, 컴퓨터 줄 산호. 아래에 짙은 잉크 띠를 깔아 흙·돌 어디서든 읽힌다 */
export const WIN_LINE = { mine: '#ffd966', cpu: '#ff8a6a', under: '#2e1c0c' } as const

/** 4갈래 반짝이(가운데 0,0 · 반지름 1) */
export const SPARKLE_PATH = 'M0 -1C0.12 -0.25 0.25 -0.12 1 0C0.25 0.12 0.12 0.25 0 1C-0.12 0.25 -0.25 0.12 -1 0C-0.25 -0.12 -0.12 -0.25 0 -1Z'

/** 꽃잎 하나(가운데 0,0 · 길이 0.6칸) */
const PETAL_PATH = 'M0 -0.3C0.2 -0.2 0.2 0.17 0 0.3C-0.2 0.17 -0.2 -0.2 0 -0.3Z'
const PETAL_FILL = ['#ff9ecb', '#ffd966', '#c9b6f2', '#fff3dc']

/** 내가 이긴 줄 둘레로 퍼지는 꽃잎(판 그림 단위, 줄 가운데 cx·cy). 움직임 줄이기면 그리지 않는다(부르는 쪽) */
export function PetalBurst({ cx, cy, delayMs, durMs }: { cx: number; cy: number; delayMs: number; durMs: number }) {
  return (
    <g data-fx="petals">
      {petalBits().map((p, k) => {
        const rad = (p.angle * Math.PI) / 180
        const x1 = cx + Math.cos(rad) * p.dist
        const y1 = cy + Math.sin(rad) * p.dist
        return (
          <path
            key={k}
            d={PETAL_PATH}
            fill={PETAL_FILL[k % PETAL_FILL.length]}
            stroke="#5b3a1e"
            strokeWidth="0.03"
            style={
              {
                '--x0': `${cx}px`,
                '--y0': `${cy}px`,
                '--x1': `${x1.toFixed(3)}px`,
                '--y1': `${y1.toFixed(3)}px`,
                '--rot': `${p.angle + 160}deg`,
                opacity: 0,
                animation: `gm-petal ${durMs}ms cubic-bezier(0.2,0.7,0.3,1) ${delayMs + p.delay}ms both`,
              } as CSSProperties
            }
          />
        )
      })}
    </g>
  )
}
