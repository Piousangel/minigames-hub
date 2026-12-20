import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * 카드 760 판 위 크롬 압축: 진단(12-17) 390에서 판 위가 4줄(모드 탭·단계 막대·잉크 %와 소리·잉크 막대)이라 판이 y 306에서 시작했다.
 * 지금은 2줄 — 모드 탭 / 단계 막대 + 시도 수 + 잉크 % + 소리. 보드(SlimeProto)의 잉크 %·소리 버튼은 단계 막대 줄로 들어오고(포털),
 * 보드 위 자기 줄·잉크 막대는 없다(잉크 막대는 판 윗변 안쪽 띠로 캔버스에 그린다). 실제 SlimeProto를 쓴다(캔버스 컨텍스트만 없음).
 */
vi.mock('@/components/ShareButtons', () => ({ ShareButtons: () => null }))
vi.mock('@/components/game-shell/OverlayScoreSubmit', () => ({ OverlayScoreSubmit: () => null }))
vi.mock('@/components/daily/DailyResultSheet', () => ({ DailyResultSheet: () => null }))
vi.mock('@/lib/hit', () => ({ sendHit: () => {}, visitorId: () => 'v' }))

import { GameSlimeSlide } from './GameSlimeSlide'
import { SlimeProto } from '@/components/SlimeProto'
import { planForDay } from '@/lib/games/slime/plan'

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('GameSlimeSlide — 판 위 크롬 2줄(카드 760)', () => {
  it('일일: 단계 막대 줄 하나에 단계 막대·시도 수·잉크 %·소리 버튼이 모두 있고, 보드 위 자기 줄은 없다', async () => {
    await act(async () => {
      render(<GameSlimeSlide />)
    })
    const hud = screen.getByTestId('slime-hud')
    expect(within(hud).getByRole('list', { name: "Today's stages" })).toBeInTheDocument()
    expect(within(hud).getByText('3 tries left')).toBeInTheDocument()
    expect(within(hud).getByTestId('slime-ink')).toHaveTextContent(/^Ink 100%$/)
    expect(within(hud).getByRole('button', { name: 'Turn sound off' })).toBeInTheDocument()
    // 보드 위 자기 줄(스테이지 버튼 묶음·잉크)은 없다 — 잉크 %는 한 곳에만
    expect(screen.queryByRole('group', { name: 'Choose stage' })).toBeNull()
    expect(screen.getAllByTestId('slime-ink')).toHaveLength(1)
    // 판 위 줄 순서: 모드 탭 → 단계 막대 줄 → 캔버스
    const tabs = screen.getByRole('tablist', { name: 'Mode' })
    const canvas = screen.getByTestId('slime-canvas')
    expect(tabs.compareDocumentPosition(hud) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(hud.compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // 모드 탭과 단계 막대 줄 사이·줄과 캔버스 사이에 다른 줄이 없다(잉크 막대 h-2 줄 0)
    expect(document.querySelector('.h-2.rounded-full')).toBeNull()
  })

  it('소리 버튼은 기존 저장 키(slime:muted) 그대로 — 새 키 0, 단계 막대 줄 안에서 토글', async () => {
    await act(async () => {
      render(<GameSlimeSlide />)
    })
    const before = new Set(Object.keys(localStorage))
    fireEvent.click(within(screen.getByTestId('slime-hud')).getByRole('button', { name: 'Turn sound off' }))
    expect(localStorage.getItem('slime:muted')).toBe('1')
    expect(within(screen.getByTestId('slime-hud')).getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'true')
    expect(Object.keys(localStorage).filter((k) => !before.has(k))).toEqual(['slime:muted'])
  })

  it('연습: 같은 줄에 "Practice · Stage n"·잉크 %·소리, 시도 수는 없다', async () => {
    await act(async () => {
      render(<GameSlimeSlide />)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('tab', { name: 'Practice' }))
    })
    const hud = screen.getByTestId('slime-hud')
    expect(within(hud).getByText('Practice · Stage 1')).toBeInTheDocument()
    expect(within(hud).getByTestId('slime-ink')).toBeInTheDocument()
    expect(within(hud).getByRole('button', { name: 'Turn sound off' })).toBeInTheDocument()
    expect(screen.queryByText(/tries left/)).toBeNull()
  })
})

describe('SlimeProto 시험판(바깥 자리 없음) — 예전처럼 보드 위 자기 줄', () => {
  it('스테이지 버튼 묶음과 잉크 %·소리 버튼이 보드 위에 있다', async () => {
    await act(async () => {
      render(<SlimeProto plan={planForDay('2026-12-17')} />)
    })
    expect(screen.getByRole('group', { name: '스테이지 선택' })).toBeInTheDocument()
    expect(screen.getByTestId('slime-ink')).toHaveTextContent('잉크 100%')
    expect(screen.getByRole('button', { name: '소리 끄기' })).toBeInTheDocument()
  })
})
