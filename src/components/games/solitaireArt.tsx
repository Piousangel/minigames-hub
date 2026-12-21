/**
 * Solitaire 카드·판 그림(카드 776 2차 — 아트·읽기 쉬움). 화면에만 쓰인다: 엔진·딜 시드·점수·저장과 무관하다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD — 크림 종이 틀, 3차) 위 한 겹의 이끼 탁자. 색은 정원 토큰(--garden-*)으로만 칠한다.
 *   3차: 탁자 초록을 Chess 칸(#5c7b46)처럼 채도·명도를 낮춘 이끼로(고전 카드 탁자 초록 대신), 밤 보라 틀은 없앴다(두 겹 → 한 겹).
 * - 카드 앞면: 크림 종이 + 얇은 ink 테두리 + 위·아래 1~2px 단단한 그림자(정원 규칙: 블러·글로우 없음) — 겹친 더미에서 장 경계가 보인다.
 *   모서리 순위는 390에서 14px(--sol-rank), 무늬는 직접 그린 SVG(글꼴·이모지 글리프 차이 없음). 빨강·검정은 색에 더해 모양(♥♦ / ♠♣)과
 *   밝기(빨강 L 0.12 · 검정 L 0.02)로 갈린다. J·Q·K 가운데는 정원 그림(새싹 화분·튤립·해바라기 — 기존 카드 세트의 인물 그림이 아니다).
 * - 카드 뒷면: 허브 고유 그림 — 테라코타 화분색 바탕, 크림 꽃담 격자, 가운데 크림 원 안 새싹. 직접 그린 SVG(data URI 한 장, 외부 요청 0).
 * - 크기: 판(boardRef)에 CSS 변수로 둔다(SOL_VARS). 날아가는 복제본(연출 칸)도 같은 판 안이라 같은 값을 물려받는다.
 */
import type { CSSProperties } from 'react'
import type { Card, Suit } from '@/lib/games/solitaire/engine'

export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' }
export const RANK_LABEL = (r: number): string =>
  r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r)

export function isRedSuit(s: Suit): boolean {
  return s === 'H' || s === 'D'
}

/**
 * 판 크기 변수(판 요소 className). 390: 카드 폭 min(2.85rem, (화면폭 − 60px)/7) = 45.6px(320에서 37px — 7열 + 틈 2px 이상),
 * 640+: 4.75rem(76px), md+(768+·1366·1440): 5.125rem(82px — 카드 776 D4, 7열이 640px 판 폭을 채우며 판 아래끝 ≤ 768).
 * 세로는 폭 × 1.4. 겹친 앞면 간격 --sol-up은 모서리 한 줄(글자 14/17px + 여백)이 다 보이는 높이.
 * --sol-row-min: 줄 칸 최소 높이 — 다 비운 판(이긴 뒤)도 결과 상자(390 ≈ 361px, 1366 ≈ 347px)가 판 안에 들어가는 높이.
 * 기본 결과 상자로는 판이 늘지 않고 첫 판부터 탁자 크기가 같아, 판이 결과 전후·수마다 덜 들썩인다.
 */
export const SOL_VARS =
  '[--sol-w:min(2.85rem,calc((100vw_-_60px)/7))] sm:[--sol-w:4.75rem] md:[--sol-w:5.125rem] [--sol-h:calc(var(--sol-w)*1.4)] ' +
  '[--sol-up:21px] sm:[--sol-up:24px] [--sol-down:10px] sm:[--sol-down:11px] ' +
  '[--sol-rank:14px] sm:[--sol-rank:17px] [--sol-r:5px] sm:[--sol-r:7px] [--sol-row-min:240px] sm:[--sol-row-min:190px] ' +
  '[--sol-col-max:9999px] sm:[--sol-col-max:max(220px,calc(100svh_-_480px))] [--sol-up-min:21px] sm:[--sol-up-min:19px] ' +
  // 버림 더미 펼침 간격(3차) — 아래 두 장의 모서리 순위가 보이는 폭. 펼친 폭 2 × 0.45 = 0.9장이 버림 옆 빈칸(1장)에 든다.
  '[--sol-fan:calc(var(--sol-w)*0.45)]'
