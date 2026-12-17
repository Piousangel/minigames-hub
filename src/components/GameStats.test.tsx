import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { GameStats } from './GameStats'
import { statsKey } from '@/lib/gameStats'

describe('GameStats (Your stats 패널)', () => {
  beforeEach(() => localStorage.clear())

  it('완료 기록이 없으면 아무것도 안 그린다', () => {
    render(<GameStats slug="minesweeper" />)
    expect(screen.queryByTestId('game-stats')).not.toBeInTheDocument()
  })

  it('승패 게임은 Played + Win %를 보여준다', () => {
    localStorage.setItem(statsKey('minesweeper'), JSON.stringify({ plays: 4, wins: 1 }))
    render(<GameStats slug="minesweeper" />)
    expect(screen.getByTestId('game-stats')).toBeInTheDocument()
    expect(screen.getByText('Played')).toBeInTheDocument()
    expect(screen.getByText('Win %')).toBeInTheDocument()
    expect(screen.getByText('25')).toBeInTheDocument()
  })

  it('endless 게임은 Win %를 숨기고 Played + Best만 — 레거시 wins가 있어도', () => {
    localStorage.setItem(statsKey('snake'), JSON.stringify({ plays: 3, wins: 3 }))
    localStorage.setItem('best:snake', '42')
    render(<GameStats slug="snake" />)
    expect(screen.getByText('Played')).toBeInTheDocument()
    expect(screen.queryByText('Win %')).not.toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
  })

  it('#704 Falling Blocks(daily, 연속은 garden:streak:tetris 결과 시트에) — 패널은 main 그대로 Played + Best, Streak 0 칸을 붙이지 않는다', () => {
    localStorage.setItem(statsKey('tetris'), JSON.stringify({ plays: 5, wins: 0 }))
    localStorage.setItem('best:tetris', '1200')
    localStorage.setItem('garden:streak:tetris', JSON.stringify({ last: '2026-12-19', n: 2 }))
    render(<GameStats slug="tetris" />)
    expect(screen.getByText('Played')).toBeInTheDocument()
    expect(screen.getByText('1,200')).toBeInTheDocument()
    expect(screen.queryByText('Streak')).not.toBeInTheDocument()
    expect(screen.queryByText('Max streak')).not.toBeInTheDocument()
  })
})
