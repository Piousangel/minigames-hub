/**
 * Recoil 그림(카드 796 2차 — 아트·정원 톤). 화면에만 쓰인다: 엔진·시드·점수·저장과 무관하다.
 * 판정은 그대로다 — 배 반지름 SHIP_R(5)·별 줍기 PICK_R(12)·벽 사각형은 엔진 값이고, 그림은 그 둘레에 얹기만 한다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 안의 낮 하늘 상자. 위 연하늘 → 아래 연민트, 16단위 점 격자(조준 눈금), 옅은 구름 셋(장식, 판정 없음).
 * - 주인공: 살구 젤리 새싹 — 허브 말랑이 세계(정원·젤리)의 작은 젤리 친구. 머리에 새싹 두 잎, 한쪽에 나팔꽃 꽃가루 분사구.
 *   분사구는 조준 방향(꽃가루가 나가는 쪽)을, 두 눈은 갈 쪽(움직이면 속도, 멈춰 있으면 조준 반대쪽)을 본다. 몸 반지름 7은 판정 5보다 크다 —
 *   벽에 닿는 순간은 스쿼시(recoilFeel)가 몸을 판정 크기까지 눌러 겹쳐 보이지 않는다.
 * - 별: 통통한 손그림 별(해바라기색 + ink 윤곽 + 단단한 그림자). 벽: 테라코타 벽돌 들보(크림 줄눈 + 윗면 빛).
 * - 색은 정원 토큰(--garden-*)을 먼저 쓰고, 토큰에 없는 하늘·젤리·테라코타만 여기 둔다(Solitaire 뒷면과 같은 테라코타).
 *
 * 대비(판 요소 ≥3:1, 하늘 위 #cbe8f8 ~ 아래 #eef8f1): ink 윤곽 7.95~9.34 · 벽 테라코타 면 3.34~3.93 · 예고 점선 ink-soft 5.12~6.02 ·
 * 움직임 선 leaf-text 4.93~5.79. 별·젤리 면(해바라기·살구)은 하늘과 밝기가 비슷해 모양은 ink 윤곽이 맡는다(1.4.11 그래픽 대비).
 */
import { memo } from 'react'
import { ARENA_H, ARENA_W, FP, type Wall } from '@/lib/games/recoil/engine'
import { FEEL_MS, type Particle } from './recoilFeel'

/** 하늘 위·아래(대비 계산 기준) */
export const SKY_TOP = '#cbe8f8'
export const SKY_BOTTOM = '#eef8f1'
const TERRACOTTA = '#c65a3a'
const JELLY_HI = '#ffd9b5'
const JELLY = '#ffb27a' // = --garden-apricot (그라데이션 stop은 토큰 var를 못 받는 브라우저가 있어 값으로)
const JELLY_LO = '#f08a5a'
const GLOSS = '#fff8ea'

const INK = 'var(--garden-ink)'
const INK_DEEP = 'var(--garden-ink-deep)'
const ink = (pct: number) => `color-mix(in srgb, var(--garden-ink-deep) ${pct}%, transparent)`
const cream = (pct: number) => `color-mix(in srgb, var(--garden-paper) ${pct}%, transparent)`

/** 예고 점선·움직임 선·끝 고리 색(정원 토큰) */
export const PATH_INK = 'var(--garden-ink-soft)'
export const MOTION_INK = 'var(--garden-leaf-text)'
export const WIN_INK = 'var(--garden-leaf-text)'
export const LOSE_INK = 'var(--garden-coral-text)'

/** 그림 배율: 젤리·분사구는 반지름 7 기준으로 그리고 1.2배로 얹는다(390 판 1단위 ≈ 1.04px라 7이면 얼굴이 안 읽힌다) */
const JELLY_SCALE = 1.2
/** 몸 반지름(그림, 판 단위). 판정 SHIP_R = 5보다 커서, 벽·틀에 닿아 있으면 recoilFeel.contactSquish로 닿은 쪽을 눌러 그린다(박혀 보이지 않게).
 * 새싹·분사구 끝은 벽 아래 겹(벽을 젤리 위에 그린다)이라 가려진다. */
export const JELLY_R = 7 * JELLY_SCALE
/** 분사구 끝(꽃가루가 나오는 자리, 판 단위) */
export const NOZZLE_TIP = 11.6 * JELLY_SCALE

