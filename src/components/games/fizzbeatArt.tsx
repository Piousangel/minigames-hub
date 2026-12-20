/**
 * FizzBeat 그림(카드 799 2차 — 정원 톤·그림). 화면에만 쓰인다: 엔진·박자·판정 창·점수·저장과 무관하다.
 *
 * - 세계관: 정원 음악회. 숫자는 흙빛 테를 두른 정원 북(크림 북면) 위에 뜨고, 두 패드는 꽃 화단이다 —
 *   왼쪽 = 초롱꽃(파랑, 종 모양이 아래를 본다), 오른쪽 = 양귀비(살구빛 둥근 꽃잎 다섯, 짙은 꽃술). 색을 못 봐도 꽃 모양이 다르다.
 * - 박: 다가오는 고리가 1.6배에서 출발해 박(T)에 정확히 북 테에 닿고, 판정 창 동안 북 테가 해바라기색으로 켜진다(approach).
 * - 카운트인: 씨앗 넷이 딸깍마다 하나씩 싹을 틔운다. 목숨: 꽃잎 하트 셋(잃으면 점선).
 * - 색은 정원 토큰(--garden-*)을 먼저 쓰고, 토큰에 없는 초롱꽃 파랑·양귀비 주황·북 테 흙빛만 여기 둔다.
 *   다른 게임의 캐릭터·그림(말랑이·젤리·카드 무늬 등)은 쓰지 않는다.
 *
 * 대비(판 요소 ≥3:1, 판 크림 #fff3dc·북면 #fffaf0 위): ink 윤곽 9.24~9.79 · 다가오는 고리 leaf-text 5.73~6.07 ·
 * 잃은 하트 점선 ink-soft 5.95 · 패드 윤곽 ink(패드 면 위) 6.0~8.0. 꽃·북 테 면은 윤곽(ink)이 모양을 맡는다(1.4.11 그래픽 대비).
 */
import { memo } from 'react'
import type { Side } from '@/lib/games/fizzbeat/engine'

const INK = 'var(--garden-ink)'
const INK_DEEP = 'var(--garden-ink-deep)'
const INK_SOFT = 'var(--garden-ink-soft)'
const LEAF = 'var(--garden-leaf)'
const LEAF_TEXT = 'var(--garden-leaf-text)'
const SUN = 'var(--garden-sunflower)'
const PAPER = 'var(--garden-paper)'

/** 초롱꽃(왼쪽) */
export const BELL = '#7fa9e6'
const BELL_HI = '#b8d3f7'
/** 양귀비(오른쪽) */
export const POPPY = '#f27b50'
const POPPY_HI = '#ffb27a'
/** 북 테(흙빛) */
const CLAY = '#e2a26c'

/** 패드 면(위 → 아래). 글자는 ink-deep(11~13:1) */
export const PAD_FACE: Record<Side, readonly [string, string]> = {
  L: ['#e8f4ff', '#bfe0ff'],
  R: ['#fff0e2', '#ffcfa6'],
}

/** 판정 창 안에서 켜지는 북 테 색 */
export const RIM_OPEN = '#ffd966'

/** 초롱꽃 — 위에서 휘어 내려온 줄기에 종 모양 꽃(밑단 물결 셋)과 꽃술 */
function Bluebell() {
  return (
    <>
      <path d="M22 16 C22 10 25 7 31 4" fill="none" stroke={LEAF_TEXT} strokeWidth={2.2} strokeLinecap="round" />
      <path d="M25.5 8.6 C29 7.2 32.4 8.6 33.6 12 C30 13 27 11.8 25.5 8.6 Z" fill={LEAF} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      <path
        d="M15.4 19.4 Q22 12.6 28.6 19.4 L31.4 31.2 Q28.8 29.6 26.6 32.8 Q22 29.4 17.4 32.8 Q15.2 29.6 12.6 31.2 Z"
        fill={BELL}
        stroke={INK}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path d="M17.2 20.6 Q19.4 17.6 22 17.2" fill="none" stroke={BELL_HI} strokeWidth={2} strokeLinecap="round" />
      <path d="M22 30.6 L22 35.4" stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={22} cy={37} r={1.9} fill={SUN} stroke={INK} strokeWidth={1.2} />
    </>
  )
}

