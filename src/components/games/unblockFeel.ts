/**
 * Unblock 손맛·보상 연출(카드 769). 화면에만 쓰인다 — 엔진(src/lib/games/unblock)·수 세기·꽃 평가·par·데일리 판·
 * 저장 키·공유 문구와 무관하다. 엔진 값은 읽기만 하고(Block 배열을 바꾸지 않는다), 돌려주는 것은 화면 좌표·시각·소리 이름뿐.
 *
 * - 푸는 순간(D1): 문이 열리고 보미가 잔상을 남기며 날아 나간다 → 문에서 꽃잎이 터지고 → 보미가 지나온 길 3칸에
 *   평가만큼 꽃이 차례로 핀다(나머지는 봉오리) → 최소 수면 반짝이와 높은 음 하나 더 → RESULT_DELAY_MS에 결과 창.
 * - 착지·막힘(D3): 놓은 조각이 놓은 자리에서 칸으로 붙으며 1.5px 넘쳤다 돌아오고, 벽·조각에 눌러 놓으면 2px 튕기며
 *   닿은 곳에 먼지와 재질별 '툭' 소리.
 * - 진동(D4): 칸에 붙을 때·막힐 때·풀었을 때. 기기가 지원할 때만(음소거와 별개).
 * - 움직임 줄이기: 움직이는 연출(문 열림·날아가기·꽃잎·꽃 피기·반동·먼지)은 끄고, 정보(길 꽃 수·소리·진동)는 남긴다.
 */
import { EXIT_ROW, GRID, type Block, type PieceKind, pieceKind } from '@/lib/games/unblock/engine'
import type { SoundName } from '@/lib/sound/useGameSound'

// ── 결과 창 지연 ──
/** 마지막 수에서 결과 창까지(ms). 그동안 판 위 탈출·꽃을 본다(카드 769 수락 기준 ≥ 900). */
export const RESULT_DELAY_MS = 1000
/** 결과 창이 뜬 뒤 버튼이 입력을 받기까지(ms) — 마지막 탭이 'Next level'에 꽂히지 않게 */
export const RESULT_ARM_MS = 250
/** 결과 창 상자를 판 위 이 높이(판 폭 대비)부터 — 출구 줄(EXIT_ROW) 꽃 머리까지는 보이게. 상자는 판 아래로 넘칠 수 있다. */
export const RESULT_PEEK = `${Math.round(((EXIT_ROW + 0.55) / GRID) * 100)}%`

/**
 * 판을 푼 뒤 결과 창 예약. RESULT_DELAY_MS 전에는 onShow를 부르지 않고, 그 뒤 RESULT_ARM_MS에 onArm.
 * 돌려준 함수로 취소한다 — 지연 중 Reset·다음 판·레벨 바꾸기·Daily 전환이면 늦게 뜨는 창이 새 판을 덮지 않게.
 */
export function scheduleResult(onShow: () => void, onArm: () => void): () => void {
  const a = setTimeout(onShow, RESULT_DELAY_MS)
  const b = setTimeout(onArm, RESULT_DELAY_MS + RESULT_ARM_MS)
  return () => {
    clearTimeout(a)
    clearTimeout(b)
  }
}

// ── 탈출 타임라인(마지막 수 = 0ms) ──
/** 문짝이 열리는 시간 */
export const GATE_OPEN_MS = 200
/** 보미가 출발하기 전 멈춤(문이 먼저 열린다) */
export const ESCAPE_DELAY_MS = 70
export const ESCAPE_MS = 460
/** 앞이 살짝 뒤로 당겼다(-) 내달리는 곡선 — 날기 전 준비 동작 */
export const ESCAPE_EASE = 'cubic-bezier(.45,-0.3,.8,.45)'
/** 보미가 문 밖 위로 날아가는 끝 모습. 시작 transform(translateX(var(--ub-off)))과 앞 함수가 같아 그대로 보간된다. */
export const ESCAPE_TRANSFORM = 'translateX(175%) translateY(-14%) rotate(-8deg)'
/** 보미 탈출 transition. slideIn = 탭·키보드로 푼 수(칸까지 미끄러진 뒤 날아감). 끌어서 푼 수는 이미 손가락 밑이라 미끄럼 없음. */
export function escapeTransition(slideIn: boolean): string {
  const fly = `transform ${ESCAPE_MS}ms ${ESCAPE_EASE} ${ESCAPE_DELAY_MS + (slideIn ? 80 : 0)}ms, opacity 200ms ease ${ESCAPE_DELAY_MS + 340}ms`
  return slideIn ? `left .14s cubic-bezier(.2,.8,.3,1), ${fly}` : fly
}
/** 날갯짓 잔상 2개: 보미를 이만큼 늦게 따라가며 옅어진다 */
export const GHOSTS = [
  { lag: 45, alpha: 0.42 },
  { lag: 95, alpha: 0.22 },
] as const
/** 보미가 문을 지나는 때 — 문에서 꽃잎이 터진다 */
export const BURST_MS = 300
export const BURST_LIFE_MS = 560
/** 길 꽃이 피는 시각(왼쪽 → 문 쪽, 보미가 간 순서) */
export const BLOOM_MS = [520, 660, 800] as const
/** 핀 꽃마다 오르는 음(장조 1·3·5도 — 예전 덮개 차임과 같은 음) */
export const BLOOM_PITCH = [1, 1.26, 1.5] as const
/** 최소 수(꽃 3): 마지막 꽃 뒤 반짝이 + 한 옥타브 위 '반짝' 소리 */
export const PERFECT_MS = 900
export const PERFECT_SOUND: { name: SoundName; pitch: number } = { name: 'merge', pitch: 2 }