/** 통통한 5각 별(바깥 7.6·안 3.9, 꼭짓점 위) — 윤곽을 둥근 이음으로 그려 손그림처럼 */
export const STAR_PATH = (() => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 7.6 : 3.9
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
  })
  return `M${pts.join('L')}Z`
})()

const u = (v: number) => v / FP

/** 하늘 상자 바탕: 그라데이션·점 격자·구름·윤곽. 판마다 같아서 한 번만 그린다(memo, props 없음). */
export const ArenaBackdrop = memo(function ArenaBackdrop() {
  return (
    <>
      <defs>
        <linearGradient id="rc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={SKY_TOP} />
          <stop offset="1" stopColor={SKY_BOTTOM} />
        </linearGradient>
        {/* 16단위 점 격자 — 예전 가는 격자선 대신 씨앗 판 점(조준 눈금) */}
        <pattern id="rc-dots" x="8" y="8" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="0.75" fill={INK} fillOpacity={0.16} />
        </pattern>
        <radialGradient id="rc-jelly" cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor={JELLY_HI} />
          <stop offset="0.55" stopColor={JELLY} />
          <stop offset="1" stopColor={JELLY_LO} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={ARENA_W} height={ARENA_H} rx={6} fill="url(#rc-sky)" />
      <rect x={0} y={0} width={ARENA_W} height={ARENA_H} rx={6} fill="url(#rc-dots)" />
      {/* 옅은 구름(장식) — 윤곽이 없어 장애물(ink 윤곽)과 헷갈리지 않는다 */}
      <g fill={cream(70)} aria-hidden="true">
        <Cloud x={52} y={34} s={1} />
        <Cloud x={262} y={58} s={0.8} />
        <Cloud x={196} y={192} s={0.9} />
      </g>
      <rect x={0.75} y={0.75} width={ARENA_W - 1.5} height={ARENA_H - 1.5} rx={5.5} fill="none" stroke={INK} strokeWidth={1.5} />
    </>
  )
})

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={0} rx={14} ry={5} />
      <circle cx={-5} cy={-4} r={5.5} />
      <circle cx={4} cy={-5.5} r={6.5} />
    </g>
  )
}

/** 벽돌 줄눈 위치(벽 긴 쪽을 따라 12단위마다, 양 끝 4단위 안쪽은 비움) — 순수 함수 */
export function brickJoints(w: { x: number; y: number; w: number; h: number }): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const horizontal = w.w >= w.h
  const len = horizontal ? w.w : w.h
  const out: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
  for (let t = 12; t < len - 4; t += 12) {
    if (horizontal) out.push({ x1: w.x + t, y1: w.y + 1.6, x2: w.x + t, y2: w.y + w.h - 1.6 })
    else out.push({ x1: w.x + 1.6, y1: w.y + t, x2: w.x + w.w - 1.6, y2: w.y + t })
  }
  return out
}

/** 테라코타 벽돌 들보들. 그림 사각형 = 엔진 벽 사각형(판정 그대로). 판이 바뀔 때만 다시 그린다. */
export const WallLayer = memo(function WallLayer({ walls }: { walls: readonly Wall[] }) {
  return (
    <g>
      {walls.map((fw, i) => {
        const w = { x: u(fw.x), y: u(fw.y), w: u(fw.w), h: u(fw.h) }
        const horizontal = w.w >= w.h
        return (
          <g key={i}>
            <rect x={w.x + 0.8} y={w.y + 1.4} width={w.w} height={w.h} rx={2} fill={ink(24)} />
            <rect data-testid="recoil-wall" x={w.x} y={w.y} width={w.w} height={w.h} rx={2} fill={TERRACOTTA} stroke={INK} strokeWidth={1} />
            <g stroke={cream(55)} strokeWidth={0.8} strokeLinecap="round">
              {brickJoints(w).map((j, k) => (
                <line key={k} {...j} />
              ))}
            </g>
            {/* 윗면(세로 벽은 왼쪽 면) 빛 */}
            {horizontal ? (
              <line x1={w.x + 2} y1={w.y + 1.7} x2={w.x + w.w - 2} y2={w.y + 1.7} stroke={cream(45)} strokeWidth={0.9} strokeLinecap="round" />
            ) : (
              <line x1={w.x + 1.7} y1={w.y + 2} x2={w.x + 1.7} y2={w.y + w.h - 2} stroke={cream(45)} strokeWidth={0.9} strokeLinecap="round" />
            )}
          </g>
        )
      })}
    </g>
  )
})

