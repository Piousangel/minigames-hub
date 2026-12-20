'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Cell, FlowState } from '@/lib/games/flow/engine'
import type { PlayOptions, SoundName } from '@/lib/sound/useGameSound'
import { FlowBloomBurstGlyph, FlowEndpointGlyph, GARDEN_BOARD, U, cellCenter, pipePalette } from './flowArt'
import {
  BLOCK_BLINK_MS,
  BLOCK_BOUNCE_MS,
  BLOOM_MS,
  FILL_NUDGE_TOAST,
  FILL_NUDGE_TOAST_MS,
  GLOW_MS,
  LINK_POP_GAP_MS,
  LINK_THICKEN_MS,
  POP_MS,
  RING_MS,
  RIPPLE_AT_MS,
  RIPPLE_CELL_MS,
  RIPPLE_SOUND,
  WIN_POP_GAP_MS,
  WIN_SOUND_AT_MS,
  blockBounceOffset,
  emptyCells,
  glowOrder,
  glowStarts,
  rippleDelays,
} from './flowFeel'

type PaintColor = (name: string) => string
type Play = (name: SoundName, opts?: PlayOptions) => void

/**
 * 줄 연출 그림(카드 779 D1·D3):
 * - thicken: 한 번 굵어졌다 돌아오는 줄(D3)
 * - halo: 부드럽게 퍼지는 빛 띠
 * - glow(comet=true): 끝점 → 끝점으로 흐르는 밝은 꼬리(D1)
 * - ring: 두 끝점(at=0·1) 모두에서 퍼지는 고리(D1·D3)
 * - pop: 두 끝점이 튀는 겹(D1·D3)
 * - bloom(flowers=true): 끝점에 작은 꽃이 피어오르는 겹(D1)
 * 겹쳐 그린 것은 처음부터 투명이라 애니메이션 밖에서는 원래 판 그림만 보인다.
 */
