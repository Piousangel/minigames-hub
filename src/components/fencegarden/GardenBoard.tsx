/**
 * 꽃담 정원 판 그림(SVG) — 시안 g3-3(mockup.html)의 아트를 JSX로 옮긴 것. 입력은 받지 않는다(FenceGarden이 감싼다).
 * 좌표: viewBox 0..B, 칸 한 변 C, 판 테두리(돌담) 두께 F. 판·수는 엔진 값만 받는다(시안 사본 하드코딩 없음).
 */
import { forwardRef, useId, type CSSProperties, type ReactNode, type SVGProps } from 'react'
import { edgeSegment, type Cell, type EdgeId, type HopPuzzle } from '@/lib/games/fencegarden/engine'
import type { Side } from '@/lib/games/fencegarden/garden'
import { waveDelay, waveEndMs, hopMotion } from './fenceFeel'
import { Dust, FENCE_FX_CSS, FewestRibbon, Petals, Ring } from './GardenFx'

export const N = 5
export const C = 68
export const F = 14
export const B = F + N * C + F

const ART = '/art/'
/** SVG2 `<image decoding="sync">` — 화면 전환·표정 전환 시 비동기 디코드로 인한 1프레임 깜빡임 방지 */
const SYNC_IMG = { decoding: 'sync' } as Record<string, string>
const px = (x: number) => F + x * C
export const cellCx = (c: Cell) => F + (c % N) * C + C / 2
export const cellCy = (c: Cell) => F + Math.floor(c / N) * C + C / 2

function Leaf({ x, y, a, s = 1 }: { x: number; y: number; a: number; s?: number }) {
  return <ellipse cx={x} cy={y} rx={6 * s} ry={3.4 * s} transform={`rotate(${a} ${x} ${y})`} fill="#7cc26a" stroke="#4f8a3c" strokeWidth={1.5} />
}
function Bloom({ x, y, r = 4.5, col = '#ff9d7a' }: { x: number; y: number; r?: number; col?: string }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={col} stroke="#5b3a1e" strokeWidth={1.5} />
      <circle cx={x} cy={y} r={r / 3} fill="#ffc933" />
    </>
  )
}

/** 판 테두리: 돌담(돌 크기·색 흔들기) + 왼위·오른아래 모서리에서 뻗는 덩굴. 결정적(무작위 없음). */
function Frame() {
  const out: ReactNode[] = [<rect key="bg" x={1.5} y={1.5} width={B - 3} height={B - 3} rx={20} fill="#bdb49c" stroke="#5b3a1e" strokeWidth={3} />]
  const stones = (x0: number, y0: number, len: number, horiz: boolean, seed: number) => {
    let t = 0
    let i = 0
    while (t < len - 4) {
      const w = 18 + ((seed + i * 7) % 4) * 4
      const ww = Math.min(w, len - t)
      const x = horiz ? x0 + t : x0
      const y = horiz ? y0 : y0 + t
      out.push(
        <rect
          key={`st${seed}-${i}`}
          x={x + 1}
          y={y + 2}
          width={horiz ? ww - 2 : F - 4}
          height={horiz ? F - 4 : ww - 2}
          rx={4}
          fill={['#d8cfb6', '#cbc3aa', '#e2dac3'][(seed + i) % 3]}
          stroke="#5b3a1e"
          strokeWidth={1.4}
        />,
      )
      t += ww
      i++
    }
  }
  stones(10, 0, B - 20, true, 1)
  stones(10, B - F, B - 20, true, 2)
  stones(0, 10, B - 20, false, 3)
  stones(B - F, 10, B - 20, false, 4)
  out.push(<rect key="in" x={F - 1} y={F - 1} width={N * C + 2} height={N * C + 2} rx={6} fill="none" stroke="#5b3a1e" strokeWidth={2.5} />)
  const vines = [
    'M6 6 C40 2 60 12 96 6 S150 2 170 8',
    'M6 6 C2 40 12 60 6 96 S2 140 8 160',
    `M${B - 6} ${B - 6} C${B - 40} ${B - 2} ${B - 60} ${B - 12} ${B - 96} ${B - 6} S${B - 150} ${B - 2} ${B - 170} ${B - 8}`,
    `M${B - 6} ${B - 6} C${B - 2} ${B - 40} ${B - 12} ${B - 60} ${B - 6} ${B - 96} S${B - 2} ${B - 140} ${B - 8} ${B - 160}`,
  ]
  vines.forEach((d, i) => out.push(<path key={`v${i}`} d={d} stroke="#4f8a3c" strokeWidth={3} fill="none" strokeLinecap="round" />))
  const leaves: [number, number, number][] = [
    [30, 5, -20],
    [64, 9, 25],
    [110, 4, -15],
    [150, 7, 20],
    [5, 34, 70],
    [9, 72, 110],
    [4, 118, 60],
    [7, 148, 120],
  ]
  leaves.forEach(([x, y, a], i) => {
    out.push(<Leaf key={`la${i}`} x={x} y={y} a={a} s={1.1} />)
    out.push(<Leaf key={`lb${i}`} x={B - x} y={B - y} a={a + 180} s={1.1} />)
  })
  const blooms: [number, number, number, string][] = [
    [18, 18, 6, '#ff9d7a'],
    [88, 6, 4.2, '#ffc6e0'],
    [6, 92, 4.2, '#ff9d7a'],
    [B - 18, B - 18, 6, '#ffc6e0'],
    [B - 88, B - 6, 4.2, '#ff9d7a'],
    [B - 6, B - 92, 4.2, '#ffc6e0'],
  ]
  blooms.forEach(([x, y, r, col], i) => out.push(<Bloom key={`b${i}`} x={x} y={y} r={r} col={col} />))
  return <g aria-hidden>{out}</g>
}