/** 별 한 개(원점 중심). 그림자 → 해바라기 면 + ink 윤곽 → 반짝 하이라이트 */
export function StarArt() {
  return (
    <>
      <path d={STAR_PATH} transform="translate(0.8 1.3)" fill={ink(24)} />
      <path d={STAR_PATH} fill="var(--garden-sunflower)" stroke={INK} strokeWidth={1.1} strokeLinejoin="round" />
      <path d="M-2.6 -1.4 Q-2.2 -3.4 -0.6 -4.4" fill="none" stroke={GLOSS} strokeWidth={1.1} strokeLinecap="round" />
    </>
  )
}

/** 나팔꽃 꽃가루 분사구(원점 = 몸 중심, +x = 조준). 몸 뒤에 그려 밑동이 몸에 묻힌다. */
export function Nozzle() {
  return (
    <g transform={`scale(${JELLY_SCALE})`}>
      <path d="M4.5 -1.6 L11.4 -3.9 Q12.6 0 11.4 3.9 L4.5 1.6 Z" fill="var(--garden-lavender)" stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
      <ellipse cx={11.6} cy={0} rx={1.3} ry={3.9} fill="var(--garden-cream)" stroke={INK} strokeWidth={0.8} />
      <circle cx={11.6} cy={0} r={0.95} fill="var(--garden-sunflower)" />
    </g>
  )
}

export type JellyMood = 'idle' | 'win' | 'lose'

/**
 * 살구 젤리 몸(원점 중심, 반지름 JELLY_R). look = 눈이 볼 쪽 단위 벡터. 새싹은 늘 위(돌지 않음).
 * mood: win = 웃는 눈(^ ^)·벌린 입, lose = 감은 눈(– –)·처진 입.
 */
export function JellyArt({ look, mood }: { look: readonly [number, number]; mood: JellyMood }) {
  const ex = look[0] * 1.7
  const ey = look[1] * 1.3
  return (
    <g transform={`scale(${JELLY_SCALE})`}>
      {/* 새싹 두 잎(몸 위) */}
      <path d="M0 -6.6 Q0.5 -8.4 -0.1 -9.8" fill="none" stroke="var(--garden-leaf-text)" strokeWidth={1} strokeLinecap="round" />
      <path d="M-0.2 -9.6 C-3 -9.8 -4.6 -11.6 -4.5 -13.2 C-2.1 -13.2 -0.4 -11.6 -0.2 -9.6 Z" fill="var(--garden-leaf)" stroke={INK} strokeWidth={0.7} strokeLinejoin="round" />
      <path d="M0 -9.4 C2.3 -11.2 4.5 -11 5.5 -9.6 C3.9 -8 1.6 -7.9 0 -9.4 Z" fill="var(--garden-clover)" stroke={INK} strokeWidth={0.7} strokeLinejoin="round" />
      {/* 몸 */}
      <circle r={7} fill="url(#rc-jelly)" stroke={INK} strokeWidth={1.1} />
      <ellipse cx={-2.7} cy={-3.4} rx={2.3} ry={1.3} transform="rotate(-32 -2.7 -3.4)" fill={GLOSS} fillOpacity={0.85} />
      <circle cx={3.9} cy={3.3} r={0.8} fill={GLOSS} fillOpacity={0.55} />
      {/* 볼 */}
      <g fill="var(--garden-coral)" fillOpacity={0.35}>
        <ellipse cx={-3.9 + ex * 0.6} cy={1.9 + ey * 0.6} rx={1.3} ry={0.8} />
        <ellipse cx={3.9 + ex * 0.6} cy={1.9 + ey * 0.6} rx={1.3} ry={0.8} />
      </g>
      {/* 눈·입 */}
      <g transform={`translate(${ex.toFixed(2)} ${ey.toFixed(2)})`}>
        {mood === 'win' ? (
          <g fill="none" stroke={INK_DEEP} strokeWidth={0.9} strokeLinecap="round">
            <path d="M-3.3 -0.2 Q-2.3 -1.9 -1.3 -0.2" />
            <path d="M1.3 -0.2 Q2.3 -1.9 3.3 -0.2" />
            <path d="M-1.3 1.6 Q0 3.4 1.3 1.6 Z" fill={INK_DEEP} />
          </g>
        ) : mood === 'lose' ? (
          <g fill="none" stroke={INK_DEEP} strokeWidth={0.9} strokeLinecap="round">
            <path d="M-3.2 -0.6 H-1.4" />
            <path d="M1.4 -0.6 H3.2" />
            <path d="M-1 2.6 Q0 1.8 1 2.6" />
          </g>
        ) : (
          <>
            <ellipse cx={-2.3} cy={-0.7} rx={0.95} ry={1.25} fill={INK_DEEP} />
            <ellipse cx={2.3} cy={-0.7} rx={0.95} ry={1.25} fill={INK_DEEP} />
            <circle cx={-2.0} cy={-1.1} r={0.35} fill={GLOSS} />
            <circle cx={2.6} cy={-1.1} r={0.35} fill={GLOSS} />
            <path d="M-1 1.5 Q0 2.4 1 1.5" fill="none" stroke={INK_DEEP} strokeWidth={0.8} strokeLinecap="round" />
          </>
        )}
      </g>
    </g>
  )
}