export interface PathBloom {
  row: number
  col: number
  /** 핀 꽃(평가 수만큼) / 봉오리 */
  open: boolean
  /** 피는 시각(ms, 마지막 수 기준) */
  at: number
}

/**
 * 판 위 길 꽃 자리: 출구 줄에서 문 쪽 3칸(보미가 마지막 수에 지나왔거나 서 있던 칸 — 푼 순간 다른 조각이 없다).
 * 왼쪽부터 평가 수만큼 핀 꽃, 나머지는 봉오리. 표시만 — 평가는 엔진 bloomRating이 정한 값을 받는다.
 * 방어: 다른 조각이 있는 칸은 건너뛰고 그 왼쪽 빈 칸을 쓴다.
 */
export function pathBlooms(blocks: readonly Block[], rating: number): PathBloom[] {
  const taken = new Set<number>()
  for (const b of blocks) {
    if (b.target) continue
    for (let i = 0; i < b.len; i++) {
      const r = b.dir === 'v' ? b.row + i : b.row
      const c = b.dir === 'h' ? b.col + i : b.col
      if (r === EXIT_ROW) taken.add(c)
    }
  }
  const cols: number[] = []
  for (let c = GRID - 1; c >= 0 && cols.length < 3; c--) if (!taken.has(c)) cols.unshift(c)
  return cols.map((col, i) => ({ row: EXIT_ROW, col, open: i < rating, at: BLOOM_MS[i] }))
}

// 판 위 노랑은 보미 몫(카드 360) — 꽃잎은 분홍·코랄·하늘·크림.
const PETAL_COLORS = ['#f7b2c4', '#e8607a', '#8fa8ee', '#fff3dc']
const PERFECT_COLORS = ['#fff3b0', '#f7b2c4', '#ffffff']

export interface Petal {
  /** 문(출구 줄 오른쪽 끝)에서의 이동(칸 단위, 화면 y는 아래가 +) */
  dx: number
  dy: number
  rot: number
  /** 칸 대비 크기 */
  size: number
  color: string
  delay: number
}

/**
 * 문에서 터지는 꽃잎(결정적 — 같은 입력이면 같은 값). 판 안쪽(왼쪽 반원)과 위아래로만 튄다:
 * 판을 싼 줄이 가로로 잘라(overflow-x-clip) 오른쪽으로 튀면 잘린 선이 보이기 때문.
 */
export function gatePetals(perfect: boolean): Petal[] {
  const n = perfect ? 16 : 10
  const out: Petal[] = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const ang = ((100 + t * 160) * Math.PI) / 180 // 100°(위) → 180°(판 쪽) → 260°(아래)
    const dist = 0.9 + ((i * 37) % 7) / 10 + (perfect ? 0.3 : 0)
    const pal = perfect && i % 3 === 0 ? PERFECT_COLORS : PETAL_COLORS
    out.push({
      dx: Math.cos(ang) * dist,
      dy: -Math.sin(ang) * dist * 0.8 + 0.25, // 끝에 살짝 떨어진다
      rot: ((i * 73) % 300) - 150,
      size: 0.22 + ((i * 29) % 5) / 40,
      color: pal[i % pal.length],
      delay: (i % 4) * 18,
    })
  }
  return out
}

