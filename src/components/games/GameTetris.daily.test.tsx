import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { GameTetris } from './GameTetris'
import { RESULT_DELAY_MS } from './tetrisFeel'
import { sendHit } from '@/lib/hit'

// #422 Falling Blocks Daily — 오답 검사: 출시 전 공개 경로(운영 빌드)엔 Daily 흔적 0, 미리보기는 /tools·비운영 빌드에서만(기록 0),
// Daily 판은 best:tetris를 읽지도 쓰지도 않고(Classic 최고점 불변) 공용 완료 키만 남긴다. 같은 날짜면 같은 판.
vi.mock('@/lib/sound/useGameSound', () => {
  const play = () => {}
  const warm = () => {}
  return { useGameSound: () => ({ play, muted: false, toggleMuted: () => {}, warm }) }
})
vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }) }))
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // next/font/local은 빌드 때만

const key = (k: string) => fireEvent.keyDown(window, { key: k })
const at = (iso: string, search = '') => {
  vi.setSystemTime(new Date(`${iso}T09:00:00Z`))
  window.history.pushState({}, '', `/tetris${search}`)
}
/** 하드드롭만 반복해 판을 끝낸다. 카드 800: 막힌 장면(tetris-blocked)이 먼저, 결과 덮개는 RESULT_DELAY_MS 뒤. */
function playToEnd() {
  key(' ') // 시작
  for (let i = 0; i < 120 && !screen.queryByTestId('tetris-blocked'); i++) act(() => void key(' '))
  expect(screen.queryByTestId('game-over')).toBeNull()
  act(() => void vi.advanceTimersByTime(RESULT_DELAY_MS))
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.pushState({}, '', '/')
})

