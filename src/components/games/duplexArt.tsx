/**
 * Duplex 그림(카드 826 2차 — '거울 연못 정원'). 화면에만 쓰인다: 엔진·레벨·별·저장과 무관하다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 위 잔디밭. 칸 = 밝은 흙길(바둑판 2톤), 벽 = 짙은 생울타리(잎 덩이·윤곽),
 *   얼음 = 연한 물빛 칸(흰 결·금), 한쪽 문 = 잉크 화살표. 판 가운데 거울 축 = 연못 수면 선(축이 바뀌면 선 모양도 바뀐다).
 * - You = 밀짚모자를 쓴 고슴도치 정원사(갈색), Echo = 수면에 비친 같은 고슴도치(물빛) — 그림 자체를 그 판의 거울 행렬로 뒤집는다.
 * - 목표 = 빈 화분(You 테라코타·Echo 물빛 유약), 꽃씨 = You 해바라기씨·Echo 물빛 씨앗. 다 풀면 화분에 꽃이 핀다.
 * - 흙 알갱이·잎 덩이 자리는 칸 번호로 정해진다(난수 없음) — 늘 같은 그림.
 *
 * 대비(판 요소 ≥3:1 — 흙길 두 톤 FLOOR·FLOOR_ALT와 얼음 ICE 모두에 대해, duplexFeel.test.ts가 잰다):
 * 생울타리 4.71~5.23(예전 벽 칸 1.25) · You 가시 5.88~6.53 · Echo 가시 4.03~4.47 · 화분 3.69~4.80 · 꽃씨 4.03~8.35 ·
 * 한쪽 문 화살표 7.52~8.35. 판 안 글자는 없다(결과 상자만 — 크림 위 ink).
 */
import { memo, type CSSProperties, type ReactNode } from 'react'
import type { Direction, GameState, MirrorMode } from '@/lib/games/duplex/engine'
import { DELTAS } from '@/lib/games/duplex/engine'
import { FEEL_MS, SECOND_BLOOM_MS, pondAxis, reflectVec, echoDirOf, petalBits } from './duplexFeel'

/** 판 자리(울타리 밖 잔디) */
export const LAWN = '#dbe7b5'
/** 흙길 — 밝은 칸·어두운 칸(바둑판) */
export const FLOOR = '#f6e8c6'
export const FLOOR_ALT = '#efdcb3'
/** 생울타리: 면·잎 무늬(장식)·윤곽 */
export const HEDGE = '#3d6a32'
const HEDGE_LEAF = '#5c9046'
export const HEDGE_EDGE = '#22401b'
/** 얼음 칸·금 */
export const ICE = '#d3ebf4'
export const ICE_LINE = '#3a7aa0'
/** 연못 수면(거울 축) 띠·윤곽 */
export const POND = '#a9d6ea'
export const POND_EDGE = '#3a7aa0'
/** 모드 칩(거울 그림) 바탕 */
export const POND_SOFT = '#e6f5fb'
/** 잉크 */
export const INK = '#5b3a1e'
export const INK_DEEP = '#3a2410'
const LEAF = '#4f8a3c'
const SPROUT_LEAF = '#7cc26a'
/** 해바라기 노랑(반짝이·도착 고리) */
const SUN = '#ffd966'

/** 고슴도치 색: 가시(대비 기준)·가시 결·얼굴·윤곽·모자 */
export const HOG = {
  you: { spine: '#6b4a2e', spineHi: '#9a7148', face: '#fbe1bb', edge: INK_DEEP, hat: '#ffd966' },
  echo: { spine: '#2f6f9a', spineHi: '#6aa6cc', face: '#dcf0f9', edge: '#153a55', hat: '#bfe3f2' },
} as const

/** 화분: 몸(대비 기준)·테·흙 구멍·윤곽 */
export const POT = {
  you: { body: '#b4532d', rim: '#d97a48', soil: '#5a3a22', edge: INK_DEEP },
  echo: { body: '#2c6a94', rim: '#5d9cc4', soil: '#1e3d52', edge: '#153a55' },
} as const

/** 꽃씨: 몸(대비 기준)·결 */
export const SEED = {
  you: { body: '#5b3a1e', stripe: '#f6e1b8' },
  echo: { body: '#2f6f9a', stripe: '#e6f5fb' },
} as const