// ── 착지·막힘 ──
/** 놓은 조각이 칸에 붙는 시간 */
export const LAND_MS = 110
/** 붙을 때 이동 방향으로 넘쳤다 돌아오는 거리 */
export const LAND_OVERSHOOT_PX = 1.5
/** 벽·조각에 눌러 놓았을 때 튕겨 나오는 거리·시간 */
export const RECOIL_PX = 2
export const RECOIL_MS = 140
/** 합법 끝을 이만큼(px) 넘겨 끈 채 놓으면 '막힌 쪽으로 눌렀다' */
export const PRESS_PX = 3

export type Obstacle = PieceKind | 'wall' | 'bee'

export interface Contact {
  /** 누른 방향(축 기준 +1 = 오른쪽·아래) */
  sign: 1 | -1
  obstacle: Obstacle
  /** 닿은 곳(판 대비 0..1) */
  x: number
  y: number
}

/** 조각 id가 sign 쪽 끝에서 닿는 것(그 칸의 조각 재질, 판 밖이면 벽)과 닿은 점. blocks는 읽기만 한다. */
export function contactAt(blocks: readonly Block[], id: string, sign: 1 | -1): Contact | null {
  const b = blocks.find((x) => x.id === id)
  if (!b) return null
  const lead = sign > 0 ? b.len : -1 // 앞 칸(조각 시작 칸 기준)
  const r = b.dir === 'v' ? b.row + lead : b.row
  const c = b.dir === 'h' ? b.col + lead : b.col
  let obstacle: Obstacle = 'wall'
  if (r >= 0 && r < GRID && c >= 0 && c < GRID) {
    const hit = blocks.find(
      (o) => o.id !== id && (o.dir === 'h' ? o.row === r && c >= o.col && c < o.col + o.len : o.col === c && r >= o.row && r < o.row + o.len),
    )
    obstacle = hit ? (hit.target ? 'bee' : pieceKind(hit.id)) : 'wall'
  }
  const edge = sign > 0 ? (b.dir === 'h' ? b.col : b.row) + b.len : b.dir === 'h' ? b.col : b.row
  return b.dir === 'h'
    ? { sign, obstacle, x: edge / GRID, y: (b.row + 0.5) / GRID }
    : { sign, obstacle, x: (b.col + 0.5) / GRID, y: edge / GRID }
}

/**
 * 놓는 순간 막힌 쪽으로 눌렀는가. raw = 끈 거리(px), [minPx, maxPx] = 합법 범위. 눌렀으면 이동 뒤 판(blocksAfter)에서
 * 그 쪽 끝이 닿은 것. 합법 범위 안에서 놓았으면 null(그냥 칸에 붙는다).
 */
export function pressContact(blocksAfter: readonly Block[], id: string, raw: number, minPx: number, maxPx: number): Contact | null {
  if (raw > maxPx + PRESS_PX) return contactAt(blocksAfter, id, 1)
  if (raw < minPx - PRESS_PX) return contactAt(blocksAfter, id, -1)
  return null
}

/** 닿은 재질 → '툭' 소리. 공용 useGameSound의 기존 소리만 쓴다(새 소리·새 키 0): 덤불은 부드럽게, 통나무·벽은 낮게, 꽃 판자는 짧게. */
export function bumpSound(o: Obstacle): SoundName {
  switch (o) {
    case 'hedge':
    case 'bee':
      return 'mismatch'
    case 'crate':
      return 'flip'
    default:
      return 'move'
  }
}

/**
 * 놓은 조각의 화면 오프셋 키프레임(px, 축 방향): 놓은 자리(fromPx = 보이던 오프셋 − 새 칸까지 거리) → 넘침/튕김 → 0.
 * 눌러 놓았으면(pressSign) 닿은 쪽 반대로 RECOIL_PX 튕기고, 아니면 이동 방향(moveSign)으로 LAND_OVERSHOOT_PX 넘친다.
 */
export function landFrames(fromPx: number, moveSign: 1 | -1, pressSign: 1 | -1 | 0): number[] {
  const mid = pressSign ? -RECOIL_PX * pressSign : LAND_OVERSHOOT_PX * moveSign
  return [round1(fromPx), mid, 0]
}

const round1 = (n: number) => Math.round(n * 10) / 10

type Animatable = Pick<HTMLElement, 'animate'>

