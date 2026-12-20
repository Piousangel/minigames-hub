import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import DailyHub from './page'

// 카드 821: /daily 글·FAQ가 실제 규칙을 말한다 — 연속은 게임마다 따로, 프리즈는 정원 결과 시트를 쓰는 게임(말랑·뿅·도토리·
// Falling Blocks, nextStreak)에는 없다, 말랑만 현지 자정(D3). FAQ JSON-LD도 같은 글을 쓴다.
function load() {
  const html = renderToStaticMarkup(<DailyHub />)
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!) as {
    '@graph': { '@type': string; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] }[]
  }
  const faq = ld['@graph'].find((n) => n['@type'] === 'FAQPage')!.mainEntity!
  const answer = (q: string) => faq.find((f) => f.name === q)!.acceptedAnswer.text
  return { text: doc.body.textContent ?? '', answer }
}

describe('/daily 연속·프리즈·자정 글(카드 821)', () => {
  const { text, answer } = load()

  it('연속은 게임마다 따로 — "모든 데일리 풀이가 하나의 연속을 늘린다"고 하지 않는다', () => {
    const a = answer('Do my streaks and stats save?')
    expect(a).toContain('Each daily game keeps its own day streak')
    expect(a).toContain('visit streak under each game is separate')
    expect(a).not.toContain('Every daily solve extends your day streak')
    expect(text).not.toContain('each solve builds a day streak')
  })

  it('프리즈가 없는 데일리를 이름으로 적는다(실측 2: 도토리 그제 5일 → 1)', () => {
    const a = answer('What happens if I miss a day?')
    expect(a).toContain('In most daily games')
    expect(a).toContain('Slime Slide, Plop Landing, Acorn Hop and Falling Blocks have no streak freezes')
    expect(a).not.toMatch(/^A streak freeze can bridge/)
    expect(text).toContain('In most games a streak freeze')
  })

  it('자정: 대부분 UTC, Slime Slide만 현지 자정(실측 3)', () => {
    const a = answer('Is there a new puzzle every day?')
    expect(a).toContain('Most daily games roll over to a new board at midnight UTC')
    expect(a).toContain('Slime Slide is the exception: it rolls over at midnight in your own time zone')
    expect(a).not.toContain('Each daily game rolls over')
  })

  it('보이는 FAQ와 JSON-LD가 같은 글', () => {
    for (const q of ['Do my streaks and stats save?', 'What happens if I miss a day?', 'Is there a new puzzle every day?']) {
      expect(text).toContain(answer(q))
    }
  })
})
