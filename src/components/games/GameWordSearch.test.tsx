import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameWordSearch } from './GameWordSearch'
import { createSeededRng, GARDEN_THEMES, generateGardenPuzzle, OVERLAY_SHIELD_MS } from '@/lib/games/wordsearch/garden'
import * as gameStats from '@/lib/gameStats'

vi.mock('@/components/GameNav', () => ({
  useGameNav: () => ({ slug: 'word-search', nextSlug: null, nextTitle: null, runCount: 1 }),
}))

function mockDeterministicRandom(seed = 1337) {
  let a = seed >>> 0
  return vi.spyOn(Math, 'random').mockImplementation(() => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  })
}

function mockSurfaceRect(size = 10) {
  const surface = screen.getByTestId('ws-grid-surface')
  const px = size * 40
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    right: px,
    bottom: px,
    width: px,
    height: px,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
  return surface
}

function dragCells(surface: HTMLElement, start: { r: number; c: number }, end: { r: number; c: number }) {
  const x1 = (start.c + 0.5) * 40
  const y1 = (start.r + 0.5) * 40
  const x2 = (end.c + 0.5) * 40
  const y2 = (end.r + 0.5) * 40
  fireEvent.pointerDown(surface, { clientX: x1, clientY: y1, button: 0, pointerId: 1, pointerType: 'mouse' })
  fireEvent.pointerMove(surface, { clientX: x2, clientY: y2, pointerId: 1, pointerType: 'mouse' })
  fireEvent.pointerUp(surface, { clientX: x2, clientY: y2, pointerId: 1, pointerType: 'mouse' })
}

