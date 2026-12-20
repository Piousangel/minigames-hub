/**
 * Hunch 그림(카드 798 2차 — 정원 톤·카드 그림). 화면에만 쓰인다: 엔진·규칙·시드·점수·저장과 무관하다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 안의 크림 판 + '정원 관찰 공책' 줄(괘선 크림 종이). 색은 정원 토큰(--garden-*)을 먼저 쓴다.
 * - 카드 앞면: 크림 종이 + ink 윤곽 + 아래 단단한 그림자(블러·글로우 없음). 모서리 순위는 15px(390 판 안 13px 미만 글자 0).
 *   무늬는 이 게임 전용 정원 손그림 SVG(글꼴·이모지 글리프 아님). 무늬마다 실루엣이 달라 색 없이도 갈린다:
 *   ♠ 잎(끝이 뾰족한 잎 + 휜 잎자루 + 잎맥) · ♥ 딸기 하트(씨 점 + 꼭지 잎) · ♦ 꽃봉오리 마름모(꽃잎 선) · ♣ 세 잎 클로버(휜 줄기).
 *   빨강(♥♦)·검정(♠♣)은 색(딸기 빨강 / 짙은 ink)에 더해 밝기(2.3:1)와 모양으로 갈린다(색약 대비). J·Q·K는 무늬 뒤에 해바라기 꽃잎 고리.
 *   기존 카드 세트·다른 게임(Solitaire 등)의 그림을 옮기지 않고 새로 그렸다.
 * - 카드 뒷면(불러오는 동안만): 잎색 바탕 + 크림 씨앗 점 + 가운데 새싹.
 * - 도장(판정 순간): 둥근 잎색 ✓(맞음) · 둥근 산호 ✗(안 맞음) · 해바라기 별 ✓(예측 맞힘) · 톱니 산호 ✗(예측 틀림) — 모양이 서로 다르다.
 *
 * 대비(크림 카드 #fffaf0~#fff3dc 위): 빨강 순위 글자 6.07~5.75 · ink-deep 순위 14.0~13.3 · 카드 윤곽 ink 8.7(줄 칸 #fbeccc)~9.2 ·
 * 잎색 도장 6.05 · 산호 도장 5.40. 해바라기·클로버·살구 면은 크림과 밝기가 비슷해 모양은 ink 윤곽이 맡는다(1.4.11 그래픽 대비).
 */
import type { CSSProperties } from 'react'
import { isRed, rankLabel, suitOf, type CardId } from '@/lib/games/hunch/engine'
import type { Bit, FeelKind, SealKind } from './hunchFeel'

/** 딸기 빨강 — 정원 토큰에 카드 빨강이 없어 이 한 값만 둔다(크림 #fffaf0 위 6.07:1, ink-deep와 밝기 2.31:1) */
export const HN_RED = '#b42a35'
const INK = 'var(--garden-ink)'
const INK_DEEP = 'var(--garden-ink-deep)'
const INK_SOFT = 'var(--garden-ink-soft)'
const LEAF = 'var(--garden-leaf-text)'
const CORAL = 'var(--garden-coral-text)'
const SUN = 'var(--garden-sunflower)'
const CLOVER = 'var(--garden-clover)'
const APRICOT = 'var(--garden-apricot)'
const LAVENDER = 'var(--garden-lavender)'
const CREAM = 'var(--garden-paper)'
const ink = (pct: number) => `color-mix(in srgb, var(--garden-ink-deep) ${pct}%, transparent)`

export const suitInk = (id: CardId): string => (isRed(id) ? HN_RED : INK_DEEP)

export const CARD_W = 56
export const CARD_H = 80

// ── 무늬(24×24) ──
// 0 ♠ 잎: 뾰족한 잎끝 + 아래 두 볼 + 휜 잎자루
const LEAF_PATH =
  'M12 1.8C9.6 5.6 3 9.2 3 14c0 2.9 2.4 4.6 4.9 4.3 1.6-.2 2.8-1.1 3.4-2.1-.1 2.4-.8 4.2-2.1 5.7h2.4c.9-1.5 1.2-3.5 1.1-5.7.6 1 1.8 1.9 3.4 2.1 2.5.3 4.9-1.4 4.9-4.3 0-4.8-6.6-8.4-9-12.2Z'
