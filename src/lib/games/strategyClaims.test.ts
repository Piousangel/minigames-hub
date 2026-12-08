import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { GAME_INTROS } from './gameIntros'
import snapshot from './measured.snapshot.json'

// #536·#537(#533 R4 표본 모순) 재발 방지: 같은 쪽 안에서 본문 주장이 측정값·실제 조작과 어긋나지 않게 한다.
const snap = snapshot as Record<string, { values: Record<string, unknown> }>
const page = (slug: string) => {
  const p = gamePages.find((g) => g.slug === slug)
  if (!p) throw new Error(`registry에 ${slug} 없음`)
  return p
}

describe('본문 주장 ↔ 측정·조작 대조', () => {
  it('lights-out(#536): chase 팁은 측정 블록의 chaseAlonePct와 같은 수치를 쓰고, 측정이 50% 미만이면 "대부분 푼다"고 하지 않는다', () => {
    const pct = Number(snap['lights-out'].values.chaseAlonePct)
    expect(Number.isFinite(pct)).toBe(true)
    const tips = page('lights-out').strategy.filter((t) => /chase/i.test(t))
    expect(tips.length).toBeGreaterThan(0)
    for (const t of tips) {
      if (pct < 50) expect(t, t).not.toMatch(/\b(solves|clears|cracks) (most|nearly all|almost all|every)\b/i)
      const nums = [...t.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => Number(m[1]))
      for (const n of nums) expect(n, `팁 수치 ${n}% ≠ 측정 ${pct}%`).toBe(pct)
    }
  })

  it('nonogram(#537): 화면이 3단 순환(toggleCell)을 쓰지 않으면 About이 "빈칸·채움·X 순환"이라고 하지 않고 Fill·Mark 모드를 말한다', () => {
    const ui = readFileSync(path.join(__dirname, '../../components/games/GameNonogram.tsx'), 'utf8')
    const usesCycle = /\btoggleCell\s*\(/.test(ui)
    const intro = GAME_INTROS.nonogram
    if (!usesCycle) {
      expect(intro).not.toMatch(/cycles? (through|between)/i)
      expect(intro).toMatch(/Fill mode/)
      expect(intro).toMatch(/Mark mode/)
    }
  })
})