/** 꽃: 꽃잎·가운데 */
export const BLOOM = {
  you: { petal: '#ffc933', heart: '#7a4a22' },
  echo: { petal: '#8fc7f0', heart: '#ffd966' },
} as const

export type Who = 'you' | 'echo'

/**
 * 종이 판 위 공용 글자(결과 줄 넛지 등)의 --neon-*: 판 안 기본값은 밤 판 기준 밝은 꽃색(예: amber #ffd966 — 크림 위 1.3:1)이라
 * 바깥 정원 틀과 같은 짙은 꽃색으로 되돌린다(globals.css main[data-world='garden'] 값과 같다, 이 게임 판만).
 */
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

/** 고정 배치 수열(칸 번호 → 0..1) */
function hash01(n: number): number {
  let a = (n * 2654435761) >>> 0
  a = (Math.imul(a ^ (a >>> 15), 2246822519) >>> 0) ^ (a >>> 13)
  return (a >>> 0) / 4294967296
}

/** 거울 축 물결 경로(판 그림 단위) — 선을 따라 수직으로 살짝 출렁인다 */
function wavyPath(x1: number, y1: number, x2: number, y2: number, amp = 0.05, wave = 0.55): string {
  const len = Math.hypot(x2 - x1, y2 - y1)
  const n = Math.max(8, Math.round(len * 8))
  const ux = (x2 - x1) / len
  const uy = (y2 - y1) / len
  const pts: string[] = []
  for (let k = 0; k <= n; k++) {
    const t = (k / n) * len
    const o = Math.sin((t / wave) * Math.PI * 2) * amp
    pts.push(`${(x1 + ux * t - uy * o).toFixed(3)} ${(y1 + uy * t + ux * o).toFixed(3)}`)
  }
  return `M${pts.join('L')}`
}

