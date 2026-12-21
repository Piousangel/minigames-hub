/**
 * Garden Turf 판 그림(SVG). 돌담 테두리·풀밭/흙 칸·덩굴 울타리 아트는 꽃담 정원 GardenBoard(5×5 고정)를
 * 7×7용으로 옮겨 그린 사본이다(꽃담 정원 파일은 수정하지 않는다). 입력은 받지 않는다 — GardenTurf가 감싼다.
 * 두 편 구분은 색만이 아니라 모양으로도: 말랑이 = 둥근 젤리 + 원 발판 + 빗금 땅, 토리 = 다람쥐 + 마름모 발판 + 점 땅.
 */
import { forwardRef, memo, useId, type ReactNode, type SVGProps } from 'react'
import { PIECE_OWNER, edgeSegment, isFlower, type Cell, type EdgeId, type Player, type Side, type TurfState } from '@/lib/games/gardenturf/engine'
import type { RegionLabel } from '@/lib/games/gardenturf/summary'
import { hopMotion, waveDelay, type Finale, type HopMotion, type SealLayer } from './turfFeel'
import { Dust, GainTag, Petals, type Vars } from './TurfFx'

export const N = 7
export const C = 52
export const F = 12
export const B = F + N * C + F

const ART = '/art/'
const px = (x: number) => F + x * C
export const cellCx = (c: Cell) => F + (c % N) * C + C / 2
export const cellCy = (c: Cell) => F + Math.floor(c / N) * C + C / 2

/** 편 색·이름(색은 보조 — 모양이 1차 구분). */
export const SIDES = [
  { name: 'Mallang', fill: '#bfe6fb', stroke: '#2f7fb5', tint: '#3d8fc4', land: '#9ed2f2' },
  { name: 'Tori', fill: '#ffd3a8', stroke: '#c0571f', tint: '#e0703a', land: '#ffbf8f' },
] as const

function Leaf({ x, y, a, s = 1 }: { x: number; y: number; a: number; s?: number }) {
  return <ellipse cx={x} cy={y} rx={5 * s} ry={2.8 * s} transform={`rotate(${a} ${x} ${y})`} fill="#7cc26a" stroke="#4f8a3c" strokeWidth={1.3} />
}