function PipeFxSvg({
  state,
  colors,
  paint,
  comet,
  flowers = false,
}: {
  state: FlowState
  colors: readonly string[]
  paint: PaintColor
  comet: boolean
  flowers?: boolean
}) {
  const W = state.size * U
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${W}`} preserveAspectRatio="none">
      {colors.map((color, i) => {
        const path = state.paths[color] ?? []
        if (path.length < 2) return null
        const pts = path.map(cellCenter)
        const points = pts.map((p) => `${p[0]},${p[1]}`).join(' ')
        const len = (path.length - 1) * U
        const tail = Math.min(len, U * 1.4)
        const c = paint(color)
        const pal = pipePalette(color)
        return (
          <g key={color} data-color={color}>
            <polyline data-fx="halo" data-i={i} points={points} fill="none" stroke={pal.hi} strokeWidth={U * 0.6} strokeLinecap="round" strokeLinejoin="round" opacity={0} />
            <polyline data-fx="thicken" data-i={i} points={points} fill="none" stroke={c} strokeWidth={U * 0.34} strokeLinecap="round" strokeLinejoin="round" opacity={0} />
            {comet && (
              <polyline
                data-fx="glow"
                data-i={i}
                data-len={len}
                data-tail={tail}
                points={points}
                fill="none"
                className="flow-glow-line"
                strokeWidth={U * 0.14}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={`${tail} ${len + tail}`}
                strokeDashoffset={tail}
                opacity={0}
              />
            )}
            {[pts[0], pts[pts.length - 1]].map(([x, y], at) => (
              <g key={at}>
                <circle
                  data-fx="ring"
                  data-i={i}
                  data-at={at}
                  cx={x}
                  cy={y}
                  r={U * 0.3}
                  fill="none"
                  stroke={c}
                  strokeWidth={U * 0.06}
                  opacity={0}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                />
                <g data-fx="pop" data-i={i} data-at={at} opacity={0} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                  <FlowEndpointGlyph x={x} y={y} color={color} connected solved={flowers} decorative />
                </g>
                {flowers && (
                  <g data-fx="bloom" data-i={i} data-at={at} opacity={0} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                    <FlowBloomBurstGlyph x={x} y={y} color={color} />
                  </g>
                )}
              </g>
            ))}
          </g>
        )
      })}
    </svg>
  )
}

type Run = (el: Element | null | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions) => void

/** Web Animations로 건다. el.animate가 없으면(구형·jsdom) 아무것도 안 한다 — 겹친 그림은 투명이라 판 그림만 보인다. */
function animator(): { run: Run; anims: Animation[] } {
  const anims: Animation[] = []
  const run: Run = (el, frames, opts) => {
    if (el && typeof (el as HTMLElement).animate === 'function') anims.push((el as HTMLElement).animate(frames, opts))
  }
  return { run, anims }
}

/** PipeFxSvg의 겹에 애니메이션: starts[i] = i번째 줄 출발(ms), popGap = 앞 끝점 → 뒤 끝점 간격(ms). */
function runPipeFx(root: HTMLElement | null, run: Run, starts: readonly number[], popGap: number) {
  const all = (sel: string) => Array.from(root?.querySelectorAll<SVGElement>(sel) ?? [])
  const at = (el: SVGElement) => starts[Number(el.dataset.i)] ?? 0
  // 밝은 꼬리: 줄을 따라 끝점 → 끝점(대시 오프셋)
  for (const el of all('[data-fx="glow"]')) {
    const len = Number(el.dataset.len)
    const tail = Number(el.dataset.tail)
    run(
      el,
      [
        { strokeDashoffset: tail, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { opacity: 1, offset: 0.82 },
        { strokeDashoffset: -len, opacity: 0 },
      ],
      { duration: GLOW_MS, delay: at(el), easing: 'cubic-bezier(.4,.1,.5,1)', fill: 'both' },
    )
  }
  // 파이프가 한 번 굵어졌다 돌아온다(D3·D1)
  for (const el of all('[data-fx="thicken"]')) {
    run(
      el,
      [
        { strokeWidth: `${U * 0.34}`, opacity: 0.95 },
        { strokeWidth: `${U * 0.54}`, opacity: 0.98, offset: 0.36 },
        { strokeWidth: `${U * 0.34}`, opacity: 0 },
      ],
      { duration: LINK_THICKEN_MS, delay: at(el), easing: 'cubic-bezier(.25,1.2,.4,1)', fill: 'both' },
    )
  }
  // 줄이 한 번 부풀어 빛난다
  for (const el of all('[data-fx="halo"]')) {
    run(el, [{ opacity: 0 }, { opacity: 0.45, offset: 0.4 }, { opacity: 0 }], { duration: popGap + POP_MS + 120, delay: at(el), easing: 'ease-out', fill: 'both' })
  }
  // 끝점: 앞 끝점이 먼저, 뒤 끝점이 popGap 뒤에 튄다
  for (const el of all('[data-fx="pop"]')) {
    run(
      el,
      [
        { transform: 'scale(1)', opacity: 0.9 },
        { transform: 'scale(1.38)', opacity: 0.95, offset: 0.35 },
        { transform: 'scale(1)', opacity: 0 },
      ],
      { duration: POP_MS, delay: at(el) + Number(el.dataset.at) * popGap, easing: 'cubic-bezier(.3,1.6,.5,1)', fill: 'both' },
    )
  }
  // 두 끝점 모두에서 고리가 퍼진다(D3·D1)
  for (const el of all('[data-fx="ring"]')) {
    run(
      el,
      [
        { transform: 'scale(1)', opacity: 0.9 },
        { transform: 'scale(2.25)', opacity: 0 },
      ],
      { duration: RING_MS, delay: at(el) + Number(el.dataset.at) * popGap, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' },
    )
  }
  // 푸는 순간 끝점에 작은 꽃이 핀다(D1)
  for (const el of all('[data-fx="bloom"]')) {
    run(
      el,
      [
        { transform: 'scale(0.35) rotate(-18deg)', opacity: 0 },
        { transform: 'scale(1.26) rotate(8deg)', opacity: 1, offset: 0.45 },
        { transform: 'scale(1.02) rotate(0deg)', opacity: 0.95, offset: 0.82 },
        { transform: 'scale(1) rotate(0deg)', opacity: 0 },
      ],
      { duration: BLOOM_MS, delay: at(el) + Number(el.dataset.at) * popGap, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'both' },
    )
  }
}

const LAYER_STYLE = { zIndex: 4, willChange: 'transform' } as const

/**
 * 푸는 순간 판 위 보상(카드 779 D1). 판(position: relative) 안에 absolute inset-0으로 깔린다(포인터 0, 화면 읽기 0).
 * - 방금 이은 줄부터 한 줄씩 빛이 끝점 → 끝점으로 흐르고(줄이 굵어지며 빛난다), 두 끝점에 작은 꽃이 피고 고리가 퍼진다.
 * - 마지막 칸에서 판 전체로 밝은 물결이 번진다(+ 높은 '반짝'). 'win' 아르페지오는 줄 빛과 함께 오른다.
 * 엔진 상태는 읽기만 한다. 움직임 줄이기면 부모가 그리지 않는다(정보 = 다 채운 판·핀 꽃은 그대로). 판이 바뀌면(won false)
 * 부모가 빼서 타이머·애니메이션이 함께 정리된다.
 */
export function FlowCelebration({
  state,
  lead,
  origin,
  paint,
  play,
}: {
  state: FlowState
  /** 방금 이은 줄의 색 — 빛이 이 줄부터 흐른다 */
  lead: string | null
  /** 마지막으로 채운 칸 — 물결이 여기서 번진다 */
  origin: Cell
  paint: PaintColor
  play: Play
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const { size } = state
  const order = glowOrder(
    state.pairs.map((p) => p.color),
    lead,
  )
  const starts = glowStarts(order.length)
  const ripple = rippleDelays(size, origin)

  // 첫 페인트 전에 애니메이션을 건다(useLayoutEffect) — 겹친 그림이 한 프레임 보였다 사라지는 깜빡임 0.
  useLayoutEffect(() => {
    const root = rootRef.current
    const { run, anims } = animator()
    runPipeFx(root, run, starts, WIN_POP_GAP_MS)
    // 물결: 마지막 칸에서 판 전체로 한 번 밝아진다
    for (const el of Array.from(root?.querySelectorAll<HTMLElement>('[data-fx="ripple"]') ?? [])) {
      run(el, [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], {
        duration: RIPPLE_CELL_MS,
        delay: ripple[Number(el.dataset.k)],
        easing: 'ease-out',
        fill: 'both',
      })
    }
    const timers = [
      window.setTimeout(() => play('win'), WIN_SOUND_AT_MS),
      window.setTimeout(() => play(RIPPLE_SOUND.name, { pitch: RIPPLE_SOUND.pitch }), RIPPLE_AT_MS),
    ]
    return () => {
      for (const t of timers) window.clearTimeout(t)
      for (const a of anims) a.cancel()
    }
    // 한 번 푼 판의 연출은 마운트 때 한 번만 — 판이 바뀌면 부모가 빼고, 새로 풀면 key로 다시 단다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={rootRef} data-testid="flow-celebration" aria-hidden="true" className="pointer-events-none absolute inset-0" style={LAYER_STYLE}>
      <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {ripple.map((_, k) => (
          <div key={k} data-fx="ripple" data-k={k} className="flow-ripple-cell" style={{ opacity: 0 }} />
        ))}
      </div>
      <PipeFxSvg state={state} colors={order} paint={paint} comet flowers />
    </div>
  )
}

/**
 * 한 줄을 이은 순간(카드 779 D3): 그 파이프가 한 번 굵어졌다 돌아오고, 두 끝점 고리가 퍼지며 끝점이 튄다(차임·진동은 부모가).
 * 다음에 이을 때 부모가 key로 다시 단다. 끝나면 투명이라 그대로 두어도 판 그림만 보인다. 움직임 줄이기면 부모가 그리지 않는다.
 */
export function FlowLinkPop({ state, color, paint }: { state: FlowState; color: string; paint: PaintColor }) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const { run, anims } = animator()
    runPipeFx(rootRef.current, run, [0], LINK_POP_GAP_MS)
    return () => {
      for (const a of anims) a.cancel()
    }
  }, [])
  return (
    <div ref={rootRef} data-testid="flow-link-pop" data-color={color} aria-hidden="true" className="pointer-events-none absolute inset-0" style={LAYER_STYLE}>
      <PipeFxSvg state={state} colors={[color]} paint={paint} comet={false} />
    </div>
  )
}

/**
 * 막힌 칸으로 끌었을 때(카드 779 D3):
 * - 파이프 머리가 막힌 칸 쪽으로 짧게 튕겼다가 돌아온다(block-head + 경계 충돌 선 block-spark).
 * - 막은 파이프(또는 막은 끝점)가 한 번 밝게 깜빡인다(block-blink).
 * 움직임 줄이기면 부모가 그리지 않는다.
 */
export function FlowBlockFx({
  state,
  color,
  blocker,
  from,
  to,
}: {
  state: FlowState
  color: string
  blocker: string | null
  from: Cell
  to: Cell
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const W = state.size * U
  const [hx, hy] = cellCenter(from)
  const [tx, ty] = cellCenter(to)
  const [dx, dy] = blockBounceOffset(from, to)
  const midX = (hx + tx) / 2
  const midY = (hy + ty) / 2
  const horizontal = from[0] === to[0]
  const activePal = pipePalette(color)
  const blockerPal = blocker ? pipePalette(blocker) : null
  const blockerPath = blocker ? state.paths[blocker] ?? [] : []
  const blockerPts = blockerPath.map(cellCenter)
  const blockerPair = blocker ? state.pairs.find((p) => p.color === blocker) : null

  useLayoutEffect(() => {
    const root = rootRef.current
    const { run, anims } = animator()
    const head = root?.querySelector<SVGElement>('[data-fx="block-head"]')
    const squash = horizontal ? 'scale(1.18, 0.88)' : 'scale(0.88, 1.18)'
    const recoil = horizontal ? 'scale(0.94, 1.06)' : 'scale(1.06, 0.94)'
    run(
      head,
      [
        { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) ${squash}`, opacity: 1, offset: 0.34 },
        { transform: `translate(${Math.round(-dx * 0.25)}px, ${Math.round(-dy * 0.25)}px) ${recoil}`, opacity: 0.95, offset: 0.68 },
        { transform: 'translate(0px, 0px) scale(1)', opacity: 0 },
      ],
      { duration: BLOCK_BOUNCE_MS, easing: 'cubic-bezier(.25,1.2,.4,1)', fill: 'both' },
    )
    const spark = root?.querySelector<SVGElement>('[data-fx="block-spark"]')
    run(
      spark,
      [
        { opacity: 0, transform: 'scale(0.6)' },
        { opacity: 0.95, transform: 'scale(1.12)', offset: 0.35 },
        { opacity: 0, transform: 'scale(1.3)' },
      ],
      { duration: BLOCK_BOUNCE_MS, easing: 'ease-out', fill: 'both' },
    )
    for (const el of Array.from(root?.querySelectorAll<SVGElement>('[data-fx="block-blink"]') ?? [])) {
      run(
        el,
        [
          { opacity: 0 },
          { opacity: 0.95, offset: 0.26 },
          { opacity: 0.2, offset: 0.56 },
          { opacity: 0.78, offset: 0.78 },
          { opacity: 0 },
        ],
        { duration: BLOCK_BLINK_MS, easing: 'ease-out', fill: 'both' },
      )
    }
    return () => {
      for (const a of anims) a.cancel()
    }
  }, [dx, dy, horizontal])

  return (
    <div
      ref={rootRef}
      data-testid="flow-block-fx"
      data-color={color}
      data-blocker={blocker ?? ''}
      data-from={`${from[0]},${from[1]}`}
      data-to={`${to[0]},${to[1]}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={LAYER_STYLE}
    >
      <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${W}`} preserveAspectRatio="none">
        {/* 막은 파이프(또는 막은 끝점)가 한 번 깜빡인다 */}
        {blocker && blockerPal && (
          <g data-fx="block-blink" opacity={0}>
            {blockerPts.length >= 2 && (
              <>
                <polyline
                  points={blockerPts.map((pt) => `${pt[0]},${pt[1]}`).join(' ')}
                  fill="none"
                  stroke={GARDEN_BOARD.cream}
                  strokeWidth={U * 0.48}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={blockerPts.map((pt) => `${pt[0]},${pt[1]}`).join(' ')}
                  fill="none"
                  stroke={blockerPal.hi}
                  strokeWidth={U * 0.32}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}
            {blockerPair &&
              [blockerPair.a, blockerPair.b].map((ep, idx) => {
                const [ex, ey] = cellCenter(ep)
                return <circle key={idx} cx={ex} cy={ey} r={U * 0.38} fill="none" stroke={GARDEN_BOARD.cream} strokeWidth={U * 0.09} />
              })}
            <circle cx={tx} cy={ty} r={U * 0.34} fill="none" stroke={GARDEN_BOARD.sun} strokeWidth={U * 0.08} />
          </g>
        )}

        {/* 경계 충돌 표시 */}
        <g
          data-fx="block-spark"
          opacity={0}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          stroke={GARDEN_BOARD.ink}
          strokeWidth={U * 0.045}
          strokeLinecap="round"
        >
          {horizontal ? (
            <>
              <line x1={midX} y1={midY - 22} x2={midX} y2={midY - 10} />
              <line x1={midX} y1={midY + 10} x2={midX} y2={midY + 22} />
            </>
          ) : (
            <>
              <line x1={midX - 22} y1={midY} x2={midX - 10} y2={midY} />
              <line x1={midX + 10} y1={midY} x2={midX + 22} y2={midY} />
            </>
          )}
        </g>

        {/* 파이프 머리가 짧게 튕긴다 */}
        <g data-fx="block-head" opacity={0} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
          <circle cx={hx} cy={hy} r={U * 0.25} fill={activePal.fill} stroke={GARDEN_BOARD.ink} strokeWidth={U * 0.045} />
          <circle cx={hx - 5} cy={hy - 5} r={U * 0.08} fill={GARDEN_BOARD.cream} opacity={0.85} />
        </g>
      </svg>
    </div>
  )
}

