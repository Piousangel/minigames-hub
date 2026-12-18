import { currentStreak, loadStreak } from './dailyStreak'
import { todayUTC } from './dailyDate'
import { loadPlayedToday } from './today'
import type { GardenGlyphName } from '@/components/icons/GardenGlyph'

/**
 * 목표(Goals) — "다음에 이룰 것"을 주어 계속 플레이하게 만드는 체류/재방문 장치(DOMAIN §2·§3).
 * 전부 기존 localStorage 신호에서 계산(신규 추적은 played:all 하나뿐). 무계정.
 * 각 목표는 누진 티어(예: 5→15→30)라 하나 달성하면 다음 티어가 새 목표가 된다.
 */
export interface Goal {
  id: string
  label: string
  /** 정원 손그림 글리프 이름(#291 — 예전엔 이모지). 결과 덮개 넛지가 그린다. */
  icon: GardenGlyphName
  tiers: number[]
  /** 현재 값(클라이언트에서 localStorage 읽어 계산). */
  value: () => number
  /** 게임오버 넛지용 단위(예: 'win'). 지금 바로 늘릴 수 있는 목표만 지정(streak 제외 = undefined). */
  unit?: string
}

function num(raw: string | null): number {
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function distinctPlayed(): number {
  try {
    const arr = JSON.parse(localStorage.getItem('played:all') || '[]') as unknown
    return Array.isArray(arr) ? arr.length : 0
  } catch {
    return 0
  }
}

/**
 * Champion 목표 값 — 모든 게임의 저장된 승수 합. endless 게임은 이제 recordFinish로만 기록돼
 * 새 승수가 쌓이지 않는다. 예전(won:true 관례) 시절 승수는 그대로 세어 이미 달성한 Champion
 * 단계를 되돌리지 않는다 — 레거시 값은 더 늘지 않으니 부풀림은 멈춘다.
 */
export function totalWins(): number {
  let wins = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('stats:')) {
        const o = JSON.parse(localStorage.getItem(k) || '{}') as { wins?: number }
        if (typeof o.wins === 'number') wins += o.wins
      }
    }
  } catch {
    /* ignore */
  }
  return wins
}

export const GOALS: Goal[] = [
  { id: 'explorer', label: 'Explorer — play different games', icon: 'compass', tiers: [5, 15, 30], value: distinctPlayed, unit: 'game' },
  {
    id: 'streak',
    // 카드 821: site:streak는 게임 쪽을 연 날을 센다(방문 연속) — 게임별 결과 시트 'days in a row'와 다른 이름
    label: 'Visit streak — days you opened any game',
    icon: 'flame',
    tiers: [3, 7, 30],
    value: () => currentStreak(loadStreak('site:streak')),
    // streak은 지금 당장 늘릴 수 없음(다음 날) → 게임오버 넛지에서 제외.
  },
  {
    id: 'marathon',
    label: 'Marathon — games in one session',
    icon: 'bolt',
    tiers: [5, 10, 20],
    value: () => {
      try {
        return num(sessionStorage.getItem('run:count'))
      } catch {
        return 0
      }
    },
    unit: 'game',
  },
  { id: 'champion', label: 'Champion — games won', icon: 'trophy', tiers: [10, 50, 150], value: totalWins, unit: 'win' },
  {
    id: 'daily-three',
    // 카드 821: 오늘 '연' 서로 다른 게임 수 — 머리 pill 'Today x/3'(정원 3종 핀 수)과 다른 이름. DailyDock과 같은 이름
    label: 'Game Trio — different games opened today',
    icon: 'calendar',
    tiers: [3],
    value: () => {
      try {
        return loadPlayedToday(todayUTC()).length
      } catch {
        return 0
      }
    },
    unit: 'game',
  },
]

/**
 * 게임오버 넛지: 지금 바로 늘릴 수 있는 목표 중, 다음 티어까지 1~maxAway개 남은 가장 가까운 것을
 * "N more win(s) for Champion" 식으로. 없으면 null. (streak처럼 unit 없는 목표는 제외.)
 */
export function nearestGoalHint(
  maxAway = 3,
  opts: { excludeUnits?: string[] } = {},
): { text: string; icon: GardenGlyphName } | null {
  let best: { remaining: number; text: string; icon: GardenGlyphName } | null = null
  for (const g of GOALS) {
    if (!g.unit) continue
    // 지금 게임에서 늘릴 수 없는 목표(예: endless 게임의 'win')는 넛지하지 않는다.
    if (opts.excludeUnits?.includes(g.unit)) continue
    const st = goalState(g, g.value())
    if (st.complete) continue
    const remaining = st.target - st.value
    if (remaining <= 0 || remaining > maxAway) continue
    if (!best || remaining < best.remaining) {
      const [name] = g.label.split(' — ')
      const unit = remaining === 1 ? g.unit : `${g.unit}s`
      best = { remaining, text: `${remaining} more ${unit} for ${name}`, icon: g.icon }
    }
  }
  return best ? { text: best.text, icon: best.icon } : null
}

export interface GoalState {
  value: number
  target: number // 다음 미달성 티어(전부 달성이면 마지막 티어)
  prev: number // 직전 티어(진척 바 시작점)
  tierIndex: number // 현재 달성한 티어 수
  complete: boolean // 모든 티어 달성
}

export function goalState(goal: Goal, value: number): GoalState {
  const tiers = goal.tiers
  let tierIndex = 0
  while (tierIndex < tiers.length && value >= tiers[tierIndex]) tierIndex++
  const complete = tierIndex >= tiers.length
  const target = complete ? tiers[tiers.length - 1] : tiers[tierIndex]
  const prev = tierIndex === 0 ? 0 : tiers[tierIndex - 1]
  return { value, target, prev, tierIndex, complete }
}
