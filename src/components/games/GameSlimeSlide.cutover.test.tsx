import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { todayLocal } from '@/lib/dailyDate'
import { slimeDayKey } from '@/lib/games/slime/daily'
import { planIds } from '@/lib/games/slime/plan'
import { GameSlimeSlide } from './GameSlimeSlide'

/**
 * #456 ②: 교체 칸(가짜 표 — 4단계 칸만 새 id)에서 옛 판 시도를 버리면 그 뒤 칸도 비우고, ✗ 대신 중립 안내 한 줄을 띄운다.
 * 실행 날짜와 무관하게 교체가 일어나도록 planForDay만 가짜 표로 바꾼다(판 데이터는 건드리지 않는다).
 */
const fake = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/games/slime/plan', async (orig) => {
  const m = await orig<typeof import('@/lib/games/slime/plan')>()
  const { SLIME_STAGES } = await import('@/lib/games/slime/stages')
  const table = [{ start: '2000-01-01', end: null, swaps: [{ slot: 3, stage: { ...SLIME_STAGES[3], id: 'fake-4' } }] }]
  return { ...m, planForDay: (d: string) => (fake.on ? m.planWith(d, SLIME_STAGES, table) : m.planForDay(d)) }
})
vi.mock('@/components/SlimeProto', () => ({ SlimeProto: () => <div data-testid="fake-board" /> }))
vi.mock('@/components/ShareButtons', () => ({ ShareButtons: ({ text }: { text: string }) => <pre data-testid="share">{text}</pre> }))
vi.mock('@/components/game-shell/OverlayScoreSubmit', () => ({ OverlayScoreSubmit: () => null }))
vi.mock('@/components/daily/DailyResultSheet', () => ({ DailyResultSheet: () => null }))
vi.mock('@/lib/hit', () => ({ sendHit: () => {}, visitorId: () => 'v' }))

const win = (score: number) => ({ outcome: 'nest', stars: 3, score, hint: false, line: [[0, 0], [10, 10]] })
const fell = { outcome: 'fell', stars: 0, score: 0, hint: false, line: [[0, 0], [10, 10]] }
// 옛 번들(sid 없음)이 기존 판으로 5단계까지 해 둔 값
const OLD_TAB = [[win(300)], [win(301)], [win(302)], [fell, fell, fell], [win(350)], []]
const NOTICE = /Today’s Stage 4 changed — continue from Stage 4/
/** 칸마다 그날 실제 판 id(sid)를 붙인 값(지금 번들이 남긴 값). 실제 표는 12-14부터 칸 3·4를 바꾸므로 sid 없는 값은 그날부터 버려진다 — 실행 날짜와 무관하게 '버릴 시도 없음'을 만든다. */
const withSid = (tab: object[][], ids: string[]) => tab.map((l, i) => l.map((a) => ({ ...a, sid: ids[i] })))

describe('GameSlimeSlide — 교체 칸 저장 정리(#456 ②)', () => {
  beforeEach(() => {
    localStorage.clear()
    fake.on = true
  })

  it('교체 칸 시도를 버리면 뒤 칸도 비우고(합계·공유에 5단계 점수 없음), 중립 안내 한 줄', () => {
    localStorage.setItem(slimeDayKey(todayLocal()), JSON.stringify(OLD_TAB))
    render(<GameSlimeSlide />)
    expect(screen.getByText('3/6 stages · 903 pts')).toBeInTheDocument()
    expect(screen.getByTestId('share').textContent).toContain('🌟🌟🌟⬜⬜⬜')
    expect(screen.getByText(NOTICE)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Stage 4, /).getAttribute('aria-label')).toMatch(/open$/)
    expect(screen.getByLabelText(/^Stage 5, /).getAttribute('aria-label')).toMatch(/locked$/)
  })
  it('버린 시도가 없으면(지금 실제 표) 안내 없음·화면 그대로', () => {
    fake.on = false
    const day = todayLocal()
    localStorage.setItem(slimeDayKey(day), JSON.stringify(withSid(OLD_TAB, planIds(day))))
    render(<GameSlimeSlide />)
    expect(screen.getByText('4/6 stages · 1253 pts')).toBeInTheDocument()
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  // 카드 471 오답 검사: 같은 칸(4단계)에 옛 판 시도와 새 판 성공 시도가 섞여 이미 4단계를 지나간 저장값 →
  // 안내의 "continue from Stage N"은 버린 첫 칸(resetFrom=3 → Stage 4)이 아니라 실제 열린 칸(currentStage=4 → Stage 5)이어야 한다.
  it('카드 471: 교체 칸에 새 판 시도가 섞여 이미 그 칸을 지났으면 안내 칸 번호 = 실제 열린 칸(Stage 5)', () => {
    const mixedPassed = [[win(300)], [win(301)], [win(302)], [fell, { ...win(340), sid: 'fake-4' }], [], []]
    localStorage.setItem(slimeDayKey(todayLocal()), JSON.stringify(mixedPassed))
    render(<GameSlimeSlide />)
    expect(screen.getByText('4/6 stages · 1243 pts')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Stage 4, /).getAttribute('aria-label')).toMatch(/cleared$/)
    expect(screen.getByLabelText(/^Stage 5, /).getAttribute('aria-label')).toMatch(/open$/)
    const notice = screen.getByTestId('slime-plan-reset')
    expect(notice).toHaveTextContent('Today’s Stage 4 changed — continue from Stage 5.')
    expect(notice).not.toHaveTextContent('continue from Stage 4')
  })

  it('카드 471: 교체 칸에 옛 시도가 섞였지만 이미 6단계를 다 끝냈으면(currentStage=null) 앞부분만 보인다', () => {
    const mixedDone = [[win(300)], [win(301)], [win(302)], [fell, { ...win(340), sid: 'fake-4' }], [win(350)], [win(360)]]
    localStorage.setItem(slimeDayKey(todayLocal()), JSON.stringify(mixedDone))
    render(<GameSlimeSlide />)
    expect(screen.getByText('6/6 stages · 1953 pts')).toBeInTheDocument()
    const notice = screen.getByTestId('slime-plan-reset')
    expect(notice).toHaveTextContent(/^Today’s Stage 4 changed\.$/)
    expect(notice).not.toHaveTextContent(/continue from Stage/)
  })
})
