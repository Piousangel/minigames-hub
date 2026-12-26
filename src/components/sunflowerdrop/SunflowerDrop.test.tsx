import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

import { SunflowerDrop } from './SunflowerDrop'

// 공개판(#655) — '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 판은 뜨는데 조작이 엔진 점프로 안 바뀜 ② 시작·끝·재시도 이벤트가 빠지거나 겹침 ③ 새 저장 키(best:<slug> 등)를 몰래 씀
// ④ /tools 디버그 UI(숫자 입력·기록 표·복사)나 한국어가 공개 화면에 남음.
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/
const events = () => sendHit.mock.calls.map((c) => `${c[0]}:${c[1]}`)
const realMatchMedia = window.matchMedia

beforeEach(() => {
  sendHit.mockClear()
  localStorage.clear()
  // 줄인 움직임: 점프 결과를 애니메이션 없이 바로 보여 준다(테스트에서 rAF 기다림 0)
  window.matchMedia = (query: string) =>
    ({ matches: query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

function aimAndJump(a: number, p: number) {
  const pad = screen.getByTestId('drop-pad')
  pad.focus()
  // 키보드 조준은 마지막 키보드 조준(처음 80°·9)에서 시작 → 각도는 ←(+1°)·→(−1°), 세기는 ↑↓
  fireEvent.keyDown(pad, { key: 'ArrowUp' })
  fireEvent.keyDown(pad, { key: 'ArrowDown' }) // 조준 표시를 켠다
  const m = /Angle (\d+)° · Power (\d+)/.exec(screen.getByTestId('drop-status').textContent ?? '')!
  const [a0, p0] = [Number(m[1]), Number(m[2])]
  for (let i = a0; i < a; i++) fireEvent.keyDown(pad, { key: 'ArrowLeft' })
  for (let i = a0; i > a; i--) fireEvent.keyDown(pad, { key: 'ArrowRight' })
  for (let i = p0; i < p; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
  for (let i = p0; i > p; i--) fireEvent.keyDown(pad, { key: 'ArrowDown' })
  expect(screen.getByTestId('drop-status')).toHaveTextContent(`Angle ${a}° · Power ${p}`)
  fireEvent.keyDown(pad, { key: 'Enter' })
}

describe('SunflowerDrop 공개판', () => {
  it('정원 1: 80°·12 한 번에 핌 → 시작·win 이벤트 각 1회, 다음 정원 버튼', () => {
    render(<SunflowerDrop />)
    expect(screen.getByTestId('drop-label')).toHaveTextContent('Garden 1 of 5 · First Pot')
    aimAndJump(80, 12)
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump! The sunflower is blooming.')
    expect(events()).toEqual(['sunflower-drop:sunflower_start', 'sunflower-drop:win'])
    expect(screen.getByRole('button', { name: 'Next garden' })).toBeInTheDocument()
  })

  it('정원 2: 78°·13은 화분 옆에 시듦(lose) → Try again = 재시도 1회, 같은 샷은 같은 결과 · 다른 정원으로 가기는 재시도 아님', () => {
    render(<SunflowerDrop />)
    fireEvent.click(screen.getByRole('button', { name: 'Garden 2: Two Tiles Over' }))
    for (let k = 0; k < 2; k++) {
      aimAndJump(78, 13)
      expect(screen.getByTestId('drop-status')).toHaveTextContent('It landed beside the pot and wilted.')
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    }
    expect(events()).toEqual([
      'sunflower-drop:sunflower_start',
      'sunflower-drop:lose',
      'sunflower-drop:sunflower_retry',
      'sunflower-drop:sunflower_start',
      'sunflower-drop:lose',
      'sunflower-drop:sunflower_retry',
    ])
    sendHit.mockClear()
    aimAndJump(80, 9) // 아직 위(판정 없음) — 시작만
    fireEvent.click(screen.getByRole('button', { name: 'Garden 3: Tipping Pillar' }))
    expect(events()).toEqual(['sunflower-drop:sunflower_start'])
  })

  it('키보드: Enter를 누르고 있어도(키 반복) 점프 1번, 다음 조준은 마지막 키보드 조준에서 시작(1°만 고쳐 다시)', () => {
    render(<SunflowerDrop />)
    fireEvent.click(screen.getByRole('button', { name: 'Garden 2: Two Tiles Over' }))
    aimAndJump(80, 9) // 아직 위(판정 없음) — 점프 2번 남음
    const pad = screen.getByTestId('drop-pad')
    for (let k = 0; k < 5; k++) fireEvent.keyDown(pad, { key: 'Enter', repeat: true })
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '2 of 3 jumps left')
    expect(events()).toEqual(['sunflower-drop:sunflower_start'])
    fireEvent.blur(pad)
    fireEvent.keyDown(pad, { key: 'ArrowLeft' })
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Angle 81° · Power 9')
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    fireEvent.keyDown(pad, { key: 'Enter' })
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '1 of 3 jumps left')
    fireEvent.click(screen.getByRole('button', { name: 'Garden 2: Two Tiles Over' })) // 같은 정원 처음부터
    fireEvent.keyDown(pad, { key: 'ArrowRight' })
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Angle 80° · Power 10')
  })

  it('저장 키 0 · 한국어 0 · 디버그 UI 0(숫자 입력·기록 표·복사 버튼 없음), 터치 버튼 ≥44px 클래스', () => {
    const { container } = render(<SunflowerDrop />)
    aimAndJump(80, 12)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(localStorage.length).toBe(0)
    expect(HANGUL.test(container.textContent ?? '')).toBe(false)
    expect(container.querySelector('input, table, details')).toBeNull()
    expect(screen.queryByRole('button', { name: /copy/i })).toBeNull()
    for (const b of screen.getAllByRole('button')) expect(b.className).toMatch(/\b(min-h-11|h-11)\b/)
  })

  it('정원 핌 뒤 1클릭 Copy result 버튼이 나타나고, 클릭 시 결과 요약+공유 URL을 복사한다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<SunflowerDrop />)
    expect(screen.queryByTestId('drop-share')).toBeNull()
    aimAndJump(80, 12)
    const shareBtn = screen.getByTestId('drop-share')
    expect(shareBtn).toHaveTextContent('Copy result')
    expect(shareBtn.className).toMatch(/\bmin-h-11\b/)
    fireEvent.click(shareBtn)
    await vi.waitFor(() => expect(shareBtn).toHaveTextContent('Copied ✓'))
    expect(writeText).toHaveBeenCalledWith(
      '🌻 Sunflower Drop — Garden 1/5 (First Pot) bloomed in 1 jump!\n🌻🌱🌱🌱🌱\nhttps://quickminigames.site/sunflower-drop?ref=share-copy',
    )
    expect(events()).toContain('sunflower-drop:share_copy')
  })
})
