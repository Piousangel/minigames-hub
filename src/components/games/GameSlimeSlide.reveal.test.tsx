import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { todayLocal } from '@/lib/dailyDate'
import { slimeDayKey } from '@/lib/games/slime/daily'
import { planIds } from '@/lib/games/slime/plan'
import { GameSlimeSlide } from './GameSlimeSlide'

/**
 * #318 결과 공개 시점: 시도 기록·저장은 놓는 순간(onAttempt), 화면의 결과(단계 ✓·"N/6 stages · pts"·"All stages cleared!")는
 * 착지 연출이 끝난 뒤(onRunEnd). 보드(SlimeProto)는 캔버스라 가짜로 바꾸고, 놓기·착지를 직접 부른다.
 */
type BoardProps = { onAttempt?: (a: unknown) => void; onRunEnd?: () => void; todayChip?: string | null }
const board: { props: BoardProps | null } = { props: null }
vi.mock('@/components/SlimeProto', () => ({
  SlimeProto: (p: BoardProps) => {
    board.props = p
    return <div data-testid="fake-board" />
  },
}))
vi.mock('@/components/ShareButtons', () => ({ ShareButtons: () => null }))
vi.mock('@/components/game-shell/OverlayScoreSubmit', () => ({ OverlayScoreSubmit: () => null }))
vi.mock('@/components/daily/DailyResultSheet', () => ({ DailyResultSheet: ({ open }: { open: boolean }) => (open ? <div data-testid="result-sheet" /> : null) }))
vi.mock('@/lib/hit', () => ({ sendHit: () => {}, visitorId: () => 'v' }))

const win = { outcome: 'nest', stars: 3, score: 350, hint: false, line: [[0, 0], [10, 10]] }
const fail = { outcome: 'fell', stars: 0, score: 0, hint: false, line: [[0, 0], [10, 10]] }
/** 칸마다 그날 판 id(sid)를 붙인다(지금 번들이 남긴 값). sid 없는 시도는 기존 판 칸으로 읽혀 12-14 교체 뒤엔 칸 3·4가 버려진다(daily.ts parseProgress, e2e/slimeSeed.ts와 같은 방식). */
const withSid = (day: string, cells: object[][]) => cells.map((l, i) => l.map((a) => ({ ...a, sid: planIds(day)[i] })))
const saved = () => JSON.parse(localStorage.getItem(slimeDayKey(todayLocal())) ?? 'null')
const dot = (n: number) => screen.getByLabelText(new RegExp(`^Stage ${n}, `))

describe('GameSlimeSlide — 결과는 착지 뒤에 보이고, 저장은 놓는 순간', () => {
  beforeEach(() => {
    localStorage.clear()
    board.props = null
  })

  it('놓는 순간: 저장값은 이미 바뀌고(시도 1 차감), 화면 점수·단계 점은 이전 값 그대로', () => {
    render(<GameSlimeSlide />)
    expect(screen.getByText('0/6 stages · 0 pts')).toBeInTheDocument()
    act(() => board.props!.onAttempt!({ stageId: 's1', ...win }))
    // 저장: 놓는 순간(공짜 재시도 방지)
    expect(saved()[0]).toHaveLength(1)
    expect(saved()[0][0]).toMatchObject({ outcome: 'nest', score: 350 })
    // 표시: 아직 착지 전
    expect(screen.getByText('0/6 stages · 0 pts')).toBeInTheDocument()
    expect(dot(1)).toHaveAccessibleName(/: open$/)
    expect(screen.queryByText(/unlocks in a moment/)).toBeNull()
    act(() => board.props!.onRunEnd!())
    expect(screen.getByText('1/6 stages · 350 pts')).toBeInTheDocument()
    expect(board.props!.todayChip).toBe('Today · 1/6 · ★ 3/18 · 350 pts')
    expect(dot(1)).toHaveAccessibleName(/: cleared$/)
    expect(screen.getByText(/Stage 2 unlocks in a moment/)).toBeInTheDocument()
  })

  it('카드 760: 오늘 합계 칩은 착지 전(재생 중)에는 null, 힌트 클리어 시 별 상한(2★)을 반영한다', () => {
    render(<GameSlimeSlide />)
    expect(board.props!.todayChip).toBeNull()
    act(() => board.props!.onAttempt!({ stageId: 's1', outcome: 'nest', stars: 3, score: 250, hint: true, line: [[0, 0], [10, 10]] }))
    expect(board.props!.todayChip).toBeNull()
    act(() => board.props!.onRunEnd!())
    expect(board.props!.todayChip).toBe('Today · 1/6 · ★ 2/18 · 250 pts')
  })

  it('마지막 단계: "All stages cleared!"는 착지 뒤에만', () => {
    const day = todayLocal()
    const five = Array.from({ length: 5 }, () => [win])
    localStorage.setItem(slimeDayKey(day), JSON.stringify(withSid(day, [...five, [fail, fail]])))
    render(<GameSlimeSlide />)
    expect(screen.getByText('1 try left')).toBeInTheDocument()
    act(() => board.props!.onAttempt!({ stageId: 's6', ...win }))
    expect(saved()[5]).toHaveLength(3)
    expect(screen.queryByText('All stages cleared!')).toBeNull()
    expect(screen.getByText('5/6 stages · 1750 pts')).toBeInTheDocument()
    act(() => board.props!.onRunEnd!())
    expect(screen.getByText('All stages cleared!')).toBeInTheDocument()
    expect(screen.getByText('6/6 stages · 2100 pts')).toBeInTheDocument()
  })

  it('놓은 직후 다시 열면(재생 중 탭 닫기) 시도가 1 줄어 있다', () => {
    const r = render(<GameSlimeSlide />)
    expect(screen.getByText('3 tries left')).toBeInTheDocument()
    act(() => board.props!.onAttempt!({ stageId: 's1', ...fail }))
    r.unmount() // onRunEnd 없이 닫음
    render(<GameSlimeSlide />)
    expect(screen.getByText('2 tries left')).toBeInTheDocument()
  })

  it('#382: 저장된 시도에는 그 칸의 그날 판 id(sid)가 붙는다(보드가 보낸 stageId가 아니라 planForDay 기준)', () => {
    render(<GameSlimeSlide />)
    act(() => board.props!.onAttempt!({ stageId: 's1', ...fail }))
    const key = Object.keys(localStorage).find((k) => k.startsWith('slime:daily2:'))!
    expect(JSON.parse(localStorage.getItem(key)!)[0][0].sid).toBe('g-slide')
  })
})

