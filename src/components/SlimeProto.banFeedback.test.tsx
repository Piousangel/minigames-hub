import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * 카드 547(D-1209-04 · D-1210-04): 시작 금지 원(점선 원) 안 입력 거절의 판 위 표시 + sl_reject_ban 계측.
 * - 원 안에서 누른 입력(onDown)과 바깥에서 시작해 원을 가로지른 입력(onMove segmentHitsSpawnBan) 모두
 *   판 위 안내(slime-ban-callout)를 띄우고 sl_reject_ban을 보낸다(같은 선에서 여러 번 가로질러도 1회).
 * - 정상 선을 긋기 시작하면 거절 표시가 즉시 사라진다.
 */
const sendHit = vi.hoisted(() => vi.fn())
const sfx = vi.hoisted(() => ({ calls: [] as [string, number | undefined][] }))
vi.mock('@/lib/sound/useSlimeAudio', () => ({ useSlimeAudio: () => ({ unlock: () => null, warm: () => {}, play: (s: string, n?: number) => sfx.calls.push([s, n]) }) }))
vi.mock('@/lib/hit', () => ({ sendHit: (...a: unknown[]) => sendHit(...a), visitorId: () => 'v' }))

import { SlimeProto } from './SlimeProto'
import { planForDay } from '@/lib/games/slime/plan'
import { EN } from '@/lib/games/slime/strings'

const plan = planForDay('2026-12-20')

beforeEach(() => {
  sendHit.mockClear()
  sfx.calls = []
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: 390,
    height: 560,
    right: 390,
    bottom: 560,
    toJSON: () => ({}),
  } as DOMRect)
  if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => {}
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('SlimeProto 시작 금지 원 거절 피드백 + sl_reject_ban (카드 547)', () => {
  it('시작 원 안에서 누르면 판 위 거절 표시(slime-ban-callout)와 sl_reject_ban 이벤트가 발생한다', () => {
    const onAttempt = vi.fn()
    render(<SlimeProto text={EN} slug="slime-slide" plan={plan} fixedStage={0} devTools={false} onAttempt={onAttempt} />)
    sendHit.mockClear()

    const zone = screen.getByTestId('slime-zone')
    const spawn = plan[0].spawn // (70, 100), SPAWN_BAN_R = 34
    fireEvent.pointerDown(zone, { pointerId: 1, clientX: spawn.x, clientY: spawn.y })

    const callout = screen.getByTestId('slime-ban-callout')
    expect(callout).toHaveTextContent(EN.banNear)
    expect(screen.getByRole('status')).toHaveTextContent(EN.banNear)
    expect(sendHit).toHaveBeenCalledWith('slime-slide', 'sl_reject_ban')
    expect(onAttempt).not.toHaveBeenCalled()

    // 2.2초 뒤 자동 해제
    act(() => {
      vi.advanceTimersByTime(2200)
    })
    expect(screen.queryByTestId('slime-ban-callout')).toBeNull()
  })

  it('원 바깥에서 시작해 원 안을 가로지르면(segmentHitsSpawnBan) 판 위 표시가 뜨고 sl_reject_ban은 한 선당 1회만 전송된다', () => {
    render(<SlimeProto text={EN} slug="slime-slide" plan={plan} fixedStage={0} devTools={false} />)
    sendHit.mockClear()

    const zone = screen.getByTestId('slime-zone')
    const spawn = plan[0].spawn // (70, 100)
    // 원 왼쪽 바깥(x=20, y=100)에서 시작 → 원 중심·오른쪽을 여러 번 가로지름
    fireEvent.pointerDown(zone, { pointerId: 1, clientX: spawn.x - 50, clientY: spawn.y })
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: spawn.x, clientY: spawn.y })
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: spawn.x + 50, clientY: spawn.y })
    fireEvent.pointerUp(zone, { pointerId: 1, clientX: spawn.x + 50, clientY: spawn.y })

    expect(screen.getByTestId('slime-ban-callout')).toHaveTextContent(EN.banNear)
    // 짧게 끊겨도 원 거절 문구가 'tooShort'로 덮이지 않는다
    expect(screen.getByRole('status')).toHaveTextContent(EN.banNear)
    expect(sendHit.mock.calls.filter((c) => c[1] === 'sl_reject_ban')).toHaveLength(1)

    // 정상 영역에서 새 선을 시작하면 판 위 거절 표시가 바로 닫힌다
    fireEvent.pointerDown(zone, { pointerId: 2, clientX: spawn.x, clientY: spawn.y + 70 })
    expect(screen.queryByTestId('slime-ban-callout')).toBeNull()
  })
})