/** 양귀비 — 둥근 꽃잎 다섯(살구 테두리) + 짙은 꽃술과 크림 점 셋 */
function Poppy() {
  return (
    <>
      <path d="M12.5 36.5 C11 31.5 14 28.5 18.5 29.6 C17.6 33.6 15.6 35.8 12.5 36.5 Z" fill={LEAF} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      {[-90, -18, 54, 126, 198].map((deg) => {
        const a = (deg * Math.PI) / 180
        return (
          <circle
            key={deg}
            cx={22 + Math.cos(a) * 7.6}
            cy={21 + Math.sin(a) * 7.6}
            r={7.4}
            fill={POPPY}
            stroke={INK}
            strokeWidth={1.7}
          />
        )
      })}
      <circle cx={22} cy={21} r={9.2} fill={POPPY} />
      <path d="M15.6 15.4 Q18 12.6 21.4 12.4" fill="none" stroke={POPPY_HI} strokeWidth={2} strokeLinecap="round" />
      <circle cx={22} cy={21} r={5.2} fill={INK_DEEP} />
      <circle cx={20.4} cy={19.8} r={0.95} fill={PAPER} />
      <circle cx={23.6} cy={20.2} r={0.95} fill={PAPER} />
      <circle cx={22} cy={22.8} r={0.95} fill={PAPER} />
    </>
  )
}

/** 패드 꽃(50px 그림, 44 격자에서 가운데 40을 키움). 시듦·통 튐은 부모(data-fb-flower)에 Web Animations로 건다 */
export const PadFlower = memo(function PadFlower({ side, className }: { side: Side; className?: string }) {
  return (
    <svg viewBox="2 2 40 40" width={50} height={50} aria-hidden="true" className={className}>
      {side === 'L' ? <Bluebell /> : <Poppy />}
    </svg>
  )
})

/** 터지는 꽃잎 한 장(12px) — 초롱꽃은 파란 물방울 꽃잎, 양귀비는 둥근 살구 꽃잎 */
export const PetalShape = memo(function PetalShape({ side }: { side: Side }) {
  return (
    <svg viewBox="-6 -6 12 12" width={12} height={12} aria-hidden="true">
      {side === 'L' ? (
        <path d="M0 -5.2 C3.2 -2 3.2 2.2 0 5.2 C-3.2 2.2 -3.2 -2 0 -5.2 Z" fill={BELL} stroke={INK} strokeWidth={1.1} />
      ) : (
        <path d="M0 -4.6 C3.6 -4.6 4.8 -0.6 3.4 2.6 C2.2 5 -2.2 5 -3.4 2.6 C-4.8 -0.6 -3.6 -4.6 0 -4.6 Z" fill={POPPY} stroke={INK} strokeWidth={1.1} />
      )}
    </svg>
  )
})

/** 북 그림 크기(px): 바깥 테 지름. 북면(CSS 원, 크림)은 DRUM_FACE */
export const DRUM_SIZE = 156
export const DRUM_FACE = 124

/**
 * 북 테(흙빛) + 끈 지그재그 + 못 여섯. 북면은 컴포넌트의 CSS 원이 위에 얹힌다(숫자 대비를 CSS 배경으로 재기 위해).
 * 테 색은 data-open(판정 창 안)일 때 해바라기색 — CSS(FB_STYLE)가 바꾼다.
 */
export const DrumRim = memo(function DrumRim() {
  const c = DRUM_SIZE / 2
  const rOut = c - 2
  const zig: string[] = []
  const N = 16
  for (let i = 0; i <= N; i++) {
    const a = (i * 2 * Math.PI) / N - Math.PI / 2
    const r = i % 2 === 0 ? 64.5 : 73
    zig.push(`${(c + Math.cos(a) * r).toFixed(1)} ${(c + Math.sin(a) * r).toFixed(1)}`)
  }
  return (
    <svg viewBox={`0 0 ${DRUM_SIZE} ${DRUM_SIZE}`} width={DRUM_SIZE} height={DRUM_SIZE} aria-hidden="true" className="pointer-events-none absolute">
      <circle cx={c} cy={c + 3} r={rOut} fill="color-mix(in srgb, var(--garden-ink-deep) 22%, transparent)" />
      <circle className="fb-rim" cx={c} cy={c} r={rOut} fill={CLAY} stroke={INK} strokeWidth={3} />
      <path d={`M${zig.join('L')}`} fill="none" stroke={PAPER} strokeWidth={2.2} strokeLinejoin="round" opacity={0.9} />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3 - Math.PI / 2 + Math.PI / 6
        return <circle key={i} cx={c + Math.cos(a) * (rOut - 3.5)} cy={c + Math.sin(a) * (rOut - 3.5)} r={2.6} fill={INK_DEEP} />
      })}
    </svg>
  )
})

