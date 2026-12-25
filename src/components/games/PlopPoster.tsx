import type { CSSProperties, Ref } from 'react'
import { roundFont } from '@/app/roundFont'
import { READY_X, RING_R, SURF_Y, VH, VW, boardWidthCss } from './plopFeel'

/**
 * Plop Landing 첫 판 그림(카드 759 2차). 게임 청크·스프라이트가 오는 동안 빈 상자 대신 보인다.
 * - 게임 페이지(서버 컴포넌트)가 그려 GameRenderer의 dynamic loading 자리에 넘긴다 → 서버 HTML에 들어가 느린 망에서도 첫 화면부터 보이고,
 *   그림 코드는 모든 게임 페이지가 받는 GameRenderer 청크에 들어가지 않는다. 캔버스·스프라이트 없이 SVG만 쓴다(훅 없음 — 서버·클라이언트 양쪽에서 그린다).
 * - 게임 컴포넌트도 스프라이트를 기다리는 동안 같은 그림을 보여 준다(바뀌는 순간 자리가 그대로).
 * - 위 줄·판·HUD의 클래스와 크기는 실제 화면과 같은 상수를 쓴다(PLOP_PILL·PLOP_BTN·PLOP_BOARD·PLOP_HUD).
 * 글자로 '불러오는 중'을 쓰지 않는다(서버 HTML 미완성 문구 검사) — 안내 알약 자리에 점 세 개만 둔다.
 */

export const PLOP_PILL =
  'whitespace-nowrap rounded-full border-[3px] border-[#5b3a1e] bg-[#fff3dc] px-2.5 py-0.5 text-center @max-[400px]:px-2 @max-[400px]:py-0 @max-[400px]:leading-4 text-xs font-bold text-[#5b3a1e] shadow-[0_2px_0_#3a2410] md:border-0 md:bg-transparent md:px-1.5 md:py-0 md:text-[11px] md:leading-none md:shadow-none'
export const PLOP_BTN =
  'btn-press flex h-11 min-w-11 items-center justify-center rounded-full border-[3px] border-[#5b3a1e] px-3 text-sm font-bold shadow-[0_3px_0_#3a2410] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc933]'
export const PLOP_TOP_BTN =
  'btn-press flex h-11 min-w-11 items-center justify-center rounded-full border-[3px] border-[#5b3a1e] px-2 text-sm font-bold shadow-[0_3px_0_#3a2410] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc933] md:h-5 md:min-w-[24px] md:border-2 md:px-1.5 md:text-xs md:shadow-none'
export const PLOP_ROOT = '@container mx-auto w-full max-w-100 md:max-w-[440px] md:-mt-3 select-none'
export const PLOP_TOP_ROW =
  'mb-2 flex flex-wrap items-center justify-between gap-2 md:mx-auto md:mb-1 md:h-[26px] md:max-w-[388px] md:flex-nowrap md:gap-1.5 md:rounded-full md:border-2 md:border-[#5b3a1e] md:bg-[#fff3dc] md:px-2 md:shadow-[0_2px_0_#3a2410]'
export const PLOP_PILLS =
  'flex items-center gap-1.5 transition-opacity duration-300 @max-[400px]:flex-col @max-[400px]:items-stretch @max-[400px]:gap-px @max-[310px]:flex-row @max-[310px]:gap-1.5 md:flex-row md:items-center md:gap-0.5'
export const PLOP_BUTTONS = 'ml-auto flex shrink-0 items-center gap-1.5 @max-[400px]:gap-1 md:gap-1'
export const PLOP_MODE_GROUP =
  'flex overflow-hidden rounded-full border-[3px] border-[#5b3a1e] shadow-[0_3px_0_#3a2410] transition-opacity duration-300 md:border-2 md:shadow-none'
export const PLOP_MODE_BTN =
  'flex h-11 min-w-11 items-center justify-center px-3 text-xs font-bold capitalize @max-[400px]:px-2 md:h-[18px] md:min-w-0 md:px-2 md:text-[11px]'
/** @container/plop: HUD가 판 폭(높이에 맞춰 줄어드는 판)에 따라 글자·시간대 표시를 고른다 */
export const PLOP_BOARD =
  '@container/plop relative z-[41] select-none overflow-hidden rounded-2xl border-[4px] border-[#5b3a1e] bg-[#ff9d7a] shadow-[0_5px_0_#3a2410] outline-none focus-visible:ring-2 focus-visible:ring-[#ffc933] [-webkit-touch-callout:none] [-webkit-user-select:none]'
