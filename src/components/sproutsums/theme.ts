/** Sprout Sums 색·버튼 클래스·애니메이션 한 곳(게임 파일 하드코딩 색 상한 — gardenRollout.test). 상태 색은 visual.ts. */
// 색(이 게임 한 곳). 흙 윤곽 · 크림 종이 · 테라코타 · 잎 · 꽃분홍. 틸·크림 #fff3dc 넓은 면 없음(D-1202-16).
export const INK = '#5b3a1e'
export const INK_DEEP = '#3a2410'
export const INK_SOFT = '#7a5636'
export const PAPER = '#fffaf0'
export const BED = '#f6ead2'
export const LEAF = '#7cc26a'
export const BLOOM = INK_DEEP
export const WRONG = '#b5452b'
export const WRONG_TEXT = '#9a4a24'
export const SOFT_INK = '#a07a52'
export const PANEL = '#efe2c8'
export const GOOD_TEXT = '#2f6b4f'
export const FOUND_FILL = '#cfe8b8'
// 판 위 연출(카드 771): 잎 입자 · 꽃잎 · 마른 잎 · 물방울
export const FX_LEAF = LEAF
export const FX_PETAL = '#f2a7b5'
export const FX_DEAD = '#c98a4b'
export const FX_WATER = '#8fd0f0'
export const SCRIM = 'bg-[rgba(91,58,30,.32)]'
export const FOCUS_RING = 'focus-visible:ring-[#3f7d30]'
export const BADGE_HALO = 'shadow-[0_0_0_2px_#fffaf0]'
export const BTN_BASE =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border-[2.5px] border-[#5b3a1e] px-4 text-base font-black text-[#5b3a1e] shadow-[0_4px_0_#5b3a1e] active:translate-y-[3px] active:shadow-none'
export const BTN_MAIN = `${BTN_BASE} bg-[#e8b04a]`
/** 보조 버튼(크림) — 결과 시트 'Next game'(카드 771) */
export const BTN_SOFT = `${BTN_BASE} bg-[#fffaf0]`
export const PILL =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#5b3a1e] bg-[#fffaf0] px-3 text-sm font-extrabold text-[#5b3a1e] shadow-[0_3px_0_#5b3a1e] active:translate-y-[2px] active:shadow-none'

export const FRAME_CSS = `
        @keyframes sprout-pop { 0%{transform:scale(.6);opacity:0} 100%{transform:scale(1);opacity:1} }
        .sprout-pop { animation: sprout-pop 320ms cubic-bezier(.3,1.6,.5,1) both; }
        @keyframes sprout-guide { 0%,100%{filter:drop-shadow(0 0 3px #e0a43a) drop-shadow(0 0 1px #e0a43a)} 50%{filter:drop-shadow(0 0 7px #e0a43a) drop-shadow(0 0 2px #e0a43a)} }
        .sprout-guide { animation: sprout-guide 1.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .sprout-pop, .sprout-guide { animation: none } .sprout-guide { filter: drop-shadow(0 0 3px #f2c14e) } }
      `