/** 판 바탕: 흙길·얼음·한쪽 문·연못 수면 선·생울타리. 레벨 모양이 같으면 다시 그리지 않는다(memo). */
export const BoardArt = memo(function BoardArt({
  width: w,
  height: h,
  walls,
  ice,
  arrows,
  mode,
}: Pick<GameState, 'width' | 'height' | 'walls' | 'ice' | 'arrows' | 'mode'>) {
  const cells: { r: number; c: number }[] = []
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) cells.push({ r, c })
  const isWall = (r: number, c: number) => r >= 0 && r < h && c >= 0 && c < w && walls[r][c]
  const axis = pondAxis(mode, w, h)
  const E = 0.07 // 울타리가 흙길 쪽으로 물러나는 틈
  // 수면 선은 판 바깥 끝(울타리 틈)까지 가지 않게 양 끝을 조금 줄인다
  const line =
    axis.kind === 'line'
      ? (() => {
          const len = Math.hypot(axis.x2 - axis.x1, axis.y2 - axis.y1)
          const t = (E * 2.5) / len
          return { x1: axis.x1 + (axis.x2 - axis.x1) * t, y1: axis.y1 + (axis.y2 - axis.y1) * t, x2: axis.x2 - (axis.x2 - axis.x1) * t, y2: axis.y2 - (axis.y2 - axis.y1) * t }
        })()
      : null
  const hedgeRect = (r: number, c: number) => {
    const x0 = c + (isWall(r, c - 1) ? 0 : E)
    const x1 = c + 1 - (isWall(r, c + 1) ? 0 : E)
    const y0 = r + (isWall(r - 1, c) ? 0 : E)
    const y1 = r + 1 - (isWall(r + 1, c) ? 0 : E)
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
  }
  const walled = cells.filter(({ r, c }) => walls[r][c])
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      data-testid="duplex-board-art"
    >
      {/* 흙길 + 바둑판 + 흙 알갱이 */}
      <rect x="0" y="0" width={w} height={h} fill={FLOOR} data-part="floor" />
      {cells
        .filter(({ r, c }) => !walls[r][c] && (r + c) % 2 === 1)
        .map(({ r, c }) => (
          <rect key={`a${r}-${c}`} x={c} y={r} width="1" height="1" fill={FLOOR_ALT} data-part="floor-alt" />
        ))}
      <g fill="#b98b5a" opacity="0.38">
        {cells
          .filter(({ r, c }) => !walls[r][c] && !ice[r][c])
          .flatMap(({ r, c }) =>
            [0, 1, 2].map((k) => {
              const seed = (r * 31 + c * 17) * 3 + k
              return <circle key={`s${r}-${c}-${k}`} cx={c + 0.15 + hash01(seed) * 0.7} cy={r + 0.15 + hash01(seed + 101) * 0.7} r={0.018 + hash01(seed + 7) * 0.02} />
            }),
          )}
      </g>
      {/* 얼음: 물빛 칸 + 흰 결 + 금 */}
      {cells
        .filter(({ r, c }) => ice[r][c])
        .map(({ r, c }) => (
          <g key={`i${r}-${c}`} data-part="ice">
            <rect x={c + 0.03} y={r + 0.03} width="0.94" height="0.94" rx="0.12" fill={ICE} stroke={ICE_LINE} strokeWidth="0.03" />
            <path d={`M${c + 0.2} ${r + 0.62}L${c + 0.52} ${r + 0.3}M${c + 0.42} ${r + 0.8}L${c + 0.78} ${r + 0.44}`} stroke="#ffffff" strokeWidth="0.07" strokeLinecap="round" />
            <path d={`M${c + 0.62} ${r + 0.16}l-0.08 0.14l0.1 0.08l-0.06 0.12`} fill="none" stroke={ICE_LINE} strokeWidth="0.025" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
      {/* 한쪽 문: 그 방향으로만 들어간다 */}
      {cells
        .filter(({ r, c }) => arrows[r][c])
        .map(({ r, c }) => {
          const d = DELTAS[arrows[r][c] as Direction]
          const cx = c + 0.5
          const cy = r + 0.5
          // 화살촉: 진행 방향 앞쪽 끝과 양 날개
          const tip = `${cx + d.col * 0.26} ${cy + d.row * 0.26}`
          const w1 = `${cx - d.col * 0.06 + d.row * 0.24} ${cy - d.row * 0.06 + d.col * 0.24}`
          const w2 = `${cx - d.col * 0.06 - d.row * 0.24} ${cy - d.row * 0.06 - d.col * 0.24}`
          return (
            <path key={`g${r}-${c}`} d={`M${w1}L${tip}L${w2}`} fill="none" stroke={INK} strokeWidth="0.09" strokeLinecap="round" strokeLinejoin="round" data-part="gate" />
          )
        })}
      {/* 연못 수면 선(거울 축) */}
      <g data-part="pond" data-axis={mode}>
        {line ? (
          <>
            <path d={wavyPath(line.x1, line.y1, line.x2, line.y2)} fill="none" stroke={POND_EDGE} strokeWidth="0.25" strokeLinecap="round" opacity="0.85" />
            <path d={wavyPath(line.x1, line.y1, line.x2, line.y2)} fill="none" stroke={POND} strokeWidth="0.18" strokeLinecap="round" />
            <path d={wavyPath(line.x1, line.y1, line.x2, line.y2)} fill="none" stroke="#ffffff" strokeWidth="0.035" strokeDasharray="0.16 0.22" strokeLinecap="round" opacity="0.9" />
          </>
        ) : axis.kind === 'point' ? (
          <>
            <circle cx={axis.cx} cy={axis.cy} r="0.3" fill={POND} stroke={POND_EDGE} strokeWidth="0.04" />
            <path
              d={`M${axis.cx} ${axis.cy}m-0.02 0a0.06 0.06 0 1 1 0.08 0.04a0.13 0.13 0 1 1 -0.2 -0.08a0.2 0.2 0 1 1 0.3 0.14`}
              fill="none"
              stroke="#ffffff"
              strokeWidth="0.035"
              strokeLinecap="round"
            />
          </>
        ) : null}
      </g>
      {/* 생울타리: 윤곽 → 면(이어진 칸 사이 이음매를 덮는다) → 잎 덩이 */}
      <g data-part="hedge-edge" fill={HEDGE_EDGE} stroke={HEDGE_EDGE} strokeWidth="0.1" strokeLinejoin="round">
        {walled.map(({ r, c }) => (
          <rect key={`e${r}-${c}`} {...hedgeRect(r, c)} rx="0.16" />
        ))}
      </g>
      <g data-part="hedge" fill={HEDGE}>
        {walled.map(({ r, c }) => (
          <rect key={`h${r}-${c}`} {...hedgeRect(r, c)} rx="0.16" />
        ))}
      </g>
      <g fill={HEDGE_LEAF}>
        {walled.flatMap(({ r, c }) =>
          [0, 1, 2].map((k) => {
            const seed = (r * 13 + c * 29) * 5 + k
            return <circle key={`l${r}-${c}-${k}`} cx={c + 0.22 + hash01(seed) * 0.56} cy={r + 0.2 + hash01(seed + 3) * 0.5} r={0.11 + hash01(seed + 5) * 0.05} />
          }),
        )}
      </g>
      <g fill="#86b86a" opacity="0.75">
        {walled.map(({ r, c }) => {
          const seed = r * 7 + c * 11
          return <circle key={`p${r}-${c}`} cx={c + 0.3 + hash01(seed) * 0.4} cy={r + 0.24 + hash01(seed + 9) * 0.3} r="0.05" />
        })}
      </g>
    </svg>
  )
})

/** 고슴도치 가시 등(오른쪽을 본다, 0..100) — 바깥 끝·안쪽 골을 번갈아 */
const SPINE_PATH = (() => {
  const cx = 44
  const cy = 62
  const rx = 33
  const ry = 31
  const n = 11
  const pts: string[] = []
  for (let k = 0; k <= n * 2; k++) {
    const t = ((170 - (k / (n * 2)) * 150) * Math.PI) / 180
    const rr = k % 2 === 0 ? 1.12 : 0.9
    pts.push(`${(cx + rx * rr * Math.cos(t)).toFixed(1)} ${(cy - ry * rr * Math.sin(t)).toFixed(1)}`)
  }
  return `M16 78L${pts.join('L')}L74 72Q46 90 16 78Z`
})()

/** 고슴도치(오른쪽을 본다). who: you = 갈색 정원사, echo = 물빛으로 비친 같은 고슴도치 */
export const Hedgehog = memo(function Hedgehog({ who }: { who: Who }) {
  const c = HOG[who]
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true" data-part="hog">
      <g stroke={c.edge} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        <ellipse cx="34" cy="86" rx="8" ry="5" fill={c.face} />
        <ellipse cx="62" cy="86" rx="8" ry="5" fill={c.face} />
        <path d={SPINE_PATH} fill={c.spine} data-part="body" />
        <path d="M30 50L24 41M42 45L40 35M54 47L57 38M24 64L15 60M36 60L30 54" fill="none" stroke={c.spineHi} strokeWidth="3" />
        <circle cx="61" cy="44" r="5.5" fill={c.face} />
        <path d="M58 42C74 40 88 50 92 62C88 72 74 78 60 76C52 66 52 50 58 42Z" fill={c.face} />
        <circle cx="91" cy="61" r="4.6" fill={c.edge} stroke="none" />
        <circle cx="73" cy="55" r="4.2" fill={c.edge} stroke="none" />
        <circle cx="74.4" cy="53.4" r="1.5" fill="#ffffff" stroke="none" />
        <circle cx="72" cy="67" r="4.5" fill="#f29a83" stroke="none" opacity="0.55" />
        {/* 밀짚모자(정원사) */}
        <ellipse cx="62" cy="37" rx="17" ry="4.6" fill={c.hat} />
        <path d="M51 37C51 27 56 23 62 23C69 23 73 28 73 37Z" fill={c.hat} />
        <path d="M51.6 32.5L72.4 32.5L72.7 36L51.3 36Z" fill={LEAF} strokeWidth="2" />
      </g>
    </svg>
  )
})