const LEAF_VEINS = 'M12 4.8v10.6M12 8.6 8.8 11.2M12 8.6l3.2 2.6M12 11.6l-4.4 2.8M12 11.6l4.4 2.8'
// 1 ♥ 딸기 하트: 하트 몸 + 꼭지 잎 + 씨 점
const HEART_PATH =
  'M12 21.2C6 16.8 2.6 13.2 2.6 8.9c0-3 2.3-5 4.9-5 1.9 0 3.5 1.1 4.5 2.8 1-1.7 2.6-2.8 4.5-2.8 2.6 0 4.9 2 4.9 5 0 4.3-3.4 7.9-9.4 12.3Z'
const HEART_STALK = 'M12 6.5c.4-2.3 2-3.9 4.4-4.1-.6 2.2-2.2 3.6-4.4 4.1Z'
const HEART_SEEDS: ReadonlyArray<readonly [number, number]> = [
  [7.6, 9.2],
  [12, 10.4],
  [16.4, 9.2],
  [9.6, 13.6],
  [14.4, 13.6],
  [12, 16.8],
]
// 2 ♦ 꽃봉오리: 마름모 + 겹친 꽃잎 선
const BUD_PATH = 'M12 1.8 20.6 12 12 22.2 3.4 12Z'
const BUD_PETALS = 'M12 19.6C9.6 17.4 7.9 14.9 7.4 12M12 19.6c2.4-2.2 4.1-4.7 4.6-7.6M9.4 8.6 11.2 6.2'
// 3 ♣ 클로버: 잎 셋 + 가운데 + 휜 줄기
const CLOVER_STEM = 'M11.2 13c.2 3.6-.4 6.6-2 8.9h2.4c1.3-2.3 1.6-5.3 1.2-8.9Z'
const CLOVER_VEINS = 'M12 12.4V4.8M12 12.4 5.4 13.6M12 12.4l6.6 1.2'

/**
 * 무늬 한 개(색 = 무늬 색). detail = 잎맥·씨·꽃잎 선(크림) — 모서리처럼 작은 자리에선 끈다(점이 뭉개진다).
 */
export function SuitArt({ suit, size, color, detail = true }: { suit: number; size: number; color: string; detail?: boolean }) {
  const line = { stroke: CREAM, strokeWidth: 1.1, strokeLinecap: 'round' as const, fill: 'none', opacity: 0.85 }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-suit={suit} style={{ display: 'block', overflow: 'visible' }}>
      {suit === 0 && (
        <>
          <path d={LEAF_PATH} fill={color} />
          {detail && <path d={LEAF_VEINS} {...line} />}
        </>
      )}
      {suit === 1 && (
        <>
          <path d={HEART_PATH} fill={color} />
          {detail && (
            <>
              <path d={HEART_STALK} fill="var(--garden-leaf-deep)" stroke={INK_DEEP} strokeWidth={0.6} />
              {HEART_SEEDS.map(([x, y]) => (
                <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={0.7} ry={0.95} fill={CREAM} opacity={0.9} />
              ))}
            </>
          )}
        </>
      )}
      {suit === 2 && (
        <>
          <path d={BUD_PATH} fill={color} stroke={color} strokeWidth={1.4} strokeLinejoin="round" />
          {detail && <path d={BUD_PETALS} {...line} />}
        </>
      )}
      {suit === 3 && (
        <>
          <circle cx={12} cy={7} r={4.4} fill={color} />
          <circle cx={6.9} cy={12.9} r={4.4} fill={color} />
          <circle cx={17.1} cy={12.9} r={4.4} fill={color} />
          <path d="M9.4 9.8h5.2L12 14.6Z" fill={color} />
          <path d={CLOVER_STEM} fill={color} />
          {detail && <path d={CLOVER_VEINS} {...line} />}
        </>
      )}
    </svg>
  )
}

/** J·Q·K 무늬 뒤 해바라기 꽃잎 고리(Faces 규칙 단서 — 모양으로도 보인다) */
function FaceRing({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden="true" className="absolute" style={{ left: '50%', top: '56%', translate: '-50% -50%' }}>
      {Array.from({ length: 10 }, (_, i) => (
        <ellipse key={i} cx={0} cy={-14.5} rx={3} ry={5} transform={`rotate(${i * 36})`} fill={SUN} stroke={INK} strokeWidth={0.9} />
      ))}
    </svg>
  )
}

