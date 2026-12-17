import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { GAME_INTROS } from './gameIntros'
import snapshot from './measured.snapshot.json'
import { guide as minesweeperGuide } from '@/content/guides/minesweeper'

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

  // #533 재판정(12-17) 새 모순 3건: 글을 코드에 맞춘 뒤 옛 문장이 돌아오면 빨강.
  const src = (rel: string) => readFileSync(path.join(__dirname, rel), 'utf8')
  const pageText = (slug: string) => {
    const p = page(slug)
    return [...p.howToPlay, ...p.faq.map((f) => `${f.q} ${f.a}`)].join('\n')
  }

  it('minesweeper 4·9항: 화면이 Dig/Flag 두 버튼(판 아래)이면 본문은 "Flag toggle"·"above the board"·"toggle again"이라 하지 않고 Dig로 돌아간다고 쓴다', () => {
    const ui = src('../../components/games/GameMinesweeper.tsx')
    if (/\['dig', 'Dig', false\]/.test(ui) && /setFlagMode\(isFlag\)/.test(ui)) {
      const text = pageText('minesweeper')
      expect(text).not.toMatch(/flag toggle|above the board|toggle again/i)
      expect(text).toMatch(/Dig \/ Flag switch under the board/)
      expect(text).toMatch(/tap Dig to go back to revealing/)
    }
  })

  it('minesweeper 공략: 열린 숫자 칸 클릭이 chord()를 부르면 공략은 "no chording"·"ignores clicks on revealed squares"라 하지 않고 chord 조건을 쓴다', () => {
    const ui = src('../../components/games/GameMinesweeper.tsx')
    if (/revealed \? chord\(s, x, y\)/.test(ui)) {
      const text = JSON.stringify(minesweeperGuide)
      expect(text).not.toMatch(/no chording|ignores clicks on revealed squares|every safe square has to be opened with its own click/i)
      expect(text).toMatch(/This build supports chording/)
      expect(text).toMatch(/neighbouring flags already equal it/)
      expect(text).not.toMatch(/flag toggle/i)
    }
  })

  it('number-memory 4항: 입력이 레벨 자릿수에서 막히면 FAQ는 "extra digit"을 실수 사례로 들지 않는다', () => {
    const ui = src('../../components/games/GameNumberMemory.tsx')
    if (/inputRef\.current\.length >= cur\.level\) return/.test(ui)) {
      const faq = page('number-memory').faq.map((f) => f.a).join('\n')
      expect(faq).not.toMatch(/wrong, missing or extra digit/i)
      expect(faq).toMatch(/cannot type an extra digit/)
    }
  })

  it('battleship 3항: Easy가 무작위·배치 계산은 Hard만이면 소개는 컴퓨터 전체가 "배 자리를 따진다"고 하지 않고 난이도별로 쓴다', () => {
    const engine = src('battleship/engine.ts')
    const body = (from: string, to: string) => engine.slice(engine.indexOf(from), engine.indexOf(to))
    const easyRandom = body('function easyMove', 'function normalMove').includes('pick(cells, rng)')
    const hardOnlyDensity =
      !body('function normalMove', 'function hardMove').includes('bestDensityCell') &&
      body('function hardMove', 'export function aiMove').includes('bestDensityCell')
    if (easyRandom && hardOnlyDensity) {
      const intro = GAME_INTROS.battleship
      expect(intro).not.toMatch(/computer here does exactly the same, weighing/i)
      expect(intro).toMatch(/Easy fires at random/)
      expect(intro).toMatch(/Hard goes further, weighing where your ships can still fit/)
    }
  })
})