/** 화분 뒤쪽(토큰 아래): 테 + 흙 구멍 */
export function PotBack({ who }: { who: Who }) {
  const p = POT[who]
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" data-part="pot-back">
      <ellipse cx="50" cy="56" rx="35" ry="11" fill={p.rim} stroke={p.edge} strokeWidth="3" />
      <ellipse cx="50" cy="57" rx="27" ry="7" fill={p.soil} />
    </svg>
  )
}

/** 새싹 하나(화분 테 위, 0..100 좌표의 x) */
function Sprout({ x, fresh }: { x: number; fresh: boolean }) {
  return (
    <g data-part="sprout" style={fresh ? { transformOrigin: `${x}px 58px`, animation: `dux-sprout ${FEEL_MS.sprout}ms cubic-bezier(.3,1.6,.5,1) both` } : undefined}>
      <path d={`M${x} 60L${x} 47`} stroke={INK_DEEP} strokeWidth="2.6" strokeLinecap="round" />
      <path d={`M${x} 50C${x - 9} 50 ${x - 11} 42 ${x - 10} 40C${x - 3} 40 ${x} 45 ${x} 50Z`} fill={LEAF} stroke={INK_DEEP} strokeWidth="2" strokeLinejoin="round" />
      <path d={`M${x} 48C${x + 8} 48 ${x + 11} 40 ${x + 10} 37C${x + 3} 38 ${x} 42 ${x} 48Z`} fill="#7cc26a" stroke={INK_DEEP} strokeWidth="2" strokeLinejoin="round" />
    </g>
  )
}

