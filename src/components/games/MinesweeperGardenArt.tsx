/**
 * Minesweeper 정원 손그림(#479 · #544 크림 종이 판) — 판 안 이모지(⛏️·🚩·💣·💥·❌)를 대신한다.
 * 갈색 잉크 외곽선(#5b3a1e/#3a2410) + 셀 셰이딩 2톤, 정원 팔레트. 장식이라 aria-hidden: 칸 상태는 버튼 aria-label이 맡는다.
 *
 * 대비(WCAG, 그림의 주된 면 ↔ 놓이는 칸 바탕 — `src/lib/games/minesweeper/garden.test.ts`가 MS_BOARD_COLORS를 import해 다시 잰다):
 * - 깃발 천 크림 #fffaf0 ↔ 닫힌 잔디 칸 #446e3f 5.69 · #3c6438 6.57 (이긴 판 지뢰 자리도 닫힌 칸)
 * - 밤송이 가시 #704620 ↔ 열린 크림 칸 #fff3dc 7.39 · #f8e8ca 6.72 (몸통 #5b3a1e 9.24 · 8.40)
 * - 터진 밤송이 잉크 #3a2410 ↔ 터진 칸 #ff5a4a 4.73
 * - 틀린 깃발 X 크림 테 #fffaf0 ↔ 닫힌 잔디 칸 #446e3f 5.69 · #3c6438 6.57
 */
import { MS_ART_COLORS } from '@/lib/games/minesweeper/garden'

const INK = MS_ART_COLORS.ink
const INK_DEEP = MS_ART_COLORS.inkDeep
const line = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

export type MsGlyph = 'trowel' | 'flag' | 'burr' | 'burst' | 'wrong-flag'

const svgProps = (glyph: MsGlyph, className: string) => ({
  viewBox: '0 0 24 24',
  'aria-hidden': true as const,
  focusable: 'false' as const,
  'data-ms-glyph': glyph,
  className,
})