/** 칸 질감 2종: 풀밭(연두 + 풀 한 줌) / 흙(크림 + 흙 점), 바둑판. */
function Cells({ bad }: { bad: ReadonlySet<Cell> }) {
  const out: ReactNode[] = []
  for (let c = 0; c < N * N; c++) {
    const x = F + (c % N) * C
    const y = F + Math.floor(c / N) * C
    const grass = ((c % N) + Math.floor(c / N)) % 2 === 0
    const k = (c * 7) % 5
    out.push(<rect key={`c${c}`} x={x + 1} y={y + 1} width={C - 2} height={C - 2} rx={8} fill={bad.has(c) ? '#ffd6cc' : grass ? '#e4efc0' : '#f8ebcb'} />)
    out.push(
      grass ? (
        <path
          key={`t${c}`}
          d={`M${x + 11 + k * 3} ${y + C - 10} q-2 -7 -5 -9 M${x + 12 + k * 3} ${y + C - 10} q1 -8 0 -11 M${x + 13 + k * 3} ${y + C - 10} q3 -6 6 -8 M${x + C - 14 - k} ${y + 18} q-1 -5 -3 -6 M${x + C - 13 - k} ${y + 18} q2 -5 4 -6`}
          stroke="#8fbf6a"
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
        />
      ) : (
        <g key={`t${c}`}>
          <circle cx={x + C - 15 - k * 2} cy={y + 15 + k} r={1.8} fill="#dcc58f" />
          <circle cx={x + C - 25} cy={y + 22 + k * 2} r={1.3} fill="#dcc58f" />
          <circle cx={x + 14 + k} cy={y + C - 14} r={1.5} fill="#dcc58f" />
          <path d={`M${x + 10} ${y + C - 22} q6 -3 12 0`} stroke="#e3cf9f" strokeWidth={1.5} fill="none" />
        </g>
      ),
    )
  }
  return <g aria-hidden>{out}</g>
}

export type FenceKind = 'fixed' | 'mine' | 'preview'

