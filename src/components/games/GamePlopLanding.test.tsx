import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GamePlopLanding } from './GamePlopLanding'
import { RESULT_ARM_MS, RESULT_DELAY_MS } from './plopFeel'
import { ensureIslands, newGame, pingOf, rangeMax, type PlopState } from '@/lib/games/plop/engine'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), usePathname: () => '/plop-landing' }))
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // next/font/local은 빌드 때만

// 카드 759 P1: 실패하면 떨어지기·물보라·✕·%를 RESULT_DELAY_MS 동안 보여 준 뒤에 결과 창이 뜬다(전에는 over와 동시에 덮었다).
// 캔버스는 그리지 않는다(getContext null) — 판 밖 상태(결과 창·데일리 시트·다시 시작)만 본다.

let rafQueue: FrameRequestCallback[] = []
let ts = 0

/** 애니메이션 프레임 n개(16ms 간격) */
function frames(n: number) {
  for (let i = 0; i < n; i++) {
    ts += 16
    const q = rafQueue
    rafQueue = []
    act(() => {
      for (const cb of q) cb(ts)
    })
  }
}
function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/**
 * 첫 섬에서 '너무 짧게' 뛴다: 첫 두 섬은 반폭 110, 중심거리 260~275(엔진 early 섬)라
 * 510ms(힘 0.39 → 착지 x ≈ 129)는 시작 섬(≤116)도 다음 섬(≥144)도 아닌 물이다. 시드와 무관하다.
 */
function shortHop() {
  const board = screen.getByTestId('plop-board')
  fireEvent.keyDown(board, { key: ' ' }) // jsdom event.timeStamp = Date.now()(가짜 시계)
  wait(510)
  fireEvent.keyUp(board, { key: ' ' })
  const live = document.querySelector('p[aria-live]')
  for (let i = 0; i < 120 && !/Splash/.test(live?.textContent ?? ''); i++) frames(1)
  expect(live?.textContent).toMatch(/Splash/)
}

describe('GamePlopLanding — 실패 장면 뒤 결과 창(카드 759)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T03:00:00Z'))
    localStorage.clear()
    rafQueue = []
    ts = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    // 스프라이트는 바로 '로드됨'(크기 0 → 그리기는 대체 경로)
    vi.stubGlobal(
      'Image',
      class {
        onload: null | (() => void) = null
        onerror: null | (() => void) = null
        complete = true
        naturalWidth = 0
        naturalHeight = 0
        set src(_v: string) {
          this.onload?.()
        }
      },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('연습: 첨벙한 뒤 RESULT_DELAY_MS 전에는 결과 창이 없고, 그 뒤에 뜬다. 버튼은 RESULT_ARM_MS 뒤에 눌린다', () => {
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    shortHop()
    expect(screen.getByText(/Splash! Too short\. \d+% too short/)).toBeInTheDocument() // 화면 읽기 프로그램엔 바로 알린다
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(RESULT_DELAY_MS - 50)
    frames(3)
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(50)
    const over = screen.getByTestId('game-over')
    expect(over).toHaveTextContent('Splash! Too short')
    // 막 뜬 창은 아직 입력을 받지 않는다(마지막 탭이 Play again에 꽂히지 않게)
    expect(over.parentElement).toHaveStyle({ pointerEvents: 'none' })
    wait(RESULT_ARM_MS)
    expect(over.parentElement).toHaveStyle({ pointerEvents: 'auto' })
  })

  it('실패 장면 중에 다시 시작하면 늦게 뜨는 결과 창이 새 판을 덮지 않는다', () => {
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    shortHop()
    wait(RESULT_DELAY_MS / 2)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' })) // 위 줄 ↻(판이 끝나면 이름이 Play again)
    wait(RESULT_DELAY_MS * 3)
    frames(5)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByRole('button', { name: 'Restart' })).toBeInTheDocument()
    expect(screen.getByTestId('plop-landed')).toHaveTextContent('0')
  })

  it('데일리: 기록은 바로 남기고, 결과 시트와 아래 버튼은 같은 지연 뒤에 뜬다', () => {
    localStorage.setItem('plop:played', '1')
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    expect(screen.getByRole('button', { name: 'daily' })).toHaveAttribute('aria-pressed', 'true')
    shortHop()
    expect(Object.keys(localStorage).some((k) => k.startsWith('garden:done:') && k.endsWith(':plop-landing'))).toBe(true)
    wait(RESULT_DELAY_MS - 1)
    expect(screen.queryByTestId('daily-result-sheet')).toBeNull()
    expect(screen.queryByTestId('plop-daily-done')).toBeNull()
    wait(1)
    expect(screen.getByTestId('daily-result-sheet')).toBeInTheDocument()
    expect(screen.getByTestId('plop-daily-done')).toBeInTheDocument()
  })
})