export const CARD_W = 'w-[var(--sol-w)]'
export const CARD_H = 'h-[var(--sol-h)]'

/**
 * 한 줄(열)의 앞면 간격. 640+에서 긴 줄은 줄 높이가 --sol-col-max(화면 높이 − 480px, 1366×768에서 288px) 안에 들도록
 * --sol-up-min(19px — 모서리 순위·무늬 한 줄이 늘 다 보이는 높이)까지 좁힌다: 1366×768에서 앞면 11장 줄도 아래 Undo가 첫 화면 안.
 * 390은 세로 여유가 있어 좁히지 않는다. upAbove = 맨 아래 카드 위의 앞면 장수, downs = 뒷면 장수.
 */
export const upGap = (upAbove: number, downs: number): string =>
  upAbove === 0
    ? 'var(--sol-up)'
    : `clamp(var(--sol-up-min), calc((var(--sol-col-max) - var(--sol-h) - ${downs} * var(--sol-down)) / ${upAbove}), var(--sol-up))`

/** 줄 안 카드 위치: 앞면 u장(간격 gap)·뒷면 d장 아래 */
export const pileOffset = (up: number, down: number, gap = 'var(--sol-up)'): string => `calc(${up} * ${gap} + ${down} * var(--sol-down))`

// ── 색(정원 토큰) ──
/** 빨강 무늬 — 크림 종이 위 5.6:1 이상(정원 토큰에 카드 빨강이 없어 이 한 값만 둔다) */
const SOL_RED = '#b8283c'
const SOL_BLACK = 'var(--garden-ink-deep)'
const ink = (pct: number) => `color-mix(in srgb, var(--garden-ink-deep) ${pct}%, transparent)`

/**
 * 이끼 탁자(3차) — leaf-deep 60%를 ink-deep과 섞고 크림 14%로 눅인 낮은 채도·명도의 이끼. 위 ≈ #607643(채도 27%·명도 36%),
 * 아래로 ink-deep 26%만큼 짙어져 ≈ #566036(28%·29%). 2차는 위 leaf-deep 39%·39% → 아래 39%·30%, Chess 어두운 칸 27%·38%.
 * 크림 카드와 가장 밝은 곳도 3:1 이상(위 4.6:1, 고른 카드 4.3:1 — e2e).
 */
const FELT = 'color-mix(in srgb, color-mix(in srgb, var(--garden-leaf-deep) 60%, var(--garden-ink-deep)) 86%, var(--garden-cream))'
export const TABLE_STYLE: CSSProperties = {
  background: `linear-gradient(180deg, ${FELT}, color-mix(in srgb, ${FELT} 74%, var(--garden-ink-deep)))`,
  boxShadow: `0 0 0 2px var(--garden-ink), 0 4px 0 var(--garden-ink-deep), inset 0 2px 0 color-mix(in srgb, var(--garden-cream) 16%, transparent)`,
}

/** 끌어 놓기(3차): 든 카드를 놓을 수 있는 줄·기초에 해바라기 테두리(못 놓는 자리는 표시 없음) */
export const DROP_HINT =
  'data-[drop-hint]:outline-2 data-[drop-hint]:outline-offset-2 data-[drop-hint]:outline-[var(--garden-sunflower)]'

/** 빈 자리(기초·스톡·버림·빈 열): 탁자보다 살짝 파인 홈 + 크림 점선 */
export const SLOT_STYLE: CSSProperties = {
  border: '2px dashed color-mix(in srgb, var(--garden-cream) 62%, transparent)',
  background: ink(24),
  color: 'color-mix(in srgb, var(--garden-cream) 85%, transparent)',
  borderRadius: 'var(--sol-r)',
}