/** 고정 울타리 = 돌담 조각 3개, 내가 친 것 = 덩굴 통나무(잎·꽃), 미리보기 = 노랑 통나무. grow = 방금 세움(카드 768: 말뚝이 떨어지고 통나무·덩굴이 자란다). */
export function Fence({ e, kind, grow = false }: { e: EdgeId; kind: FenceKind; grow?: boolean }) {
  const s = edgeSegment(N, e)
  const X1 = px(s.x1)
  const Y1 = px(s.y1)
  const X2 = px(s.x2)
  const Y2 = px(s.y2)
  const h = s.y1 === s.y2
  if (kind === 'fixed') {
    return (
      <g data-fence="fixed" data-edge={e}>
        {[0, 1, 2].map((i) => {
          const t = (i + 0.5) / 3
          const x = X1 + (X2 - X1) * t
          const y = Y1 + (Y2 - Y1) * t
          const w = h ? 21 : 13
          const hh = h ? 13 : 21
          const j = (i % 2 ? 1 : -1) * 1.5
          return (
            <path
              key={i}
              d={`M${x - w / 2 + 3} ${y - hh / 2 + j} Q${x} ${y - hh / 2 - 3 + j} ${x + w / 2 - 2} ${y - hh / 2 + 1} Q${x + w / 2 + 2} ${y} ${x + w / 2 - 2} ${y + hh / 2 - 1} Q${x} ${y + hh / 2 + 3} ${x - w / 2 + 2} ${y + hh / 2} Q${x - w / 2 - 2} ${y} ${x - w / 2 + 3} ${y - hh / 2 + j}Z`}
              fill={i % 2 ? '#d8cfb6' : '#c9c2ad'}
              stroke="#5b3a1e"
              strokeWidth={2}
            />
          )
        })}
      </g>
    )
  }
  const preview = kind === 'preview'
  const col = preview ? '#ffc933' : '#b07a45'
  const g = grow && !preview
  const leaf = (i: number): CSSProperties | undefined => (g ? ({ '--d': `${120 + i * 25}ms` } as CSSProperties) : undefined)
  return (
    <g data-fence={kind} data-edge={e} className={g ? (h ? 'fgx-grow-h' : 'fgx-grow-v') : undefined}>
      <g className={g ? 'fgx-log' : undefined}>
        <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#5b3a1e" strokeWidth={preview ? 14 : 11} strokeLinecap="round" />
        <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke={col} strokeWidth={preview ? 9 : 6.5} strokeLinecap="round" />
      </g>
      {[
        [X1, Y1],
        [X2, Y2],
      ].map(([X, Y], i) => (
        <circle key={i} className={g ? 'fgx-post' : undefined} cx={X} cy={Y} r={6} fill={col} stroke="#5b3a1e" strokeWidth={2} />
      ))}
      {!preview && (
        <>
          {[0, 1, 2, 3].map((i) => {
            const t = 0.2 + i * 0.2
            const x = X1 + (X2 - X1) * t
            const y = Y1 + (Y2 - Y1) * t
            const a = h ? (i % 2 ? 30 : -30) : i % 2 ? 60 : 120
            const o = (i % 2 ? 1 : -1) * 5
            return (
              <g key={i} className={g ? 'fgx-leaf' : undefined} style={leaf(i)}>
                <Leaf x={h ? x : x + o} y={h ? y + o : y} a={a} />
              </g>
            )
          })}
          <g className={g ? 'fgx-leaf' : undefined} style={leaf(4)}>
            <Bloom x={(X1 + X2) / 2} y={(Y1 + Y2) / 2} r={4.2} />
          </g>
        </>
      )}
    </g>
  )
}