/** 꽃가루 알갱이·별 조각·먼지 색 */
export const FX_COLORS = {
  pollen: 'var(--garden-sunflower)',
  puff: 'var(--garden-paper)',
  sparkle: 'var(--garden-sunflower)',
  petal: 'var(--garden-coral)',
  dust: 'var(--garden-ink-soft)',
  outline: INK,
} as const

/** 판 카드(탄창 줄 + 하늘 상자) 테두리 — 종이 판 위 옅은 ink 선 + 단단한 그림자. 포커스 링과 겹치도록 Tailwind shadow로 */
export const RC_BOARD_SHADOW =
  'shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--garden-ink)_30%,transparent),0_3px_0_color-mix(in_srgb,var(--garden-ink-deep)_22%,transparent)]'

/**
 * 판 위 짧은 연출 하나(카드 796 2차). 좌표는 판 단위.
 * puff = 쏠 때 분사구 꽃가루(angle = 조준), pop = 먹은 별이 젤리 쪽(dx·dy)으로 빨려 들며 조각, dust = 부딪힌 자리 먼지(angle = 튕긴 축).
 */
export interface Fx {
  seq: number
  kind: 'puff' | 'pop' | 'dust'
  x: number
  y: number
  angle: number
  dx: number
  dy: number
  parts: Particle[]
}

const FX_LIFE: Record<Fx['kind'], number> = { puff: FEEL_MS.puff, pop: FEEL_MS.pop, dust: FEEL_MS.dust }