const FACE_BG = 'linear-gradient(180deg, var(--garden-paper), var(--garden-cream))'
/** 고른 카드(줄) 면 — 해바라기빛. 빨강 글자 5.2:1 */
const FACE_PICKED = 'color-mix(in srgb, var(--garden-sunflower) 45%, var(--garden-paper))'
const FACE_STYLE: CSSProperties = {
  border: '1px solid color-mix(in srgb, var(--garden-ink) 62%, transparent)',
  borderRadius: 'var(--sol-r)',
  // 위로 1px(아래 카드에 닿는 경계), 아래로 2px(탁자에서 들뜸). 정원 규칙대로 블러 없는 단단한 그림자.
  boxShadow: `0 -1px 0 ${ink(20)}, 0 2px 0 ${ink(38)}, inset 0 1px 0 #fff`,
}
/** 고른 카드(줄) 테두리 — 이끼 위 해바라기 고리 + ink 바깥선 */
export const PICKED_RING = '0 0 0 2px var(--garden-sunflower), 0 0 0 3.5px var(--garden-ink-deep)'

// ── 뒷면(직접 그린 SVG) ──
const BACK_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 50 70'>" +
  "<defs><pattern id='l' width='7' height='7' patternUnits='userSpaceOnUse' patternTransform='rotate(45 25 35)'>" +
  "<path d='M0 0H7M0 0V7' stroke='#fff3dc' stroke-opacity='.3' stroke-width='1.1'/></pattern></defs>" +
  "<rect width='50' height='70' fill='#c65a3a'/>" +
  "<rect x='3.2' y='3.2' width='43.6' height='63.6' rx='3' fill='url(#l)' stroke='#fff3dc' stroke-opacity='.9' stroke-width='1.4'/>" +
  "<circle cx='25' cy='35' r='10' fill='#fff3dc' stroke='#5b3a1e' stroke-opacity='.35' stroke-width='.8'/>" +
  "<path d='M25 42.5V32' stroke='#2f6b4f' stroke-width='1.7' stroke-linecap='round'/>" +
  "<path d='M25 36.2c-4.6 0-6.9-2.6-6.9-5.9 3.9 0 6.9 2.2 6.9 5.9z' fill='#4f8a3c'/>" +
  "<path d='M25 33.6c0-4.3 2.6-6.6 6.6-6.6 0 3.6-2.5 6.6-6.6 6.6z' fill='#7cc26a'/>" +
  "<path d='M19.5 42.6h11' stroke='#5b3a1e' stroke-opacity='.55' stroke-width='1.2' stroke-linecap='round'/>" +
  '</svg>'

/** 카드 뒷면 — 화면의 CardBack과 연출의 접히는 뒷면 복제가 같이 쓴다 */
export const CARD_BACK_STYLE = {
  borderColor: 'var(--garden-ink)',
  borderRadius: 'var(--sol-r)',
  backgroundColor: '#c65a3a',
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(BACK_SVG)}")`,
  backgroundSize: '100% 100%',
  boxShadow: `0 -1px 0 ${ink(25)}, 0 2px 0 ${ink(38)}`,
} as const

// ── 무늬(직접 그린 24×24 모양) ──
const SUIT_PATH: Record<Suit, string> = {
  H: 'M12 21.2C6.2 16.4 2.5 13 2.5 8.6c0-3 2.3-5.2 5.1-5.2 1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.2 5.1 5.2 0 4.4-3.7 7.8-9.5 12.6z',
  D: 'M12 1.8 20.2 12 12 22.2 3.8 12z',
  S: 'M12 2.2c-3.6 4.1-8.6 7.3-8.6 11.4 0 2.6 2 4.5 4.5 4.5 1.4 0 2.6-.6 3.3-1.5-.3 2-1.2 3.6-2.8 4.8h7.2c-1.6-1.2-2.5-2.8-2.8-4.8.7.9 1.9 1.5 3.3 1.5 2.5 0 4.5-1.9 4.5-4.5 0-4.1-5-7.3-8.6-11.4z',
  C: 'M12 2.6a4.4 4.4 0 0 1 3.9 6.5 4.4 4.4 0 1 1-2.6 6.7c.2 2.2 1.1 3.9 2.8 5.3H7.9c1.7-1.4 2.6-3.1 2.8-5.3a4.4 4.4 0 1 1-2.6-6.7A4.4 4.4 0 0 1 12 2.6z',
}