export const PLOP_HUD = 'pointer-events-none absolute inset-x-2 top-2 flex items-center justify-between gap-2 rounded-2xl px-3 @max-[300px]/plop:px-2 py-1'
export const PLOP_HUD_STYLE: CSSProperties = { background: 'linear-gradient(#fff3dc, #f3d9aa)', border: '3px solid #5b3a1e', boxShadow: '0 3px 0 #3a2410, inset 0 0 0 2px #fbeccc', color: '#5b3a1e' }
/**
 * HUD 작은 글자(예전 12px → 판 폭 300px 이상이면 14px). 높이가 판을 줄이는 폰(375×667 판 281px·360×640 판 270px)에선
 * 14px로는 착지 수·배수·시간대가 한 줄에 안 들어가 예전 12px 그대로 셋 다 보인다.
 * 착지 수 묶음은 줄바꿈하지 않는다(예전엔 판 300px 미만에서 '12'가 아랫줄로 밀렸다). 그 폭에선 HUD 안쪽 여백·시간대 최소 폭을 줄여 셋이 들어가게 하고,
 * 판 240px 미만(320×568)에선 시간대 이름을 숨긴다(하늘 색이 같은 정보).
 */
export const PLOP_HUD_SMALL = 'text-xs @min-[300px]/plop:text-sm font-bold uppercase tracking-wide text-[#6b4a28]'
export const PLOP_HUD_COUNT = 'flex min-w-16 shrink-0 items-center gap-1 whitespace-nowrap text-lg font-bold tabular-nums'
export const PLOP_HUD_TINT = `min-w-16 @max-[300px]/plop:min-w-0 text-right ${PLOP_HUD_SMALL} @max-[240px]/plop:hidden`
/** 첫 화면 안내 알약 자리(실제 화면의 'Hold, then let go'와 같은 곳) */
export const PLOP_HINT_POS: CSSProperties = { left: 'max(64px, 18%)', top: `${((SURF_Y - 188) / VH) * 100}%` }

/** OS 이모지 대신 쓰는 통일 손그림 SVG 아이콘(#5b3a1e 둥근 스트로크, 서버·클라이언트 공용). */
export function PlopSoundIcon({ muted = false }: { muted?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] md:h-3.5 md:w-3.5" fill="none" stroke="#5b3a1e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M11 6.5 6.8 10H4a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2.8L11 17.5V6.5Z" fill="#f3d9aa" />
      {muted ? (
        <>
          <path d="M15.5 9.5 20.5 14.5" />
          <path d="M20.5 9.5 15.5 14.5" />
        </>
      ) : (
        <>
          <path d="M15.2 9.2a4 4 0 0 1 0 5.6" />
          <path d="M18.2 6.8a7.4 7.4 0 0 1 0 10.4" />
        </>
      )}
    </svg>
  )
}

export function PlopRestartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] md:h-3.5 md:w-3.5" fill="none" stroke="#5b3a1e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.8v4.4h-4.4" />
    </svg>
  )
}

export function PlopIslandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="#5b3a1e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5.5 15.2c1.2 3.4 3.8 5.6 6.5 6.3 2.7-.7 5.3-2.9 6.5-6.3Z" fill="#9a7244" />
      <path d="M3.5 14.2c0-1.6 1.5-2.6 3.5-2.6h10c2 0 3.5 1 3.5 2.6 0 1.4-1.3 2.1-3.1 2.1H6.6c-1.8 0-3.1-.7-3.1-2.1Z" fill="#79b955" />
      <path d="M12 11.5V6.8" />
      <path d="M12 7.2c-1.8-2.2-4.6-2-5.8-.5 2.1-.1 3.9.5 5.8 1.4" fill="#6fb24a" />
      <path d="M12 7.2c1.8-2.2 4.6-2 5.8-.5-2.1-.1-3.9.5-5.8 1.4" fill="#89c95f" />
    </svg>
  )
}