/**
 * 다 이었는데 덜 채움(카드 779 D2). 판 안 absolute inset-0(포인터 0). 빈 칸에 은은한 표시(움직임 있으면 0.6초 맥박),
 * 판 위쪽에 짧은 안내(FILL_NUDGE_TOAST_MS 뒤 사라진다). 상태가 이 조건에 들어올 때 부모가 단다 — 다시 들어오면 안내도 다시.
 * 움직임 줄이기: 맥박·떠오름 없이 같은 표시·같은 안내.
 */
export function FlowFillNudge({ state, reduced }: { state: FlowState; reduced: boolean }) {
  const [toast, setToast] = useState(true)
  useEffect(() => {
    const id = window.setTimeout(() => setToast(false), FILL_NUDGE_TOAST_MS)
    return () => window.clearTimeout(id)
  }, [])
  const { size } = state
  const cells = emptyCells(state)
  return (
    <div data-testid="flow-fill-nudge" className="pointer-events-none absolute inset-0" style={{ zIndex: 4 }}>
      {cells.map(([r, c]) => (
        <div
          key={`${r}-${c}`}
          aria-hidden="true"
          data-fx="empty"
          data-cell={`${r},${c}`}
          className={`flow-empty-cell${reduced ? '' : ' flow-empty-pulse'}`}
          style={{ left: `${(c / size) * 100}%`, top: `${(r / size) * 100}%`, width: `${100 / size}%`, height: `${100 / size}%` }}
        />
      ))}
      {toast && (
        <p
          role="status"
          data-testid="flow-fill-toast"
          className={`absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#b86204] bg-[#fffaf0]/95 px-3.5 py-1.5 text-sm font-bold text-[#3a2410] shadow-md${reduced ? '' : ' flow-toast-in'}`}
        >
          {FILL_NUDGE_TOAST}
        </p>
      )}
    </div>
  )
}