const SPROUT_X = [70, 30, 50]

/**
 * 화분 앞쪽(토큰 위): 몸 + 앞 테. 고슴도치가 화분에 앉으면 아랫몸이 이 뒤로 숨는다.
 * lit = 제 화분에 앉음(해바라기 테) · sprouts = 주운 꽃씨 수만큼 새싹(freshSprout = 방금 하나 늘었음)
 */
export const PotFront = memo(function PotFront({ who, lit, sprouts, freshSprout }: { who: Who; lit: boolean; sprouts: number; freshSprout: boolean }) {
  const p = POT[who]
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" data-part="pot" data-lit={lit ? '' : undefined}>
      {SPROUT_X.slice(0, sprouts).map((x, k) => (
        <Sprout key={k} x={x} fresh={freshSprout && k === sprouts - 1} />
      ))}
      <path d="M16 56Q50 76 84 56L78 90Q50 99 22 90Z" fill={p.body} stroke={p.edge} strokeWidth="3" strokeLinejoin="round" data-part="pot-body" />
      <path d="M15 55Q50 77 85 55" fill="none" stroke={p.edge} strokeWidth="11" strokeLinecap="round" />
      <path d="M15 55Q50 77 85 55" fill="none" stroke={lit ? '#ffd966' : p.rim} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M28 74Q30 84 33 88" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
    </svg>
  )
})