describe('GameWordSearch (Garden Paper Word Search Remaster)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    mockDeterministicRandom(2026)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('mounts Normal (10x10) Botanical Garden board with 1-row HUD, SVG capsules, and zero cell buttons', () => {
    const { container } = render(<GameWordSearch storageKey="best:word-search" />)
    const board = screen.getByTestId('wordsearch-board')
    expect(board.getAttribute('data-size')).toBe('10')
    expect(board.getAttribute('data-difficulty')).toBe('normal')
    expect(board.getAttribute('role')).toBe('grid')
    expect(board.getAttribute('tabindex')).toBe('0')

    expect(screen.getByTestId('found').textContent).toBe('0/7')
    expect(screen.getByTestId('time').textContent).toBe('00:00')
    expect(screen.getByTestId('best-time').textContent).toBe('—')
    expect(screen.getAllByTestId('wordsearch-cell')).toHaveLength(100)
    expect(screen.getAllByTestId('wordsearch-word')).toHaveLength(7)

    // Cells are non-button gridcells (guarantees ux-audit small === 0 and 1 tab stop)
    expect(board.querySelectorAll('button').length).toBe(0)
    // Custom SVG mute & pause buttons exist
    expect(screen.getByTestId('ws-mute-btn').querySelector('svg')).toBeTruthy()
    expect(screen.getByTestId('ws-pause-btn').querySelector('svg')).toBeTruthy()
    // Initial 8-direction guide, selector chevrons, Daily Grid label, and Pack progress exist
    expect(screen.getByTestId('ws-drag-guide').textContent).toContain('Drag 8 ways · any direction')
    expect(screen.getByTestId('ws-theme-chevron')).toBeTruthy()
    expect(screen.getByTestId('ws-size-chevron')).toBeTruthy()
    expect(screen.getByTestId('ws-daily-mobile').textContent).toContain('Daily Grid')
    expect(screen.getByTestId('ws-daily-desktop').textContent).toContain('Daily Grid')
    expect(screen.getByTestId('ws-pack-progress').textContent).toBe(`Packs 0/${GARDEN_THEMES.length}`)
    // Full PlayZone mounted
    expect(container.querySelector('[data-play-zone]')).toBeTruthy()
  })

  it('supports smooth angle-snap drag with live letter preview and continuous SVG found capsule', () => {
    const expected = generateGardenPuzzle({
      difficulty: 'normal',
      themeId: 'garden',
      rng: createSeededRng(2026),
    })
    render(<GameWordSearch storageKey="best:word-search" />)
    const surface = mockSurfaceRect(10)

    const firstWord = expected.state.words[0]
    const start = firstWord.cells[0]
    const end = firstWord.cells[firstWord.cells.length - 1]

    // Begin drag and verify live preview letters & drag capsule
    fireEvent.pointerDown(surface, {
      clientX: (start.c + 0.5) * 40,
      clientY: (start.r + 0.5) * 40,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
    })
    fireEvent.pointerMove(surface, {
      // Add slight perpendicular wobble (6px) to verify smooth 8-direction angle snap
      clientX: (end.c + 0.5) * 40 + 4,
      clientY: (end.r + 0.5) * 40 - 3,
      pointerId: 1,
      pointerType: 'mouse',
    })

    expect(screen.getByTestId('ws-drag-capsule')).toBeTruthy()
    expect(screen.getByTestId('ws-preview-letters').textContent?.replace(/\s+/g, '')).toBe(firstWord.word)

    fireEvent.pointerUp(surface, {
      clientX: (end.c + 0.5) * 40,
      clientY: (end.r + 0.5) * 40,
      pointerId: 1,
      pointerType: 'mouse',
    })

    expect(screen.getByTestId('found').textContent).toBe('1/7')
    expect(screen.getAllByTestId('ws-found-capsule')).toHaveLength(1)
    expect(screen.getByTestId('ws-preview-found').textContent).toContain(firstWord.word)

    const wordItem = screen
      .getAllByTestId('wordsearch-word')
      .find((el) => el.textContent?.includes(firstWord.word))
    expect(wordItem?.getAttribute('data-found')).toBe('true')
    // 1:1 capsule color link between board capsule and found word chip
    const capsule = screen.getByTestId('ws-found-capsule')
    expect(wordItem?.getAttribute('data-capsule-color')).toBe(capsule.getAttribute('data-color'))
    expect(wordItem?.querySelector('[data-testid="ws-word-color-dot"]')).toBeTruthy()
  })

  it('supports keyboard roving cursor selection, Escape cancel, and ignores modified shortcuts', () => {
    const expected = generateGardenPuzzle({
      difficulty: 'normal',
      themeId: 'garden',
      rng: createSeededRng(2026),
    })
    render(<GameWordSearch storageKey="best:word-search" />)
    const board = screen.getByTestId('wordsearch-board')

    // Modified shortcuts must not trigger pause/hint/reset
    fireEvent.keyDown(window, { key: 'p', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'h', metaKey: true })
    fireEvent.keyDown(window, { key: 'r', altKey: true })
    expect(screen.queryByTestId('ws-pause-overlay')).toBeNull()
    expect(screen.queryByTestId('ws-hint-layer')).toBeNull()

    // Focus board -> cursor appears
    fireEvent.focus(board)
    expect(screen.getByTestId('ws-kb-cursor')).toBeTruthy()

    // Navigate to first word start cell and select via Space -> move -> Space
    const target = expected.state.words[0]
    const start = target.cells[0]
    const end = target.cells[target.cells.length - 1]
    for (let r = 0; r < start.r; r++) fireEvent.keyDown(board, { key: 'ArrowDown' })
    for (let c = 0; c < start.c; c++) fireEvent.keyDown(board, { key: 'ArrowRight' })

    // Anchor and cancel with Escape first
    fireEvent.keyDown(board, { key: ' ' })
    expect(screen.getByTestId('ws-drag-capsule')).toBeTruthy()
    fireEvent.keyDown(board, { key: 'Escape' })
    expect(screen.queryByTestId('ws-drag-capsule')).toBeNull()

    // Anchor again, move to end cell, and commit with Enter
    fireEvent.keyDown(board, { key: ' ' })
    const dr = end.r - start.r
    const dc = end.c - start.c
    for (let i = 0; i < Math.abs(dr); i++) {
      fireEvent.keyDown(board, { key: dr > 0 ? 'ArrowDown' : 'ArrowUp' })
    }
    for (let i = 0; i < Math.abs(dc); i++) {
      fireEvent.keyDown(board, { key: dc > 0 ? 'ArrowRight' : 'ArrowLeft' })
    }
    fireEvent.keyDown(board, { key: 'Enter' })

    expect(screen.getByTestId('found').textContent).toBe('1/7')
  })

  it('provides 2-stage progressive hints on H key / Hint button', () => {
    render(<GameWordSearch storageKey="best:word-search" />)
    fireEvent.keyDown(window, { key: 'h' })
    expect(screen.getByTestId('ws-hint-layer').getAttribute('data-stage')).toBe('1')

    fireEvent.click(screen.getByTestId('ws-hint-desktop'))
    expect(screen.getByTestId('ws-hint-layer').getAttribute('data-stage')).toBe('2')
  })

  it('auto-pauses on blur/visibilitychange, freezes timer, and enforces 400ms overlay shield', () => {
    render(<GameWordSearch storageKey="best:word-search" />)
    act(() => {
      vi.advanceTimersByTime(2200)
    })
    expect(screen.getByTestId('time').textContent).toBe('00:02')

    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('ws-pause-overlay')).toBeTruthy()

    // Click immediately within 400ms shield -> stays paused
    fireEvent.click(screen.getByTestId('ws-resume-btn'))
    expect(screen.getByTestId('ws-pause-overlay')).toBeTruthy()

    // Time stays frozen during pause
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByTestId('time').textContent).toBe('00:02')

    // After shield expires, Resume works
    fireEvent.click(screen.getByTestId('ws-resume-btn'))
    expect(screen.queryByTestId('ws-pause-overlay')).toBeNull()
  })

  it('guards pause auto-focus by input modality (pointer click avoids focus ring, keyboard P focuses Resume)', () => {
    render(<GameWordSearch storageKey="best:word-search" />)

    // Pointer click on Pause button should not auto-focus Resume button
    fireEvent.pointerDown(screen.getByTestId('ws-pause-btn'))
    fireEvent.click(screen.getByTestId('ws-pause-btn'))
    expect(screen.getByTestId('ws-pause-overlay')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(document.activeElement).not.toBe(screen.getByTestId('ws-resume-btn'))

    // Resume via pointer after shield
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS)
    })
    fireEvent.click(screen.getByTestId('ws-resume-btn'))
    expect(screen.queryByTestId('ws-pause-overlay')).toBeNull()

    // Keyboard P pause focuses Resume button
    fireEvent.keyDown(window, { key: 'p' })
    expect(screen.getByTestId('ws-pause-overlay')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(document.activeElement).toBe(screen.getByTestId('ws-resume-btn'))
  })

  it('guards destructive mid-game switches with UX #8 confirm modal', () => {
    const expected = generateGardenPuzzle({
      difficulty: 'normal',
      themeId: 'garden',
      rng: createSeededRng(2026),
    })
    render(<GameWordSearch storageKey="best:word-search" />)
    const surface = mockSurfaceRect(10)

    const w0 = expected.state.words[0]
    dragCells(surface, w0.cells[0], w0.cells[w0.cells.length - 1])
    expect(screen.getByTestId('found').textContent).toBe('1/7')

    // Switch difficulty mid-game -> opens confirm modal
    fireEvent.click(screen.getByTestId('ws-diff-hard'))
    expect(screen.getByTestId('ws-confirm-overlay')).toBeTruthy()
    expect(screen.getByTestId('wordsearch-board').getAttribute('data-size')).toBe('10')

    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('ws-confirm-accept'))
    expect(screen.queryByTestId('ws-confirm-overlay')).toBeNull()
    expect(screen.getByTestId('wordsearch-board').getAttribute('data-size')).toBe('12')
    expect(screen.getByTestId('found').textContent).toBe('0/9')
  })

  it('completes puzzle, calls recordResult once, clears FOUND toast, updates pack progress, and avoids pointer auto-focus ring', () => {
    const recordSpy = vi.spyOn(gameStats, 'recordResult')
    const expected = generateGardenPuzzle({
      difficulty: 'normal',
      themeId: 'garden',
      rng: createSeededRng(2026),
    })
    render(<GameWordSearch storageKey="best:word-search" />)
    const surface = mockSurfaceRect(10)

    // Solve all 7 words rapidly (< 1s elapsed -> must still clamp best to >= 1)
    for (const pw of expected.state.words) {
      dragCells(surface, pw.cells[0], pw.cells[pw.cells.length - 1])
    }

    expect(screen.getByTestId('wordsearch-win')).toBeTruthy()
    expect(screen.getByTestId('ws-new-best-badge')).toBeTruthy()
    expect(Number(JSON.parse(localStorage.getItem('best:word-search') ?? '0'))).toBeGreaterThanOrEqual(1)
    expect(screen.getByTestId('best-time').textContent).toBe('00:01')

    // recordResult called exactly once per run and persisted stats:word-search
    expect(recordSpy).toHaveBeenCalledTimes(1)
    expect(recordSpy).toHaveBeenCalledWith('word-search', { won: true, bucket: 'garden' })
    expect(gameStats.loadStats('word-search')).toMatchObject({
      plays: 1,
      wins: 1,
      dist: { garden: 1 },
    })

    // Repeated drag on solved board must not re-call recordResult
    dragCells(surface, expected.state.words[0].cells[0], expected.state.words[0].cells[expected.state.words[0].cells.length - 1])
    expect(recordSpy).toHaveBeenCalledTimes(1)

    // FOUND toast is cleared immediately on Solved modal open
    expect(screen.queryByTestId('ws-preview-found')).toBeNull()
    expect(screen.getByTestId('ws-preview-solved')).toBeTruthy()

    // Pointer completion must NOT auto-focus the primary CTA (no stray focus ring)
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(document.activeElement).not.toBe(screen.getByTestId('ws-next-theme-btn'))

    // Pack progress and Daily Three status displayed
    expect(screen.getByTestId('ws-pack-progress').textContent).toBe(`Packs 1/${GARDEN_THEMES.length}`)
    expect(screen.getByTestId('ws-win-pack-progress').textContent).toBe(`Packs 1/${GARDEN_THEMES.length}`)
    expect(screen.getByTestId('ws-daily-three-status').textContent).toContain('Daily Three')

    // Single Primary CTA hierarchy: Next Theme is ws-primary-btn, New is secondary ws-btn
    expect(screen.getByTestId('ws-next-theme-btn').className).toContain('ws-primary-btn')
    expect(screen.getByTestId('ws-win-new-btn').className).toContain('ws-btn')
    expect(screen.getByTestId('ws-win-new-btn').className).not.toContain('ws-primary-btn')
    expect(screen.getByTestId('ws-win-new-btn').textContent).toBe('New')

    // R shortcut is blocked during 400ms victory overlay shield
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('wordsearch-win')).toBeTruthy()

    // View Board toggle works after 400ms shield
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('ws-view-board-btn'))
    expect(screen.queryByTestId('wordsearch-win')).toBeNull()
    expect(screen.getByTestId('ws-show-results-btn')).toBeTruthy()

    fireEvent.click(screen.getByTestId('ws-show-results-btn'))
    expect(screen.getByTestId('wordsearch-win')).toBeTruthy()

    // Next Theme starts fresh theme
    fireEvent.click(screen.getByTestId('ws-next-theme-btn'))
    expect(screen.getByTestId('wordsearch-board').getAttribute('data-theme')).toBe('ocean')
    expect(screen.getByTestId('found').textContent).toBe('0/7')
  })

  it('switches into Daily Grid mode cleanly and promotes Replay Daily as the single Primary CTA', () => {
    render(<GameWordSearch storageKey="best:word-search" />)
    fireEvent.click(screen.getByTestId('ws-daily-desktop'))
    expect(screen.getByTestId('wordsearch-board').getAttribute('data-mode')).toBe('daily')

    // Solve daily puzzle using deterministic daily generator
    const expected = generateGardenPuzzle({ difficulty: 'normal', mode: 'daily' })
    const surface = mockSurfaceRect(10)
    for (const pw of expected.state.words) {
      dragCells(surface, pw.cells[0], pw.cells[pw.cells.length - 1])
    }
    expect(screen.getByTestId('wordsearch-win')).toBeTruthy()
    expect(screen.getByTestId('ws-win-new-btn').textContent).toBe('Replay Daily')
    expect(screen.getByTestId('ws-win-new-btn').className).toContain('ws-primary-btn')
    expect(screen.getByTestId('ws-next-theme-btn').className).toContain('ws-btn')
    expect(screen.getByTestId('ws-next-theme-btn').className).not.toContain('ws-primary-btn')

    // After 400ms shield, R shortcut resets puzzle cleanly
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.queryByTestId('wordsearch-win')).toBeNull()
    expect(screen.getByTestId('found').textContent).toBe('0/7')
  })

  it('restores completed theme pack count from stats:word-search on remount', () => {
    gameStats.recordResult('word-search', { won: true, bucket: 'garden' })
    gameStats.recordResult('word-search', { won: true, bucket: 'ocean' })
    render(<GameWordSearch storageKey="best:word-search" />)
    expect(screen.getByTestId('ws-pack-progress').textContent).toBe(`Packs 2/${GARDEN_THEMES.length}`)
    expect(screen.getByTestId('ws-theme-cleared-badge')).toBeTruthy()
  })
})
