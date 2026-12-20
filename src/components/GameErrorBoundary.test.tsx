import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { CHUNK_RELOAD_KEY, GameErrorBoundary, errorKind, isChunkLoadError } from './GameErrorBoundary'
import { LOADING_BOX_MIN_H } from '@/lib/games/loadingBoxClass'

const sendHit = vi.fn()
vi.mock('@/lib/hit', () => ({ sendHit: (...a: unknown[]) => sendHit(...a) }))

/**
 * #731 오답 검사: 오류 경계가 0이면 게임 하나의 렌더 예외·지운 청크(ChunkLoadError)가 루트까지 올라가
 * 쪽 전체가 'Application error' 한 줄이 된다(About·FAQ 본문도 DOM에서 사라짐). 경계는 게임 칸만 대체 화면으로 바꾸고,
 * game_error 비콘을 1회(오류 종류만) 보내고, 청크 오류면 탭당 1회만 새로고침한다.
 */

const GENERAL = 'Reload to try again. How to play and the FAQ are still below.'
const UPDATED = 'The site may have just been updated.'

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

/** 처음엔 멀쩡하다가 플레이 중 깨지는 게임 + 경계 밖 댓글 칸(F2: 포커스를 빼앗지 않는지) */
function Game({ broken }: { broken: boolean }) {
  if (broken) throw new TypeError('boom')
  return <button type="button">game cell</button>
}
function LivePage({ broken }: { broken: boolean }) {
  return (
    <main>
      <GameErrorBoundary slug="2048">
        <Game broken={broken} />
      </GameErrorBoundary>
      <textarea aria-label="Comment" />
    </main>
  )
}

