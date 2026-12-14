import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { MEASURED } from './measured'
import snapshot from './measured.snapshot.json'
import { MEASURES } from '@/lib/measure/index'
import { measuredHash } from '@/lib/measure/hash'

// 빠른 대조(#493 오답 검사 1/2): 본문 수치 = 스냅숏 값, 스냅숏 해시 일치(손편집 금지).
// 2/2 — 스냅숏 = 측정 스크립트 재실행 출력 — 은 긴 시뮬이라 `pnpm measure:check`(scripts/measure/check.mts 순수 node, CI measure-check 잡).
const snap = snapshot as Record<string, { script: string; sha256: string; values: unknown }>

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
// 원작명·상표명(블록 본문 금지)
// #524(D-1208-04): connect four·mastermind·pong 추가(ping-pong은 일반어라 제외). simon·breakout은 trademarkNames.test.ts가 대소문자 구분으로 본다.
const BANNED = /\b(tetris|tetromino|yahtzee|minesweeper|rush hour|othello|battleship|sudoku|wordle|flow free|connections|guitar hero|lights out|hasbro|nintendo|microsoft|connect four|mastermind)\b|(?<!ping[- ])\bpong\b/i
// 독자용 글에 셸 명령·스크립트 경로·내부 도구 0(#644, D-1212-01) — 재현 명령은 스크립트 머리 주석으로 옮겼다
const SHELL = /\bnpx\b|\bpnpm\b|\btsx\b|scripts\/|\.m?ts\b|project folder/i

describe('MEASURED 측정 블록', () => {
  it('블록·스냅숏·측정 레지스트리 slug가 같고 레지스트리 게임이다', () => {
    const slugs = new Set(gamePages.map((g) => g.slug))
    const keys = Object.keys(MEASURED).sort()
    expect(Object.keys(snap).sort()).toEqual(keys)
    expect(Object.keys(MEASURES).sort()).toEqual(keys)
    for (const slug of keys) expect(slugs.has(slug), slug).toBe(true)
  })

  for (const slug of Object.keys(MEASURED)) {
    it(`${slug}: 본문 values = 스냅숏 · sha256 일치`, () => {
      expect(MEASURED[slug].values).toEqual(snap[slug].values)
      expect(measuredHash(snap[slug].values), '스냅숏은 pnpm measure:write로만 갱신').toBe(snap[slug].sha256)
      expect(snap[slug].script).toBe(MEASURED[slug].script)
    })
  }

  it('본문 120~200단어 · 상표명 0 · 방법은 평문(셸 명령 0) · 재현 명령은 스크립트 머리 주석 · 공략 링크', () => {
    for (const [slug, m] of Object.entries(MEASURED)) {
      const body = m.body.join(' ')
      const w = wordCount(body)
      expect(w, `${slug} ${w}단어`).toBeGreaterThanOrEqual(120)
      expect(w, `${slug} ${w}단어`).toBeLessThanOrEqual(200)
      expect(`${m.title} ${body} ${m.method} ${m.guide?.label ?? ''}`, slug).not.toMatch(BANNED) // 방법 줄도 평문이 됐으니 상표 대조에 넣는다(#644)
      expect(`${m.title} ${body} ${(m.detail ?? []).join(' ')} ${m.method} ${m.guide?.label ?? ''}`, slug).not.toMatch(SHELL)
      expect(readFileSync(path.resolve(process.cwd(), m.script), 'utf8'), slug).toContain(`npx tsx ${m.script}`)
      expect(m.script, slug).toBe(`scripts/measure/${slug}.mts`)
      if (m.guide) expect(m.guide.href, slug).toMatch(/^\/guides\/[a-z0-9-]+$/)
      if (m.detail) {
        // 상위 20 보강(#493): 보강 문단 80~260단어, 측정 문단 합 ≥300, 상표명 0, body와 같은 문장 0
        const d = m.detail.join(' ')
        expect(wordCount(d), `${slug} detail`).toBeGreaterThanOrEqual(80)
        expect(wordCount(d), `${slug} detail`).toBeLessThanOrEqual(260)
        expect(wordCount(body) + wordCount(d), `${slug} body+detail`).toBeGreaterThanOrEqual(300)
        expect(d, slug).not.toMatch(BANNED)
        const sent = (x: string) => x.split(/(?<=[.!?])\s+/).map((y) => y.trim().toLowerCase())
        const bodySent = new Set(sent(body))
        expect(sent(d).filter((x) => bodySent.has(x)), slug).toEqual([])
      }
    }
  })
})