/** 변 가운데 손잡이 점의 위치(위·오른·아래·왼). */
export function sideMid(pos: Cell, side: Side): [number, number] {
  const r = Math.floor(pos / N)
  const c = pos % N
  return [
    [cellCx(pos), px(r)],
    [px(c + 1), cellCy(pos)],
    [cellCx(pos), px(r + 1)],
    [px(c), cellCy(pos)],
  ][side] as [number, number]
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

export type Finger = { x: number; y: number; rings?: boolean; drag?: [number, number] }

/**
 * 연출(카드 768) — 화면만. 엔진 값(판·울타리·말랑 자리)은 view의 다른 칸이 그대로 정하고, 여기는 '어떻게 보여 줄지'만 고른다.
 * 없으면 정지 그림(시범 그림·이전 동작). key가 바뀌면 같은 움직임을 다시 시작한다.
 */
export type BoardFx = {
  /** 움직임 줄이기: 뛰기 궤적·흔들림·튀기·꽃잎·먼지 없이 결과 그림만 */
  calm: boolean
  /** 말랑이 뛰기: 출발 칸(도착 = pos) */
  hop?: { from: Cell; key: number }
  /** 방금 세운 울타리 */
  grow?: { edge: EdgeId; key: number }
  /** 막힌 변으로 끔 */
  bump?: { side: Side; key: number }
  /** 판 끝: 성공 = 말랑 영역 물결(칸 → 걸음 수)·꽃·점프·꽃잎(fewest면 금색 고리·리본), 실패 = 새는 길 흐름·모자란 변 깜빡·시무룩 */
  finale?: { kind: 'win' | 'lose'; fewest: boolean; wave?: ReadonlyMap<Cell, number> }
}

/** 시범 그림용 손가락: 닿은 점 + 문턱 고리(12px 실선 = 탭, 24px 점선 = 끌기 시작), 끌기면 궤적 화살표. calm이 아니면 펄스 링/드래그 슬라이드 모션. */
function FingerMark({ x, y, rings, drag, calm = true }: Finger & { calm?: boolean }) {
  let ex = x
  let ey = y
  const parts: ReactNode[] = []
  if (rings) {
    parts.push(<circle key="r24" cx={x} cy={y} r={24} fill="none" stroke="#7a4bd6" strokeWidth={2} strokeDasharray="4 3" />)
    parts.push(<circle key="r12" cx={x} cy={y} r={12} fill="#7a4bd622" stroke="#7a4bd6" strokeWidth={2} />)
    if (!calm) {
      parts.push(<circle key="rp" cx={x} cy={y} r={12} fill="none" stroke="#7a4bd6" strokeWidth={2.4} className="fgx-finger-ring" />)
    }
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
  const fingerShape = (
    <>
      <path
        d="M-9 4 C-10 -10 -6 -24 0 -24 C6 -24 9 -12 9 4 C14 10 14 26 4 34 L-6 34 C-14 26 -14 12 -9 4Z"
        fill="#fff"
        fillOpacity={0.9}
        stroke="#5b3a1e"
        strokeWidth={2.5}
        transform="translate(4 14) rotate(-14)"
      />
      <circle r={5} fill="#5b3a1e" />
    </>
  )
  if (drag && !calm) {
    parts.push(
      <g key="f" transform={`translate(${x} ${y})`}>
        <g className="fgx-finger-drag" style={{ '--fx': `${drag[0]}px`, '--fy': `${drag[1]}px` } as CSSProperties}>
          {fingerShape}
        </g>
      </g>,
    )
  } else {
    parts.push(
      <g key="f" transform={`translate(${ex} ${ey})`}>
        <g className={rings && !calm ? 'fgx-finger-tap' : undefined}>{fingerShape}</g>
      </g>,
    )
  }
  return <g aria-hidden>{parts}</g>
}

export type BoardView = {
  puzzle: HopPuzzle
  pos: Cell
  /** 지금 놓인 울타리 전체(고정 포함). */
  fences: ReadonlySet<EdgeId>
  face?: 'wave' | 'happy' | 'sad' | 'idle'
  reach?: readonly Cell[]
  /** 내 영역(노랑 빗금) — 결과·시범 2/2. */
  mine?: readonly Cell[]
  /** 울타리 단계: 열린 변(점·점선)과 미리보기 변. */
  open?: readonly Side[]
  preview?: Side | null
  /** 실패 화면: 잡초 칸 강조·새는 길·한 개로 닫히는 변. */
  bad?: readonly Cell[]
  leaks?: readonly Cell[][]
  cut?: readonly EdgeId[]
  /** 첫 수 힌트(카드 565, D-1210-12): 뛸 칸 + 울타리 변 점선(판 상태 불변). */
  hint?: { readonly to: Cell; readonly fence: EdgeId } | null
  finger?: Finger
  fx?: BoardFx
}

type SvgProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & { view: BoardView; label: string }

export const GardenBoard = forwardRef<SVGSVGElement, SvgProps>(function GardenBoard({ view, label, ...rest }, ref) {
  const uid = useId().replace(/:/g, '')
  const { puzzle: p, pos, fences } = view
  const fixed = new Set(p.fixed)
  const mineFences = [...fences].filter((e) => !fixed.has(e))
  const bad = new Set(view.bad ?? [])
  const face = view.face ?? 'wave'
  const fx = view.fx
  const calm = fx?.calm ?? true
  const fin = fx?.finale
  const wave = fin?.kind === 'win' ? fin.wave : undefined
  const end = wave ? waveEndMs(wave) : 0
  const hop = fx?.hop && !calm ? hopMotion(fx.hop.from, pos) : null
  const hk = String((fx?.hop?.key ?? 0) % 2)
  const bump = fx?.bump && !calm && !fin ? fx.bump : null
  const moodCls = fin && !calm ? (fin.kind === 'win' ? 'fgx-cheer' : 'fgx-sulk') : bump ? 'fgx-bump' : undefined
  const BUMP_DIR = [[0, -6], [6, 0], [0, 6], [-6, 0]] as const
  const moodStyle = (fin && !calm
    ? { '--at': `${fin.kind === 'win' ? end : 180}ms` }
    : bump
      ? { '--bx': `${BUMP_DIR[bump.side][0]}px`, '--by': `${BUMP_DIR[bump.side][1]}px` }
      : undefined) as CSSProperties | undefined
  const popAt = (c: Cell) => (wave && !calm && wave.has(c) ? ({ '--d': `${waveDelay(wave.get(c)!) + 40}ms` } as CSSProperties) : undefined)
  const delayOpen = !calm && hop !== null
  return (
    <svg ref={ref} viewBox={`0 0 ${B} ${B}`} role="img" aria-label={label} overflow="visible" {...rest}>
      <style>{FENCE_FX_CSS}</style>
      <defs>
        <pattern id={`mine-${uid}`} width={10} height={10} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={10} height={10} fill="#ffe58a" fillOpacity={0.35} />
          <line x1={0} y1={0} x2={0} y2={10} stroke="#f2b705" strokeWidth={3} strokeOpacity={0.55} />
        </pattern>
      </defs>
      <g className={fin?.kind === 'win' && !calm ? 'fgx-win-thump' : undefined}>
      <Frame />
      <Cells bad={bad} />
      {(view.mine ?? []).map((c) => (
        <rect
          key={`m${c}`}
          data-mine={c}
          className={wave && !calm && wave.has(c) ? 'fgx-wave' : undefined}
          style={wave && !calm && wave.has(c) ? ({ '--d': `${waveDelay(wave.get(c)!)}ms` } as CSSProperties) : undefined}
          x={F + (c % N) * C + 3}
          y={F + Math.floor(c / N) * C + 3}
          width={C - 6}
          height={C - 6}
          rx={8}
          fill={`url(#mine-${uid})`}
          stroke="#f2b705"
          strokeWidth={2.5}
        />
      ))}
      {(view.reach ?? []).map((c) => (
        <rect
          key={`r${c}`}
          data-reach={c}
          x={F + (c % N) * C + 4}
          y={F + Math.floor(c / N) * C + 4}
          width={C - 8}
          height={C - 8}
          rx={10}
          fill="#cfeeff"
          fillOpacity={0.85}
          stroke="#3d8fc4"
          strokeWidth={2.5}
          strokeDasharray="6 4"
        />
      ))}
      {view.hint && (
        <rect
          data-hint-cell={view.hint.to}
          x={F + (view.hint.to % N) * C + 4}
          y={F + Math.floor(view.hint.to / N) * C + 4}
          width={C - 8}
          height={C - 8}
          rx={10}
          fill="#ffe58a"
          fillOpacity={0.7}
          stroke="#c96a00"
          strokeWidth={3.5}
          strokeDasharray="6 4"
          pointerEvents="none"
        />
      )}
      {(view.leaks ?? []).map((path, i) => (
        <polyline
          key={`lk${i}`}
          data-leak={path[0]}
          points={path.map((c) => `${cellCx(c)},${cellCy(c)}`).join(' ')}
          fill="none"
          stroke="#ff5a4a"
          strokeOpacity={0.45}
          strokeWidth={10}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {fin?.kind === 'lose' &&
        (view.leaks ?? []).map((path, i) => (
          <polyline
            key={`lf${i}`}
            data-fx="leak-flow"
            className={calm ? undefined : 'fgx-leak'}
            style={calm ? undefined : ({ '--d': '180ms' } as CSSProperties)}
            points={path.map((c) => `${cellCx(c)},${cellCy(c)}`).join(' ')}
            fill="none"
            stroke="#e8392b"
            strokeWidth={7}
            strokeDasharray="0 18"
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        ))}
      {p.fixed.map((e) => (
        <Fence key={`f${e}`} e={e} kind="fixed" />
      ))}
      {mineFences.map((e) => (
        <Fence key={`p${e}`} e={e} kind="mine" grow={!calm && fx?.grow?.edge === e} />
      ))}
      {fx?.grow && !calm && fences.has(fx.grow.edge) && (() => {
        const s = edgeSegment(N, fx.grow.edge)
        return <Dust key={`dust${fx.grow.key}`} seg={{ x1: px(s.x1), y1: px(s.y1), x2: px(s.x2), y2: px(s.y2) }} />
      })()}
      {bump && (() => {
        const [x1, y1, x2, y2] = sideLine(pos, bump.side)
        return <line key={`bf${bump.key}`} data-fx="bump" className="fgx-flash" data-k={String(bump.key % 2)} x1={px(x1)} y1={px(y1)} x2={px(x2)} y2={px(y2)} stroke="#ff5a4a" strokeWidth={8} strokeLinecap="round" pointerEvents="none" />
      })()}
      {(view.open ?? []).map((side) => {
        const [x1, y1, x2, y2] = sideLine(pos, side)
        return view.preview === side ? null : (
          <line
            key={`ds${side}`}
            className={delayOpen ? 'fgx-open-line' : undefined}
            x1={px(x1)}
            y1={px(y1)}
            x2={px(x2)}
            y2={px(y2)}
            stroke="#5b3a1e"
            strokeWidth={3}
            strokeDasharray="6 6"
            strokeLinecap="round"
            opacity={0.55}
          />
        )
      })}
      {view.preview != null && (() => {
        const [x1, y1, x2, y2] = sideLine(pos, view.preview)
        const X1 = px(x1)
        const Y1 = px(y1)
        const X2 = px(x2)
        const Y2 = px(y2)
        return (
          <g data-preview={view.preview}>
            <line className={calm ? undefined : 'fgx-preview-glow'} x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#ffe58a" strokeOpacity={0.55} strokeWidth={20} strokeLinecap="round" />
            <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#5b3a1e" strokeWidth={14} strokeLinecap="round" />
            <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#ffc933" strokeWidth={9} strokeLinecap="round" />
            <circle data-preview-post="0" cx={X1} cy={Y1} r={6} fill="#ffc933" stroke="#5b3a1e" strokeWidth={2.2} />
            <circle data-preview-post="1" cx={X2} cy={Y2} r={6} fill="#ffc933" stroke="#5b3a1e" strokeWidth={2.2} />
          </g>
        )
      })()}
      {(view.cut ?? []).map((e) => {
        const s = edgeSegment(N, e)
        return <line key={`cut${e}`} data-cut={e} className={fin?.kind === 'lose' && !calm ? 'fgx-blink' : undefined} style={fin?.kind === 'lose' && !calm ? ({ '--d': '260ms' } as CSSProperties) : undefined} x1={px(s.x1)} y1={px(s.y1)} x2={px(s.x2)} y2={px(s.y2)} stroke="#ff5a4a" strokeWidth={6} strokeDasharray="8 6" strokeLinecap="round" />
      })}
      {view.hint && (() => {
        const s = edgeSegment(N, view.hint.fence)
        const X1 = px(s.x1)
        const Y1 = px(s.y1)
        const X2 = px(s.x2)
        const Y2 = px(s.y2)
        return (
          <g data-hint-edge={view.hint.fence} pointerEvents="none">
            <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#5b3a1e" strokeWidth={11} strokeDasharray="8 7" strokeLinecap="round" opacity={0.8} />
            <line x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#ffb703" strokeWidth={6.5} strokeDasharray="8 7" strokeLinecap="round" />
            <circle cx={X1} cy={Y1} r={4.5} fill="#ffb703" stroke="#5b3a1e" strokeWidth={2} />
            <circle cx={X2} cy={Y2} r={4.5} fill="#ffb703" stroke="#5b3a1e" strokeWidth={2} />
          </g>
        )
      })()}
      {p.flowers
        .filter((f) => f !== pos)
        .map((f) => {
          const pop = popAt(f)
          const cls = pop ? 'fgx-pop' : !calm ? 'fgx-sway' : undefined
          const st = pop ?? (!calm ? ({ '--d': `${(f % 5) * -420}ms` } as CSSProperties) : undefined)
          return <image key={`fl${f}`} data-flower={f} className={cls} style={st} href={`${ART}plop-flower.webp`} {...SYNC_IMG} x={cellCx(f) - 24} y={cellCy(f) - 26} width={48} height={52} />
        })}
      {p.weeds.map((w) => (
        <image
          key={`w${w}`}
          data-weed={w}
          className={!calm ? 'fgx-bramble' : undefined}
          style={!calm ? ({ '--d': `${(w % 4) * -650}ms` } as CSSProperties) : undefined}
          href={`${ART}bramble.webp`}
          {...SYNC_IMG}
          x={cellCx(w) - 26}
          y={cellCy(w) - 26}
          width={52}
          height={52}
        />
      ))}
      <g data-mallang={pos}>
        <g
          className={hop ? 'fgx-move' : undefined}
          data-k={hk}
          style={hop ? ({ '--hx': `${hop.dx}px`, '--hy': `${hop.dy}px`, '--fly': `${hop.flightMs}ms` } as CSSProperties) : undefined}
        >
          <ellipse className={hop ? 'fgx-shadow' : undefined} data-k={hk} cx={cellCx(pos)} cy={cellCy(pos) + 25} rx={20} ry={5} fill="#3a241033" />
          <g className={hop ? 'fgx-lift' : undefined} data-k={hk} style={hop ? ({ '--lift': `${-hop.lift}px` } as CSSProperties) : undefined}>
            <g className={hop ? 'fgx-squash' : undefined} data-k={hk}>
              <g className={moodCls} data-k={bump ? String(bump.key % 2) : undefined} style={moodStyle} data-mood={moodCls ? moodCls.slice(4) : undefined}>
                <g className={!calm && !fin ? 'fgx-idle-bob' : undefined}>
                  <image href={`${ART}mallang-${face}.webp`} {...SYNC_IMG} x={cellCx(pos) - 27} y={cellCy(pos) - 30} width={54} height={58} />
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
      {p.flowers
        .filter((f) => f === pos)
        .map((f) => (
          <g key={`badge${f}`} data-flower={f} className={popAt(f) ? 'fgx-pop' : undefined} style={popAt(f)}>
            <circle cx={cellCx(f) + 20} cy={cellCy(f) - 20} r={14} fill="#fff3dc" stroke="#5b3a1e" strokeWidth={2} />
            <image href={`${ART}plop-flower.webp`} {...SYNC_IMG} x={cellCx(f) + 8} y={cellCy(f) - 33} width={24} height={26} />
          </g>
        ))}
      {(view.open ?? []).map((side) => {
        const [x, y] = sideMid(pos, side)
        const on = view.preview === side
        return (
          <g key={`h${side}`} className={delayOpen ? 'fgx-open-in' : undefined}>
            <circle data-dot={side} cx={x} cy={y} r={on ? 9 : 7} fill={on ? '#ffc933' : '#fff3dc'} stroke="#5b3a1e" strokeWidth={2.2} />
          </g>
        )
      })}
      {view.finger && <FingerMark {...view.finger} calm={calm} />}
      {fin?.kind === 'win' && !calm && <Ring x={cellCx(pos)} y={cellCy(pos)} at={end - 60} gold={fin.fewest} />}
      {fin?.kind === 'win' && !calm && <Petals seed={pos * 31 + p.flowers.length} size={B} at={end} />}
      {fin?.kind === 'win' && fin.fewest && <FewestRibbon cx={B / 2} at={end + 220} calm={calm} />}
      </g>
    </svg>
  )
})
