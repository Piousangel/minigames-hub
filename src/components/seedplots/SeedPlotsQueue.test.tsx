import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { anchorOfMove, colOf, rotOfMove, rowOf, type Piece, type Puzzle } from '@/lib/games/seedplots/engine'
import { GOLDEN } from '@/lib/games/seedplots/golden'

// 카드 #712 PR-B 체크리스트 ⑤(#733 '틀린 위치 0' 검사를 className 밖까지 넓힌 교훈의 이 판 짝): 화면은 든 조각 1 + 다음 1만 보여 준다.
// 다음다음부터의 큐가 마크업(글자·속성·style·자식) 어디에서든 새면 빨강 — 큐 뒤쪽만 다른 두 판을 같은 수로 두고 화면 마크업을 비교한다.
// 다른 날 판을 만들려고 엔진 모듈을 바꿔 끼우므로 파일을 나눴다(SeedPlots.test.tsx는 카드 #738 몫이라 건드리지 않는다).
const ALT_DATE = '2026-12-31'
const swap = { from: 0 }
vi.mock('@/lib/games/seedplots/engine', async (orig) => {
  const m = await orig<typeof import('@/lib/games/seedplots/engine')>()
  return {
    ...m,
    // ALT_DATE = 골든 판과 돌·큐 앞부분(from개)이 같고 그 뒤 조각만 다른 판
    dailyPuzzle: (date: string): Puzzle => {
      const g = m.dailyPuzzle(GOLDEN.date)
      if (date !== ALT_DATE) return m.dailyPuzzle(date)
      const queue: Piece[] = g.queue.map((q, i) => (i < swap.from ? q : { kind: (q.kind + 4) % 9, color: (((q.color % 3) + 1) as 1 | 2 | 3) }))
      return { stones: g.stones, queue }
    },
  }
})
const { SeedPlots } = await import('./SeedPlots')

function playAll(el: HTMLElement, moves: readonly number[]) {
  const board = el.querySelector('[data-sp-board]') as HTMLElement
  const key = (k: string) => fireEvent.keyDown(board, { key: k })
  const rot = () => Number(el.querySelector('[data-sp-held]')!.getAttribute('data-sp-held')!.split(':')[2])
  const anchor = () => Number(board.getAttribute('data-sp-anchor'))
  for (const m of moves) {
    for (let i = 0; i < 4 && rot() !== rotOfMove(m); i++) key('r')
    for (let i = 0; i < 7 && rowOf(anchor()) !== rowOf(anchorOfMove(m)); i++) key(rowOf(anchor()) < rowOf(anchorOfMove(m)) ? 'ArrowDown' : 'ArrowUp')
    for (let i = 0; i < 7 && colOf(anchor()) !== colOf(anchorOfMove(m)); i++) key(colOf(anchor()) < colOf(anchorOfMove(m)) ? 'ArrowRight' : 'ArrowLeft')
    key('Enter')
  }
}

/** 판 지문·상태 지문(큐 전체 해시)과 useId 접두를 지운 마크업 */
function markup(el: HTMLElement): string {
  const uid = el.querySelector('[data-sp-board]')!.getAttribute('aria-describedby')!.replace(/-keys$/, '')
  return el.innerHTML.split(uid).join('UID').replace(/ data-sp-(puzzle|state)="[0-9a-f]{8}"/g, '')
}

describe('⑤ 다음다음 조각 노출 0 — 화면은 든 조각 1 + 다음 1만', () => {
  for (const placed of [0, 3, 10, 21]) {
    it(`${placed}수 둔 뒤: 큐 ${placed + 2}번째부터만 다른 두 판의 화면 마크업이 같다(판·상태 지문 빼고)`, () => {
      swap.from = placed + 2
      const a = document.body.appendChild(document.createElement('div'))
      const b = document.body.appendChild(document.createElement('div'))
      render(<SeedPlots date={GOLDEN.date} />, { container: a })
      render(<SeedPlots date={ALT_DATE} />, { container: b })
      const pa = a.querySelector('[data-sp-puzzle]')!.getAttribute('data-sp-puzzle')
      expect(b.querySelector('[data-sp-puzzle]')!.getAttribute('data-sp-puzzle'), '두 판은 실제로 다르다').not.toBe(pa)
      playAll(a, GOLDEN.validMoves.slice(0, placed))
      playAll(b, GOLDEN.validMoves.slice(0, placed))
      expect(a.querySelector('[data-sp-placed]')!.getAttribute('data-sp-placed')).toBe(String(placed))
      expect(markup(b)).toBe(markup(a))
    })
  }
})
