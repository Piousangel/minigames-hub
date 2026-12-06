import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { MEASURED } from './measured'
import { measure2048 } from '@/lib/measure/g2048'
import { measureTetris } from '@/lib/measure/tetris'
import { measureUnblock } from '@/lib/measure/unblock'
import { measureMinesweeper } from '@/lib/measure/minesweeper'
import { measureYacht } from '@/lib/measure/yacht'
import { measureSnake } from '@/lib/measure/snake'
import { measureReversi } from '@/lib/measure/reversi'
import { measurePlop } from '@/lib/measure/plop'
import { measureFenceGarden } from '@/lib/measure/fencegarden'
import { measureSproutSums } from '@/lib/measure/sproutsums'

// 측정 블록 수치 = 측정 스크립트 출력(#493 오답 검사: 재현 명령을 다시 돌린 값이 본문 수치와 다르면 실패)
const MEASURE: Record<string, () => unknown> = {
  '2048': measure2048,
  tetris: measureTetris,
  unblock: measureUnblock,
  minesweeper: measureMinesweeper,
  yahtzee: measureYacht,
  snake: measureSnake,
  reversi: measureReversi,
  'plop-landing': measurePlop,
  'fence-garden': measureFenceGarden,
  'sprout-sums': measureSproutSums,
}

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
// 원작명·상표명(블록 본문 금지)
const BANNED = /\b(tetris|tetromino|yahtzee|minesweeper|rush hour|othello|hasbro|nintendo|microsoft)\b/i

describe('MEASURED 측정 블록', () => {
  it('모든 블록에 측정 함수가 있고 레지스트리 slug다', () => {
    const slugs = new Set(gamePages.map((g) => g.slug))
    for (const slug of Object.keys(MEASURED)) {
      expect(slugs.has(slug), slug).toBe(true)
      expect(MEASURE[slug], slug).toBeTypeOf('function')
    }
  })

  for (const slug of Object.keys(MEASURE)) {
    it(`${slug}: values = scripts/measure/${slug}.mts 출력`, { timeout: 180_000 }, () => {
      expect(MEASURE[slug]()).toEqual(MEASURED[slug].values)
    })
  }

  it('본문 120~200단어 · 상표명 0 · 방법에 재현 명령 · 공략 링크', () => {
    for (const [slug, m] of Object.entries(MEASURED)) {
      const body = m.body.join(' ')
      const w = wordCount(body)
      expect(w, `${slug} ${w}단어`).toBeGreaterThanOrEqual(120)
      expect(w, `${slug} ${w}단어`).toBeLessThanOrEqual(200)
      expect(`${m.title} ${body} ${m.guide?.label ?? ''}`, slug).not.toMatch(BANNED) // 방법 줄은 파일 경로(slug)라 뺀다
      expect(m.method, slug).toContain(`npx tsx ${m.script}`)
      expect(m.script, slug).toBe(`scripts/measure/${slug}.mts`)
      if (m.guide) expect(m.guide.href, slug).toMatch(/^\/guides\/[a-z0-9-]+$/)
    }
  })
})
