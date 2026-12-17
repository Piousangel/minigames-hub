import type { StageState } from '@/lib/games/slime/daily'

const ICON: Record<StageState, string> = { locked: '', open: '', cleared: '✓', failed: '–' }
/** 마디 크기: 400px 미만 폰은 한 단계 작게(지금 28 + 나머지 20×5 = 128px) — 360px 폭에서도 시도 수·잉크·소리 버튼과 한 줄에 겹치지 않는다(카드 760 리뷰). */
const NODE_HERE = 'h-7 w-7 min-[400px]:h-8 min-[400px]:w-8'
const NODE = 'h-5 w-5 min-[400px]:h-6 min-[400px]:w-6'

/**
 * 새벽→밤 여정 막대: 단계 마디가 한 줄로 이어진다(칩 8번이 잘리던 문제 해결). 누르는 것이 아니라 보여 주기만 한다(버튼 0).
 * 카드 760: 판 위 크롬 압축 — 시도 수·잉크 %와 한 줄(높이 32px)을 나눠 쓰도록 마디를 줄였고, lg에서는 판 오른쪽 세로 막대가 된다.
 */
export function SlimeJourney({ states, current, names }: { states: StageState[]; current: number; names: string[] }) {
  return (
    <ol className="relative flex h-8 min-w-0 flex-1 items-center justify-between lg:h-auto lg:flex-none lg:flex-col lg:gap-2" aria-label="Today's stages">
      <span aria-hidden className="absolute inset-x-3 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[#5b3a1e]/60 lg:inset-x-auto lg:inset-y-3 lg:left-1/2 lg:h-auto lg:w-[3px] lg:-translate-x-1/2 lg:translate-y-0" />
      {states.map((s, i) => {
        const here = i === current
        return (
          <li key={i} className="relative z-10 flex flex-col items-center">
            <span
              aria-current={here ? 'step' : undefined}
              aria-label={`Stage ${i + 1}, ${names[i]}: ${s}`}
              className={`flex items-center justify-center rounded-full border-[3px] font-bold transition-transform ${
                here ? `${NODE_HERE} border-[#5b3a1e] bg-[#ffc933] text-[#5b3a1e]` : s === 'cleared' ? `${NODE} border-[#5b3a1e] bg-[#fff3dc] text-[#5b3a1e]` : s === 'locked' ? `${NODE} border-[#5b3a1e]/60 bg-[#3a2a4a] text-[#fff3dc]/50` : `${NODE} border-[#5b3a1e] bg-[#f3d9aa] text-[#5b3a1e]`
              }`}
            >
              <span className={`leading-none ${s === 'locked' ? 'text-[10px]' : 'text-xs'}`}>{s === 'locked' ? '🔒' : ICON[s] || i + 1}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
