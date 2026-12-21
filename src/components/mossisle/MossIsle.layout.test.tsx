import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { memoryRecords } from '@/lib/games/mossisle/record'
import { GOLDEN } from '@/lib/games/mossisle/golden'
import { MossIsle } from './MossIsle'

// 카드 728: ≥1024 끝 화면에서 결과 시트가 정원 액자(736px) 안에서 판(≤424px) 오른쪽 옆(300px, gap 12px)에 놓여
// 오른쪽 테두리를 넘지 않는다(424 + 12 + 300 = 736). 진행 중 첫 화면과 <1024(390) 배치는 유지.
describe('MossIsle 1024+ 결과 시트 정원 액자 안 배치 (카드 728)', () => {
  const origRO = globalThis.ResizeObserver
  afterEach(() => {
    vi.restoreAllMocks()
    globalThis.ResizeObserver = origRO
  })

  it('진행 중에는 560px 중앙 배치, 끝 화면에서는 736px 안에서 판(≤424px) + 시트(300px)가 가로 흐름으로 배치된다', () => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    // rAF는 수동 진행해서 고정 각도(위) 연타로 고리 끝까지 빨리 도달
    let now = 0
    const raf: { cb: FrameRequestCallback | null } = { cb: null }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      raf.cb = cb
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      raf.cb = null
    })

    const { container } = render(<MossIsle date={GOLDEN.date} records={memoryRecords()} />)
    const root = container.querySelector('[data-moss-isle]') as HTMLElement
    const canvas = screen.getByRole('application')

    // 진행 중 첫 화면: max-w-[560px], 모바일 300px 세로 상한 유지 + lg 356px 세로 상한
    expect(root.className).toContain('max-w-[560px]')
    expect(root.className).not.toContain('lg:max-w-[736px]')
    expect(root.className).toContain('[--moss-cap:calc(100svh_-_300px)]')
    expect(root.className).toContain('lg:[--moss-cap:calc(100svh_-_356px)]')
    expect(root.className).toContain('[--moss-max:560px]')
    expect(root.className).not.toContain('lg:[--moss-max:424px]')
    expect(container.querySelector('[data-moss-sheet]')).toBeNull()

    // 위쪽(기본 각도)으로 연타해 고리 끝 도달
    for (let drop = 0; drop < 30 && root.getAttribute('data-moss-status') === 'play'; drop++) {
      fireEvent.keyDown(canvas, { key: ' ' })
      for (let f = 0; f < 180 && raf.cb !== null; f++) {
        const cb = raf.cb
        raf.cb = null
        now += 16
        act(() => cb(now))
      }
    }

    expect(root.getAttribute('data-moss-status')).toBe('over')
    const sheet = container.querySelector('[data-moss-sheet]') as HTMLElement
    expect(sheet).not.toBeNull()
    // ≥1024: 액자 안 736px 컨테이너 + 판 ≤424px + 시트 300px 인플로우(액자 밖 absolute 금지)
    expect(root.className).toContain('lg:max-w-[736px]')
    expect(root.className).toContain('lg:[--moss-max:424px]')
    expect(sheet.className).toContain('lg:w-[300px]')
    expect(sheet.className).not.toContain('lg:absolute')
    expect(sheet.className).not.toContain('lg:left-[calc(100%')
    // <1024(390) 시트 폭 규칙은 그대로
    expect(sheet.className).toContain('w-full')
    expect(sheet.className).toContain('max-w-[340px]')
    // 판 + 시트 부모 행: 모바일 세로(flex-col), ≥1024 가로(lg:flex-row lg:gap-3)
    const row = sheet.parentElement!
    expect(row.className).toContain('flex-col')
    expect(row.className).toContain('lg:flex-row')
    expect(row.className).toContain('lg:gap-3')
  })

  it('진행 저장이 있으면 Resumed와 남은 개수로 복원하고 moss_start를 다시 보내지 않는다(#710)', () => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const store = memoryRecords()
    store.putProgress({ date: GOLDEN.date, status: 'play', angles: [...GOLDEN.angles.slice(0, 10)] })
    const events: string[] = []
    const { container } = render(<MossIsle date={GOLDEN.date} records={store} onEvent={(e) => events.push(e)} />)
    const root = container.querySelector('[data-moss-isle]') as HTMLElement
    expect(root.getAttribute('data-moss-drops')).toBe('10')
    expect(root.getAttribute('data-moss-status')).toBe('play')
    expect(screen.getByText('20 left')).toBeTruthy()
    expect(container.querySelector('[data-moss-resumed]')?.textContent).toBe('Resumed')
    expect(events).toEqual([])
  })

  it('끝낸 날 재방문(옛 4필드 값 포함)에는 저장된 결과·Copy 바를 복원하고 replay 상태로 연다(#710)', () => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const store = memoryRecords()
    store.put({ date: GOLDEN.date, score: GOLDEN.score, best: GOLDEN.best, status: 'done' })
    const { container } = render(<MossIsle date={GOLDEN.date} records={store} />)
    expect(screen.getByText('30 left · replay, not recorded')).toBeTruthy()
    expect(container.querySelector('[data-moss-saved-share]')?.textContent).toBe(`Moss Isle ${GOLDEN.date} · 🌼 ${GOLDEN.score}`)
  })
})
