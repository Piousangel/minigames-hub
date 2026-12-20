/**
 * 정원 테트리스(#358) 판 장식 — 나무 화단 테두리를 타고 도는 덩굴(왼위·오른아래 모서리) + 작은 꽃.
 * 꽃담 정원 판(GardenBoard Frame)과 같은 결: 잉크 외곽선(#5b3a1e) + 잎 2톤. 장식이라 aria-hidden·pointer-events 없음.
 * 판 크기와 무관하게 모서리에 고정 크기로 붙는다(늘이지 않음 — 선 굵기·잎 모양 그대로).
 * 재료 블록 7종·흙 결·씨앗 고스트는 DOM 칸이 200개라 SVG 요소 대신 blockGardenArt의 CSS 배경(data URI)으로 그린다(카드 800 2차).
 */

const INK = '#5b3a1e'
const VINE = '#4f8a3c'

function Leaf({ x, y, a, s = 1 }: { x: number; y: number; a: number; s?: number }) {
  return (
    <ellipse cx={x} cy={y} rx={5 * s} ry={2.8 * s} transform={`rotate(${a} ${x} ${y})`} fill="#7cc26a" stroke={VINE} strokeWidth={1.3} />
  )
}

function Bloom({ x, y, r, col }: { x: number; y: number; r: number; col: string }) {
  return (
    <g>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={x} cy={y - r * 0.62} r={r * 0.55} transform={`rotate(${a} ${x} ${y})`} fill={col} stroke={INK} strokeWidth={1.1} />
      ))}
      <circle cx={x} cy={y} r={r * 0.42} fill="#ffc933" stroke={INK} strokeWidth={1} />
    </g>
  )
}

// 덩굴 한 가닥이 덮는 길이 — 판 최대(폭 260 · 높이 ≈ 540)보다 길게 그리고 판 테두리 밖은 잘라 낸다.
const RUN_X = 280
const RUN_Y = 560
const STEP = 28

/** 물결 덩굴 경로: 띠 가운데(≈6px)를 따라 STEP마다 ±1.8px 출렁(손그림 결). */
function wave(len: number, horiz: boolean) {
  let d = 'M6 6'
  for (let t = STEP; t <= len; t += STEP) {
    const o = (t / STEP) % 2 ? 4.2 : 7.8
    const m = t - STEP / 2
    d += horiz ? ` Q${m} ${o} ${t} 6` : ` Q${o} ${m} 6 ${t}`
  }
  return d
}

/** 한 모서리에서 두 변을 타고 끝까지 가는 덩굴(좌표: 판 바깥 모서리 기준). */
function CornerVine({ blooms }: { blooms: [number, number, string][] }) {
  const leaves: { x: number; y: number; a: number; s: number }[] = []
  for (let t = 20, k = 0; t < RUN_X; t += STEP, k++) leaves.push({ x: t, y: k % 2 ? 8.6 : 3.6, a: k % 2 ? 24 : -20, s: k % 3 === 2 ? 0.75 : 0.9 })
  for (let t = 22, k = 0; t < RUN_Y; t += STEP, k++) leaves.push({ x: k % 2 ? 8.6 : 3.6, y: t, a: k % 2 ? 110 : 68, s: k % 3 === 2 ? 0.75 : 0.9 })
  return (
    <svg width={RUN_X} height={RUN_Y} viewBox={`0 0 ${RUN_X} ${RUN_Y}`} fill="none" className="block" aria-hidden="true" focusable="false">
      <path d={wave(RUN_X, true)} stroke={VINE} strokeWidth={2.4} strokeLinecap="round" />
      <path d={wave(RUN_Y, false)} stroke={VINE} strokeWidth={2.4} strokeLinecap="round" />
      {leaves.map((l, i) => (
        <Leaf key={i} {...l} />
      ))}
      <Bloom x={8} y={8} r={7.5} col="#ff9d7a" />
      {blooms.map(([x, y, col], i) => (
        <Bloom key={i} x={x} y={y} r={4.6} col={col} />
      ))}
    </svg>
  )
}

/**
 * 화단 테두리 덩굴 — 판(relative) 안에 넣는다. 왼위 모서리 덩굴이 위·왼 변을, 오른아래(180° 돌림)가 아래·오른 변을 끝까지 탄다.
 * 판 테두리(3px)까지 덮고 바깥은 잘라 낸다(판 크기가 폰·데스크톱마다 달라도 네 변이 다 덮인다).
 */
export function BedVines() {
  return (
    <span className="fb-vines pointer-events-none absolute -inset-[3px] z-[2] overflow-hidden rounded-xl" aria-hidden="true">
      <span className="absolute left-0 top-0">
        <CornerVine blooms={[[76, 6, '#ffc6e0'], [150, 6, '#fff3dc'], [6, 96, '#ffc6e0'], [6, 210, '#fff3dc'], [6, 330, '#ff9d7a']]} />
      </span>
      <span className="absolute bottom-0 right-0 rotate-180">
        <CornerVine blooms={[[64, 6, '#fff3dc'], [134, 6, '#ffc6e0'], [6, 120, '#ff9d7a'], [6, 240, '#ffc6e0'], [6, 360, '#fff3dc']]} />
      </span>
    </span>
  )
}