export function PlopHandIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 34" className={`h-8 w-8 ${className}`} fill="none" stroke="#5b3a1e" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {/* 손바닥 + 왼쪽 엄지 + 오른쪽 접힌 손가락 + 아래로 뻗은 검지 */}
      <path
        d="M9.5 6.5A4.5 4.5 0 0 1 14 2h5.2A5.3 5.3 0 0 1 24.5 7.3v5.4a3.3 3.3 0 0 1-3.3 3.3H16v11.2a2.8 2.8 0 0 1-5.6 0V15.5l-2.6 1.4a2.2 2.2 0 0 1-3-1 2.2 2.2 0 0 1 .7-2.9l4-2.6V6.5Z"
        fill="#fff3dc"
      />
      <path d="M16 11.5v4.5" />
      <path d="M19.5 11.5v4.3" />
      <path d="M22.5 11.8v3.2" />
    </svg>
  )
}

/** 판 윗변 문서 y를 아직 못 잰 서버 HTML에서 쓰는 값: 390×844(189px)·1366×768(196px)에서 잰 판 윗변. 마운트 뒤엔 실제로 잰 값을 쓴다. */
export const POSTER_TOP_GUESS = 196

const NEXT_X = READY_X + 267 // 첫 두 섬 중심거리(엔진 초반 260~275의 가운데)
const BASE_Y = SURF_Y - 30 // 점선이 지나는 높이(실제 안내 점선과 같다)
const ARC_PEAK = 95
const DOTS = Array.from({ length: 19 }, (_, i) => {
  const u = (i + 1) / 20
  return { x: READY_X + (NEXT_X - READY_X) * u, y: BASE_Y - 4 * ARC_PEAK * u * (1 - u) }
})
// 아래 구름: 원 여러 개를 한 덩어리로(테두리 먼저 다 그리고 채움을 위에 덮어 안쪽 선을 지운다)
const FRONT_CLOUDS = [
  [20, 600, 46],
  [80, 586, 40],
  [140, 610, 38],
  [215, 598, 34],
  [270, 580, 44],
  [338, 590, 48],
  [392, 604, 40],
  [180, 640, 40],
] as const
const HORIZON_CLOUDS = [
  [10, 412, 34],
  [52, 396, 30],
  [96, 412, 24],
  [292, 402, 26],
  [336, 380, 36],
  [384, 396, 30],
] as const

function Island({ cx, hw }: { cx: number; hw: number }) {
  const top = SURF_Y - 16 // 풀 판 윗변(실제 섬 그림처럼 캐릭터 발이 풀 판 안에 묻힌다)
  // 풀 판 아래끝: 이끼가 늘어진 물결(오른쪽 → 왼쪽)
  const drips = Array.from({ length: 7 }, (_, i) => {
    const x1 = cx + hw - ((i + 0.5) * 2 * hw) / 7
    const x2 = cx + hw - ((i + 1) * 2 * hw) / 7
    return `Q${x1.toFixed(1)} ${top + 30 + (i % 2) * 6} ${x2.toFixed(1)} ${top + 20}`
  }).join(' ')
  return (
    <g strokeLinejoin="round">
      <path
        d={`M${cx - hw * 0.9} ${top + 18} C${cx - hw * 0.78} ${top + 62} ${cx - hw * 0.34} ${top + 96} ${cx - hw * 0.04} ${top + 122} L${cx + hw * 0.12} ${top + 110} C${cx + hw * 0.46} ${top + 80} ${cx + hw * 0.8} ${top + 52} ${cx + hw * 0.9} ${top + 18} Z`}
        fill="#8f6a3e"
        stroke="#5b3a1e"
        strokeWidth="3"
      />
      <path d={`M${cx - hw * 0.7} ${top + 40} Q${cx - hw * 0.4} ${top + 62} ${cx - hw * 0.12} ${top + 56} Q${cx - hw * 0.3} ${top + 80} ${cx - hw * 0.52} ${top + 64} Z`} fill="#7a9a46" />
      <path d={`M${cx + hw * 0.2} ${top + 44} Q${cx + hw * 0.5} ${top + 46} ${cx + hw * 0.66} ${top + 36} Q${cx + hw * 0.48} ${top + 70} ${cx + hw * 0.24} ${top + 76} Z`} fill="#7a9a46" />
      <path d={`M${cx - hw * 0.08} ${top + 26} L${cx} ${top + 64} L${cx + hw * 0.07} ${top + 100}`} fill="none" stroke="#5b3a1e" strokeWidth="2" strokeLinecap="round" />
      <path
        d={`M${cx - hw} ${top + 8} Q${cx - hw} ${top - 3} ${cx - hw * 0.84} ${top - 3} L${cx + hw * 0.84} ${top - 3} Q${cx + hw} ${top - 3} ${cx + hw} ${top + 8} L${cx + hw} ${top + 20} ${drips} Z`}
        fill="#79b955"
        stroke="#5b3a1e"
        strokeWidth="3"
      />
      <ellipse cx={cx} cy={top + 3} rx={hw * 0.84} ry="4" fill="#97d06c" />
    </g>
  )
}