/** navigator.userActivation 흉내(jsdom엔 없다). undefined면 API 없음 */
function setActivation(value: { hasBeenActive: boolean } | undefined) {
  Object.defineProperty(navigator, 'userActivation', { value, configurable: true })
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
    setActivation({ hasBeenActive: true }) // 사람이 이미 쪽을 만진 뒤(포커스 조건 F2) — 아래 F2 테스트가 바꾼다
  })

  afterEach(() => {
    consoleError.mockRestore()
    vi.unstubAllGlobals()
    setActivation(undefined)
  })

  it('오류가 없으면 게임을 그대로 그리고 비콘·새로고침 0', () => {
    render(<Page />)
    expect(screen.getByText('board')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sendHit).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('게임이 렌더 중 던지면 게임 칸만 대체 화면, 본문은 남고 game_error 비콘 1회(오류 이름만), Reload에 포커스', () => {
    const err = new TypeError("Cannot read properties of undefined (reading 'secret-user-input')")
    render(<Page error={err} />)
    const alert = screen.getByRole('alert')
    // F3: 일반 오류(플레이 중 멈춤)는 '로드 실패'가 아니다 — 제목도 다르게
    expect(alert).toHaveTextContent('Something went wrong with this game')
    expect(alert).not.toHaveTextContent('This game failed to load')
    // 일반 오류 문구(E4): '사이트가 막 바뀌었을 수 있다'는 청크 오류에서만
    expect(alert).toHaveTextContent(GENERAL)
    expect(alert).not.toHaveTextContent(UPDATED)
    const button = screen.getByRole('button', { name: 'Reload' })
    expect(button).toHaveFocus() // E5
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

  it('대체 화면 높이 = 로딩 자리 높이(E2, GameRenderer Loading) — 오류로 바뀌어도 레이아웃이 튀지 않는다', () => {
    const loading = readFileSync('src/components/GameRenderer.tsx', 'utf8').match(/function Loading\(\)[^]*?(min-h-\[\d+px\])/)
    expect(loading?.[1]).toBeTruthy()
    render(<Page error={new Error('x')} />)
    expect(screen.getByTestId('game-error').className.split(/\s+/)).toContain(loading![1])
  })

  it('게임별 로딩 자리 높이(카드 807)를 받으면 대체 화면도 같은 변수·클래스 — GameLoadingBox와 같은 높이', () => {
    const box = { '--lb-m': '308px', '--lb-d': '256px', '--lb-l': '256px' } as CSSProperties
    render(
      <GameErrorBoundary slug="slotter" box={box}>
        <Boom error={new Error('x')} />
      </GameErrorBoundary>,
    )
    const el = screen.getByTestId('game-error')
    const loadingBox = readFileSync('src/components/GameLoadingBox.tsx', 'utf8')
    expect(loadingBox).toMatch(/\$\{vars \? LOADING_BOX_MIN_H : ''\}/)
    expect(el.className).toContain(LOADING_BOX_MIN_H)
    expect(el.className).not.toContain('min-h-[420px]')
    expect(el.style.getPropertyValue('--lb-m')).toBe('308px')
    expect(el.style.getPropertyValue('--lb-l')).toBe('256px')
  })

  it('Reload 버튼은 쪽을 다시 불러온다', () => {
    render(<Page error={new Error('x')} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('청크 오류(ChunkLoadError)면 탭당 1회만 자동 새로고침 — 그동안은 중립 문구(alert·포커스 0), 두 번째 실패는 버튼만', () => {
    const first = render(<Page error={chunkError()} />)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('1')
    expect(sendHit).toHaveBeenCalledWith('2048', 'game_error', undefined, 'ChunkLoadError')
    // E4·E5: 자동 새로고침 직전은 경고가 아니라 상태 한 줄, 버튼·포커스 없음
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Loading the latest version…')
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
    expect(document.body).toHaveFocus()
    first.unmount()

    // 새로고침 뒤에도 청크가 404(같은 탭 세션) → 다시 새로고침하지 않는다(무한 반복 0)
    render(<Page error={chunkError()} />)
    expect(reload).toHaveBeenCalledTimes(1)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('This game failed to load')
    expect(alert).toHaveTextContent(`${UPDATED} ${GENERAL}`)
    expect(screen.getByRole('button', { name: 'Reload' })).toHaveFocus()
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

  it('오프라인(navigator.onLine === false)이면 자동 새로고침 0, 버튼만 — 오프라인 안내(E6)', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      render(<Page error={chunkError()} />)
      expect(reload).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull()
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('You appear to be offline.')
      expect(alert).not.toHaveTextContent(UPDATED)
      expect(screen.getByRole('button', { name: 'Reload' })).toHaveFocus()
      expect(sendHit).toHaveBeenCalledWith('2048', 'game_error', undefined, 'ChunkLoadError')
    } finally {
      online.mockRestore()
    }
  })

  it('F2: 경계 밖(댓글 칸)에 포커스가 있으면 그대로 둔다 — 쓰던 글이 Space·Enter로 새로고침되지 않게', () => {
    const view = render(<LivePage broken={false} />)
    const comment = screen.getByRole('textbox', { name: 'Comment' })
    comment.focus()
    view.rerender(<LivePage broken />)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong with this game')
    expect(comment).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Reload' })).not.toHaveFocus()
  })

  it('F2: 게임 칸 안에 포커스가 있었으면 Reload로 옮긴다', () => {
    const view = render(<LivePage broken={false} />)
    screen.getByRole('button', { name: 'game cell' }).focus()
    view.rerender(<LivePage broken />)
    expect(screen.getByRole('button', { name: 'Reload' })).toHaveFocus()
  })

  it('F2: 사람이 아직 쪽을 만지지 않았거나(hasBeenActive false) userActivation API가 없으면 포커스 0', () => {
    for (const activation of [{ hasBeenActive: false }, undefined]) {
      setActivation(activation)
      const view = render(<Page error={new Error('x')} />)
      expect(screen.getByRole('button', { name: 'Reload' })).not.toHaveFocus()
      expect(document.body).toHaveFocus()
      view.unmount()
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
    expect(screen.queryByRole('status')).toBeNull()
    expect(sendHit).toHaveBeenCalledTimes(1)
  })
})

describe('isChunkLoadError · errorKind (#731)', () => {
  it('webpack ChunkLoadError·CSS 청크·ESM 동적 import 실패를 청크 오류로 본다', () => {
    expect(isChunkLoadError(chunkError())).toBe(true)
    expect(isChunkLoadError(new Error('Loading CSS chunk 123 failed.'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
  })

  it('청크 오류가 아닌 것: 게임 안 fetch 실패(Chrome "Failed to fetch"·Safari "Load failed")·일반 예외·문자열(E7)', () => {
    // 게임·위젯의 네트워크 실패는 청크 문제가 아니다 — 자동 새로고침 대상이 되면 오프라인·API 장애마다 쪽이 다시 열린다
    expect(isChunkLoadError(new TypeError('Failed to fetch'))).toBe(false)
    expect(isChunkLoadError(new TypeError('Load failed'))).toBe(false)
    expect(isChunkLoadError(new TypeError('NetworkError when attempting to fetch resource.'))).toBe(false)
    expect(isChunkLoadError(new TypeError('x is undefined'))).toBe(false)
    expect(isChunkLoadError('Loading chunk 1 failed')).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
  })

  it('오류 종류는 이름만, 영숫자·_ 20자 — 청크 오류는 ChunkLoadError로 묶는다', () => {
    expect(errorKind(new TypeError('boom'))).toBe('TypeError')
    expect(errorKind(new TypeError('Failed to fetch dynamically imported module: /a.js'))).toBe('ChunkLoadError')
    expect(errorKind(new TypeError('Failed to fetch'))).toBe('TypeError')
    const odd = new Error('boom')
    odd.name = 'Weird <Name> with spaces and a very long tail'
    expect(errorKind(odd)).toBe('WeirdNamewithspacesa')
    expect(errorKind(odd)).toHaveLength(20)
    expect(errorKind('just a string')).toBe('Unknown')
    expect(errorKind(undefined)).toBe('Unknown')
  })
})
