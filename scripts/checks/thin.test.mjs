// check:thin(#490) 오답 검사: 얇은 페이지·높은 틀 5-gram·placeholder는 --strict 관문에서 FAIL, 위젯만 늘린 페이지는 편집 본문이 늘지 않는다.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { analyze, formatTable, measuredPass, measurePage, percentile, top20Slugs } from './thin.mjs'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'thin.mjs')
const LD = '<script type="application/ld+json">{"@type":"VideoGame"}</script>'
const VOCAB = 'amber birch cedar delta ember fjord grove heron iris jade kelp lark maple nectar onyx pebble quartz reed sage thistle umber violet willow yarrow zinnia'.split(' ')

/** 게임마다 겹치지 않는 n단어 글(시드별 다른 단어 조합) */
function uniqueText(seed, n) {
  const out = []
  for (let i = 0; i < n; i++) out.push(`${VOCAB[(i * 7 + seed) % VOCAB.length]}${seed}x${i}`)
  return out.join(' ') + '.'
}
const sec = (h2, body) => `<div data-reveal=""><section class="mt-8"><div><h2>${h2}</h2><span></span></div><div><p>${body}</p></div></section></div>`
const widgets = (extra = '') => `<section class="mt-6"><h2>Leaderboard</h2><p>Top players this week ${extra}</p></section><section><p>Comments</p></section>`
function game({ seed, words = 600, widgetExtra = '', shared = '', extra = '' }) {
  const per = Math.floor(words / 4)
  return `<html><head>${LD}</head><body><main data-game-page><h1>G${seed}</h1>${widgets(widgetExtra)}${sec(`About <!-- -->G${seed}`, uniqueText(seed, per) + ' ' + shared)}${sec('How to play', uniqueText(seed + 100, per))}${sec('Strategy &amp; tips', uniqueText(seed + 200, per))}${sec('FAQ', uniqueText(seed + 300, per))}${extra}</main></body></html>`
}
function fakeOut(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-thin-'))
  for (const [name, html] of Object.entries(files)) writeFileSync(path.join(dir, name), html)
  return dir
}
const run = (dir, ...args) => {
  try {
    return { code: 0, out: execFileSync('node', [SCRIPT, dir, ...args], { encoding: 'utf8', stdio: 'pipe' }) }
  } catch (e) {
    return { code: e.status, out: `${e.stdout}${e.stderr}` }
  }
}
const healthy = (n = 10) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`g${i}.html`, game({ seed: i + 1, words: 640 })]))

describe('check:thin', () => {
  it('정상 픽스처는 --strict에서도 통과(편집 본문 4종만 센다)', () => {
    const dir = fakeOut(healthy())
    const r = run(dir, '--strict')
    expect(r.code, r.out).toBe(0)
    expect(r.out).toContain('OK')
  })

  it('오답: 얇은 페이지(편집 본문 300단어) → 보고 모드는 exit 0, --strict는 FAIL', () => {
    const dir = fakeOut({ ...healthy(), 'thin.html': game({ seed: 99, words: 300 }) })
    expect(run(dir).code).toBe(0)
    const s = run(dir, '--strict')
    expect(s.code).toBe(1)
    expect(s.out).toMatch(/편집 본문 최소 308/) // 본문 300 + 제목 8
  })

  it('오답: 위젯 문구만 늘린 얇은 페이지는 편집 본문 수가 늘지 않는다', () => {
    const pad = uniqueText(77, 900)
    const thin = measurePage('t.html', game({ seed: 5, words: 300 }))
    const padded = measurePage('t.html', game({ seed: 5, words: 300, widgetExtra: pad }))
    expect(padded.editorialWords).toBe(thin.editorialWords)
    expect(padded.mainWords).toBeGreaterThan(thin.mainWords + 800)
    const dir = fakeOut({ ...healthy(), 'pad.html': game({ seed: 5, words: 300, widgetExtra: pad }) })
    expect(run(dir, '--strict').code).toBe(1)
  })

  it('오답: 높은 틀 5-gram(전 게임 공통 문단) → --strict FAIL', () => {
    // 전 게임 공통 120단어(겹치지 않는 5-gram 116개) — 게임당 640단어 중 약 16%
    const boiler = uniqueText(999, 120)
    const files = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`g${i}.html`, game({ seed: i + 1, words: 640, shared: boiler })]))
    const s = run(fakeOut(files), '--strict')
    expect(s.code).toBe(1)
    expect(s.out).toMatch(/틀 5-gram/)
  })

  it('오답: placeholder(Loading…·lorem)는 보고 모드에서도 FAIL', () => {
    const r1 = run(fakeOut({ ...healthy(), 'p.html': game({ seed: 50, words: 640, widgetExtra: 'Loading…' }) }))
    expect(r1.code).toBe(1)
    expect(r1.out).toMatch(/placeholder 1쪽/)
    const r2 = run(fakeOut({ ...healthy(), 'p.html': game({ seed: 51, words: 640, extra: '<p>Lorem ipsum dolor</p>' }) }))
    expect(r2.code).toBe(1)
  })

  it('게임 페이지가 0쪽이면 검사 무효로 FAIL', () => {
    expect(run(fakeOut({ 'about.html': '<main><p>hi</p></main>' })).code).toBe(1)
  })

  it('data-measured: 숫자 + [data-method] 3단어 이상 + 출처 링크가 모두 있어야 통과', () => {
    const ok = '<p>Win rate 31%</p><p data-method>We simulated 10,000 games with a fixed seed</p><a href="/guides/x">source</a>'
    expect(measuredPass(ok).pass).toBe(true)
    expect(measuredPass('<p>Win rate high</p><p data-method>We simulated many games</p><a href="/g">s</a>').pass).toBe(false)
    expect(measuredPass('<p>Win rate 31%</p><a href="/g">s</a>').pass).toBe(false)
    expect(measuredPass('<p>Win rate 31%</p><p data-method>We simulated many games</p>').pass).toBe(false)
    const page = game({ seed: 3, words: 640, extra: `<section data-measured><h3>Data</h3>${ok}</section>` })
    const r = analyze([{ name: 'm.html', html: page }, { name: 'n.html', html: game({ seed: 4 }) }])
    expect(r.stats.measuredGames).toEqual(['m'])
  })

  it('percentile은 선형 보간(numpy 기본)', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.25)).toBe(2)
    expect(percentile([10, 20], 0.25)).toBe(12.5)
  })

  it('상위 20 목록: slug 배열·{ games:[{slug,basis}] } 둘 다 읽고, 800 미만 게임을 보고 줄에 적는다(#493)', () => {
    expect(top20Slugs(['a', 'b'])).toEqual(['a', 'b'])
    expect(top20Slugs({ games: [{ slug: 'a', basis: 'view 3' }, { slug: 'b', basis: 'view 1' }] })).toEqual(['a', 'b'])
    expect(() => top20Slugs({ list: [] })).toThrow()
    const r = analyze([], { top20: ['a'] })
    expect(r.failures.length).toBe(1)
  })

  it('실제 목록 파일(scripts/checks/thin-top20.json)은 20개·중복 없음·근거 있음', async () => {
    const { readFileSync } = await import('node:fs')
    const raw = JSON.parse(readFileSync(path.join(path.dirname(SCRIPT), 'thin-top20.json'), 'utf8'))
    const slugs = top20Slugs(raw)
    expect(slugs.length).toBe(20)
    expect(new Set(slugs).size).toBe(20)
    for (const g of raw.games) expect(g.basis, g.slug).toMatch(/\d/)
    expect(typeof formatTable).toBe('function')
  })
})