describe('GameSlimeSlide — 깬 단계는 남은 시도 수 대신 "cleared"(#338 지적: 2번째 시도로 깬 뒤 "1 try left" 오해)', () => {
  beforeEach(() => {
    localStorage.clear()
    board.props = null
  })
  it('2번째 시도로 1단계를 깨면 착지 뒤 "Stage 1 cleared ✓"이고 "1 try left"는 없다. 2단계로 넘어가면 3번', () => {
    vi.useFakeTimers()
    try {
      render(<GameSlimeSlide />)
      act(() => board.props!.onAttempt!({ stageId: 's1', ...fail }))
      act(() => board.props!.onRunEnd!())
      expect(screen.getByText('2 tries left')).toBeInTheDocument()
      act(() => board.props!.onAttempt!({ stageId: 's1', ...win }))
      act(() => board.props!.onRunEnd!())
      expect(screen.queryByText('1 try left')).toBeNull()
      expect(screen.getByText('Stage 1 cleared ✓')).toBeInTheDocument()
      act(() => vi.advanceTimersByTime(3300))
      expect(screen.getByText('3 tries left')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('GameSlimeSlide — 6단계 결과 시트는 착지 연출 뒤에(#380: 시트가 도착 장면을 덮던 문제)', () => {
  beforeEach(() => {
    localStorage.clear()
    board.props = null
  })
  it('마지막 단계 착지(onRunEnd) 직후엔 시트가 없고, 1.8초 뒤에 올라온다. 완료 문구·점수는 착지 즉시', () => {
    vi.useFakeTimers()
    try {
      const day = todayLocal()
      localStorage.setItem(slimeDayKey(day), JSON.stringify(withSid(day, [...Array.from({ length: 5 }, () => [win]), [fail, fail]])))
      render(<GameSlimeSlide />)
      act(() => board.props!.onAttempt!({ stageId: 's6', ...win }))
      act(() => board.props!.onRunEnd!())
      expect(screen.getByText('All stages cleared!')).toBeInTheDocument()
      expect(screen.queryByTestId('result-sheet')).toBeNull()
      act(() => vi.advanceTimersByTime(1500))
      expect(screen.queryByTestId('result-sheet'), '착지 연출(1.6초) 중에는 덮지 않는다').toBeNull()
      expect(board.props!.todayChip).toBe('Today · 6/6 · ★ 18/18 · 2100 pts')
      act(() => vi.advanceTimersByTime(400))
      expect(screen.getByTestId('result-sheet')).toBeInTheDocument()
      expect(board.props!.todayChip).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