/** 정원 모종삽 — 'Dig' 모드 스위치. */
export function TrowelArt({ className = 'h-[1.15em] w-[1.15em]' }: { className?: string }) {
  return (
    <svg {...svgProps('trowel', className)}>
      <path d="M14.2 9.8l5.6-5.6c.8-.8 2-.8 2.4-.4s.4 1.6-.4 2.4l-5.6 5.6z" fill="#c48a4a" {...line} />
      <path d="M15.6 6.8l1.6 1.6" fill="none" stroke="#e8c08a" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M13.2 8.6l2.2 2.2-1.2 1.2-2.2-2.2z" fill="#8a5a2b" {...line} />
      <path d="M12.2 9.8c-3.4-.6-7.2 1-8.6 4.6-1 2.6-.6 5.2.4 6.2s3.6 1.4 6.2.4c3.6-1.4 5.2-5.2 4.6-8.6z" fill="#cfd8e3" {...line} />
      <path d="M6.2 17.8c1.6-1.8 3.4-3.4 5.6-5" fill="none" stroke="#8f9cad" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M5.6 13.8c.8-1.2 2-2 3.4-2.4" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

/** 정원 표지 깃발 — 나무 말뚝 + 크림 천(가장자리 양귀비 띠). 깃발 칸·'Flag' 스위치. */
export function FlagArt({ className = 'h-[86%] w-[86%]' }: { className?: string }) {
  return (
    <svg {...svgProps('flag', className)}>
      <path d="M6.6 21.4c1.4-1 3.2-1.4 5.2-1.4s3.8.4 5.2 1.4" fill="#8a5a2b" {...line} stroke={INK_DEEP} />
      <path d="M8 21V3" fill="none" stroke={INK_DEEP} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M8 21V3" fill="none" stroke="#e6b67a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M8.6 3.6c3.4-.6 6 1 9.8 0 .6 0 .9.4.6.9L17.4 8l1.6 3.4c.3.5 0 .9-.6.9-3.8 1-6.4-.6-9.8 0z" fill={MS_ART_COLORS.cream} {...line} stroke={INK_DEEP} strokeWidth="1.9" />
      <path d="M9.4 9.4c2.8-.3 5.4.9 8.6.2" fill="none" stroke={MS_ART_COLORS.flagBand} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M10.4 5.4c1.2-.1 2.2.1 3.2.4" fill="none" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}

const SPIKES = Array.from({ length: 12 }, (_, i) => i * 30)

/** 밤송이(지뢰) — 크림 열린 칸 위 짙은 군밤 가시 고리 + 몸통 + 햇살 윤기. */
export function BurrArt({ className = 'h-[82%] w-[82%]' }: { className?: string }) {
  return (
    <svg {...svgProps('burr', className)}>
      {SPIKES.map((deg) => (
        <path
          key={deg}
          d="M12 1.6l1.5 4.4h-3z"
          fill={MS_ART_COLORS.burrSpike}
          stroke={INK_DEEP}
          strokeWidth="1.1"
          strokeLinejoin="round"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
      <circle cx="12" cy="12" r="6.4" fill={MS_ART_COLORS.burrBody} stroke={INK_DEEP} strokeWidth="1.6" />
      <path d="M8.2 13.6c.4 1.8 1.8 3 3.8 3.2" fill="none" stroke={INK_DEEP} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M9.4 9.2a3.6 3.6 0 0 1 2.6-1.4" fill="none" stroke="#e8c08a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** 별 터짐 꼭짓점(바깥·안 반지름 번갈아, 살짝 들쭉날쭉해 손그림처럼). */
function starPoints(n: number, outer: number, inner: number, jitter: readonly number[]): string {
  return Array.from({ length: n * 2 }, (_, i) => {
    const r = (i % 2 === 0 ? outer : inner) * (1 + (jitter[i % jitter.length] ?? 0))
    const a = (Math.PI * i) / n - Math.PI / 2
    return `${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`
  }).join(' ')
}
const BURST_OUTER = starPoints(9, 11, 5.6, [0, 0, -0.08, 0, 0.04, 0, -0.06, 0, 0.02, 0])
const BURST_INNER = starPoints(9, 6.4, 3.2, [0, 0, 0.06, 0, -0.05, 0])

/** 터진 밤송이 — 밟은 칸. 짙은 잉크 별 터짐 + 노란 속(터진 칸 빨강 위에서 실루엣이 잉크로 읽힌다). */
export function BurstArt({ className = 'h-[88%] w-[88%]' }: { className?: string }) {
  return (
    <svg {...svgProps('burst', className)}>
      <polygon points={BURST_OUTER} fill={INK_DEEP} stroke={INK_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points={BURST_INNER} fill="#ffd966" stroke="#f2b52e" strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="1.9" fill="#fff3c4" />
    </svg>
  )
}

/** 틀린 깃발 — 깃발 위 크림 테 X(지고 나서 어디서 추론이 어긋났는지). */
export function WrongFlagArt({ className = 'h-[78%] w-[78%]' }: { className?: string }) {
  return (
    <svg {...svgProps('wrong-flag', className)}>
      <g opacity="0.55">
        <path d="M8 21V3" fill="none" stroke={INK_DEEP} strokeWidth="3" strokeLinecap="round" />
        <path d="M8.6 3.6c3.4-.6 6 1 9.8 0 .6 0 .9.4.6.9L17.4 8l1.6 3.4c.3.5 0 .9-.6.9-3.8 1-6.4-.6-9.8 0z" fill={MS_ART_COLORS.cream} {...line} stroke={INK_DEEP} />
      </g>
      <path d="M4.4 4.4l15.2 15.2M19.6 4.4L4.4 19.6" fill="none" stroke={MS_ART_COLORS.cream} strokeWidth="5.6" strokeLinecap="round" />
      <path d="M4.4 4.4l15.2 15.2M19.6 4.4L4.4 19.6" fill="none" stroke="#b82218" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