/** 꽃씨(칸 가운데, 칸 폭의 34%) */
export function Seed({ who }: { who: Who }) {
  const c = SEED[who]
  return (
    <svg viewBox="0 0 40 40" className="pointer-events-none absolute left-1/2 top-1/2 h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2" aria-hidden="true" data-part="seed" data-who={who}>
      {who === 'you' ? (
        <g transform="rotate(-24 20 20)">
          <path d="M20 3C30 11 31 27 20 37C9 27 10 11 20 3Z" fill={c.body} stroke={INK_DEEP} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M20 9L20 31M14.5 13L15.5 28M25.5 13L24.5 28" stroke={c.stripe} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path d="M20 3C27 13 33 19 33 26C33 33 27 37 20 37C13 37 7 33 7 26C7 19 13 13 20 3Z" fill={c.body} stroke="#153a55" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M14 24C14 20 16 17 18 15" fill="none" stroke={c.stripe} strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
}

/** 꽃 한 송이(가운데 0,0 · 반지름 약 1) */
function Flower({ who }: { who: Who }) {
  const b = BLOOM[who]
  const petals = who === 'you' ? 12 : 5
  return (
    <>
      {Array.from({ length: petals }, (_, k) => (
        <ellipse
          key={k}
          cx="0"
          cy={who === 'you' ? -0.62 : -0.5}
          rx={who === 'you' ? 0.26 : 0.42}
          ry={who === 'you' ? 0.5 : 0.46}
          transform={`rotate(${(k * 360) / petals})`}
          fill={b.petal}
          stroke={INK_DEEP}
          strokeWidth="0.11"
        />
      ))}
      <circle r={who === 'you' ? 0.46 : 0.34} fill={b.heart} stroke={INK_DEEP} strokeWidth="0.11" />
      {who === 'you' && <circle r="0.2" cx="-0.1" cy="-0.1" fill="#9a6436" />}
    </>
  )
}

/** 화분에 피는 꽃 두 송이(푼 판) — 큰 꽃은 화분 위 칸까지 올라온다. animate가 없으면(움직임 줄이기) 다 핀 그림만 */
export function Bloom({ who, delayMs, animate }: { who: Who; delayMs: number; animate: boolean }) {
  const grow = (d: number): CSSProperties | undefined =>
    animate ? { transformOrigin: '50px 58px', animation: `dux-bloom ${FEEL_MS.bloom}ms cubic-bezier(.3,1.5,.5,1) ${delayMs + d}ms both` } : undefined
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" data-part="bloom">
      <g style={grow(SECOND_BLOOM_MS)}>
        <path d="M30 58C28 46 24 36 20 26" fill="none" stroke={INK_DEEP} strokeWidth="5.5" strokeLinecap="round" />
        <path d="M30 58C28 46 24 36 20 26" fill="none" stroke={LEAF} strokeWidth="2.8" strokeLinecap="round" />
        <g transform="translate(20 22) scale(13)">
          <Flower who={who} />
        </g>
      </g>
      <g style={grow(0)}>
        <path d="M70 58C72 40 74 18 74 -6" fill="none" stroke={INK_DEEP} strokeWidth="6.5" strokeLinecap="round" />
        <path d="M70 58C72 40 74 18 74 -6" fill="none" stroke={LEAF} strokeWidth="3.4" strokeLinecap="round" />
        <path d="M72 30C62 30 55 22 55 14C65 14 71 21 72 30Z" fill="#7cc26a" stroke={INK_DEEP} strokeWidth="2.4" strokeLinejoin="round" />
        <g transform="translate(74 -10) scale(21)">
          <Flower who={who} />
        </g>
      </g>
    </svg>
  )
}

/** 꽃잎 흩날림(화분 칸 기준). 움직임 줄이기면 부르지 않는다 */
export function PetalBurst({ who, delayMs }: { who: Who; delayMs: number }) {
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" data-fx="petals">
      {petalBits().map((p, k) => {
        const rad = (p.angle * Math.PI) / 180
        return (
          <ellipse
            key={k}
            cx="74"
            cy="-10"
            rx="4.5"
            ry="7.5"
            fill={k % 2 ? BLOOM[who].petal : '#ff9ecb'}
            stroke={INK_DEEP}
            strokeWidth="1.6"
            style={
              {
                '--dx': `${(Math.cos(rad) * p.dist * 100).toFixed(1)}px`,
                '--dy': `${(Math.sin(rad) * p.dist * 100).toFixed(1)}px`,
                transformBox: 'fill-box',
                transformOrigin: 'center',
                opacity: 0,
                animation: `dux-petal ${FEEL_MS.petals}ms cubic-bezier(.2,.7,.3,1) ${delayMs + p.delay}ms both`,
              } as CSSProperties
            }
          />
        )
      })}
    </svg>
  )
}

/** 작은 화살표(24 단위 상자 안, 가운데 cx·cy, 길이 len) */
function Arrow({ dir, cx, cy, len, color, width }: { dir: Direction; cx: number; cy: number; len: number; color: string; width: number }) {
  const d = DELTAS[dir]
  const x1 = cx - (d.col * len) / 2
  const y1 = cy - (d.row * len) / 2
  const x2 = cx + (d.col * len) / 2
  const y2 = cy + (d.row * len) / 2
  const hx = len * 0.38
  return (
    <path
      d={`M${x1} ${y1}L${x2} ${y2}M${x2 - d.col * hx + d.row * hx} ${y2 - d.row * hx + d.col * hx}L${x2} ${y2}L${x2 - d.col * hx - d.row * hx} ${y2 - d.row * hx - d.col * hx}`}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

/** 방향 패드 그림: 큰 갈색 화살표 = You가 가는 쪽, 오른쪽 아래 작은 물빛 화살표 = 같은 누름에 Echo가 가는 쪽 */
export const DpadGlyph = memo(function DpadGlyph({ dir, mode }: { dir: Direction; mode: MirrorMode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true" data-part="dpad-glyph" data-echo={echoDirOf(mode, dir)}>
      <Arrow dir={dir} cx={10} cy={10} len={11} color={INK} width={2.8} />
      <circle cx="18.5" cy="18.5" r="5.2" fill="#e6f5fb" stroke={HOG.echo.edge} strokeWidth="1.2" />
      <Arrow dir={echoDirOf(mode, dir)} cx={18.5} cy={18.5} len={5.4} color={HOG.echo.edge} width={1.8} />
    </svg>
  )
})

/** 모드 칩 그림: 연못 선 + 같은 한 번 누름에 You(갈색 점)·선 건너편 Echo(물빛 점)가 가는 쪽 */
export const MirrorKey = memo(function MirrorKey({ mode }: { mode: MirrorMode }) {
  const S = 24
  const axis = pondAxis(mode, S, S)
  // You 자리(가운데 기준)와 보여 줄 누름: 세로 거울은 위아래가 뒤집히므로 '아래', 나머지는 '오른쪽'
  const you: [number, number] =
    mode === 'horizontal' ? [-10, 0] : mode === 'vertical' ? [0, -10] : mode === 'diagonal' ? [6, -8] : [-9, -6]
  const press: Direction = mode === 'vertical' ? 'down' : 'right'
  const echo = reflectVec(mode, you[0], you[1])
  const ex = echoDirOf(mode, press)
  const dot = (p: readonly number[], dir: Direction, fill: string) => (
    <>
      <circle cx={12 + p[0]} cy={12 + p[1]} r="2.6" fill={fill} />
      <Arrow dir={dir} cx={12 + p[0] + DELTAS[dir].col * 5.5} cy={12 + p[1] + DELTAS[dir].row * 5.5} len={4} color={fill} width={2} />
    </>
  )
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="h-6 w-6 shrink-0 overflow-visible" aria-hidden="true" data-part="mirror-key">
      {axis.kind === 'line' ? (
        <path d={`M${axis.x1} ${axis.y1}L${axis.x2} ${axis.y2}`} stroke={POND_EDGE} strokeWidth="2" strokeDasharray="3 2" strokeLinecap="round" />
      ) : (
        <circle cx={axis.cx} cy={axis.cy} r="2.4" fill={POND} stroke={POND_EDGE} strokeWidth="1.4" />
      )}
      {dot(you, press, HOG.you.spine)}
      {dot(echo, ex, HOG.echo.spine)}
    </svg>
  )
})

/** 판 자리 잔디의 풀포기·작은 꽃(고정 자리, 판 그림 뒤) — 짧은 판(7×3 등) 둘레가 빈 초록 띠로 보이지 않게 */
const TUFTS: { x: number; y: number; flower?: string }[] = [
  { x: 5, y: 7 },
  { x: 22, y: 4, flower: '#ff9ecb' },
  { x: 47, y: 6 },
  { x: 74, y: 3 },
  { x: 92, y: 9, flower: '#ffd966' },
  { x: 8, y: 90, flower: '#c9b6f2' },
  { x: 33, y: 94 },
  { x: 60, y: 91, flower: '#ff9ecb' },
  { x: 86, y: 94 },
]
export const LawnDecor = memo(function LawnDecor() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl" aria-hidden="true" data-part="lawn">
      {TUFTS.map((t, k) => (
        <svg key={k} viewBox="0 0 20 14" className="absolute h-3.5 w-5 -translate-x-1/2 -translate-y-1/2" style={{ left: `${t.x}%`, top: `${t.y}%` }}>
          <path d="M3 13C4 8 3 5 1 3M8 13C8 8 9 4 10 1M13 13C12 9 14 6 17 4" fill="none" stroke="#6f9b4f" strokeWidth="1.8" strokeLinecap="round" />
          {t.flower && <circle cx="10" cy="2.5" r="2.4" fill={t.flower} stroke={INK} strokeWidth="0.9" />}
        </svg>
      ))}
    </div>
  )
})

