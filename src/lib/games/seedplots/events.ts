import type { GameState } from './engine'

/**
 * 모종 화단 공개 계측·공유(카드 #712 PR-B). 순수 로직 — sendHit·클립보드는 화면 쪽이 부른다.
 * 계측과 공개는 같은 배포(#464 교훈). 이름·slug는 scripts/metrics-breakdown.mjs WATCH_SLUGS 항목과 같아야 한다(테스트가 대조).
 * 카드 이벤트 이름 → 실제 이름: start = `plots_start` · first_clear = `plots_first_clear`(허브 관례대로 게임 접두, AE 20자 안) ·
 * finish · result_sheet · share_copy(공용 이름 그대로). `recordResult`는 `stats:<slug>` 키를 새로 쓰므로 쓰지 않는다(새 저장 키는 best:<slug> 1개).
 * - 시작: 한 판에서 처음 심었을 때 1회. 첫 수확: 처음 줄을 수확했을 때 1회. 끝: 24개를 다 심었거나(done) 막혔을 때(stuck)
 *   finish + result_sheet(시트가 그 자리에서 열림).
 * - 공유: 결과 시트의 Copy가 성공했을 때 판마다 1회(실패·두 번째 누름은 0).
 * - 진행 저장으로 이어 연 판은 이미 지난 일을 다시 보내지 않는다(markFor — 새로 고침에 start·finish가 또 세어지지 않게).
 */
export const PLOTS_SLUG = 'seed-plots'
export const PLOTS_START = 'plots_start'
export const PLOTS_FIRST_CLEAR = 'plots_first_clear'
export const PLOTS_EVENTS = [PLOTS_START, PLOTS_FIRST_CLEAR, 'finish', 'result_sheet', 'share_copy'] as const

/** 한 판의 이벤트 표시 상태. 새 판은 FRESH. */
export interface PlotsMark {
  started: boolean
  cleared: boolean
  ended: boolean
  shared: boolean
}
export const FRESH: PlotsMark = { started: false, cleared: false, ended: false, shared: false }

type View = Pick<GameState, 'placed' | 'harvests' | 'status'>

/** 이어 연 판의 표시: 이미 심었거나 수확했거나 끝난 일은 보낸 것으로 본다. */
export function markFor(s: View): PlotsMark {
  return { started: s.placed > 0, cleared: s.harvests > 0, ended: s.status !== 'play', shared: false }
}

/** 수 하나 뒤 상태로 보낼 이벤트와 새 표시(같은 상태로 다시 불러도 0 — 멱등). */
export function gameEvents(mark: PlotsMark, s: View): { events: string[]; mark: PlotsMark } {
  const events: string[] = []
  const next = { ...mark }
  if (!next.started && s.placed > 0) {
    next.started = true
    events.push(PLOTS_START)
  }
  if (!next.cleared && s.harvests > 0) {
    next.cleared = true
    events.push(PLOTS_FIRST_CLEAR)
  }
  if (!next.ended && s.status !== 'play') {
    next.ended = true
    events.push('finish', 'result_sheet')
  }
  return events.length ? { events, mark: next } : { events, mark }
}

/** Copy 성공 뒤 보낼 이벤트(판마다 1회). */
export function shareEvents(mark: PlotsMark): { events: string[]; mark: PlotsMark } {
  if (mark.shared) return { events: [], mark }
  return { events: ['share_copy'], mark: { ...mark, shared: true } }
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/**
 * 공유 한 줄: 오늘의 판은 날짜, 연습은 'practice'(연습 판은 오늘의 기록과 같은 꼴로 공유되지 않는다 — #726 리뷰 ② 1 교훈).
 * 오늘의 판은 하루 한 판이고 끝난 판은 다시 열어도 같은 기록이라(진행 저장) 다시 하기 줄은 없다. 칸·큐 정보는 0.
 * 예: 'Seed Plots 2026-12-26 · 🌸 175 points · 9 lines' / 'Seed Plots practice · 🌸 21 points · 1 line'
 */
export function shareLine(g: { mode: 'daily' | 'practice'; date: string; score: number; harvests: number }): string {
  const when = g.mode === 'daily' ? g.date : 'practice'
  return `Seed Plots ${when} · 🌸 ${plural(g.score, 'point')} · ${plural(g.harvests, 'line')}`
}