export type CardTone = 'hand' | 'line' | 'reject' | 'probe'

/** 카드 앞면. scale = 56×80 기준 배율(거절 0.75, 예측 1.4). 글자는 13px 미만으로 줄지 않는다. */
export function CardFace({
  id,
  scale = 1,
  tone = 'hand',
  className = '',
  style,
}: {
  id: CardId
  scale?: number
  tone?: CardTone
  className?: string
  style?: CSSProperties
}) {
  const w = Math.round(CARD_W * scale)
  const h = Math.round(CARD_H * scale)
  const suit = suitOf(id)
  const color = suitInk(id)
  const rank = rankLabel(id)
  const face = rank === 'J' || rank === 'Q' || rank === 'K'
  const fs = Math.max(13, Math.round(15 * scale))
  const reject = tone === 'reject'
  return (
    <span
      aria-hidden="true"
      data-hn-card={tone}
      className={`hn-card relative block shrink-0 overflow-hidden font-extrabold leading-none ${className}`}
      style={{
        width: w,
        height: h,
        borderRadius: Math.round(8 * scale),
        color,
        background: reject ? 'var(--garden-cream-2)' : `linear-gradient(180deg, ${CREAM}, var(--garden-cream))`,
        border: reject ? `1.5px dashed ${CORAL}` : `1.5px solid ${INK}`,
        boxShadow: `0 ${scale >= 1 ? 2 : 1.5}px 0 ${ink(reject ? 22 : 34)}`,
        ...style,
      }}
    >
      {face && <FaceRing size={Math.round(44 * scale)} />}
      <span className="absolute flex flex-col items-center" style={{ left: Math.round(4 * scale), top: Math.round(4 * scale), gap: 2 }}>
        <span style={{ fontSize: fs, letterSpacing: rank === '10' ? '-0.06em' : undefined }}>{rank}</span>
        <SuitArt suit={suit} size={Math.max(8, Math.round(10 * scale))} color={color} detail={false} />
      </span>
      <span className="absolute" style={{ left: '50%', top: '56%', translate: '-50% -50%' }}>
        <SuitArt suit={suit} size={Math.round(26 * scale)} color={color} />
      </span>
    </span>
  )
}

/** 카드 뒷면(불러오는 동안) — 잎색 바탕 + 크림 씨앗 점 + 가운데 새싹 */
export function CardBack({ scale = 1 }: { scale?: number }) {
  return (
    <span
      aria-hidden="true"
      className="relative block shrink-0 overflow-hidden"
      style={{
        width: Math.round(CARD_W * scale),
        height: Math.round(CARD_H * scale),
        borderRadius: Math.round(8 * scale),
        border: `1.5px solid ${INK}`,
        background: `radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--garden-paper) 55%, transparent) 0 1.4px, transparent 1.6px) 0 0 / 10px 10px, var(--garden-leaf-text)`,
        boxShadow: `0 2px 0 ${ink(34)}`,
      }}
    >
      <svg className="absolute inset-0 m-auto" width={26} height={26} viewBox="0 0 24 24">
        <circle cx={12} cy={12} r={10} fill={CREAM} stroke={INK} strokeWidth={1.2} />
        <path d="M12 18.5v-7" stroke={LEAF} strokeWidth={1.6} strokeLinecap="round" />
        <path d="M12 12.5c-3.6.2-5.4-1.6-5.6-4.6 3.3-.2 5.4 1.5 5.6 4.6ZM12 11c.2-3 2.2-4.8 5.5-4.6-.2 3.1-2.2 4.7-5.5 4.6Z" fill={CLOVER} stroke={LEAF} strokeWidth={1} />
      </svg>
    </span>
  )
}

