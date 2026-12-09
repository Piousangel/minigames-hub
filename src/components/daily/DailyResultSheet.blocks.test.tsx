import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/' }))
vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // next/font/local은 빌드 때만

import { GameNavProvider } from '@/components/GameNav'
import { recordDone, type DailyResult } from '@/lib/daily/result'
import { editionFor } from '@/lib/home/edition'
import { FIRST_GARDEN } from '@/lib/home/garden'
import { dailySheetCopy } from '@/lib/games/tetris/daily'
import * as sheetModule from './DailyResultSheet'
import { DailyResultSheet, SHEET_TEST_ID, sheetCopy, sheetShareText } from './DailyResultSheet'

// #422 B1(D-1209-06 ②(a)) — Falling Blocks 전용 결과·공유 꼬리는 opt-in. 공용 시트를 쓰는 다른 데일리 3종(slime-slide·
// plop-landing·acorn-hop)의 시트 글·공유 글은 스냅숏(이 PR 전 main에서 만든 값)과 같아야 한다. unblock·snake·sprout-sums는
// 각자 전용 결과 화면이라 이 파일을 쓰지 않는다(diff 0).
const NOW = new Date('2026-12-17T03:00:00Z')
const OTHERS = [
  { slug: 'slime-slide', title: 'Slime Slide', text: 'Slime Slide #29 · 8/8 · 🌸🌸🌸' },
  { slug: 'plop-landing', title: 'Plop Landing', text: 'Plop Landing #3 ✅7 🌸2' },
  { slug: 'acorn-hop', title: 'Acorn Hop', text: 'Acorn Hop · 120 m · ★3 · 450 pts' },
] as const

const result = (slug: string): DailyResult => ({ slug, primary: { label: 'points', value: 58 }, secondary: { label: 'islands', value: '7' }, streak: 2, bloomed: true })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
})

describe('공용 결과 시트 — 다른 데일리 출력 diff 0(스냅숏)', () => {
  for (const g of OTHERS) {
    it(`${g.slug}: 시트 글·정원 칸·공유 글이 그대로`, () => {
      recordDone(localStorage, { slug: 'plop-landing', day: '2026-12-17', primary: { label: 'points', value: 10 } })
      render(
        <GameNavProvider slug={g.slug}>
          <DailyResultSheet open onClose={() => {}} slug={g.slug} gameTitle={g.title} result={result(g.slug)} shareText={g.text} />
        </GameNavProvider>,
      )
      const sheet = screen.getByTestId(SHEET_TEST_ID)
      expect({
        text: sheet.textContent,
        garden: screen.getByTestId('sheet-garden').getAttribute('aria-label'),
        copy: sheetCopy(FIRST_GARDEN, g.title),
        share: sheetShareText(g.text, FIRST_GARDEN, editionFor(NOW)),
      }).toMatchSnapshot()
    })
  }
})

describe('Falling Blocks 전용 결과(opt-in)', () => {
  const own = () => dailySheetCopy('2026-12-17', 12, 3)

  it('전용 문구: 정원 3칸·"of 3 bloomed"·"Today’s garden" 0, 줄 수·Bloom 문구', () => {
    render(
      <GameNavProvider slug="tetris">
        <DailyResultSheet open onClose={() => {}} slug="tetris" gameTitle="Falling Blocks" result={result('tetris')} shareText="Falling Blocks Daily #1" own={own()} />
      </GameNavProvider>,
    )
    const sheet = screen.getByTestId(SHEET_TEST_ID)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Today’s blocks are planted.')
    expect(screen.queryByTestId('sheet-garden')).toBeNull()
    expect(screen.getByTestId('sheet-blocks')).toHaveTextContent('12 lines cleared · Longest bloom ×3')
    expect(sheet).toHaveTextContent('Falling Blocks · Daily #1')
    expect(sheet.textContent).not.toMatch(/of 3 bloomed|garden \d\/3|Today’s garden|Bloomed/)
    expect(screen.getByTestId('sheet-share')).toHaveTextContent('Share today’s blocks')
  })

  it('공유 꼬리: "Today\'s blocks · No. N"(정원 n/3 없음)', () => {
    const edition = editionFor(NOW)
    expect(sheetShareText('Falling Blocks Daily #1\n🌸🌱🌱 12 lines · 345 pts', FIRST_GARDEN, edition, own())).toBe(
      `Falling Blocks Daily #1\n🌸🌱🌱 12 lines · 345 pts\nToday's blocks · No. ${edition.no}`,
    )
  })

  it('1줄이면 단수(line)', () => {
    expect(dailySheetCopy('2026-12-18', 1, 1).meta).toBe('1 line cleared · Longest bloom ×1')
    expect(dailySheetCopy('2026-12-18', 1, 1).kicker).toBe('Falling Blocks · Daily #2')
  })

  it('own 없으면 sheetShareText 기본(정원 꼬리) 그대로', () => {
    expect(sheetModule.sheetShareText('x', FIRST_GARDEN, editionFor(NOW))).toMatch(/\nToday's garden 0\/3 · No\. \d+$/)
  })
})