/** 북이 놓인 언덕(무대 아래 장식) — 양 끝이 바닥으로 내려앉은 둥근 둔덕. 판정·입력과 무관 */
export const StageHill = memo(function StageHill() {
  return (
    <svg viewBox="0 0 320 48" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full">
      <path d="M0 48 C34 30 84 16 160 14 C236 16 286 30 320 48 Z" fill="#d6ebc4" />
      <path d="M0 48 C34 30 84 16 160 14 C236 16 286 30 320 48" fill="none" stroke="color-mix(in srgb, var(--garden-leaf-deep) 55%, transparent)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>
  )
})

/** 풀 무더기·작은 꽃(언덕 위, 고정 크기 — 판 폭이 바뀌어도 찌그러지지 않게 따로) */
export const HillTufts = memo(function HillTufts() {
  const tuft = (x: number) => (
    <path
      key={x}
      d={`M${x} 30 Q${x - 3} 22 ${x - 5} 20 M${x} 30 Q${x} 21 ${x + 1} 17 M${x} 30 Q${x + 3} 23 ${x + 6} 21`}
      fill="none"
      stroke="var(--garden-leaf-deep)"
      strokeWidth={1.6}
      strokeLinecap="round"
    />
  )
  const daisy = (x: number, y: number, fill: string) => (
    <g key={`d${x}`}>
      <path d={`M${x} ${y + 9} L${x} ${y + 2}`} stroke="var(--garden-leaf-deep)" strokeWidth={1.4} />
      {[0, 72, 144, 216, 288].map((d) => {
        const a = (d * Math.PI) / 180
        return <circle key={d} cx={x + Math.cos(a) * 2.6} cy={y + Math.sin(a) * 2.6} r={2} fill={fill} stroke={INK} strokeWidth={0.8} />
      })}
      <circle cx={x} cy={y} r={1.5} fill={SUN} stroke={INK} strokeWidth={0.7} />
    </g>
  )
  return (
    <>
      <svg viewBox="0 0 60 34" width={60} height={34} aria-hidden="true" className="pointer-events-none absolute bottom-0 left-1">
        {tuft(12)}
        {tuft(40)}
        {daisy(26, 19, PAPER)}
      </svg>
      <svg viewBox="0 0 60 34" width={60} height={34} aria-hidden="true" className="pointer-events-none absolute bottom-0 right-1">
        {tuft(20)}
        {tuft(48)}
        {daisy(34, 17, BELL_HI)}
      </svg>
    </>
  )
})

/** 카운트인 씨앗(20×24): 꺼짐 = 점선 씨앗 자리, 켜짐 = 흙빛 씨앗에서 새싹 두 잎 */
export const CountSeed = memo(function CountSeed({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 20 24" width={20} height={24} aria-hidden="true">
      {lit ? (
        <>
          <path d="M10 13 L10 7" stroke={LEAF_TEXT} strokeWidth={1.8} strokeLinecap="round" />
          <path d="M10 8.6 C6.6 8.8 4.4 6.6 4 3.4 C7.4 3.2 9.6 5.2 10 8.6 Z" fill={LEAF} stroke={INK} strokeWidth={1.1} strokeLinejoin="round" />
          <path d="M10 8.6 C13.4 8.8 15.6 6.6 16 3.4 C12.6 3.2 10.4 5.2 10 8.6 Z" fill={LEAF} stroke={INK} strokeWidth={1.1} strokeLinejoin="round" />
          <ellipse cx={10} cy={17.2} rx={5.4} ry={5} fill={CLAY} stroke={INK} strokeWidth={1.5} />
        </>
      ) : (
        <ellipse cx={10} cy={17.2} rx={5.4} ry={5} fill="none" stroke={INK_SOFT} strokeWidth={1.5} strokeDasharray="2.4 2" />
      )}
    </svg>
  )
})

/** 목숨 하트(17×16): 남음 = 양귀비색 하트, 잃음 = ink-soft 점선 */
export const LifeHeart = memo(function LifeHeart({ full }: { full: boolean }) {
  return (
    <svg viewBox="0 0 17 16" width={17} height={16} aria-hidden="true">
      <path
        d="M8.5 14.4 C3.6 10.8 1.4 8.2 1.4 5.4 C1.4 3.2 3 1.6 5 1.6 C6.6 1.6 7.8 2.6 8.5 3.9 C9.2 2.6 10.4 1.6 12 1.6 C14 1.6 15.6 3.2 15.6 5.4 C15.6 8.2 13.4 10.8 8.5 14.4 Z"
        fill={full ? POPPY : 'none'}
        stroke={full ? INK : INK_SOFT}
        strokeWidth={1.5}
        strokeDasharray={full ? undefined : '2.2 1.8'}
        strokeLinejoin="round"
      />
      {full && <path d="M4.2 4.4 Q5 3.4 6.2 3.4" fill="none" stroke={POPPY_HI} strokeWidth={1.4} strokeLinecap="round" />}
    </svg>
  )
})

