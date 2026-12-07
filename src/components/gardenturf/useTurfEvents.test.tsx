import { StrictMode, type ReactNode } from 'react'
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Player } from '@/lib/games/gardenturf/engine'
import type { TurfEventMode } from '@/lib/games/gardenturf/events'
import { useTurfEvents } from './useTurfEvents'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

type P = { track: boolean; mode: TurfEventMode; ply: number; over: boolean; winner: Player | null }
const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>
const events = () => sendHit.mock.calls.map((c) => `${c[0]}:${c[1]}`)
const mount = (p: P) => renderHook((q: P) => useTurfEvents(q), { initialProps: p, wrapper: strict })

beforeEach(() => sendHit.mockClear())

describe('useTurfEvents(#343) — 판마다 정확히 1회', () => {
  it.each([
    [{ kind: 'cpu', level: 'easy' } as TurfEventMode, 0 as Player | null, ['win', 'turf_cpu_easy_win']],
    [{ kind: 'cpu', level: 'normal' } as TurfEventMode, 1 as Player | null, ['lose', 'turf_cpu_normal_lose']],
    [{ kind: 'cpu', level: 'normal' } as TurfEventMode, null, ['draw', 'turf_cpu_normal_draw']],
    [{ kind: 'duo' } as TurfEventMode, 0 as Player | null, ['finish', 'turf_2p_first_win']],
    [{ kind: 'duo' } as TurfEventMode, 1 as Player | null, ['finish', 'turf_2p_second_win']],
    [{ kind: 'duo' } as TurfEventMode, null, ['finish', 'turf_2p_draw']],
  ])('오답 검사: %o 승자 %s → 시작 1 + %o 각 1(StrictMode·재렌더·Undo 왕복에도)', (mode, winner, want) => {
    const h = mount({ track: true, mode, ply: 0, over: false, winner: null })
    expect(events()).toEqual([])
    h.rerender({ track: true, mode, ply: 1, over: false, winner: null })
    h.rerender({ track: true, mode, ply: 0, over: false, winner: null }) // Undo로 첫 수 전으로
    h.rerender({ track: true, mode, ply: 1, over: false, winner: null }) // 다시 첫 수
    for (let ply = 2; ply < 6; ply++) h.rerender({ track: true, mode, ply, over: false, winner: null })
    h.rerender({ track: true, mode, ply: 6, over: true, winner })
    for (let i = 0; i < 5; i++) h.rerender({ track: true, mode, ply: 6, over: true, winner }) // 결과 화면 재렌더(세어 올라가는 숫자)
    expect(events()).toEqual([`garden-turf:turf_start`, ...want.map((e) => `garden-turf:${e}`)])
  })

  it('Copy 콜백은 몇 번 불러도 share_copy 1회, 새 판(새 마운트)은 다시 1회', () => {
    const p: P = { track: true, mode: { kind: 'duo' }, ply: 9, over: true, winner: 0 }
    const a = mount(p)
    a.result.current()
    a.result.current()
    a.rerender(p)
    a.result.current()
    a.unmount()
    const b = mount(p)
    b.result.current()
    expect(events().filter((e) => e.endsWith('share_copy'))).toEqual(['garden-turf:share_copy', 'garden-turf:share_copy'])
  })

  it('track=false(내부 확인용)는 시작·결과·Copy 모두 0', () => {
    const h = mount({ track: false, mode: { kind: 'duo' }, ply: 0, over: false, winner: null })
    h.rerender({ track: false, mode: { kind: 'duo' }, ply: 3, over: true, winner: 1 })
    h.result.current()
    expect(sendHit).not.toHaveBeenCalled()
  })
})
