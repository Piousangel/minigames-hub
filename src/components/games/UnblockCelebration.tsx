'use client'

import { useLayoutEffect, useRef } from 'react'
import { EXIT_ROW, GRID, type Block } from '@/lib/games/unblock/engine'
import type { PlayOptions, SoundName } from '@/lib/sound/useGameSound'
import { BloomFlower } from './UnblockGardenArt'
import {
  BLOOM_PITCH,
  BURST_LIFE_MS,
  BURST_MS,
  ESCAPE_DELAY_MS,
  ESCAPE_EASE,
  ESCAPE_MS,
  ESCAPE_TRANSFORM,
  GATE_OPEN_MS,
  GHOSTS,
  PERFECT_MS,
  PERFECT_SOUND,
  gatePetals,
  pathBlooms,
} from './unblockFeel'

const pct = (n: number) => `${(n / GRID) * 100}%`

/** 날갯짓 잔상 — 보미 실루엣(몸·머리·날개)만 옅게. 장식(aria-hidden), data-art 없음(보미 검사·선택자와 겹치지 않게). */
function BomiGhost() {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet" className="block h-full w-full overflow-visible">
      <path d="M80 34C60 31 43 21 47 12C51 4 70 7 80 34zM92 33C87 18 94 5 105 8C116 11 110 27 92 33z" fill="#fffaf0" />
      <rect x="8" y="32" width="150" height="60" rx="30" fill="#ffe7a3" />
      <circle cx="150" cy="60" r="38" fill="#ffe7a3" />
    </svg>
  )
}

/** 최소 수 반짝이(네 갈래 별) */
function Sparkle() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="block h-full w-full overflow-visible">
      <path d="M10 0C11 7 13 9 20 10C13 11 11 13 10 20C9 13 7 11 0 10C7 9 9 7 10 0z" fill="#fffaf0" stroke="#5b3a1e" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}

const SPARKS = [
  { dx: -0.32, dy: -0.38, s: 0.26 },
  { dx: 0.34, dy: -0.3, s: 0.2 },
  { dx: 0.36, dy: 0.22, s: 0.16 },
]

/**
 * 푸는 순간 판 위 보상(카드 769 D1). 판(position: relative) 안에 absolute inset-0으로 깔린다(포인터 0, 화면 읽기 0).
 * - 움직임 있음: 잔상 2개가 보미를 따라 문 밖으로, 문빛, 꽃잎, 길 3칸에 평가만큼 꽃이 차례로(+차임), 최소 수면 반짝이(+높은 음).
 * - 움직임 줄이기: 끝 모습만 — 길 꽃(평가 수 = 정보)이 처음부터 보이고(보미는 부모가 바로 숨김) 소리·움직임은 없다
 *   (결과 창 차임은 예전처럼 덮개가 맡는다).
 * 엔진 상태는 읽기만 한다. 판이 바뀌면(won false) 부모가 빼서 타이머·애니메이션이 함께 정리된다.
 */
