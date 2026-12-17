import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CHUNK_RELOAD_KEY, GameErrorBoundary, errorKind, isChunkLoadError } from './GameErrorBoundary'

const sendHit = vi.fn()
vi.mock('@/lib/hit', () => ({ sendHit: (...a: unknown[]) => sendHit(...a) }))

/**
 * #731 오답 검사: 오류 경계가 0이면 게임 하나의 렌더 예외·지운 청크(ChunkLoadError)가 루트까지 올라가
 * 쪽 전체가 'Application error' 한 줄이 된다(About·FAQ 본문도 DOM에서 사라짐). 경계는 게임 칸만 대체 화면으로 바꾸고,
 * game_error 비콘을 1회(오류 종류만) 보내고, 청크 오류면 탭당 1회만 새로고침한다.
 */

function chunkError() {
  const e = new Error('Loading chunk 4821 failed.\n(error: https://quickminigames.site/_next/static/chunks/4821-abc.js)')
  e.name = 'ChunkLoadError'
  return e
}

function Boom({ error }: { error: unknown }): never {
  throw error
}

/** 게임 쪽 모양 흉내 — 경계는 게임 칸만, 소개·FAQ는 경계 밖(GamePageLayout과 같은 배치) */
function Page({ error }: { error?: unknown }) {
  return (
    <main>
      <GameErrorBoundary slug="2048">{error === undefined ? <p>board</p> : <Boom error={error} />}</GameErrorBoundary>
      <h2>About 2048</h2>
      <p>Slide tiles to merge equal numbers.</p>
    </main>
  )
}

describe('GameErrorBoundary (#731)', () => {
  const reload = vi.fn()
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    sendHit.mockClear()
    reload.mockClear()
    sessionStorage.clear()
    vi.stubGlobal('location', { ...window.location, reload })
    // React는 경계가 잡은 오류도 console.error로 알린다 — 테스트 출력만 조용히
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
    vi.unstubAllGlobals()
  })

  it('오류가 없으면 게임을 그대로 그리고 비콘·새로고침 0', () => {
    render(<Page />)
    expect(screen.getByText('board')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sendHit).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('게임이 렌더 중 던지면 게임 칸만 대체 화면, 본문은 남고 game_error 비콘 1회(오류 이름만)', () => {
    const err = new TypeError("Cannot read properties of undefined (reading 'secret-user-input')")
    render(<Page error={err} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('This game failed to load')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'About 2048' })).toBeInTheDocument()
    expect(screen.getByText('Slide tiles to merge equal numbers.')).toBeInTheDocument()
    expect(sendHit).toHaveBeenCalledTimes(1)
    expect(sendHit).toHaveBeenCalledWith('2048', 'game_error', undefined, 'TypeError')
    // 메시지 원문·스택은 비콘에 싣지 않는다
    expect(JSON.stringify(sendHit.mock.calls)).not.toContain('secret-user-input')
    expect(JSON.stringify(sendHit.mock.calls)).not.toContain('at ')
    // 청크 오류가 아니면 자동 새로고침 0, 표식도 0
    expect(reload).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull()
  })

  it('Reload 버튼은 쪽을 다시 불러온다', () => {
    render(<Page error={new Error('x')} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('청크 오류(ChunkLoadError)면 탭당 1회만 자동 새로고침 — 두 번째 실패는 버튼만', () => {
    const first = render(<Page error={chunkError()} />)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('1')
    expect(sendHit).toHaveBeenCalledWith('2048', 'game_error', undefined, 'ChunkLoadError')
    first.unmount()

    // 새로고침 뒤에도 청크가 404(같은 탭 세션) → 다시 새로고침하지 않는다(무한 반복 0)
    render(<Page error={chunkError()} />)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'About 2048' })).toBeInTheDocument()
    expect(sendHit).toHaveBeenCalledTimes(2)
  })

  it('이미 새로고침으로 연 쪽은 표식이 없어도 자동 새로고침 0 — 저장소가 쪽마다 비는 환경(크롤러 렌더러 등)의 반복 방지', () => {
    const nav = vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }] as unknown as PerformanceEntryList)
    try {
      render(<Page error={chunkError()} />)
      expect(reload).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull()
      expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
      expect(sendHit).toHaveBeenCalledTimes(1)
    } finally {
      nav.mockRestore()
    }
  })

  it('sessionStorage가 막힌 탭은 표식을 못 남기므로 자동 새로고침 0(버튼만)', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    vi.stubGlobal('sessionStorage', blocked)
    render(<Page error={chunkError()} />)
    expect(reload).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(sendHit).toHaveBeenCalledTimes(1)
  })
})

describe('isChunkLoadError · errorKind (#731)', () => {
  it('webpack ChunkLoadError·CSS 청크·ESM 동적 import 실패를 청크 오류로 본다', () => {
    expect(isChunkLoadError(chunkError())).toBe(true)
    expect(isChunkLoadError(new Error('Loading CSS chunk 123 failed.'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new TypeError('x is undefined'))).toBe(false)
    expect(isChunkLoadError('Loading chunk 1 failed')).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
  })

  it('오류 종류는 이름만, 영숫자·_ 20자 — 청크 오류는 ChunkLoadError로 묶는다', () => {
    expect(errorKind(new TypeError('boom'))).toBe('TypeError')
    expect(errorKind(new TypeError('Failed to fetch dynamically imported module: /a.js'))).toBe('ChunkLoadError')
    const odd = new Error('boom')
    odd.name = 'Weird <Name> with spaces and a very long tail'
    expect(errorKind(odd)).toBe('WeirdNamewithspacesa')
    expect(errorKind(odd)).toHaveLength(20)
    expect(errorKind('just a string')).toBe('Unknown')
    expect(errorKind(undefined)).toBe('Unknown')
  })
})