/** 칸 하나 크기의 절대 상자(판 그림 위 겹침 층에서 쓴다) */
export function CellBox({ row, col, w, h, children, className = '', style, ...rest }: { row: number; col: number; w: number; h: number; children?: ReactNode; className?: string; style?: CSSProperties } & Record<`data-${string}`, string | undefined>) {
  return (
    <div
      className={`pointer-events-none absolute ${className}`}
      style={{ left: `${(col / w) * 100}%`, top: `${(row / h) * 100}%`, width: `${100 / w}%`, height: `${100 / h}%`, ...style }}
      {...rest}
    >
      {children}
    </div>
  )
}

/** 고슴도치 발밑: You는 그림자, Echo는 물비친 물결(연못 건너편 거울 그림이라는 표시) */
export const TokenShadow = memo(function TokenShadow({ who }: { who: Who }) {
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
      {who === 'you' ? (
        <ellipse cx="50" cy="91" rx="30" ry="5" fill="rgb(58 36 16 / 0.22)" />
      ) : (
        <g fill="none" stroke={POND_EDGE} strokeWidth="2.6" strokeLinecap="round" opacity="0.75">
          <ellipse cx="50" cy="91" rx="30" ry="5" />
          <path d="M28 97Q50 101 72 97" />
        </g>
      )}
    </svg>
  )
})