/** 알갱이 하나: (0,0)에서 (dx,dy)로 퍼지며 작아지고 흐려진다 */
function Part({ p, life, fill, stroke }: { p: Particle; life: number; fill: string; stroke?: string }) {
  return (
    <circle
      r={p.r}
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.4 : undefined}
      style={{ ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px`, animation: `rc-part ${life - 40}ms ease-out ${p.delay}ms both` }}
    />
  )
}

/**
 * 연출 한 개. 겉 그룹의 rc-life(연출 길이)가 끝나면 onDone — 안쪽 알갱이의 animationend는 올라와도 무시한다.
 * 움직임 줄이기면 부르는 쪽이 만들지 않는다.
 */
export function FxView({ f, onDone }: { f: Fx; onDone: () => void }) {
  const life = FX_LIFE[f.kind]
  return (
    <g
      data-fx={f.kind}
      transform={`translate(${f.x.toFixed(2)} ${f.y.toFixed(2)})${f.angle ? ` rotate(${f.angle})` : ''}`}
      pointerEvents="none"
      style={{ animation: `rc-life ${life}ms linear both` }}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) onDone()
      }}
    >
      {f.kind === 'puff' && (
        <g transform={`translate(${NOZZLE_TIP} 0)`}>
          <circle r={3.4} fill={FX_COLORS.puff} stroke={ink(45)} strokeWidth={0.7} style={{ animation: 'rc-puff .32s ease-out both' }} />
          {f.parts.map((p, i) => (
            <Part key={i} p={p} life={life} fill={FX_COLORS.pollen} stroke={INK} />
          ))}
        </g>
      )}
      {f.kind === 'pop' && (
        <>
          <circle r={8} fill="none" stroke={FX_COLORS.sparkle} strokeWidth={1.6} style={{ animation: 'rc-ring .36s ease-out both' }} />
          <g style={{ ['--dx' as string]: `${f.dx.toFixed(2)}px`, ['--dy' as string]: `${f.dy.toFixed(2)}px`, animation: 'rc-suck .26s ease-in both' }}>
            <StarArt />
          </g>
          {f.parts.map((p, i) => (
            <Part key={i} p={p} life={life} fill={i % 2 ? FX_COLORS.petal : FX_COLORS.sparkle} stroke={INK} />
          ))}
        </>
      )}
      {f.kind === 'dust' &&
        f.parts.map((p, i) => <Part key={i} p={p} life={life} fill={ink(40)} />)}
    </g>
  )
}

/** Recoil 키프레임(판 안 <style> 한 장). SVG 안 CSS transform의 px = 판 단위. 원점(0 0) = 각 그룹의 그림 중심. */
export const RC_KEYFRAMES = `
  @keyframes rc-board-in { from { opacity: 0; transform: scale(.98) } to { opacity: 1; transform: none } }
  @keyframes rc-bob { from { transform: translateY(.6px) rotate(-4deg) } to { transform: translateY(-.9px) rotate(4deg) } }
  @keyframes rc-kick { from { transform: translateX(-2.5px) } to { transform: translateX(0) } }
  @keyframes rc-pip { from { opacity: 1 } to { opacity: .35 } }
  @keyframes rc-end-ring { from { opacity: 1; transform: scale(.6) } to { opacity: 0; transform: scale(3) } }
  @keyframes rc-end-blink { from { opacity: 1 } to { opacity: .25 } }
  @keyframes rc-end-label { from { opacity: 0; scale: .7 } to { opacity: 1; scale: 1 } }
  @keyframes rc-shake {
    0% { transform: translate(0, 0) }
    25% { transform: translate(-1.5px, 1px) }
    50% { transform: translate(1.5px, -1px) }
    75% { transform: translate(-1px, -1.5px) }
    100% { transform: translate(0, 0) }
  }
  @keyframes rc-sq-fire { 0% { transform: scale(.72, 1.2) } 35% { transform: scale(1.2, .86) } 70% { transform: scale(.95, 1.04) } 100% { transform: scale(1, 1) } }
  @keyframes rc-sq-bounce { 0% { transform: scale(.7, 1.22) } 45% { transform: scale(1.1, .92) } 100% { transform: scale(1, 1) } }
  @keyframes rc-breathe { from { transform: scale(1, 1) } to { transform: scale(1.035, .965) } }
  @keyframes rc-jelly-win {
    0% { transform: none }
    25% { transform: translateY(-5px) scale(.9, 1.12) }
    55% { transform: translateY(0) scale(1.18, .86) }
    75% { transform: scale(.96, 1.04) }
    100% { transform: none }
  }
  @keyframes rc-life { from { opacity: 1 } to { opacity: 1 } }
  @keyframes rc-part { 0% { transform: translate(0, 0) scale(1); opacity: 1 } 55% { opacity: 1 } 100% { transform: translate(var(--dx), var(--dy)) scale(.35); opacity: 0 } }
  @keyframes rc-puff { 0% { transform: scale(.6); opacity: 1 } 50% { opacity: .85 } 100% { transform: scale(2.6); opacity: 0 } }
  @keyframes rc-suck { 0% { transform: translate(0, 0) scale(1.25); opacity: 1 } 100% { transform: translate(var(--dx), var(--dy)) scale(.2); opacity: 0 } }
  @keyframes rc-ring { from { transform: scale(.5); opacity: 1 } to { transform: scale(2); opacity: 0 } }
  @keyframes rc-float {
    0% { transform: translate(-50%, -110%) scale(.7); opacity: 0 }
    18% { transform: translate(-50%, -160%) scale(1.12); opacity: 1 }
    70% { opacity: 1 }
    100% { transform: translate(-50%, -300%) scale(1); opacity: 0 }
  }
  @keyframes rc-float-down {
    0% { transform: translate(-50%, 20%) scale(.7); opacity: 0 }
    18% { transform: translate(-50%, 70%) scale(1.12); opacity: 1 }
    70% { opacity: 1 }
    100% { transform: translate(-50%, 190%) scale(1); opacity: 0 }
  }
`