/** 조각 착지·튕김(Web Animations). el.animate가 없으면(구형·jsdom) 아무것도 안 한다 — CSS 변수 오프셋은 이미 0. */
export function animateLand(el: Animatable | null | undefined, axis: 'h' | 'v', frames: number[], ms: number): void {
  if (!el || typeof el.animate !== 'function') return
  const fn = axis === 'h' ? 'translateX' : 'translateY'
  el.animate(
    frames.map((px, i) => ({ transform: `${fn}(${px}px)`, offset: i === 0 ? 0 : i === frames.length - 1 ? 1 : 0.62 })),
    { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' },
  )
}

// ── 먼지 ──
// 잔디·흙길 위에서 읽히게 밝은 톤 + 잉크 테두리
const DUST_COLORS: Record<Obstacle, string> = {
  hedge: '#8fd16c',
  oak: '#f0cf98',
  birch: '#fffaf0',
  crate: '#f3c088',
  wall: '#fff3dc',
  bee: '#fff3dc',
}
export const DUST_MS = 360
const DUST = [
  { along: -0.45, across: -1.1, size: 9 },
  { along: -0.85, across: -0.65, size: 7 },
  { along: -1.05, across: -0.15, size: 8 },
  { along: -1, across: 0.35, size: 6 },
  { along: -0.8, across: 0.8, size: 8 },
  { along: -0.4, across: 1.15, size: 10 },
  { along: -0.6, across: 0.05, size: 5 },
]

/** 먼지 한 알의 끝 위치(px, 닿은 점 기준). 눌린 쪽 반대로 튀고 축에 수직으로 퍼진다. */
export function dustOffsets(axis: 'h' | 'v', sign: 1 | -1, cellPx: number): { x: number; y: number; size: number }[] {
  const k = cellPx * 0.32
  return DUST.map((d) => {
    const a = d.along * k * sign
    const b = d.across * k
    return axis === 'h' ? { x: a, y: b, size: d.size } : { x: b, y: a, size: d.size }
  })
}

/**
 * 닿은 점에 먼지 한 번(작은 동그라미 7개가 퍼지며 사라진다). layer = React가 자식을 그리지 않는 빈 칸(판 위 absolute inset-0).
 * 끝나면 스스로 지운다. el.animate가 없으면 아무것도 안 한다.
 */
export function spawnDust(layer: HTMLElement | null, c: Contact, axis: 'h' | 'v'): void {
  if (!layer || typeof layer.animate !== 'function') return
  const cellPx = layer.getBoundingClientRect().width / GRID
  const color = DUST_COLORS[c.obstacle]
  for (const d of dustOffsets(axis, c.sign, cellPx)) {
    const s = document.createElement('span')
    s.style.cssText = `position:absolute;left:${c.x * 100}%;top:${c.y * 100}%;width:${d.size}px;height:${d.size}px;margin:${-d.size / 2}px 0 0 ${-d.size / 2}px;border-radius:50%;background:${color};border:1.5px solid rgba(91,58,30,.7)`
    layer.appendChild(s)
    const a = s.animate(
      [
        { transform: 'translate(0,0) scale(.4)', opacity: 0.95 },
        { transform: `translate(${d.x}px,${d.y}px) scale(1)`, opacity: 0 },
      ],
      { duration: DUST_MS, easing: 'cubic-bezier(.2,.8,.4,1)', fill: 'forwards' },
    )
    a.onfinish = () => s.remove()
  }
}

// ── 진동(D4) ──
/** 칸에 붙을 때 · 막힐 때 · 풀었을 때(ms 또는 패턴). 새 저장 키 0. */
export const BUZZ = { land: 10, bump: 20, solve: [14, 60, 24] as number[] } as const

/** 기기가 진동을 지원하면 울린다(음소거와 별개 — 기기 설정을 따른다). 지원하지 않으면 false. */
export function buzz(pattern: number | number[]): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false
  try {
    return navigator.vibrate(pattern)
  } catch {
    return false
  }
}

// ── 키보드로 고르기(D6) ──
const KIND_NAME: Record<PieceKind, string> = { oak: 'Log', birch: 'Birch log', hedge: 'Hedge', crate: 'Flower box' }

/** 조각 읽기 이름: "Hedge, vertical, row 3, column 4" / "Bomi the bee, row 3, column 1" */
export function pieceLabel(b: Block): string {
  const at = `row ${b.row + 1}, column ${b.col + 1}`
  return b.target ? `Bomi the bee, ${at}` : `${KIND_NAME[pieceKind(b.id)]}, ${b.dir === 'h' ? 'horizontal' : 'vertical'}, ${at}`
}
