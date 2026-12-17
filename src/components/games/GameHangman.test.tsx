import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { newGame } from '@/lib/games/hangman/engine'
import { gamePages } from '@/lib/games/registry'
import { GameHangman } from './GameHangman'

const STORAGE_KEY = 'best:hangman'

describe('GameHangman board animation', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('a wrong guess shakes the board without remounting drawn parts or revealed letters', () => {
    const word = newGame(() => 0).word
    const hitLetter = word[0]
    const missLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))

    render(<GameHangman storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getByTestId(`hangman-key-${hitLetter}`))
    fireEvent.click(screen.getByTestId(`hangman-key-${missLetters[0]}`))

    const board = screen.getByTestId('hangman-board')
    const revealed = screen.getByTestId('hangman-word').querySelector('.hm-slot-reveal')
    const head = screen.getByTestId('hangman-figure').querySelector('.hm-part')
    expect(revealed).not.toBeNull()
    expect(head).not.toBeNull()

    fireEvent.click(screen.getByTestId(`hangman-key-${missLetters[1]}`))

    // Same DOM nodes → their entry animations do not replay.
    expect(screen.getByTestId('hangman-board')).toBe(board)
    expect(screen.getByTestId('hangman-word').querySelector('.hm-slot-reveal')).toBe(revealed)
    expect(screen.getByTestId('hangman-figure').querySelector('.hm-part')).toBe(head)
    expect(screen.getByTestId('hangman-figure').querySelectorAll('.hm-part')).toHaveLength(2)
    // The shake still fires on the miss.
    expect(board.classList.contains('anim-shake')).toBe(true)
  })
})

// 카드 751 판정: 판 도중 New Game은 승리도 패배도 아니다(연속 유지). 가이드가 없고 FAQ가 이 경우를 말하지 않아,
// 같은 { wins, streak } 기록을 쓰는 Word Guess(연습 판 New Game)·Ticker와 같은 처리로 두고 FAQ에 적었다.
// 이 동작을 바꾸면 registry hangman FAQ 'Does it save my streak?'도 함께 고친다.
describe('GameHangman streak and New Game mid-round (카드 751)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(Math, 'random').mockReturnValue(0) // 새 판마다 같은 단어
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { wins: number; streak: number } | null
  const misses = () => {
    const word = newGame(() => 0).word
    return 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))
  }

  it('New Game before a word is finished counts neither a win nor a loss', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 3, streak: 3 }))
    render(<GameHangman storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId(`hangman-key-${misses()[0]}`))
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))

    expect(stored()).toEqual({ wins: 3, streak: 3 })
    expect(localStorage.getItem('stats:hangman')).toBeNull()
  })

  it('a word lost to the sixth wrong letter resets the streak to zero', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 3, streak: 3 }))
    render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const l of misses().slice(0, 6)) fireEvent.click(screen.getByTestId(`hangman-key-${l}`))

    expect(screen.getByTestId('hangman-lose')).toBeInTheDocument()
    expect(stored()).toEqual({ wins: 3, streak: 0 })
  })

  it('the FAQ states the same rule', () => {
    const faq = gamePages.find((g) => g.slug === 'hangman')!.faq.find((f) => f.q === 'Does it save my streak?')!.a
    expect(faq).toMatch(/a word lost to the sixth wrong letter resets it to zero/)
    expect(faq).toMatch(/New Game before a word is finished ends that round without counting it as a win or a loss/)
  })
})