export function SuitIcon({ suit, className, style }: { suit: Suit; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} style={style}>
      <path d={SUIT_PATH[suit]} fill="currentColor" />
    </svg>
  )
}

const LEAF = 'var(--garden-leaf-deep)'
const LEAF_LIGHT = 'var(--garden-leaf)'
const STEM = 'var(--garden-leaf-text)'

/** J·Q·K 가운데 정원 그림 — 새싹 화분(J)·튤립(Q)·해바라기(K). 무늬 색은 화분·꽃잎·꽃 가운데에. */
function CourtArt({ rank, color }: { rank: 11 | 12 | 13; color: string }) {
  if (rank === 11)
    return (
      <>
        <path d="M12 16V8.4" stroke={STEM} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M12 12.2c-4.4 0-6.7-2.5-6.7-5.7 3.8 0 6.7 2.1 6.7 5.7z" fill={LEAF} />
        <path d="M12 10c0-4 2.5-6.3 6.3-6.3 0 3.5-2.4 6.3-6.3 6.3z" fill={LEAF_LIGHT} />
        <path d="M6.6 15.2h10.8l-1.6 7H8.2z" fill={color} />
        <path d="M6 14.6h12" stroke={color} strokeWidth="2" strokeLinecap="round" />
      </>
    )
  if (rank === 12)
    return (
      <>
        <path d="M12 22V12.5" stroke={STEM} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M12 21c-3.6-.4-5.8-2.9-6.2-6.2 3.4.4 5.7 2.7 6.2 6.2z" fill={LEAF} />
        <path d="M6.4 5.2c1.5 1.1 2.9 1.2 3.8.4L12 2.4l1.8 3.2c.9.8 2.3.7 3.8-.4.4 4.8-1.8 8.1-5.6 8.1s-6-3.3-5.6-8.1z" fill={color} />
      </>
    )
  return (
    <>
      <path d="M12 22v-7" stroke={STEM} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 20.4c2.6-.2 4.4-1.8 4.8-4.2-2.6.2-4.4 1.7-4.8 4.2z" fill={LEAF} />
      <g fill="var(--garden-sun)" stroke="var(--garden-ink)" strokeOpacity=".45" strokeWidth=".5">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <ellipse key={a} cx="12" cy="4.3" rx="1.9" ry="3.1" transform={`rotate(${a} 12 9)`} />
        ))}
      </g>
      <circle cx="12" cy="9" r="3.3" fill={color} />
    </>
  )
}

/**
 * 카드 앞면. 모서리(왼쪽 위) 한 줄 = 순위 + 무늬 — 겹친 더미에서 보이는 건 이 줄뿐이라 --sol-up 높이 안에 다 들어간다.
 * 가운데(아래쪽): 숫자 카드는 큰 무늬, J·Q·K는 정원 그림. 화면 글자는 순위 하나(접근성 이름은 버튼 aria-label이 맡는다).
 */
export function CardFace({ card, dim }: { card: Card; dim?: boolean }) {
  const color = isRedSuit(card.suit) ? SOL_RED : SOL_BLACK
  return (
    <div
      className="relative h-full w-full overflow-hidden leading-none"
      style={{ ...FACE_STYLE, background: dim ? FACE_PICKED : FACE_BG, color }}
      data-face=""
    >
      <span className="absolute left-[0.16em] top-[0.1em] flex items-center gap-[0.06em] text-[length:var(--sol-rank)] font-extrabold tracking-[-0.04em]">
        {RANK_LABEL(card.rank)}
        <SuitIcon suit={card.suit} className="h-[0.88em] w-[0.88em] shrink-0" />
      </span>
      {card.rank >= 11 ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="absolute bottom-[7%] left-1/2 h-[58%] w-[80%] -translate-x-1/2">
          <CourtArt rank={card.rank as 11 | 12 | 13} color={color} />
        </svg>
      ) : (
        <SuitIcon suit={card.suit} className="absolute bottom-[11%] left-1/2 h-[46%] w-[66%] -translate-x-1/2" />
      )}
    </div>
  )
}

export function CardBack() {
  return <div className="h-full w-full border" style={CARD_BACK_STYLE} />
}