// 카드 759 2차: 로딩 중 첫 판 그림, HUD 단수·복수, 10섬째 착지 알림(배너와 같은 조건).
describe('GamePlopLanding — 2차(카드 759)', () => {
  let images: { onload: null | (() => void); onerror: null | (() => void) }[] = []
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T03:00:00Z'))
    localStorage.clear()
    rafQueue = []
    ts = 0
    images = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  /** 스프라이트: loadNow면 src를 넣는 순간 로드됨, 아니면 images에 모아 뒀다가 직접 부른다 */
  function stubImages(loadNow: boolean) {
    vi.stubGlobal(
      'Image',
      class {
        onload: null | (() => void) = null
        onerror: null | (() => void) = null
        complete = true
        naturalWidth = 0
        naturalHeight = 0
        constructor() {
          images.push(this)
        }
        set src(_v: string) {
          if (loadNow) this.onload?.()
        }
      },
    )
  }

  it('스프라이트가 오는 동안 빈 상자 대신 첫 판 그림(위 줄·HUD·안내 자리)을 보이고, 다 오면 캔버스 판으로 바뀐다', () => {
    stubImages(false)
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    const poster = screen.getByTestId('plop-poster')
    expect(poster.querySelector('svg')).not.toBeNull()
    expect(poster).toHaveAccessibleName(/Plop Landing is getting ready/)
    expect(document.body.textContent).not.toMatch(/Loading/) // 서버 HTML 미완성 문구 검사와 같은 기준
    expect(screen.queryByTestId('plop-board')).toBeNull()
    expect(document.querySelector('canvas')).toBeNull()
    act(() => {
      for (const im of images) im.onload?.()
    })
    expect(screen.queryByTestId('plop-poster')).toBeNull()
    expect(screen.getByTestId('plop-board').querySelector('canvas')).not.toBeNull()
  })

  /** 연습 첫 판의 시드(freshSeed = Date.now() ^ random·2^31)를 고정한다 — 그 시드의 섬을 엔진으로 미리 알아 둔다 */
  function startFixed(r = 0.5): PlopState {
    vi.spyOn(Math, 'random').mockReturnValue(r)
    const st = newGame((Date.now() ^ (r * 2 ** 31)) >>> 0)
    stubImages(true)
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    return st
  }
  /** 다음 섬 중심에 딱 맞는 홀드로 from → to까지 착지(실제 키 입력·프레임) */
  function landTo(st: PlopState, from: number, to: number) {
    ensureIslands(st, to + 6)
    const board = screen.getByTestId('plop-board')
    for (let k = from; k < to; k++) {
      const hold = Math.round(((st.islands[k + 1].cx - st.islands[k].cx) / rangeMax(st.islands[k + 1].wind)) * pingOf(k + 1))
      fireEvent.keyDown(board, { key: ' ' })
      wait(hold)
      fireEvent.keyUp(board, { key: ' ' })
      const want = `${k + 1} ${k === 0 ? 'island' : 'islands'}`
      for (let i = 0; i < 200 && screen.getByTestId('plop-landed').getAttribute('aria-label') !== want; i++) frames(1)
      expect(screen.getByTestId('plop-landed')).toHaveAttribute('aria-label', want)
      frames(4)
    }
  }

  it('HUD: 0·2 이상은 islands, 1이면 island(글자·화면 읽기 이름 모두)', () => {
    const st = startFixed()
    expect(screen.getByTestId('plop-landed')).toHaveTextContent(/0\s*islands$/)
    landTo(st, 0, 1)
    expect(screen.getByTestId('plop-landed')).toHaveTextContent(/1\s*island$/)
    landTo(st, 1, 2)
    expect(screen.getByTestId('plop-landed')).toHaveTextContent(/2\s*islands$/)
  })

  it('10섬째 착지에서 배너와 같은 알림("10 islands!" + 새 하늘)이 화면 읽기 프로그램에 간다, 9섬째엔 없다', () => {
    const st = startFixed()
    const live = () => document.querySelector('p[aria-live]')?.textContent ?? ''
    landTo(st, 0, 9)
    expect(live()).not.toMatch(/islands!/)
    landTo(st, 9, 10)
    expect(live()).toMatch(/10 islands! Clouds roll in/)
  })

  it('10섬째가 별 섬 건너뛰기여도(같은 틱에 별 알림이 와도) "10 islands!" 알림을 잃지 않는다', () => {
    const st = startFixed(0.2) // 이 시드는 11번 섬이 별 섬 — 9섬에서 10번을 건너 11번에 내린다
    ensureIslands(st, 16)
    expect(st.islands[11].star).toBe(true)
    const live = () => document.querySelector('p[aria-live]')?.textContent ?? ''
    landTo(st, 0, 9)
    const board = screen.getByTestId('plop-board')
    const hold = Math.round(((st.islands[11].cx - st.islands[9].cx) / rangeMax(st.islands[10].wind)) * pingOf(10))
    fireEvent.keyDown(board, { key: ' ' })
    wait(hold)
    fireEvent.keyUp(board, { key: ' ' })
    for (let i = 0; i < 200 && screen.getByTestId('plop-landed').getAttribute('aria-label') !== '10 islands'; i++) frames(1)
    expect(screen.getByTestId('plop-landed')).toHaveAttribute('aria-label', '10 islands')
    expect(live()).toMatch(/^Star island! Plus \d+, \d+ points\. .*10 islands! Clouds roll in$/)
  })

  it('HUD 콤보 배수는 엔진과 동일하게 ×3 상한을 지킨다(10연속 Perfect에도 ×3.25/×4가 되지 않는다)', () => {
    const st = startFixed()
    // 10연속 정중앙 착지 → streak 10 (엔진 mult(10) = Math.min(3, 3.25) = 3)
    landTo(st, 0, 10)
    const comboEl = screen.getByLabelText(/^Combo /)
    expect(comboEl).toHaveTextContent('×3')
    expect(comboEl).toHaveAttribute('aria-label', 'Combo 3')
    expect(comboEl.textContent).not.toMatch(/×3\.25|×3\.5|×4/)
  })

  it('전역 키보드: 포커스 전 Space(스크롤 방지)·M 음소거·R 재시작·GameOver Space 즉시 재시작·입력창/모달 안전 무시', () => {
    startFixed()
    // 1) OS 이모지(🔊/🔇/↻/🏝/👇) 대신 SVG 아이콘 사용
    expect(document.body.textContent).not.toMatch(/[🔊🔇↻🏝👇]/)

    // 2) M 키로 음소거 토글
    const muteBtn = screen.getByRole('button', { name: 'Mute sound' })
    expect(muteBtn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getByRole('button', { name: 'Unmute sound' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'M' })
    expect(screen.getByRole('button', { name: 'Mute sound' })).toHaveAttribute('aria-pressed', 'false')

    // 3) 입력창 안에서는 Space/M/R이 무시된다
    const inp = document.createElement('input')
    document.body.appendChild(inp)
    const inpEv = new KeyboardEvent('keydown', { key: 'm', bubbles: true, cancelable: true })
    inp.dispatchEvent(inpEv)
    expect(screen.getByRole('button', { name: 'Mute sound' })).toHaveAttribute('aria-pressed', 'false')
    inp.remove()

    // 4) 음소거 버튼 클릭 후에도 캔버스 포커스 없이 window Space로 스크롤 방지 + 충전/발사
    fireEvent.click(screen.getByRole('button', { name: 'Mute sound' }))
    const spDown = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    act(() => {
      window.dispatchEvent(spDown)
    })
    expect(spDown.defaultPrevented).toBe(true)
    wait(510)
    fireEvent.keyUp(window, { key: ' ' })
    const live = document.querySelector('p[aria-live]')
    for (let i = 0; i < 120 && !/Splash/.test(live?.textContent ?? ''); i++) frames(1)
    expect(live?.textContent).toMatch(/Splash/)

    // 5) 실패 지연(RESULT_DELAY_MS + RESULT_ARM_MS) 전에는 Space로 재시작되지 않고, 이후 Space 1키로 즉시 재시작
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(RESULT_DELAY_MS)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: ' ' }) // 아직 armed=false
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    wait(RESULT_ARM_MS)
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('plop-landed')).toHaveAttribute('aria-label', '0 islands')
  })
})

describe('첫 판 그림의 자리(카드 759 2차)', () => {
  it('그림은 게임 페이지가 서버에서 그려 넘기고, 모든 게임 페이지가 받는 GameRenderer는 그림 코드를 import하지 않는다', async () => {
    const { readFileSync } = await import('node:fs')
    const renderer = readFileSync('src/components/GameRenderer.tsx', 'utf8')
    const page = readFileSync('src/app/[slug]/page.tsx', 'utf8')
    expect(renderer).not.toMatch(/import[^\n]*PlopPoster/)
    // 로딩 자리(Loading)는 서버가 넘긴 것(PosterSlot)을 먼저 쓴다 — 카드 807부터 다른 게임은 판 칸 높이 상자를 넘긴다
    expect(renderer).toMatch(/GamePlopLanding'\)\.then\(\(m\) => m\.GamePlopLanding\), \{ ssr: false, loading: Loading \}/)
    expect(renderer).toMatch(/function Loading\(\) \{\n {2}return useContext\(PosterSlot\) \?\?/)
    expect(page).toMatch(/poster=\{page\.game === 'plop-landing' \? <PlopPoster \/> : <GameLoadingBox slug=\{page\.slug\} \/>\}/)
  })
})
