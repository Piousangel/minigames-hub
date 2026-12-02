import type { GardenStage } from '@/lib/games/g2048/garden'

/**
 * 정원 2048(#309) 손그림 장식 — classic 테마 타일 모서리의 씨앗→새싹→잎→꽃봉오리→꽃→해바라기.
 * 리마스터 선례(#283·#286·#288·#297 GardenGlyph)와 같은 결: 갈색 잉크 외곽선(#5b3a1e) + 2톤 셰이딩 + 하이라이트.
 * 숫자가 주인공이라 장식은 타일 모서리에 작게, 전부 aria-hidden(뜻은 숫자가 맡는다).
 * 2048 Animals(ladder 테마)는 이 파일을 쓰지 않는다 — 화면 불변(오답 검사 스냅숏).
 */

const INK = '#5b3a1e'

/**
 * 정원 타일 색: 흙빛 씨앗(2·4) → 연두 새싹(8·16) → 잎(32·64) → 분홍 꽃봉오리(128·256) → 장미·자두 꽃(512·1024) → 해바라기 금빛(2048+).
 * 숫자 대비(WCAG, h1-309-contrast 계산): 2 9.2 · 4 7.1 · 8 8.5 · 16 6.6 · 32 9.0 · 64 7.3 · 128 10.6 · 256 8.1 · 512 5.5 ·
 * 1024 7.1 · 2048 9.5 — 전 단계 4.5:1 이상.
 */
export const GARDEN_TILE_STYLES: Record<number, string> = {
  2: 'bg-[#fff3dc] text-garden-ink',
  4: 'bg-[#f0d49a] text-garden-ink',
  8: 'bg-[#e6f0bf] text-garden-ink',
  16: 'bg-[#b9dc84] text-garden-ink',
  32: 'bg-[#a8d98f] text-garden-ink-deep',
  64: 'bg-[#86c873] text-garden-ink-deep',
  128: 'bg-[#ffd0d4] text-garden-ink-deep',
  256: 'bg-[#ffa9b8] text-garden-ink-deep',
  512: 'bg-[#b8325a] text-[#fff8ea]',
  1024: 'bg-[#7e2c6a] text-[#ffe9a8]',
  2048: 'bg-[#ffc933] text-garden-ink-deep',
}

function Art({ stage }: { stage: GardenStage }) {
  switch (stage) {
    case 'seed':
      return (
        <>
          <path d="M5 17c0-5 4-10 8.5-10.5C18 6 19.5 10 18 13.5 16.3 17.5 12 19.5 8.5 19.5 6.3 19.5 5 18.6 5 17z" fill="#b07a45" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8 16.5c1.5-3.5 4-6 7.5-7.2" fill="none" stroke="#8a5a2f" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M11 9.5c1-.9 2.2-1.4 3.3-1.5" fill="none" stroke="#e8c08a" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )
    case 'sprout':
      return (
        <>
          <path d="M12 21v-8" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          <path d="M12 13c-1-4-4.5-6-8-5.5.3 3.6 3.5 6 8 5.5z" fill="#8fcf6a" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12 12c1-4 4.5-6.2 8-5.6-.3 3.7-3.5 6.1-8 5.6z" fill="#6fb555" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M6.5 9.2c1.3.3 2.5 1 3.3 2" fill="none" stroke="#d6f0b8" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )
    case 'leaf':
      return (
        <>
          <path d="M12 22V8" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          <path d="M12 17c-1.2-3.4-4.4-5-7.6-4.4.4 3.2 3.4 5.2 7.6 4.4z" fill="#6fb555" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 13.5c1.2-3.4 4.4-5 7.6-4.4-.4 3.2-3.4 5.2-7.6 4.4z" fill="#4f9a45" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 8.5c-1.6-1.8-1.6-4.2 0-6.5 1.6 2.3 1.6 4.7 0 6.5z" fill="#8fcf6a" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        </>
      )
    case 'bud':
      return (
        <>
          <path d="M12 22v-9" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          <path d="M12 18c-1-2.6-3.6-3.8-6-3.2.4 2.5 2.7 3.9 6 3.2z" fill="#6fb555" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M12 3.5c3.2 1.6 4.6 4.6 4 7.6-.5 2.2-2.2 3.2-4 3.2s-3.5-1-4-3.2c-.6-3 .8-6 4-7.6z" fill="#f2708c" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12 6.5v6.5" stroke="#c94a68" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M8.6 12.5c1 1.2 2.1 1.8 3.4 1.8s2.4-.6 3.4-1.8" fill="#6fb555" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M10 6.2c.5-.7 1.1-1.2 1.6-1.5" stroke="#ffd0da" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )
    case 'flower':
      return (
        <>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="12" cy="6.2" rx="3.6" ry="4.6" transform={`rotate(${a} 12 12)`} fill="#ff8fa8" stroke={INK} strokeWidth="1.5" />
          ))}
          <circle cx="12" cy="12" r="3.2" fill="#ffd966" stroke={INK} strokeWidth="1.5" />
          <circle cx="11" cy="11" r="1" fill="#fff3c4" />
        </>
      )
    case 'sunflower':
      return (
        <>
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
            <path key={a} d="M12 1.6c1.6 1.8 1.9 3.6 0 5.6-1.9-2-1.6-3.8 0-5.6z" transform={`rotate(${a} 12 12)`} fill="#ffb000" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
          ))}
          <circle cx="12" cy="12" r="4.6" fill="#7a4a22" stroke={INK} strokeWidth="1.5" />
          <circle cx="10.6" cy="10.8" r="0.8" fill="#c08850" />
          <circle cx="13.2" cy="12.4" r="0.8" fill="#c08850" />
          <circle cx="11.2" cy="13.6" r="0.7" fill="#c08850" />
        </>
      )
  }
}

/** 단계 장식 SVG(viewBox 24). 크기는 className이 정한다. */
export function GardenStageGlyph({ stage, className = '' }: { stage: GardenStage; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-garden-stage={stage} className={className}>
      <Art stage={stage} />
    </svg>
  )
}