/** 목숨 하나: 남았으면 딸기 하트, 잃었으면 점선 빈 하트 + 금(색 없이 모양으로 갈린다) */
export function LifeHeart({ alive, breaking }: { alive: boolean; breaking?: boolean }) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-alive={alive ? '' : undefined}
      style={breaking ? { animation: 'hn-heart-break .5s ease-out both' } : undefined}
    >
      {alive ? (
        <>
          <path d={HEART_PATH} fill={HN_RED} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
          <path d="M7 7.6c-1.2.4-1.9 1.4-1.9 2.6" stroke={CREAM} strokeWidth={1.4} strokeLinecap="round" fill="none" opacity={0.75} />
        </>
      ) : (
        <>
          <path d={HEART_PATH} fill="none" stroke={INK_SOFT} strokeWidth={1.4} strokeDasharray="2.4 2" strokeLinejoin="round" />
          <path d="m12 7 -1.6 4 2.6 2.2-1.4 4.2" stroke={INK_SOFT} strokeWidth={1.3} fill="none" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}

/** 연속 칸 하나: 빈 칸 = 흙 위 씨앗, 채운 칸 = 새싹(두 잎). fresh면 돋아난다. */
export function StreakSprout({ filled, fresh }: { filled: boolean; fresh?: boolean }) {
  return (
    <svg width={16} height={18} viewBox="0 0 16 18" aria-hidden="true" data-filled={filled ? '' : undefined}>
      {/* 흙 둔덕 */}
      <path d="M1.2 17.4c1.2-2.6 3.8-3.8 6.8-3.8s5.6 1.2 6.8 3.8Z" fill={ink(26)} />
      {filled ? (
        <g style={{ transformOrigin: '8px 15px', ...(fresh ? { animation: 'hn-sprout .42s cubic-bezier(.2,1.5,.4,1) both' } : undefined) }}>
          <path d="M8 15V8.2" stroke={LEAF} strokeWidth={1.6} strokeLinecap="round" />
          <path d="M8 9.8c-3.4.2-5-1.6-5.2-4.4 3.1-.1 5 1.4 5.2 4.4ZM8 8.6c.2-2.9 2-4.6 5.1-4.5-.1 3-2 4.6-5.1 4.5Z" fill={CLOVER} stroke={LEAF} strokeWidth={1.1} strokeLinejoin="round" />
        </g>
      ) : (
        // 씨앗 하나(둥근 물방울) — 아직 안 돋음
        <path d="M8 9.4c1.7 1.4 2.5 2.6 2.5 3.6a2.5 2.5 0 0 1-5 0c0-1 .8-2.2 2.5-3.6Z" fill="var(--garden-cream-shade)" stroke={INK_SOFT} strokeWidth={1.1} />
      )}
    </svg>
  )
}

const CHECK = 'M8.4 15.4l4.6 4.4 9-9.6'
const CROSS = 'M10 10l10 10M20 10 10 20'
/** 10각 별(해바라기 별 도장) */
const STAR_SEAL = Array.from({ length: 20 }, (_, i) => {
  const r = i % 2 === 0 ? 14 : 10.6
  const a = -Math.PI / 2 + (i * Math.PI) / 10
  return `${(15 + r * Math.cos(a)).toFixed(2)} ${(15 + r * Math.sin(a)).toFixed(2)}`
}).join(' ')
/** 톱니 둘레(예측 틀림 도장) */
const SAW_SEAL = Array.from({ length: 24 }, (_, i) => {
  const r = i % 2 === 0 ? 13.6 : 11.4
  const a = (i * Math.PI) / 12
  return `${(15 + r * Math.cos(a)).toFixed(2)} ${(15 + r * Math.sin(a)).toFixed(2)}`
}).join(' ')

/**
 * '돌아가기' 굽은 화살표 — 글꼴의 ↩ 대신 그린다. 종이 판 글꼴(Figtree)에는 ↩가 없어 처음 예측에 들어갈 때
 * 대체 글꼴을 찾느라 레이아웃이 한 번 길어졌다(390 CPU 4배 41ms → 50ms 넘는 프레임 1개).
 */
export function BackArrow({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="inline-block shrink-0 align-[-2px]">
      <path d="M6 3.5 2.5 7 6 10.5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 7h6.5a4 4 0 0 1 0 8H8" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
    </svg>
  )
}

/** 카드 위 판정 도장(30px) — 모양: 둥근 ✓ / 둥근 ✗ / 해바라기 별 ✓ / 톱니 ✗ */
export function Seal({ kind, size = 30 }: { kind: SealKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true" data-seal={kind}>
      {kind === 'yes' && <circle cx={15} cy={15} r={12.6} fill={LEAF} stroke={INK_DEEP} strokeWidth={1.4} />}
      {kind === 'no' && <circle cx={15} cy={15} r={12.6} fill={CORAL} stroke={INK_DEEP} strokeWidth={1.4} />}
      {kind === 'star' && <polygon points={STAR_SEAL} fill={SUN} stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />}
      {kind === 'oops' && <polygon points={SAW_SEAL} fill={CORAL} stroke={INK_DEEP} strokeWidth={1.4} strokeLinejoin="round" />}
      {(kind === 'yes' || kind === 'no') && <circle cx={15} cy={15} r={9.6} fill="none" stroke={CREAM} strokeWidth={1} strokeDasharray="2 2" opacity={0.8} />}
      <path
        d={kind === 'yes' || kind === 'star' ? CHECK : CROSS}
        transform="translate(-0.2 -0.2) scale(.82) translate(3.4 3.4)"
        stroke={kind === 'star' ? INK_DEEP : CREAM}
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}

/** 카드 798: 패배 시 규칙에 맞는 줄 카드 모서리에 붙는 잎색 확인 표식(aria-hidden 그림 — 13px 미만 글자 0) */
export function MatchBadge({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" data-hn-match-badge="">
      <circle cx={10} cy={10} r={8.6} fill={LEAF} stroke={CREAM} strokeWidth={1.6} />
      <path d="M6.2 10.2 8.9 12.8 14 7.4" fill="none" stroke={CREAM} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** 반응별 알갱이 색·모양 */
const BIT_TINTS: Record<FeelKind, readonly string[]> = {
  accept: [CLOVER, 'var(--garden-leaf)', CLOVER],
  reject: [ink(30)],
  correct: [SUN, APRICOT, SUN],
  wrong: [ink(30)],
  crack: [SUN, APRICOT, CLOVER, LAVENDER, 'var(--garden-coral)'],
  miss: [ink(28)],
}
const BIT_SHAPE: Record<FeelKind, { w: number; h: number; radius: string; path?: string; outline: boolean }> = {
  // 잎(한쪽이 뾰족한 잎 모양)
  accept: { w: 7, h: 10, radius: '0 80% 0 80%', outline: true },
  reject: { w: 5, h: 5, radius: '50%', outline: false },
  // 4갈래 반짝이 — SVG로 그린다(clip-path 다각형은 처음 그릴 때 마스크를 만드느라 390 CPU 4배에서 한 프레임 35~43ms)
  correct: { w: 11, h: 11, radius: '0', path: 'M5.5 0 6.8 4.2 11 5.5 6.8 6.8 5.5 11 4.2 6.8 0 5.5 4.2 4.2Z', outline: false },
  wrong: { w: 5, h: 5, radius: '50%', outline: false },
  // 꽃잎(위가 둥글고 아래가 좁은 잎)
  crack: { w: 9, h: 13, radius: '50% 50% 50% 50% / 62% 62% 38% 38%', outline: true },
  miss: { w: 6, h: 6, radius: '50%', outline: false },
}

/**
 * 알갱이 묶음 — 원점(부모 안 left·top)에서 각자 dx·dy로 퍼지며 사라진다(transform·opacity만, 레이아웃 없음).
 * seq가 바뀌면 key가 바뀌어 처음부터 다시 돈다. 움직임 줄이기면 부르지 않는다.
 */
export function Bits({
  kind,
  bits,
  left,
  top,
  delay = 0,
}: {
  kind: FeelKind
  bits: readonly Bit[]
  left: string
  top: string
  /** 모두에 더하는 지연(ms) — 규칙 도장이 닿는 순간에 맞춘다 */
  delay?: number
}) {
  const tints = BIT_TINTS[kind]
  const sh = BIT_SHAPE[kind]
  return (
    <span aria-hidden="true" data-hn-bits={kind} className="pointer-events-none absolute z-[5]" style={{ left, top, width: 0, height: 0 }}>
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute block"
          style={
            {
              width: sh.w * b.s,
              height: sh.h * b.s,
              left: (-sh.w * b.s) / 2,
              top: (-sh.h * b.s) / 2,
              background: sh.path ? undefined : tints[b.tint % tints.length],
              borderRadius: sh.radius,
              boxShadow: sh.outline ? `inset 0 0 0 1px ${ink(55)}` : undefined,
              '--dx': `${b.dx}px`,
              '--dy': `${b.dy}px`,
              '--rot': `${b.rot}deg`,
              animation: `hn-bit .62s cubic-bezier(.2,.8,.3,1) ${b.delay + delay}ms both`,
            } as CSSProperties
          }
        >
          {sh.path && (
            <svg viewBox={`0 0 ${sh.w} ${sh.h}`} width="100%" height="100%" className="block">
              <path d={sh.path} fill={tints[b.tint % tints.length]} />
            </svg>
          )}
        </span>
      ))}
    </span>
  )
}

/** 판(크림) 윤곽 + 아래 단단한 그림자 — Recoil 2차와 같은 종이 판 위 카드 한 겹 */
export const HN_BOARD_SHADOW =
  'shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--garden-ink)_30%,transparent),0_3px_0_color-mix(in_srgb,var(--garden-ink-deep)_22%,transparent)]'

/** 줄(관찰 공책): 크림 종이 괘선 */
export const LINE_STYLE: CSSProperties = {
  backgroundColor: 'var(--garden-cream-2)',
  backgroundImage: `repeating-linear-gradient(180deg, transparent 0 23px, ${ink(9)} 23px 24px)`,
  border: `1.5px solid ${ink(28)}`,
}

export const HN_KEYFRAMES = `
  @keyframes hn-board-in { from { opacity: 0; transform: scale(.98) } to { opacity: 1; transform: none } }
  @keyframes hn-land {
    0% { opacity: .2; transform: perspective(520px) translateY(46px) rotateY(-110deg) scale(.86) }
    55% { opacity: 1; transform: perspective(520px) translateY(-7px) rotateY(12deg) scale(1.05) }
    80% { transform: perspective(520px) translateY(1px) rotateY(-3deg) scale(.99) }
    100% { opacity: 1; transform: none }
  }
  @keyframes hn-fly-land {
    0% { opacity: .92; transform: translate(var(--fly-x, 0px), var(--fly-y, 120px)) scale(var(--fly-s, 1.35)) }
    62% { opacity: 1; transform: translate(0, -7px) scale(1.07) }
    84% { transform: translate(0, 1px) scale(.99) }
    100% { opacity: 1; transform: none }
  }
  @keyframes hn-fly-ghost {
    0% { opacity: 1; transform: translate(var(--fly-x, 0px), var(--fly-y, 120px)) scale(var(--fly-s, 1.35)) }
    72% { opacity: 1; transform: translate(0, -5px) scale(1.05) }
    92% { opacity: 1; transform: none }
    100% { opacity: 0; transform: none }
  }
  @keyframes hn-fly-slot {
    0%, 72% { opacity: 0 }
    100% { opacity: 1 }
  }
  @keyframes hn-shimmer {
    0% { opacity: 0; transform: translateX(-115%) skewX(-18deg) }
    30% { opacity: .92 }
    72% { opacity: .78 }
    100% { opacity: 0; transform: translateX(135%) skewX(-18deg) }
  }
  @keyframes hn-shimmer-ring {
    0%, 100% { box-shadow: 0 2px 0 ${ink(34)} }
    40% { box-shadow: 0 0 0 2.5px var(--garden-sunflower), 0 0 0 4.5px var(--garden-leaf-text), 0 3px 0 ${ink(30)} }
  }
  @keyframes hn-match-reveal {
    0% { transform: scale(.96) }
    55% { transform: scale(1.04) translateY(-2px) }
    100% { transform: none }
  }
  @keyframes hn-reject {
    0% { opacity: 0; transform: perspective(520px) translateY(-30px) rotateY(-90deg) }
    55% { opacity: 1; transform: perspective(520px) translateY(2px) rotateY(0) }
    70% { transform: translateX(-4px) rotate(-2deg) }
    82% { transform: translateX(4px) rotate(2deg) }
    92% { transform: translateX(-2px) }
    100% { transform: none }
  }
  @keyframes hn-flip { from { opacity: 0; transform: rotateY(90deg) } to { opacity: 1; transform: none } }
  @keyframes hn-badge {
    0% { opacity: 0; transform: translateY(0) scale(.7) }
    20% { opacity: 1; transform: translateY(-3px) scale(1.08) }
    70% { opacity: 1; transform: translateY(-6px) scale(1) }
    100% { opacity: 0; transform: translateY(-10px) scale(1) }
  }
  @keyframes hn-seal {
    0% { opacity: 0; transform: scale(2.2) rotate(-24deg) }
    22% { opacity: 1; transform: scale(.86) rotate(-8deg) }
    34% { transform: scale(1.06) rotate(-10deg) }
    44%, 74% { opacity: 1; transform: scale(1) rotate(-10deg) }
    100% { opacity: 0; transform: scale(1) rotate(-10deg) }
  }
  @keyframes hn-bit {
    0% { opacity: 0; transform: translate(0, 0) rotate(0) scale(.4) }
    18% { opacity: 1 }
    70% { opacity: 1 }
    100% { opacity: 0; transform: translate(var(--dx), var(--dy)) rotate(var(--rot)) scale(1) }
  }
  @keyframes hn-sprout {
    0% { transform: scale(.2, .1) translateY(2px) }
    55% { transform: scale(1.22, 1.28) translateY(-3px) }
    80% { transform: scale(.96, .95) translateY(0) }
    100% { transform: none }
  }
  @keyframes hn-heart-break {
    0% { transform: scale(1.3) rotate(0) }
    30% { transform: scale(1.1) rotate(-14deg) translateY(1px) }
    60% { transform: rotate(10deg) translateY(2px) }
    100% { transform: none }
  }
  @keyframes hn-stamp {
    0% { opacity: 0; transform: scale(1.9) }
    60% { opacity: 1; transform: scale(.94) }
    78% { transform: scale(1.03) }
    100% { opacity: 1; transform: none }
  }
  @keyframes hn-stamp-brief {
    0% { opacity: 0; transform: scale(1.9) }
    9% { opacity: 1; transform: scale(.94) }
    13% { transform: scale(1.03) }
    16%, 78% { opacity: 1; transform: none }
    100% { opacity: 0; transform: scale(.96) }
  }
  @keyframes hn-thump {
    0% { transform: none }
    35% { transform: translateY(3px) scale(.995) }
    100% { transform: none }
  }
  @keyframes hn-hop {
    0% { transform: none }
    40% { transform: translateY(-9px) rotate(-3deg) }
    70% { transform: translateY(1px) }
    100% { transform: none }
  }
  @keyframes hn-shake {
    0%, 100% { transform: translateX(0) }
    20% { transform: translateX(-5px) }
    40% { transform: translateX(5px) }
    60% { transform: translateX(-4px) }
    80% { transform: translateX(3px) }
  }
  /* 좁은 화면 머리 칸(Score·Tests·Best + Streak·Daily/Practice): 종이 판 글꼴(Figtree)이 좁아 칸이 들어가고 말고가 1~9px 차이였다 —
     390은 점수가 두 자리가 되는 순간, 360은 판이 끝나 'Replay Daily'가 'Play again'으로 바뀌는 순간 한 줄이 늘고 줄어 판이 40px 뛰었다.
     칸 폭을 192px로 고정해 줄을 늘 같게 한다: [Score·Tests] [Best·Streak] [Daily/Practice](점수 4자리·시험 2자리까지 같은 줄).
     Hunch 머리 칸에만(data-hn-hud 표시가 든 칸) — 공용 셸 파일은 그대로. */
  @media (max-width: 639.98px) {
    [data-testid='game-shell-stats']:has(> [data-hn-hud]) { flex: none; width: 192px; }
  }
  .hn-hand-motion { transition: transform .15s ease-out, filter .15s ease-out; }
  .hn-hand:not(:disabled):hover .hn-card { filter: brightness(1.03); transform: translateY(-2px); }
  .hn-selected { transform: translateY(-8px); }
  .hn-selected .hn-card { box-shadow: 0 0 0 2.5px var(--garden-sunflower), 0 0 0 4px var(--garden-ink-deep), 0 4px 0 ${ink(30)} !important; }
  .hn-probe { box-shadow: 0 0 0 3px var(--garden-sunflower), 0 0 0 4.5px var(--garden-ink-deep), 0 5px 0 ${ink(30)} !important; }
  .hn-rule-match .hn-card { box-shadow: 0 0 0 2.5px var(--garden-leaf-text), 0 0 0 4.5px var(--garden-sunflower), 0 3px 0 ${ink(28)} !important; }
`