describe('Falling Blocks Daily(#422)', () => {
  it('출시 전(12-16)엔 토글도 Daily 문구도 없다 — ?daily=1 이어도', () => {
    at('2026-12-16', '?daily=1')
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.queryByTestId('daily-toggle')).toBeNull()
    expect(screen.queryByTestId('tetris-daily-line')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Daily|Today’s blocks/)
  })

  it('출시일(12-17)엔 토글이 보이고 기본은 Classic', () => {
    at('2026-12-17')
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('daily-toggle')).toBeInTheDocument()
    expect(screen.queryByTestId('tetris-daily-line')).toBeNull()
  })

  it('비운영 빌드에선 ?daily=preview면 출시 전 날짜에도 Daily(체험 판)로 열린다', () => {
    at('2026-12-01', '?daily=preview')
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('tetris-daily-line').textContent).toContain('Today’s blocks')
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('true')
  })

  it('Daily 판 끝 → garden:done 기록, best:tetris는 그대로(읽지도 쓰지도 않음)', () => {
    at('2026-12-17', '?daily=1')
    localStorage.setItem('best:tetris', '5')
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    render(<GameTetris storageKey="best:tetris" />)
    playToEnd()
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(getItem).not.toHaveBeenCalledWith('best:tetris')
    expect(localStorage.getItem('best:tetris')).toBe('5')
    const done = JSON.parse(localStorage.getItem('garden:done:2026-12-17:tetris') ?? 'null')
    expect(done.primary.label).toBe('lines')
    expect(done.secondary.label).toBe('points')
    expect(Number(done.secondary.value)).toBeGreaterThan(5)
    expect(localStorage.getItem('stats:tetris')).toBeNull()
    expect(Object.keys(localStorage).filter((k) => !k.startsWith('garden:') && k !== 'best:tetris' && k !== 'vid')).toEqual([])
    getItem.mockRestore()
  })

  it('같은 날짜·같은 입력이면 같은 판(점수 동일) — 판마다 새 rng', () => {
    const run = () => {
      at('2026-12-20', '?daily=1')
      const r = render(<GameTetris storageKey="best:tetris" />)
      playToEnd()
      const out = document.querySelector('[data-tetris-stat="lines"]')?.textContent + '/' + screen.getByTestId('score').textContent
      r.unmount()
      return out
    }
    expect(run()).toBe(run())
  })

  it('오답 검사(리뷰 ① 지적 1): 비운영 빌드의 출시 전 ?daily=preview는 체험 판 — 끝까지 해도 garden: 키 0·sendHit 0·#번호 0', () => {
    at('2026-12-01', '?daily=preview')
    vi.mocked(sendHit).mockClear()
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('tetris-daily-line').textContent).toContain('Preview')
    expect(document.body.textContent).not.toMatch(/Daily #\d/)
    playToEnd()
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(2000))
    expect(Object.keys(localStorage).filter((k) => k.startsWith('garden:'))).toEqual([])
    expect(sendHit).not.toHaveBeenCalled()
    expect(screen.queryByTestId('open-result-sheet')).toBeNull()
  })

  it('오답 검사(리뷰 ① 지적 2): 같은 날, 회전·좌우 입력을 섞어도 컴포넌트가 받는 조각 순서가 같다', () => {
    /** 판을 하드 드롭으로 진행하며 Next 미리보기 조각을 모은다. messy면 드롭 전마다 회전·좌우를 섞는다. */
    const order = (messy: boolean) => {
      at('2026-12-20', '?daily=1')
      const r = render(<GameTetris storageKey="best:tetris" />)
      const seq: string[] = []
      const read = () => screen.getByTestId('tetris-next').getAttribute('data-piece') ?? ''
      key(' ')
      seq.push(read())
      for (let i = 0; i < 30 && !screen.queryByTestId('tetris-blocked'); i++) {
        if (messy) {
          act(() => void key('ArrowUp'))
          act(() => void key(i % 2 ? 'ArrowLeft' : 'ArrowRight'))
          act(() => void key('ArrowUp'))
          act(() => void key('ArrowDown'))
        }
        act(() => void key(' '))
        seq.push(read())
      }
      r.unmount()
      return seq
    }
    const a = order(false)
    const b = order(true)
    const n = Math.min(a.length, b.length)
    expect(n).toBeGreaterThanOrEqual(8)
    expect(b.slice(0, n)).toEqual(a.slice(0, n))
  })

  it('B1 오답 검사(D-1209-06 ②(a)): 가짜 시계 12-17 이후 Daily 판 끝 → 결과 시트는 Falling Blocks 전용 문구(정원 3칸·"of 3 bloomed" 0)', () => {
    at('2026-12-19', '?daily=1')
    render(<GameTetris storageKey="best:tetris" />)
    playToEnd()
    act(() => void vi.advanceTimersByTime(1000))
    const sheet = screen.getByTestId('daily-result-sheet')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Today’s blocks are planted.')
    expect(sheet.textContent).toContain('Falling Blocks · Daily #3')
    expect(screen.getByTestId('sheet-blocks').textContent).toMatch(/^\d+ lines? cleared · Longest bloom ×\d+$/)
    expect(screen.queryByTestId('sheet-garden')).toBeNull()
    expect(sheet.textContent).not.toMatch(/of 3 bloomed|garden \d\/3|Today’s garden/)
  })

  it('카드 820: Falling Blocks Daily 공유 URL은 /tetris?daily=1&ref=share-<채널>, ?daily=1 없으면 Classic 유지', async () => {
    const { entryTag } = await vi.importActual<typeof import('@/lib/hit')>('@/lib/hit')
    // ?daily=1 없는 공유 링크는 예전처럼 Classic으로 열린다
    at('2026-12-19', '?ref=share-copy')
    const classic = render(<GameTetris storageKey="best:tetris" />)
    expect(screen.queryByTestId('tetris-daily-line')).toBeNull()
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('false')
    classic.unmount()

    // ?daily=1&ref=share-copy로 열면 Daily가 열리고, 결과 시트 공유 URL에 daily=1&ref=share-native / share-copy가 붙는다
    at('2026-12-19', '?daily=1&ref=share-copy')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('true')
    playToEnd()
    act(() => void vi.advanceTimersByTime(1000))
    await act(async () => {
      fireEvent.click(screen.getByTestId('sheet-share'))
    })
    const sharedUrl = new URL(writeText.mock.calls[0][0].split('\n').at(-1))
    expect(sharedUrl.toString()).toBe('https://quickminigames.site/tetris?daily=1&ref=share-native')
    expect(sharedUrl.pathname).toBe('/tetris')
    expect(sharedUrl.searchParams.get('daily')).toBe('1')
    expect(entryTag(sharedUrl.search)).toBe('share-native')
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-copy'))
    })
    expect(writeText).toHaveBeenLastCalledWith('https://quickminigames.site/tetris?daily=1&ref=share-copy')
  })

  describe('오답 검사(리뷰 ① 지적 1 재반영): 운영 빌드', () => {
    beforeEach(() => void vi.stubEnv('NODE_ENV', 'production'))
    afterEach(() => void vi.unstubAllEnvs())

    it('공개 경로 출시 전 ?daily=preview는 Classic으로 열리고, 끝까지 해도 Daily 기록·이벤트·문구 0', () => {
      at('2026-12-03', '?daily=preview')
      vi.mocked(sendHit).mockClear()
      render(<GameTetris storageKey="best:tetris" />)
      expect(screen.queryByTestId('daily-toggle')).toBeNull()
      expect(screen.queryByTestId('tetris-daily-line')).toBeNull()
      expect(document.body.textContent).not.toMatch(/Daily|Today’s blocks|Preview/)
      playToEnd()
      act(() => void vi.advanceTimersByTime(2000))
      // 'Daily Three'(기존 3판 목표 문구, main에도 있음)는 이 PR과 무관 — Daily 판 흔적만 본다
      expect(screen.getByTestId('game-over').textContent).not.toMatch(/Daily #|Daily ✓|Today’s blocks|Preview|bloomed/)
      expect(screen.queryByTestId('daily-toggle')).toBeNull()
      expect(Object.keys(localStorage).filter((k) => k.startsWith('garden:'))).toEqual([])
      expect(vi.mocked(sendHit).mock.calls.filter(([, e]) => String(e).startsWith('blocks_daily'))).toEqual([])
      expect(localStorage.getItem('best:tetris')).not.toBeNull() // Classic 판으로 정상 진행됐다는 증거
    })

    it('/tools 내부 경로(internal)는 운영 빌드·출시 전에도 Daily 체험 판 — Classic으로 바꿔 끝내도 저장·이벤트 0', () => {
      at('2026-12-03')
      vi.mocked(sendHit).mockClear()
      render(<GameTetris storageKey="best:tetris" internal />)
      expect(screen.getByTestId('tetris-daily-line').textContent).toContain('Preview')
      expect(document.body.textContent).not.toMatch(/Daily #\d/)
      playToEnd()
      act(() => void vi.advanceTimersByTime(2000))
      expect(screen.queryByTestId('open-result-sheet')).toBeNull()
      fireEvent.click(screen.getByTestId('daily-toggle')) // Classic으로
      playToEnd()
      act(() => void vi.advanceTimersByTime(2000))
      expect(Object.keys(localStorage).filter((k) => k !== 'vid')).toEqual([])
      expect(sendHit).not.toHaveBeenCalled()
    })
  })
})