// 카드 826 2차: 판 위 연출은 SVG 안쪽이 아니라 바깥 HTML 상자를 움직인다(transform·opacity만 — 합성 단계에서 돌아 연타 중 메인 스레드를 덜 쓴다)

/** 막힌 쪽이 코를 박은 자리(칸 가장자리)의 '톡' 별 */
export function BumpMark({ dir }: { dir: Direction }) {
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]
  const x = 50 + d[0] * 44
  const y = 50 + d[1] * 44
  // 벽을 따라(진행 방향에 수직) 양옆으로 튀는 짧은 선 두 개 + 작은 네 갈래 별
  const px = d[1]
  const py = -d[0]
  return (
    <div className="dux-poof absolute inset-0" style={{ transformOrigin: `${x}% ${y}%` }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <g stroke={INK_DEEP} strokeWidth="4" strokeLinecap="round" fill={SUN}>
          <path d={`M${x + px * 14 - d[0] * 4} ${y + py * 14 - d[1] * 4}L${x + px * 24 - d[0] * 12} ${y + py * 24 - d[1] * 12}`} />
          <path d={`M${x - px * 14 - d[0] * 4} ${y - py * 14 - d[1] * 4}L${x - px * 24 - d[0] * 12} ${y - py * 24 - d[1] * 12}`} />
          <path
            d={`M${x} ${y - 10}C${x + 1.5} ${y - 3} ${x + 3} ${y - 1.5} ${x + 10} ${y}C${x + 3} ${y + 1.5} ${x + 1.5} ${y + 3} ${x} ${y + 10}C${x - 1.5} ${y + 3} ${x - 3} ${y + 1.5} ${x - 10} ${y}C${x - 3} ${y - 1.5} ${x - 1.5} ${y - 3} ${x} ${y - 10}Z`}
            strokeWidth="2.6"
          />
        </g>
      </svg>
    </div>
  )
}

/** 꽃씨를 주운 자리: 고리 + 잎 네 장이 튄다 */
export function SeedBurst({ who }: { who: Who }) {
  const color = who === 'you' ? SPROUT_LEAF : BLOOM.echo.petal
  return (
    <>
      <div className="dux-seed-ring absolute inset-0">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <circle cx="50" cy="50" r="20" fill="none" stroke={HOG[who].edge} strokeWidth="4" />
        </svg>
      </div>
      <div className="dux-seed-leaf absolute inset-0">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          {[0, 1, 2, 3].map((k) => (
            <ellipse key={k} cx="50" cy="26" rx="5" ry="9" fill={color} stroke={INK_DEEP} strokeWidth="2.2" transform={`rotate(${k * 90 + 45} 50 50)`} />
          ))}
        </svg>
      </div>
    </>
  )
}

const TWINKLES: [number, number][] = [
  [16, 30],
  [86, 26],
  [50, 8],
]
/** 제 화분에 새로 앉았을 때: 해바라기 고리 + 반짝이 */
export function ArriveFx() {
  return (
    <div className="absolute inset-0" data-fx="arrive">
      <div className="dux-arrive absolute inset-0" style={{ transformOrigin: '50% 62%' }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <ellipse cx="50" cy="62" rx="40" ry="16" fill="none" stroke={INK_DEEP} strokeWidth="7" />
          <ellipse cx="50" cy="62" rx="40" ry="16" fill="none" stroke={SUN} strokeWidth="4" />
        </svg>
      </div>
      {TWINKLES.map(([x, y], k) => (
        <div
          key={k}
          className="dux-twinkle absolute h-[18%] w-[18%] -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${k * 60}ms` }}
        >
          <svg viewBox="-10 -10 20 20" className="h-full w-full overflow-visible" aria-hidden="true">
            <path d="M0 -8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2 -2Z" fill={SUN} stroke={INK_DEEP} strokeWidth="2" />
          </svg>
        </div>
      ))}
    </div>
  )
}
