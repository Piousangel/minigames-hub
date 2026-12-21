'use client'

/**
 * 꽃담 정원 오늘의 정원 첫 수 힌트 UI(카드 565, D-1209-08 · D-1210-12).
 * - 같은 날 오늘의 정원에서 2번 진 뒤에만 'Show first fence' 버튼을 보인다(React 상태만, 새 저장 키 0).
 * - 누르면 판 위 뛸 칸 + 울타리 점선 강조와 기존 상태줄 1줄 안내를 켠다(실패·결과 시트 밖에 둔다).
 * - 클릭 시 분석 이벤트 fg_daily_hint를 sendHit으로 1회 보낸다(판·턴·저장 값 불변).
 */
import { sendHit } from '@/lib/hit'
import type { Cell } from '@/lib/games/fencegarden/engine'
import type { DailyFirstHint } from '@/lib/games/fencegarden/dailyHints'
import { FG_DAILY_HINT, FG_SLUG } from '@/lib/games/fencegarden/events'

const SIDE_NAMES = ['top', 'right', 'bottom', 'left'] as const

const HINT_BTN =
  'inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] border-[2.5px] border-garden-ink px-3 text-[14px] font-black text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'

/** 2패 뒤 1턴 시작에 뜨는 힌트 버튼('Show first fence'). */
export function DailyHintButton({ shown, onShow }: { shown: boolean; onShow: () => void }) {
  return (
    <button
      type="button"
      data-testid="fg-hint-btn"
      aria-pressed={shown}
      className={`${HINT_BTN} ${shown ? 'bg-garden-sun' : 'bg-garden-cream'}`}
      onClick={() => {
        if (!shown) sendHit(FG_SLUG, FG_DAILY_HINT)
        onShow()
      }}
    >
      Show first fence
    </button>
  )
}

/** 힌트가 켜졌을 때 기존 안내·상태줄(AT_GUIDE)에 들어가는 1줄 안내(뛸 칸 + 울타리 변 방향). */
export function DailyHintStatus({ hint, start, className = '' }: { hint: DailyFirstHint; start: Cell; className?: string }) {
  const side = SIDE_NAMES[hint.side]
  const copy =
    hint.to === start
      ? `Stay on Mallang, then fence its ${side} side`
      : `Hop to the amber tile, then fence its ${side} side`
  return (
    <p
      role="status"
      data-testid="fg-hint-status"
      className={`my-2 flex min-h-10 items-center gap-2 text-[13px] font-extrabold leading-tight text-garden-ink md:text-sm ${className}`}
    >
      <span
        aria-hidden
        className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full border-2 border-garden-ink bg-garden-sun text-[13px] font-black"
      >
        !
      </span>
      <span>{copy}</span>
    </p>
  )
}