const fmt = (v: number) => Math.round(v * 100) / 100
const rectPath = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`
const rrectPath = (x: number, y: number, w: number, h: number, rx: number) => {
  const r = fmt(Math.min(rx, w / 2, h / 2))
  return `M${fmt(x + r)} ${fmt(y)}H${fmt(x + w - r)}A${r} ${r} 0 0 1 ${fmt(x + w)} ${fmt(y + r)}V${fmt(y + h - r)}A${r} ${r} 0 0 1 ${fmt(x + w - r)} ${fmt(y + h)}H${fmt(x + r)}A${r} ${r} 0 0 1 ${fmt(x)} ${fmt(y + h - r)}V${fmt(y + r)}A${r} ${r} 0 0 1 ${fmt(x + r)} ${fmt(y)}Z`
}
const circPath = (cx: number, cy: number, r: number) => `M${fmt(cx - r)} ${fmt(cy)}a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(r * 2)} 0a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-r * 2)} 0Z`
const rotEllipsePath = (cx: number, cy: number, rx: number, ry: number, deg: number) => {
  const rad = (deg * Math.PI) / 180
  const dx = rx * Math.cos(rad)
  const dy = rx * Math.sin(rad)
  return `M${fmt(cx - dx)} ${fmt(cy - dy)}A${fmt(rx)} ${fmt(ry)} ${deg} 1 0 ${fmt(cx + dx)} ${fmt(cy + dy)}A${fmt(rx)} ${fmt(ry)} ${deg} 1 0 ${fmt(cx - dx)} ${fmt(cy - dy)}Z`
}

/**
 * 판 테두리·칸 정적 경로(카드 770): 돌담 ~64개·칸 49개·풀·점 ~120개를 색별 단일 <path>로 묶어 한 번만 계산한다.
 * 첫 입력(모드 버튼 클릭) 때 판 2개가 동시에 올라오며 SVG 노드 ~500개 레이아웃으로 프레임이 밀리던 원인을 줄인다(그림은 동일).
 */
const STONE_FILLS = ['#d8cfb6', '#cbc3aa', '#e2dac3'] as const
const FRAME_PATHS = (() => {
  const stones = ['', '', '']
  const addStones = (x0: number, y0: number, len: number, horiz: boolean, seed: number) => {
    let t = 0
    let i = 0
    while (t < len - 4) {
      const w = 18 + ((seed + i * 7) % 4) * 4
      const ww = Math.min(w, len - t)
      stones[(seed + i) % 3] += rrectPath((horiz ? x0 + t : x0) + 1, (horiz ? y0 : y0 + t) + 2, horiz ? ww - 2 : F - 4, horiz ? F - 4 : ww - 2, 3.5)
      t += ww
      i++
    }
  }
  addStones(10, 0, B - 20, true, 1)
  addStones(10, B - F, B - 20, true, 2)
  addStones(0, 10, B - 20, false, 3)
  addStones(B - F, 10, B - 20, false, 4)

  const vines = [
    'M6 6 C40 2 60 12 96 6 S150 2 170 8',
    'M6 6 C2 40 12 60 6 96 S2 140 8 160',
    `M${B - 6} ${B - 6} C${B - 40} ${B - 2} ${B - 60} ${B - 12} ${B - 96} ${B - 6} S${B - 150} ${B - 2} ${B - 170} ${B - 8}`,
    `M${B - 6} ${B - 6} C${B - 2} ${B - 40} ${B - 12} ${B - 60} ${B - 6} ${B - 96} S${B - 2} ${B - 140} ${B - 8} ${B - 160}`,
  ].join(' ')

  const leafPts: [number, number, number][] = [
    [30, 5, -20],
    [64, 8, 25],
    [110, 4, -15],
    [150, 6, 20],
    [5, 34, 70],
    [8, 72, 110],
    [4, 118, 60],
    [6, 148, 120],
  ]
  let leaves = ''
  for (const [x, y, a] of leafPts) {
    leaves += rotEllipsePath(x, y, 5.5, 3.08, a)
    leaves += rotEllipsePath(B - x, B - y, 5.5, 3.08, a + 180)
  }

  const bloomPts: [number, number, number, string][] = [
    [16, 16, 5.5, '#ff9d7a'],
    [88, 6, 4, '#ffc6e0'],
    [6, 92, 4, '#ff9d7a'],
    [B - 16, B - 16, 5.5, '#ffc6e0'],
    [B - 88, B - 6, 4, '#ff9d7a'],
    [B - 6, B - 92, 4, '#ffc6e0'],
  ]
  let coral = ''
  let pink = ''
  let centers = ''
  for (const [x, y, r, col] of bloomPts) {
    if (col === '#ff9d7a') coral += circPath(x, y, r)
    else pink += circPath(x, y, r)
    centers += circPath(x, y, r / 3)
  }
  return { stones, vines, leaves, coral, pink, centers }
})()

const CELLS_PATHS = (() => {
  let grass = ''
  let dirt = ''
  let tufts = ''
  let dots = ''
  for (let c = 0; c < N * N; c++) {
    const x = F + (c % N) * C
    const y = F + Math.floor(c / N) * C
    const isGrass = ((c % N) + Math.floor(c / N)) % 2 === 0
    const k = (c * 7) % 5
    const tile = rrectPath(x + 1, y + 1, C - 2, C - 2, 7)
    if (isGrass) {
      grass += tile
      tufts += `M${x + 9 + k * 2} ${y + C - 8}q-2 -6 -4 -7M${x + 10 + k * 2} ${y + C - 8}q1 -6 0 -9M${x + 11 + k * 2} ${y + C - 8}q3 -5 5 -6`
    } else {
      dirt += tile
      dots += circPath(x + C - 12 - k * 2, y + 12 + k, 1.6) + circPath(x + 12 + k, y + C - 12, 1.3)
    }
  }
  return { grass, dirt, tufts, dots }
})()

/** 판 테두리: 돌담 + 모서리 덩굴(결정적). */
const Frame = memo(function Frame() {
  return (
    <g aria-hidden>
      <rect x={1.5} y={1.5} width={B - 3} height={B - 3} rx={18} fill="#bdb49c" stroke="#5b3a1e" strokeWidth={3} />
      {STONE_FILLS.map((fill, i) => (
        <path key={i} d={FRAME_PATHS.stones[i]} fill={fill} stroke="#5b3a1e" strokeWidth={1.3} />
      ))}
      <rect x={F - 1} y={F - 1} width={N * C + 2} height={N * C + 2} rx={6} fill="none" stroke="#5b3a1e" strokeWidth={2.5} />
      <path d={FRAME_PATHS.vines} stroke="#4f8a3c" strokeWidth={3} fill="none" strokeLinecap="round" />
      <path d={FRAME_PATHS.leaves} fill="#7cc26a" stroke="#4f8a3c" strokeWidth={1.3} />
      <path d={FRAME_PATHS.coral} fill="#ff9d7a" stroke="#5b3a1e" strokeWidth={1.4} />
      <path d={FRAME_PATHS.pink} fill="#ffc6e0" stroke="#5b3a1e" strokeWidth={1.4} />
      <path d={FRAME_PATHS.centers} fill="#ffc933" />
    </g>
  )
})

/** 풀밭/흙 바둑판 칸. */
const Cells = memo(function Cells() {
  return (
    <g aria-hidden>
      <path d={CELLS_PATHS.grass} fill="#e4efc0" />
      <path d={CELLS_PATHS.dirt} fill="#f8ebcb" />
      <path d={CELLS_PATHS.tufts} stroke="#8fbf6a" strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <path d={CELLS_PATHS.dots} fill="#dcc58f" />
    </g>
  )
})

/**
 * 울타리: 덩굴 통나무, 두 편 같은 모양. 울타리는 양쪽을 똑같이 막아 규칙상 주인이 없으므로 세운 편은 가운데 작은 점(편 색)으로만
 * 남긴다(혹평 r3 — 편 표시가 '내 울타리만 나를 막나?' 오해를 부름). 막 세운 것은 노랑 테두리로 반짝.
 * plain = 끝난 판: 땅이 주인공이라 잎·편 표 없이 가는 나무 선으로만 그린다(혹평 #1 '철조망').
 */
function Fence({ e, by, fresh, plain, grow }: { e: EdgeId; by: Player; fresh: boolean; plain: boolean; /** 방금 세움(카드 770): at ms 뒤 말뚝이 떨어지고 통나무·잎이 자란다 */ grow?: { at: number } }) {
  const s = edgeSegment(N, e)
  const X1 = px(s.x1)
  const Y1 = px(s.y1)
  const X2 = px(s.x2)
  const Y2 = px(s.y2)
  const h = s.y1 === s.y2
  const mx = (X1 + X2) / 2
  const my = (Y1 + Y2) / 2
  if (plain) {
    return (
      <g data-fence={e} data-by={by}>
        <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#5b3a1e" strokeWidth={6} strokeLinecap="round" />
        <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#b07a45" strokeWidth={2.5} strokeLinecap="round" />
      </g>
    )
  }
  const g = grow !== undefined
  const at = (ms: number) => (g ? ({ '--d': `${grow.at + ms}ms` } as Vars) : undefined)
  return (
    <g data-fence={e} data-by={by} data-fresh={fresh ? '' : undefined} className={g ? (h ? 'gtx-grow-h' : 'gtx-grow-v') : undefined} style={at(0)}>
      {fresh && <line className={g ? 'gtx-fade' : undefined} style={at(60)} x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#ffc933" strokeWidth={17} strokeLinecap="round" opacity={0.9} />}
      <g className={g ? 'gtx-log' : undefined} style={at(0)}>
        <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#5b3a1e" strokeWidth={10} strokeLinecap="round" />
        <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#b07a45" strokeWidth={5.5} strokeLinecap="round" />
      </g>
      {[X1, X2].map((X, i) => (
        <circle key={i} className={g ? 'gtx-post' : undefined} style={at(i * 30)} cx={X} cy={i ? Y2 : Y1} r={4.5} fill="#b07a45" stroke="#5b3a1e" strokeWidth={1.8} />
      ))}
      {[0, 2].map((i) => {
        const t = 0.25 + i * 0.25
        const x = X1 + (X2 - X1) * t
        const y = Y1 + (Y2 - Y1) * t
        const a = h ? -30 : 120
        const o = -4.5
        return (
          <g key={i} className={g ? 'gtx-leaf' : undefined} style={at(120 + i * 25)}>
            <Leaf x={h ? x : x + o} y={h ? y + o : y} a={a} s={0.8} />
          </g>
        )
      })}
      {/* 누가 세웠나는 작은 점 하나로만(편 색) — 울타리는 두 편을 똑같이 막아 규칙상 주인이 없다(혹평 r3 #3 '내 울타리만 나를 막나?') */}
      <circle className={g ? 'gtx-fade' : undefined} style={at(100)} cx={mx} cy={my} r={2.6} fill={SIDES[by].stroke} fillOpacity={0.7} />
    </g>
  )
}

/** 손가락 시범(첫 수 안내) — 꽃담 정원 FingerMark와 같은 그림(그 파일은 고치지 않으려고 사본). */
export type Finger = { x: number; y: number; rings?: boolean; drag?: [number, number] }
function FingerMark({ x, y, rings, drag }: Finger) {
  let ex = x
  let ey = y
  const parts: ReactNode[] = []
  if (rings) {
    parts.push(<circle key="r24" cx={x} cy={y} r={24} fill="none" stroke="#7a4bd6" strokeWidth={2.5} strokeDasharray="4 3" />)
    parts.push(<circle key="r12" cx={x} cy={y} r={12} fill="#7a4bd622" stroke="#7a4bd6" strokeWidth={2} />)
  }
  if (drag) {
    const [dx, dy] = drag
    ex = x + dx
    ey = y + dy
    const ang = Math.atan2(dy, dx)
    parts.push(<line key="dl" x1={x} y1={y} x2={ex} y2={ey} stroke="#5b3a1e" strokeWidth={4} strokeDasharray="6 5" strokeLinecap="round" />)
    parts.push(
      <path
        key="da"
        d={`M${ex + Math.cos(ang) * 8} ${ey + Math.sin(ang) * 8} L${ex + Math.cos(ang + 2.5) * 12} ${ey + Math.sin(ang + 2.5) * 12} L${ex + Math.cos(ang - 2.5) * 12} ${ey + Math.sin(ang - 2.5) * 12}Z`}
        fill="#5b3a1e"
      />,
    )
    parts.push(<circle key="ds" cx={x} cy={y} r={6} fill="#5b3a1e" opacity={0.45} />)
  }
  parts.push(
    <g key="f" transform={`translate(${ex} ${ey})`}>
      <path
        d="M-9 4 C-10 -10 -6 -24 0 -24 C6 -24 9 -12 9 4 C14 10 14 26 4 34 L-6 34 C-14 26 -14 12 -9 4Z"
        fill="#fff"
        fillOpacity={0.92}
        stroke="#5b3a1e"
        strokeWidth={2.5}
        transform="translate(4 14) rotate(-14)"
      />
      <circle r={5} fill="#5b3a1e" />
    </g>,
  )
  return (
    <g aria-hidden data-finger pointerEvents="none">
      {parts}
    </g>
  )
}

function sideLine(pos: Cell, side: Side): [number, number, number, number] {
  const r = Math.floor(pos / N)
  const c = pos % N
  return [
    [c, r, c + 1, r],
    [c + 1, r, c + 1, r + 1],
    [c, r + 1, c + 1, r + 1],
    [c, r, c, r + 1],
  ][side] as [number, number, number, number]
}

/** 변 가운데 손잡이 위치(viewBox). */
export function sideMid(pos: Cell, side: Side): [number, number] {
  const [x1, y1, x2, y2] = sideLine(pos, side)
  return [px((x1 + x2) / 2), px((y1 + y2) / 2)]
}

export type Face = 'idle' | 'happy' | 'sad' | 'think'
const FACE_ART: Record<Player, Record<Face, string>> = {
  0: { idle: 'mallang-idle', happy: 'mallang-happy', sad: 'mallang-sad', think: 'mallang-idle' },
  1: { idle: 'tori-idle', happy: 'tori-happy', sad: 'tori-dizzy', think: 'tori-think' },
}
export const faceSrc = (p: Player, f: Face) => `${ART}${FACE_ART[p][f]}.webp`

/** 판 위 말 얼굴 묶음: 판에서 바뀔 수 있는 얼굴을 모두 미리 그려 두고 투명도만 바꾼다(카드 770).
 *  <image> href를 바꾸거나 새로 만들면 그 그림을 다시 읽는 동안 한 프레임 빈 칸이 된다 — 컴퓨터 차례(생각 얼굴)·판 끝(웃음·울상)마다 깜빡였다. */
const FACE_STACK: Record<Player, readonly Face[]> = { 0: ['idle', 'happy', 'sad'], 1: ['idle', 'think', 'happy', 'sad'] }

/** 말 움직임(화면만): hop = 출발 칸에서 뛰어옴(lead ms 예고 뒤), mood = 판 끝 점프·시무룩. 없으면 정지 그림. */
export type PieceMotion = { hop?: { m: HopMotion; lead: number; k: number }; mood?: { cls: 'gtx-cheer' | 'gtx-sulk'; at: number } }

/** 말 하나: 발판(말랑이 원 / 토리 마름모) + 캐릭터. stack = 얼굴 묶음(게임 판), 아니면 그림 하나(예시 판). */
function Piece({ cell, owner, face, ring, halo, motion, stack }: { cell: Cell; owner: Player; face: Face; ring: 'none' | 'turn' | 'selected'; halo: boolean; motion?: PieceMotion; stack?: boolean }) {
  const x = cellCx(cell)
  const y = cellCy(cell)
  const sd = SIDES[owner]
  const hop = motion?.hop
  const k = hop ? String(hop.k % 2) : undefined
  const mood = motion?.mood
  const imgs = stack ? FACE_STACK[owner] : [face]
  const src = faceSrc(owner, face)
  return (
    <g
      className={hop ? 'gtx-move' : undefined}
      data-k={k}
      style={hop ? ({ '--hx': `${hop.m.dx * C}px`, '--hy': `${hop.m.dy * C}px`, '--fly': `${hop.m.flightMs}ms`, '--lead': `${hop.lead}ms` } as Vars) : undefined}
    >
      {/* 끝난 판: 말 밑 칸도 편 땅 색으로(1칸짜리 땅이 말에 가려 '빈 땅에 선 말'처럼 보였다 — 혹평 r5 #3) */}
      {halo && <circle cx={x} cy={y} r={24} fill={sd.land} stroke={sd.stroke} strokeWidth={3.5} />}
      {ring !== 'none' && (
        <circle cx={x} cy={y} r={24} fill="none" stroke={ring === 'selected' ? '#ffc933' : '#5b3a1e'} strokeWidth={ring === 'selected' ? 5 : 2.5} strokeDasharray={ring === 'turn' ? '5 4' : undefined} />
      )}
      <g className={hop ? 'gtx-shadow' : undefined} data-k={k}>
        {owner === 0 ? (
          <ellipse cx={x} cy={y + 13} rx={17} ry={8} fill={sd.fill} stroke={sd.stroke} strokeWidth={2.2} />
        ) : (
          <path d={`M${x} ${y + 3} L${x + 19} ${y + 13} L${x} ${y + 23} L${x - 19} ${y + 13}Z`} fill={sd.fill} stroke={sd.stroke} strokeWidth={2.2} />
        )}
      </g>
      <g className={hop ? 'gtx-lift' : undefined} data-k={k} style={hop ? ({ '--lift': `${-hop.m.lift}px` } as Vars) : undefined}>
        <g className={hop ? 'gtx-squash' : undefined} data-k={k}>
          <g className={hop && hop.lead > 0 ? 'gtx-cue' : undefined} data-k={k}>
            <g className={mood?.cls} style={mood ? ({ '--at': `${mood.at}ms` } as Vars) : undefined} data-mood={mood ? mood.cls.slice(4) : undefined}>
              {imgs.map((f) => {
                const href = faceSrc(owner, f)
                return <image key={f} data-face={stack ? f : undefined} href={href} x={x - 19} y={y - 22} width={38} height={40} opacity={href === src ? 1 : 0} />
              })}
            </g>
          </g>
        </g>
      </g>
    </g>
  )
}

export type TurfView = {
  s: TurfState
  /** 결과·확정 땅 색칠: 칸 → 편(없으면 칠하지 않음). */
  turf?: readonly (Player | null)[]
  reach?: readonly Cell[]
  selected?: number | null
  /** ② 단계: 말이 서 있는 칸(아직 확정 전 위치)과 열린 변·미리보기. */
  pending?: { piece: number; to: Cell } | null
  open?: readonly Side[]
  preview?: Side | null
  /** 지금 차례 편(고리 표시). null이면 고리 없음. */
  turnOf?: Player | null
  faces?: [Face, Face]
  /** 끝난 판: 울타리를 흐리게, 땅 색칠을 진하게. */
  over?: boolean
  /** 막 둔 수: 이동 흔적 + 새 울타리 반짝. */
  last?: { from: Cell; to: Cell; fence: EdgeId } | null
  /** 끝난 판: 영역마다 넓이 숫자. */
  labels?: readonly RegionLabel[]
  /** 영역 번호(칸 → 영역) — 끝난 판 테두리 그리기용. */
  region?: Int32Array
  /** 첫 수 안내 손가락. */
  finger?: Finger | null
  /** 진행 중: 꽃 칸마다 더 가까운 편(울타리를 따라) — 꽃 밑 고리 색. null = 같은 거리. */
  lean?: readonly (Player | null)[] | null
  /** 연출(카드 770) — 화면만. 없으면 정지 그림(예시 판). */
  fx?: TurfFx
}

/**
 * 연출(카드 770) — '어떻게 보여 줄지'만. 엔진 값(말 자리·울타리·땅)은 view의 다른 칸이 그대로 정한다.
 * 시각(ms)은 모두 그 수가 엔진에 들어간 순간(또는 칸을 고른 순간) 기준.
 */
export type TurfFx = {
  /** 움직임 줄이기: 뛰기·자라기·물결·꽃잎·점프 없이 결과 그림만 */
  calm: boolean
  /** 말마다 마지막 뛰기: 출발 칸(도착 = 지금 그리는 자리), n = 그 말이 뛴 횟수(같은 움직임 다시 시작용), lead = 예고(컴퓨터) */
  hops?: Readonly<Record<number, { from: Cell; n: number; lead: number }>>
  /** 방금 세운 울타리: at ms 뒤 자란다 */
  grow?: { edge: EdgeId; at: number; key: number }
  /** 막 둔 수의 이동 흔적을 at ms 뒤에(컴퓨터 말이 내려앉은 뒤) */
  trailAt?: number
  /** 새로 확정된 땅(직전 수 겹 + 이번 수 겹): 칸 → 물결 시각(ms), 얻은 꽃 '+N'. 겹마다 key가 있어 다음 겹이 얹혀도 앞 겹은 그대로 돈다 */
  seal?: readonly SealLayer[]
  /** 판 끝: 이김 = 땅이 꽃으로 피고 꽃잎·점프, 짐 = 내 땅이 시들고 판이 흐려짐 */
  finale?: Finale
}

/**
 * 끝난 판의 땅(혹평 #1 — 영역이 한눈에): 주인 있는 칸은 칸 사이 틈 없이 진한 편 색 + 무늬로 이어 칠하고, 영역 둘레를 편 색
 * 굵은 선으로 두른다. 빈 땅(말 없는 영역)은 회색 대신 크림으로 씻어 '아무 것도 아님'만 남긴다. 칸은 차례로 피어난다(줄이기 설정이면 바로).
 */
function FinalLand({ view, uid }: { view: TurfView; uid: string }) {
  const turf = view.turf ?? []
  const region = view.region
  const fin = view.fx && !view.fx.calm ? view.fx.finale : undefined
  const calm = !!view.fx?.calm
  const edgeD: [string, string] = ['', '']
  const addBorders = (p: Player, c: number, x: number, y: number) => {
    if (!region) return
    const r = Math.floor(c / N)
    const col = c % N
    const nb = [r > 0 ? c - N : -1, col < N - 1 ? c + 1 : -1, r < N - 1 ? c + N : -1, col > 0 ? c - 1 : -1]
    const seg: [number, number, number, number][] = [
      [x, y, x + C, y],
      [x + C, y, x + C, y + C],
      [x, y + C, x + C, y + C],
      [x, y, x, y + C],
    ]
    const inset: [number, number][] = [
      [0, 2.5],
      [-2.5, 0],
      [0, -2.5],
      [2.5, 0],
    ]
    nb.forEach((o, side) => {
      if (o !== -1 && region[o] === region[c]) return
      const [x1, y1, x2, y2] = seg[side]
      const [ix, iy] = inset[side]
      edgeD[p] += `M${x1 + ix} ${y1 + iy}L${x2 + ix} ${y2 + iy}`
    })
  }
  // 정지 예시 판(GoalPicture, fx 없음, 카드 770): 칸 49개×2 + 테두리 ~80개를 편별 <path>로 묶어 첫 입력 레이아웃 비용을 줄인다.
  if (!view.fx) {
    let emptyD = ''
    const fillD: [string, string] = ['', '']
    turf.forEach((p, c) => {
      const x = F + (c % N) * C
      const y = F + Math.floor(c / N) * C
      if (p === null) {
        emptyD += rectPath(x, y, C, C)
        return
      }
      fillD[p] += rectPath(x, y, C, C)
      addBorders(p, c, x, y)
    })
    return (
      <g>
        {emptyD && <path d={emptyD} fill="#fffaf0" fillOpacity={0.5} />}
        {([0, 1] as const).map(
          (p) =>
            fillD[p] && (
              <g key={`p${p}`}>
                <path d={fillD[p]} fill={SIDES[p].land} />
                <path d={fillD[p]} fill={`url(#p${p}-${uid})`} />
              </g>
            ),
        )}
        <g aria-hidden>
          {([0, 1] as const).map((p) => edgeD[p] && <path key={`e${p}`} d={edgeD[p]} stroke={SIDES[p].stroke} strokeWidth={5} strokeLinecap="square" fill="none" />)}
        </g>
      </g>
    )
  }
  const out: ReactNode[] = []
  const wilt: ReactNode[] = []
  let k = 0
  turf.forEach((p, c) => {
    const x = F + (c % N) * C
    const y = F + Math.floor(c / N) * C
    if (p === null) {
      out.push(<rect key={`e${c}`} data-empty={c} x={x} y={y} width={C} height={C} fill="#fffaf0" fillOpacity={0.5} />)
      return
    }
    // 연출 판(카드 770): 각 편 말에서 바깥으로 물결 — 피는 편은 튀어 오르며, 다른 편은 번지듯. 예시 판·움직임 줄이기는 예전 그대로(읽는 순서 22ms / 바로)
    const d = fin ? waveDelay(fin.at, fin.wave.get(c) ?? 0) : Math.min(k++ * 22, 900)
    // 마지막 수 전에 이미 보이던 땅은 지우지 않는다(피는 편만 제자리에서 한 번 부푼다) — 끝 순간 판이 비지 않게
    const cls = calm ? undefined : fin ? (fin.prior.has(c) ? (p === fin.bloom ? 'gtx-pulse' : undefined) : p === fin.bloom ? 'gtx-bloom' : 'gtx-land') : 'gt-land'
    out.push(
      <g key={`t${c}`} className={cls} style={cls ? ({ animationDelay: fin ? undefined : `${d}ms`, '--d': `${d}ms` } as Vars) : undefined}>
        <rect data-turf={p} x={x} y={y} width={C} height={C} fill={SIDES[p].land} />
        <rect x={x} y={y} width={C} height={C} fill={`url(#p${p}-${uid})`} />
      </g>,
    )
    // 짐(컴퓨터전): 내 땅이 물결 뒤에 시든다 — 탁한 갈색이 덮인다(정보라 움직임 줄이기에도 남는다)
    const w = view.fx?.finale?.wilt
    if (w === p) wilt.push(<rect key={`w${c}`} x={x} y={y} width={C} height={C} fill="#6f6553" fillOpacity={0.42} />)
    addBorders(p, c, x, y)
  })
  const late = fin ? ({ '--d': `${Math.max(0, fin.waveEnd - 160)}ms` } as Vars) : undefined
  return (
    <g>
      {out}
      {wilt.length > 0 && (
        <g data-fx="wilt" className={fin ? 'gtx-wilt' : undefined} style={fin ? ({ '--d': `${fin.waveEnd - 120}ms` } as Vars) : undefined} pointerEvents="none">
          {wilt}
        </g>
      )}
      <g aria-hidden className={late ? 'gtx-fade' : undefined} style={late}>
        {([0, 1] as const).map((p) => edgeD[p] && <path key={`e${p}`} d={edgeD[p]} stroke={SIDES[p].stroke} strokeWidth={5} strokeLinecap="square" fill="none" />)}
      </g>
    </g>
  )
}

type SvgProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & { view: TurfView; label: string }

export const TurfBoard = forwardRef<SVGSVGElement, SvgProps>(function TurfBoard({ view, label, ...rest }, ref) {
  const uid = useId().replace(/:/g, '')
  const { s } = view
  const pieces = s.pieces.map((c, i) => (view.pending?.piece === i ? view.pending.to : c))
  const faces = view.faces ?? ['idle', 'idle']
  const fx = view.fx
  const calm = fx?.calm ?? true
  const fin = view.over && !calm ? fx?.finale : undefined
  const layers = !view.over && !calm ? fx?.seal : undefined
  /** 칸 → 물결 시각: 겹마다 그 수의 시각 그대로(앞 겹 칸의 class·--d가 바뀌지 않아 애니메이션이 이어진다) */
  const seal = layers && layers.length > 0 ? { at: new Map(layers.flatMap((l) => [...l.at])) } : undefined
  /** 말마다 움직임: 뛰기(출발 칸 → 지금 자리) + 판 끝 점프·시무룩 */
  const motionOf = (i: number, cell: Cell): PieceMotion | undefined => {
    if (calm) return undefined
    const h = fx?.hops?.[i]
    const hop = h ? { m: hopMotion(N, h.from, cell), lead: h.lead, k: h.n } : undefined
    let mood: PieceMotion['mood']
    if (fin && fin.kind !== 'draw') {
      const winner = fin.kind === 'win' ? fin.bloom : (1 - (fin.wilt ?? 0)) as Player
      mood = PIECE_OWNER[i] === winner ? { cls: 'gtx-cheer', at: fin.waveEnd } : { cls: 'gtx-sulk', at: fin.at + 200 }
    }
    return hop || mood ? { hop, mood } : undefined
  }
  /** 꽃 칸 연출: 새 땅·피는 땅이면 물결이 닿을 때 튀고, 시드는 땅이면 고개를 숙인다 */
  const flowerFx = (c: Cell): { cls: string; style: Vars } | null => {
    const at = seal?.at.get(c)
    if (at !== undefined) return { cls: 'gtx-pop', style: { '--d': `${at + 40}ms` } as Vars }
    if (!fin) return null
    const owner = view.turf?.[c]
    if (owner == null) return null
    if (owner === fin.bloom && fin.wave.has(c)) return { cls: 'gtx-pop', style: { '--d': `${waveDelay(fin.at, fin.wave.get(c)!) + 40}ms` } as Vars }
    if (owner === fin.wilt) return { cls: 'gtx-droop', style: { '--d': `${fin.waveEnd - 80}ms` } as Vars }
    return null
  }
  const grow = !calm && fx?.grow && s.fences[fx.grow.edge] !== -1 ? fx.grow : undefined
  return (
    <svg ref={ref} viewBox={`0 0 ${B} ${B}`} role="img" aria-label={label} {...rest}>
      <defs>
        <pattern id={`p0-${uid}`} width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={9} height={9} fill={SIDES[0].tint} fillOpacity={0.28} />
          <line x1={0} y1={0} x2={0} y2={9} stroke={SIDES[0].stroke} strokeWidth={2.5} strokeOpacity={0.45} />
        </pattern>
        <pattern id={`p1-${uid}`} width={10} height={10} patternUnits="userSpaceOnUse">
          <rect width={10} height={10} fill={SIDES[1].tint} fillOpacity={0.26} />
          <circle cx={5} cy={5} r={2.3} fill={SIDES[1].stroke} fillOpacity={0.5} />
        </pattern>
      </defs>
      <Frame />
      <Cells />
      {view.over ? (
        <FinalLand view={view} uid={uid} />
      ) : (
        (view.turf ?? []).map((p, c) => {
          if (p === null) return null
          // 새로 확정된 땅(카드 770): 말에서 바깥으로 물결치듯 칠한다
          const at = seal?.at.get(c)
          return (
            <rect
              key={`t${c}`}
              data-turf={p}
              className={at !== undefined ? 'gtx-seal' : undefined}
              style={at !== undefined ? ({ '--d': `${at}ms` } as Vars) : undefined}
              x={F + (c % N) * C + 2}
              y={F + Math.floor(c / N) * C + 2}
              width={C - 4}
              height={C - 4}
              rx={7}
              fill={`url(#p${p}-${uid})`}
              stroke={SIDES[p].tint}
              strokeOpacity={0.7}
              strokeWidth={2}
            />
          )
        })
      )}
      {(view.reach ?? []).map((c) => (
        <rect
          key={`r${c}`}
          data-reach={c}
          x={F + (c % N) * C + 4}
          y={F + Math.floor(c / N) * C + 4}
          width={C - 8}
          height={C - 8}
          rx={9}
          fill="#cfeeff"
          fillOpacity={0.85}
          stroke="#3d8fc4"
          strokeWidth={2.5}
          strokeDasharray="6 4"
        />
      ))}
      {/* 꽃 칸(점수, 정원 고유 규칙 #331): 말이 서 있으면 왼쪽 위 모서리에 작게 */}
      {Array.from({ length: N * N }, (_, c) => c)
        .filter((c) => isFlower(N, c))
        .map((c) => {
          const under = pieces.includes(c)
          const w = under ? 22 : 38
          const x = under ? F + (c % N) * C + 2 : cellCx(c) - w / 2
          const y = under ? F + Math.floor(c / N) * C + 1 : cellCy(c) - w * 0.56
          const lean = view.lean?.[c]
          // 끝난 판: 빈 땅(누구 것도 아님)의 꽃은 흐리게 — 점수에 안 들어간다
          const dead = view.over && view.turf?.[c] == null
          const ff = flowerFx(c)
          return (
            <g key={`fl${c}`} data-flower={c} data-lean={lean ?? undefined} data-dead={dead ? '' : undefined} opacity={dead ? 0.35 : 1}>
              {!view.over && lean != null && !under && <circle cx={cellCx(c)} cy={cellCy(c)} r={21} fill="none" stroke={SIDES[lean].stroke} strokeWidth={3} strokeDasharray="4 3" />}
              <g className={ff?.cls} style={ff?.style}>
                <image href={`${ART}plop-flower.webp`} x={x} y={y} width={w} height={w * 1.08} />
              </g>
            </g>
          )
        })}
      {/* 짐(카드 770): 판 전체가 한 단계 흐려진다(말·숫자는 위에 그대로). 정보라 움직임 줄이기에도 남는다 */}
      {view.over && fx?.finale?.kind === 'lose' && (
        <rect
          data-fx="dim"
          className={fin ? 'gtx-dim' : undefined}
          style={fin ? ({ '--d': `${fin.at + 200}ms` } as Vars) : undefined}
          x={F}
          y={F}
          width={N * C}
          height={N * C}
          fill="#2a2036"
          fillOpacity={0.16}
          pointerEvents="none"
        />
      )}
      {view.last && view.last.from !== view.last.to && (
        <line
          data-trail
          className={!calm && fx?.trailAt ? 'gtx-fade' : undefined}
          style={!calm && fx?.trailAt ? ({ '--d': `${fx.trailAt}ms` } as Vars) : undefined}
          x1={cellCx(view.last.from)}
          y1={cellCy(view.last.from)}
          x2={cellCx(view.last.to)}
          y2={cellCy(view.last.to)}
          stroke="#5b3a1e"
          strokeOpacity={0.35}
          strokeWidth={6}
          strokeDasharray="2 9"
          strokeLinecap="round"
        />
      )}
      <g>
        {view.over && !fx ? (
          (() => {
            let d = ''
            for (let e = 0; e < s.fences.length; e++) {
              if (s.fences[e] === -1) continue
              const g = edgeSegment(N, e)
              if (view.region) {
                const a = g.y1 === g.y2 ? (g.y1 - 1) * N + g.x1 : g.y1 * N + g.x1 - 1
                const b = g.y1 === g.y2 ? a + N : a + 1
                if (view.region[a] === view.region[b]) continue
                if (view.turf && view.turf[a] == null && view.turf[b] == null) continue
              }
              d += `M${px(g.x1)} ${px(g.y1)}L${px(g.x2)} ${px(g.y2)}`
            }
            return d ? (
              <>
                <path d={d} stroke="#5b3a1e" strokeWidth={6} strokeLinecap="round" fill="none" />
                <path d={d} stroke="#b07a45" strokeWidth={2.5} strokeLinecap="round" fill="none" />
              </>
            ) : null
          })()
        ) : (
          Array.from(s.fences).map((by, e) => {
            if (by === -1) return null
            // 끝난 판: 같은 영역 안쪽 울타리(경계가 아닌 것)는 그리지 않는다 — 영역 경계만 남긴다(혹평 r2 #1)
            if (view.over && view.region) {
              const g = edgeSegment(N, e)
              const a = g.y1 === g.y2 ? (g.y1 - 1) * N + g.x1 : g.y1 * N + g.x1 - 1
              const b = g.y1 === g.y2 ? a + N : a + 1
              if (view.region[a] === view.region[b]) return null
              // 빈 땅끼리의 울타리도 지운다 — 누구 것도 아닌 땅은 한 덩어리 크림으로
              if (view.turf && view.turf[a] == null && view.turf[b] == null) return null
            }
            return <Fence key={`f${e}`} e={e} by={by as Player} fresh={!view.over && view.last?.fence === e} plain={!!view.over} grow={!view.over && grow?.edge === e ? { at: grow.at } : undefined} />
          })
        )}
      </g>
      {grow &&
        !view.over &&
        (() => {
          const g = edgeSegment(N, grow.edge)
          return <Dust key={`dust${grow.key}`} at={grow.at} seg={{ x1: px(g.x1), y1: px(g.y1), x2: px(g.x2), y2: px(g.y2) }} />
        })()}
      {view.pending &&
        (view.open ?? []).map((side) => {
          if (view.preview === side) return null
          const [x1, y1, x2, y2] = sideLine(view.pending!.to, side)
          return <line key={`ds${side}`} x1={px(x1)} y1={px(y1)} x2={px(x2)} y2={px(y2)} stroke="#5b3a1e" strokeWidth={3} strokeDasharray="5 5" strokeLinecap="round" opacity={0.6} />
        })}
      {view.pending && view.preview != null && (() => {
        const [x1, y1, x2, y2] = sideLine(view.pending.to, view.preview)
        return (
          <g data-preview={view.preview}>
            <line x1={px(x1)} y1={px(y1)} x2={px(x2)} y2={px(y2)} stroke="#5b3a1e" strokeWidth={13} strokeLinecap="round" />
            <line x1={px(x1)} y1={px(y1)} x2={px(x2)} y2={px(y2)} stroke="#ffc933" strokeWidth={8} strokeLinecap="round" />
          </g>
        )
      })()}
      {/* 컴퓨터 수 예고(카드 770): 고른 말 자리에 노란 고리 — 말이 들어 올려졌다 뛰는 동안 */}
      {!calm &&
        Object.entries(fx?.hops ?? {}).map(([i, h]) =>
          h.lead > 0 ? (
            <circle
              key={`cue${i}-${h.n}`}
              data-fx="cue"
              className="gtx-cue-ring"
              style={{ '--lead': `${h.lead}ms`, '--fly': `${hopMotion(N, h.from, pieces[Number(i)]).flightMs}ms` } as Vars}
              cx={cellCx(h.from)}
              cy={cellCy(h.from)}
              r={25}
              fill="#ffe58a"
              fillOpacity={0.35}
              stroke="#ffc933"
              strokeWidth={4}
              pointerEvents="none"
            />
          ) : null,
        )}
      {pieces.map((cell, i) => {
        const owner = PIECE_OWNER[i]
        const ring = view.selected === i || view.pending?.piece === i ? 'selected' : view.turnOf === owner && !view.pending && view.selected == null ? 'turn' : 'none'
        return (
          <g key={`pc${i}`} data-piece={i} data-owner={owner} data-cell={cell}>
            <Piece cell={cell} owner={owner} face={faces[owner]} ring={ring} halo={!!view.over} motion={motionOf(i, cell)} stack={!!fx} />
          </g>
        )
      })}
      {view.pending &&
        (view.open ?? []).map((side) => {
          const [x, y] = sideMid(view.pending!.to, side)
          const on = view.preview === side
          return <circle key={`h${side}`} data-dot={side} cx={x} cy={y} r={on ? 9.5 : 8} fill={on ? '#ffc933' : '#ffe58a'} stroke="#5b3a1e" strokeWidth={2.4} />
        })}
      {view.over &&
        (view.labels ?? []).map((l) => {
          // 말이 선 칸이면 오른쪽 위 모서리에, 아니면 칸 가운데에(카드 770 D5: 390에서 viewBox 축소 뒤에도 ≥13px로 보이게 16/18)
          const onPiece = s.pieces.includes(l.cell)
          const x = onPiece ? F + (l.cell % N) * C + C - 15 : cellCx(l.cell)
          const y = onPiece ? F + Math.floor(l.cell / N) * C + 15 : cellCy(l.cell)
          const r = onPiece ? 14 : 16
          return (
            <g
              key={`lb${l.region}`}
              data-region-label
              data-owner={l.owner}
              data-size={l.size}
              aria-hidden
              className={fin ? 'gtx-label' : undefined}
              style={fin ? ({ '--d': `${Math.max(0, fin.waveEnd - 120)}ms` } as Vars) : undefined}
            >
              <circle cx={x} cy={y} r={r} fill="#fffaf0" stroke={SIDES[l.owner].stroke} strokeWidth={3} />
              <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={onPiece ? 16 : 18} fontWeight={900} fill="#3a2410" fontFamily="system-ui, sans-serif">
                {l.size}
              </text>
            </g>
          )
        })}
      {/* 새 땅에서 얻은 꽃 '+N'(카드 770) */}
      {layers?.flatMap((l) => l.gains.map((g) => <GainTag key={`gain${l.key}-${g.cell}`} x={cellCx(g.cell)} y={cellCy(g.cell)} size={B} n={g.n} stroke={SIDES[g.owner].stroke} at={g.at} />))}
      {fin?.kind === 'win' && <Petals seed={s.ply * 7 + 3} size={B} at={fin.waveEnd - 100} />}
      {view.finger && <FingerMark {...view.finger} />}
    </svg>
  )
})