/** 정적 첫 판(노을 하늘·바다·두 섬·꽃·말랑·안내 점선). 캔버스와 같은 논리 좌표(390×640). */
function Scene() {
  const fx = NEXT_X
  const fy = SURF_Y - 40
  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 block h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="plop-poster-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f47a66" />
          <stop offset="0.42" stopColor="#f9a77f" />
          <stop offset="0.68" stopColor="#fcdba8" />
        </linearGradient>
        <linearGradient id="plop-poster-jelly" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#86f2f2" />
          <stop offset="0.55" stopColor="#56bff0" />
          <stop offset="1" stopColor="#a283f0" />
        </linearGradient>
        <radialGradient id="plop-poster-glow">
          <stop offset="0" stopColor="rgb(255,236,150)" stopOpacity="0.85" />
          <stop offset="1" stopColor="rgb(255,236,150)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={VW} height={VH} fill="url(#plop-poster-sky)" />
      <circle cx="200" cy="434" r="44" fill="#fff1cf" opacity="0.9" />
      <g fill="#fbe6c6" stroke="#d6a07c" strokeWidth="2">
        {HORIZON_CLOUDS.map(([x, y, r]) => (
          <circle key={`h${x}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g fill="#fbe6c6">
        {HORIZON_CLOUDS.map(([x, y, r]) => (
          <circle key={`hf${x}`} cx={x} cy={y} r={r - 1.5} />
        ))}
      </g>
      <rect y="436" width={VW} height={VH - 436} fill="#ab9ce0" />
      <g fill="#cbbff2" opacity="0.75">
        <rect x="150" y="452" width="96" height="4" rx="2" />
        <rect x="40" y="476" width="70" height="4" rx="2" />
        <rect x="260" y="488" width="88" height="4" rx="2" />
        <rect x="170" y="514" width="60" height="4" rx="2" />
      </g>
      <g fill="#f3dcc2" stroke="#c89678" strokeWidth="2.5">
        {FRONT_CLOUDS.map(([x, y, r]) => (
          <circle key={`f${x}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g fill="#f3dcc2">
        {FRONT_CLOUDS.map(([x, y, r]) => (
          <circle key={`ff${x}`} cx={x} cy={y} r={r - 2} />
        ))}
      </g>
      <Island cx={READY_X} hw={110} />
      <Island cx={NEXT_X} hw={110} />
      {/* 다음 섬의 꽃(노란 후광) */}
      <circle cx={fx} cy={fy - 6} r="46" fill="url(#plop-poster-glow)" />
      <path d={`M${fx} ${SURF_Y - 2} L${fx} ${fy}`} stroke="#4f8f36" strokeWidth="4" strokeLinecap="round" />
      <path d={`M${fx} ${SURF_Y - 14} q10 -12 18 -6 q-8 10 -18 6 Z`} fill="#6fb24a" stroke="#5b3a1e" strokeWidth="1.5" />
      <g stroke="#5b3a1e" strokeWidth="1.5" fill="#ffd23f">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <ellipse key={a} cx={fx} cy={fy - 11} rx="6" ry="10" transform={`rotate(${a} ${fx} ${fy})`} />
        ))}
      </g>
      <circle cx={fx} cy={fy} r="7.5" fill="#f08a2b" stroke="#5b3a1e" strokeWidth="1.5" />
      {/* 안내 점선(첫 점프 목표) */}
      <g fill="#fff3dc" stroke="#5b3a1e" strokeWidth="2.5" opacity="0.92">
        {DOTS.map((d) => (
          <circle key={d.x} cx={d.x} cy={d.y} r="5.4" />
        ))}
      </g>
      {/* 대기 링 + 말랑 */}
      <circle cx={READY_X} cy={SURF_Y - 40} r={RING_R} fill="none" stroke="#fff3dc" strokeOpacity="0.6" strokeWidth="3" />
      <path
        d={`M${READY_X - 30} ${SURF_Y - 4} C${READY_X - 36} ${SURF_Y - 30} ${READY_X - 32} ${SURF_Y - 74} ${READY_X} ${SURF_Y - 74} C${READY_X + 32} ${SURF_Y - 74} ${READY_X + 36} ${SURF_Y - 30} ${READY_X + 30} ${SURF_Y - 4} Q${READY_X + 27} ${SURF_Y + 3} ${READY_X + 16} ${SURF_Y + 2} L${READY_X - 16} ${SURF_Y + 2} Q${READY_X - 27} ${SURF_Y + 3} ${READY_X - 30} ${SURF_Y - 4} Z`}
        fill="url(#plop-poster-jelly)"
        stroke="#5b3a1e"
        strokeWidth="3.5"
      />
      <ellipse cx={READY_X - 14} cy={SURF_Y - 58} rx="8" ry="4.5" fill="#ffffff" opacity="0.7" transform={`rotate(-30 ${READY_X - 14} ${SURF_Y - 58})`} />
      <g fill="#e8fbff">
        <ellipse cx={READY_X + 6} cy={SURF_Y - 44} rx="3.2" ry="4.4" />
        <ellipse cx={READY_X + 20} cy={SURF_Y - 45} rx="3.2" ry="4.4" />
      </g>
      <path d={`M${READY_X + 9} ${SURF_Y - 35} q5 4 9 0`} fill="none" stroke="#e8fbff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

/**
 * 로딩 중 첫 판. boardRef·top은 게임 컴포넌트가 넘긴다(판 윗변을 재서 1366에서도 실제 판과 같은 폭). 서버 HTML에서는 둘 다 없다.
 */
export function PlopPoster({ boardRef, top }: { boardRef?: Ref<HTMLDivElement>; top?: number | null }) {
  return (
    <div className={`${roundFont.className} ${PLOP_ROOT}`} data-testid="plop-poster-root">
      <div className={PLOP_TOP_ROW} aria-hidden="true">
        <div className={PLOP_PILLS}>
          <span className={PLOP_PILL}>
            Score <b>0</b>
          </span>
          <span aria-hidden="true" className="hidden h-3 w-px bg-[#5b3a1e]/25 md:inline-block" />
          <span className={PLOP_PILL}>
            Best <b>–</b>
          </span>
        </div>
        <div className={PLOP_BUTTONS}>
          <span className={`${PLOP_TOP_BTN} bg-[#fff3dc] text-[#5b3a1e]`}>
            <PlopSoundIcon />
          </span>
          <span className={`${PLOP_TOP_BTN} bg-[#ffc933] text-[#5b3a1e]`}>
            <PlopRestartIcon />
          </span>
        </div>
      </div>
      <div
        ref={boardRef}
        data-testid="plop-poster"
        role="img"
        aria-label="Plop Landing is getting ready: Mallang on the first island, the next island with a flower to aim for."
        className={PLOP_BOARD}
        style={{ aspectRatio: `${VW} / ${VH}`, width: boardWidthCss(top ?? POSTER_TOP_GUESS), marginInline: 'auto' }}
      >
        <Scene />
        <div className={PLOP_HUD} style={PLOP_HUD_STYLE} aria-hidden="true">
          <span className={PLOP_HUD_COUNT}>
            <PlopIslandIcon />
            <span>0</span>
            <span className={PLOP_HUD_SMALL}>islands</span>
          </span>
          <span className="shrink-0 rounded-full px-2 py-0.5 text-sm font-bold tabular-nums text-[#8a6a44]">×1</span>
          <span className={PLOP_HUD_TINT} />
        </div>
        <div className="pointer-events-none absolute z-[5] -translate-x-1/2" style={PLOP_HINT_POS} aria-hidden="true">
          <span className="flex items-center gap-1 rounded-full border-2 border-[#5b3a1e] bg-[#fff3dc] px-3 py-1.5">
            {[0, 200, 400].map((d) => (
              <span key={d} className="block size-1.5 rounded-full bg-[#5b3a1e] motion-safe:animate-pulse" style={{ animationDelay: `${d}ms` }} />
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}