/** 세는 방향 화살표(12px) — 올라가며 세기 ↑, 내려가며 세기 ↓ */
export const StepArrow = memo(function StepArrow({ dir }: { dir: 1 | -1 }) {
  return (
    <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true" style={dir === -1 ? { transform: 'rotate(180deg)' } : undefined}>
      <path d="M6 10.4 L6 2.4 M2.6 5.6 L6 2 L9.4 5.6" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
})

/** 판정 표시(14px): 맞음 = 잎색 체크, 틀림 = 산호색 가위표 */
export const JudgeMark = memo(function JudgeMark({ ok }: { ok: boolean }) {
  return (
    <svg viewBox="0 0 14 14" width={14} height={14} aria-hidden="true" className="shrink-0">
      {ok ? (
        <path d="M2.6 7.6 L5.8 10.6 L11.6 3.6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M3.4 3.4 L10.6 10.6 M10.6 3.4 L3.4 10.6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
      )}
    </svg>
  )
})

/** 판 그림자(크림 카드 + ink 윤곽) */
export const BOARD_STYLE = {
  background: 'linear-gradient(180deg, #fffaf0 0%, #fff3dc 70%, #fbeccc 100%)',
  border: '2.5px solid var(--garden-ink)',
  boxShadow: '0 4px 0 color-mix(in srgb, var(--garden-ink-deep) 28%, transparent)',
} as const

/**
 * 이 게임 전용 키프레임·클래스. 북 테의 판정 창 표시(data-open)는 rAF가 속성만 바꾸고 색은 여기서 정한다.
 * 움직임 줄이기: 컴포넌트가 애니메이션 자체를 걸지 않는다(소리·진동·색 변화는 그대로).
 */
export const FB_STYLE = `
  .fb-drum[data-open='1'] .fb-rim { fill: ${RIM_OPEN}; }
  .fb-face-fx[data-kind='tap-L'] { background: #cfe6ff; }
  .fb-face-fx[data-kind='tap-R'] { background: #ffd9b8; }
  .fb-face-fx[data-kind='tap-LR'] { background: linear-gradient(135deg, #cfe6ff 0%, #ffd9b8 100%); }
  .fb-face-fx[data-kind='hit'] { background: #dcefcd; }
  .fb-face-fx[data-kind='rest'] { background: #e9f3df; }
  .fb-face-fx[data-kind='wrong'], .fb-face-fx[data-kind='miss'] { background: #f0d3bd; }
  .fb-burst[data-side='L'] { border-color: #3f72b8; background: color-mix(in srgb, ${BELL} 18%, transparent); }
  .fb-burst[data-side='R'] { border-color: #c9562b; background: color-mix(in srgb, ${POPPY} 18%, transparent); }
  .fb-burst[data-side='LR'] { border-color: ${LEAF_TEXT}; background: color-mix(in srgb, ${LEAF} 20%, transparent); }
  .fb-pad:disabled [data-fb-cap] { filter: saturate(0.7); }
  .fb-pad:not(:disabled):hover [data-fb-cap] { filter: brightness(1.03); }
  .fb-pad:focus-visible { outline: 3px solid ${INK_DEEP}; outline-offset: 3px; }
  @keyframes fb-pop { from { transform: scale(1.12); } to { transform: scale(1); } }
  @keyframes fb-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes fb-end { from { opacity: 0; transform: scale(1.5); } to { opacity: 1; transform: none; } }
  @keyframes fb-newrule-in { 0% { transform: scale(0.9) translateY(5px); } 100% { transform: none; } }
  @keyframes fb-chip-in { from { transform: scale(0.85); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  @keyframes fb-judge { from { opacity: 1; transform: scale(1.08); } to { opacity: 1; transform: scale(1); } }
  @keyframes fb-badge-in { 0% { transform: scale(0.6); opacity: 0; } 60% { transform: scale(1.12); opacity: 1; } 100% { transform: none; } }
  @keyframes fb-badge-bump { 0% { transform: none; } 40% { transform: scale(1.22) rotate(-4deg); } 100% { transform: none; } }
  @keyframes fb-badge-drop { 0% { transform: none; opacity: 1; } 25% { transform: translateY(-3px) rotate(-6deg); opacity: 1; } 100% { transform: translateY(26px) rotate(14deg); opacity: 0; } }
  @keyframes fb-div-new { 0% { transform: scale(1.35); } 50% { transform: scale(0.94); } 100% { transform: none; } }
  @keyframes fb-shake-a { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
  @keyframes fb-shake-b { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
`
