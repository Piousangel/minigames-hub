import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import GlobalError from './global-error'

/**
 * #731 리뷰 E3: 루트 오류 최소판. html·body를 직접 그리므로 정적 마크업으로 읽는다.
 * 오답 검사: 링크 누르는 높이 44px 미만 · role=alert가 <main>(랜드마크)에 붙음 · 본문과 링크 말이 갈림(Reopening ↔ Reload).
 */
function dom() {
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<GlobalError />), 'text/html')
  return doc
}

describe('global-error (#731 E3)', () => {
  it('같은 쪽 다시 불러오기·Home 링크는 누르는 높이 44px 이상(inline-block·min-height·padding)', () => {
    const links = [...dom().querySelectorAll('a')]
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Reload this page', ''],
      ['Home', '/'],
    ])
    for (const a of links) {
      expect(a.style.display).toBe('inline-block')
      expect(parseInt(a.style.minHeight, 10)).toBeGreaterThanOrEqual(44)
      expect(a.style.padding).not.toBe('')
    }
  })

  it('role=alert는 <main>이 아니라 안쪽 상자에', () => {
    const d = dom()
    expect(d.querySelector('main')?.getAttribute('role')).toBeNull()
    const alert = d.querySelector('[role="alert"]')
    expect(alert?.tagName).toBe('DIV')
    expect(d.querySelector('main')?.contains(alert!)).toBe(true)
    expect(alert?.textContent).toContain('Something went wrong')
  })

  it('본문 안내와 링크가 같은 말(Reload) — Reopen 0', () => {
    const text = dom().body.textContent ?? ''
    expect(text).not.toMatch(/reopen/i)
    expect(dom().querySelector('p')?.textContent).toMatch(/Reload/)
  })
})