export function UnblockCelebration({
  blocks,
  rating,
  reduced,
  play,
}: {
  blocks: readonly Block[]
  rating: number
  reduced: boolean
  play: (name: SoundName, opts?: PlayOptions) => void
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const blooms = pathBlooms(blocks, rating)
  const perfect = rating === 3
  const target = blocks.find((b) => b.target)
  const petals = reduced ? [] : gatePetals(perfect)

  // 첫 페인트 전에 애니메이션을 건다(useLayoutEffect) — 꽃·문빛이 한 프레임 다 보였다 사라지는 깜빡임 0.
  useLayoutEffect(() => {
    if (reduced) return
    const root = rootRef.current
    const timers: number[] = []
    const anims: Animation[] = []
    const cellPx = (root?.getBoundingClientRect().width ?? 0) / GRID
    const run = (el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
      if (el && typeof (el as HTMLElement).animate === 'function') anims.push((el as HTMLElement).animate(frames, opts))
    }
    const all = (sel: string) => Array.from(root?.querySelectorAll<HTMLElement>(sel) ?? [])
    // Web Animations가 없는 브라우저: 움직임 없이 길 꽃(정보)만 보인다
    if (root && typeof root.animate !== 'function') for (const el of all('[data-fx="bloom"]')) el.style.opacity = ''
    // 잔상: 보미와 같은 길을 조금 늦게
    all('[data-fx="ghost"]').forEach((el, i) =>
      run(el, [{ transform: 'none', opacity: GHOSTS[i].alpha }, { transform: ESCAPE_TRANSFORM, opacity: 0 }], {
        duration: ESCAPE_MS,
        delay: ESCAPE_DELAY_MS + GHOSTS[i].lag,
        easing: ESCAPE_EASE,
        fill: 'both',
      }),
    )
    // 문빛: 문이 열리며 밝아졌다가 은은하게 남는다
    run(root?.querySelector('[data-fx="glow"]') ?? null, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.15)', offset: 0.55 }, { opacity: 0.75, transform: 'scale(1)' }], {
      duration: GATE_OPEN_MS + 360,
      easing: 'ease-out',
      fill: 'both',
    })
    // 꽃잎: 문에서 판 쪽·위아래로
    all('[data-fx="petal"]').forEach((el, i) => {
      const p = petals[i]
      if (!p) return
      run(
        el,
        [
          { transform: 'translate(0,0) rotate(0deg) scale(.3)', opacity: 0 },
          { transform: `translate(${p.dx * cellPx * 0.35}px,${p.dy * cellPx * 0.35}px) rotate(${p.rot * 0.3}deg) scale(1)`, opacity: 1, offset: 0.18 },
          { transform: `translate(${p.dx * cellPx}px,${p.dy * cellPx}px) rotate(${p.rot}deg) scale(.85)`, opacity: 0 },
        ],
        { duration: BURST_LIFE_MS, delay: BURST_MS + p.delay, easing: 'cubic-bezier(.15,.7,.35,1)', fill: 'both' },
      )
    })
    // 길 꽃: 한 송이씩 튀어 피고(핀 꽃마다 차임), 봉오리는 조용히
    all('[data-fx="bloom"]').forEach((el, i) => {
      const b = blooms[i]
      if (!b) return
      run(
        el,
        [
          { transform: 'translateY(30%) scale(0) rotate(-24deg)', opacity: 0 },
          { transform: 'translateY(-6%) scale(1.2) rotate(6deg)', opacity: 1, offset: 0.62 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 380, delay: b.at, easing: 'cubic-bezier(.3,.9,.4,1)', fill: 'both' },
      )
      if (b.open) timers.push(window.setTimeout(() => play('match', { pitch: BLOOM_PITCH[i] }), b.at))
    })
    if (perfect) {
      run(root?.querySelector('[data-fx="halo"]') ?? null, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: PERFECT_MS - 120, easing: 'ease-out', fill: 'both' })
      all('[data-fx="spark"]').forEach((el, i) =>
        run(el, [{ transform: 'scale(0) rotate(0deg)', opacity: 0 }, { transform: 'scale(1.25) rotate(45deg)', opacity: 1, offset: 0.5 }, { transform: 'scale(.9) rotate(90deg)', opacity: 0.9 }], {
          duration: 420,
          delay: PERFECT_MS + (i % 3) * 40,
          easing: 'ease-out',
          fill: 'both',
        }),
      )
      timers.push(window.setTimeout(() => play(PERFECT_SOUND.name, { pitch: PERFECT_SOUND.pitch }), PERFECT_MS))
    }
    return () => {
      for (const t of timers) window.clearTimeout(t)
      for (const a of anims) a.cancel()
    }
    // 판 하나에 한 번(마운트 시). blooms·petals는 같은 판이면 같은 값이다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced])

  return (
    <div ref={rootRef} data-testid="unblock-celebration" data-perfect={perfect ? '' : undefined} className="pointer-events-none absolute inset-0" aria-hidden="true">
      {/* 문빛 — 판 오른쪽 끝(문 틈)에서 길 쪽으로 번진다. 판을 싼 줄의 가로 자름 안에서 끝나는 폭 */}
      {!reduced && (
        <div
          data-fx="glow"
          className="absolute"
          style={{
            left: 'calc(100% - 56px)',
            width: 80,
            top: pct(EXIT_ROW - 0.35),
            height: pct(1.7),
            zIndex: 9,
            opacity: 0,
            background: 'radial-gradient(closest-side, rgba(255,246,200,.95), rgba(255,243,176,.55) 45%, rgba(255,243,176,0))',
          }}
        />
      )}
      {/* 최소 수: 길 꽃 뒤 은은한 띠 */}
      {perfect && !reduced && blooms.length > 0 && (
        <div
          data-fx="halo"
          className="absolute rounded-full"
          style={{
            left: pct(blooms[0].col + 0.08),
            width: pct(blooms.length - 0.16),
            top: pct(EXIT_ROW + 0.12),
            height: pct(0.76),
            zIndex: 9,
            opacity: 0,
            background: 'radial-gradient(closest-side, rgba(255,250,225,.95), rgba(255,243,176,0))',
          }}
        />
      )}
      {/* 길 꽃 — 평가 수만큼 핀 꽃, 나머지 봉오리(표시만) */}
      {blooms.map((b, i) => (
        <div
          key={`${b.row}-${b.col}`}
          data-fx="bloom"
          data-open={b.open ? '1' : '0'}
          className="absolute"
          // 움직임 있음: 필 때까지 숨김(애니메이션 fill이 맡는다). 줄이기: 처음부터 보인다.
          style={{ left: pct(b.col + 0.19), top: pct(b.row + 0.06), width: pct(0.62), height: pct(0.78), zIndex: 9, transformOrigin: '50% 100%', opacity: reduced ? undefined : 0 }}
        >
          <BloomFlower open={b.open} i={i} />
        </div>
      ))}
      {perfect &&
        !reduced &&
        blooms.flatMap((b, i) =>
          SPARKS.map((s, k) => (
            <div
              key={`s${i}-${k}`}
              data-fx="spark"
              className="absolute"
              style={{ left: pct(b.col + 0.5 + s.dx - s.s / 2), top: pct(b.row + 0.45 + s.dy - s.s / 2), width: pct(s.s), height: pct(s.s), zIndex: 9, opacity: 0 }}
            >
              <Sparkle />
            </div>
          )),
        )}
      {/* 날갯짓 잔상 — 보미(z 10) 아래, 보미가 푼 자리에서 함께 출발 */}
      {!reduced &&
        target &&
        GHOSTS.map((g, i) => (
          <div
            key={`g${i}`}
            data-fx="ghost"
            className="absolute"
            style={{ left: pct(target.col), top: pct(target.row), width: pct(target.len), height: pct(1), padding: 3, zIndex: 9, opacity: 0 }}
          >
            <BomiGhost />
          </div>
        ))}
      {/* 꽃잎 — 문에서 터진다(조각 위 z 11). 결과 창(1000ms) 전에 다 사라진다 */}
      {petals.map((p, i) => (
        <span
          key={`p${i}`}
          data-fx="petal"
          className="absolute block"
          style={{
            left: `calc(100% - ${pct(p.size / 2)})`,
            top: pct(EXIT_ROW + 0.5 - p.size / 2),
            width: pct(p.size),
            height: pct(p.size * 0.7),
            zIndex: 11,
            opacity: 0,
            background: p.color,
            border: '1.5px solid #5b3a1e',
            borderRadius: '80% 0 80% 0',
          }}
        />
      ))}
    </div>
  )
}
