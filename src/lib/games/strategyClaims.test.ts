import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { GAME_INTROS } from './gameIntros'
import snapshot from './measured.snapshot.json'
import { guide as minesweeperGuide } from '@/content/guides/minesweeper'
import { guide as slimeGuide } from '@/content/guides/slime-slide'
import { guide as unblockGuide } from '@/content/guides/unblock'
import { guide as plopGuide } from '@/content/guides/plop-landing'
import { guide as tetrisGuide } from '@/content/guides/tetris'
import { MEASURED } from './measured'
import * as acorn from './acornhop/engine'
import { STAR_BONUS } from './plop/engine'
import { HEIGHT, TETROMINOES, gravityMs } from './tetris/engine'
import { planIds } from './slime/plan'
import { DAILY_ATTEMPTS } from './slime/daily'
import { GATE_STAGES, STAGE_HINTS } from './slime/stages'
import { EN as slimeEN } from './slime/strings'
import { INK_STRIP } from './slime/hud'
import { BOARD_H } from './slime/types'
import { LEVELS, RECOMMENDED_PATH, isPathEnd, solvePath } from './unblock/engine'
import { shakeSolveRate } from './unblock/difficulty'
import { DELTAS, LEVELS as DUPLEX_LEVELS, MIRROR, PACKS } from './duplex/engine'
import { neighborForDirection } from './sliding/engine'
import { DEFAULT_CONFIG as GRIDLOCK } from './gridlock/engine'
import { GAP_WORD_BOUNDARY_UNITS } from './morse-relay/engine'
import { MAX_INTERVAL, OK_MAX } from './bisect/engine'
import { guide as morseGuide } from '@/content/guides/morse-relay'
import { guide as bisectGuide } from '@/content/guides/bisect'
import { guide as beatlineGuide } from '@/content/guides/beatline'
import { guide as flowGuide } from '@/content/guides/flow'
import { guide as sproutSumsGuide } from '@/content/guides/sprout-sums'
import { WORDS as HANGMAN_WORDS } from './hangman/engine'
import * as bearing from './bearing/engine'
import * as overdub from './overdub/engine'
import * as stackpot from './stackpot/engine'
import * as backspace from './backspace/engine'
import * as beatline from './beatline/engine'
import * as cleave from './cleave/engine'
import * as deepdive from './deepdive/engine'
import * as dots from './dotsandboxes/engine'
import * as equate from './equate/engine'
import { LEVELS as FLOW_LEVELS, type Level as FlowLevel } from './flow/engine'
import * as flywheel from './flywheel/engine'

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

// 12-17 기존 게임 공개 글 사실 대조 1차분: 글을 코드에 맞춘 뒤 옛 문장이 돌아오면 빨강.
// 숫자는 엔진 값에서 계산해 대조하고, 코드 모양에 기대는 주장은 codeIs가 먼저 확인한다 — 코드가 바뀌면 건너뛰지 않고 빨강이 되어 글을 다시 대조하게 한다.
describe('공개 글 ↔ 코드 대조 1차분(12-17)', () => {
  const src = (rel: string) => readFileSync(path.join(__dirname, rel), 'utf8')
  const all = (slug: string) => JSON.stringify(page(slug)) + '\n' + (GAME_INTROS[slug] ?? '')
  const measuredText = (slug: string) => [...MEASURED[slug].body, ...(MEASURED[slug].detail ?? [])].join('\n')
  const codeIs = (cond: boolean, what: string) => expect(cond, `코드가 바뀌었다(${what}) — 이 주장을 쓴 공개 글을 코드와 다시 대조하고 이 테스트를 고치세요`).toBe(true)
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

  it('acorn-hop: 한 번 튀는 높이·정점까지 옆 밀림은 엔진 상수로 계산한 값, 미리보기는 섬 위에서만, 도토리는 주머니 상한까지만', () => {
    let vy = acorn.TAP_VY
    let vx = acorn.TAP_VX
    let rise = 0
    let drift = 0
    while (vy + acorn.G < 0) {
      vy += acorn.G
      vx *= acorn.DRAG
      rise -= vy
      drift += vx
    }
    const text = all('acorn-hop')
    expect(text).not.toMatch(/straight up/)
    expect(text).toContain(`about ${Math.round(rise)} pixels`)
    expect(text).toContain(`roughly ${Math.round(drift)} pixels by the top of the hop`)
    codeIs(/\(s\.phase === 'ready' \|\| s\.grounded\) && s\.ammo > 0/.test(src('../../components/games/GameAcornHop.tsx')), 'acorn-hop 미리보기 조건')
    expect(text).toMatch(/whenever Tori stands on an island the dotted preview/)
    codeIs(/ammo = Math\.min\(AMMO_MAX, ammo \+ ACORN_REFILL\)/.test(src('acornhop/engine.ts')), 'acorn-hop 도토리 충전 상한')
    expect(text).not.toMatch(/buys you four more hops/)
    expect(text).toContain(`up to ${words[acorn.ACORN_REFILL]} more hops, since the pouch tops out at ${words[acorn.AMMO_MAX]}`)
    const v = snap['acorn-hop'].values as { centre: { stormedPct: string }; careful: { stormedPct: string } }
    const rose = Number(v.careful.stormedPct) > Number(v.centre.stormedPct)
    expect(measuredText('acorn-hop')).not.toMatch(/stayed about the same/)
    expect(/went up rather than down/.test(measuredText('acorn-hop')), '측정값 방향과 문장 방향이 같아야 한다').toBe(rose)
  })

  it('garden-turf: 끝난 판 숫자는 말이 있고 꽃이 있는 영역에만 붙는다', () => {
    codeIs(/t\.flowers\[r\] === 0\) continue/.test(src('gardenturf/summary.ts')), 'garden-turf 영역 숫자 조건')
    expect(GAME_INTROS['garden-turf']).not.toMatch(/flower count of every patch/)
    expect(GAME_INTROS['garden-turf']).toMatch(/every patch that has a piece and at least one flower/)
  })

  it('tetris: 끝나는 조건은 새 조각 자리, 속도 바닥 레벨, 낙하 행 수는 엔진에서 계산', () => {
    const text = all('tetris')
    codeIs(/const over = collides\(board, active\)/.test(src('tetris/engine.ts')), 'tetris 게임 오버 조건')
    expect(text).not.toMatch(/ends when the stack reaches the top/)
    expect(text).toMatch(/a new piece has no room to appear at the top/)
    let floor = 1
    while (gravityMs(floor + 1) < gravityMs(floor)) floor++
    expect(text).toContain(`fastest pace at level ${floor} (${(floor - 1) * 10} lines)`)
    const bottom = Math.max(...Object.values(TETROMINOES).map((m) => m.reduce((b, row, i) => (row.some(Boolean) ? i : b), 0)))
    const rows = HEIGHT - 1 - bottom
    const guideAndMeasured = JSON.stringify(tetrisGuide) + measuredText('tetris')
    expect(guideAndMeasured).not.toMatch(/19 rows|19-row/)
    expect(guideAndMeasured).toContain(`${rows} rows of falling plus the final lock tick`)
    expect(guideAndMeasured).toContain(`(${rows} rows of falling plus the lock tick)`)
    expect(guideAndMeasured).toContain(`(${rows} rows plus the lock tick)`)
    expect(guideAndMeasured).not.toMatch(/a common way to lose/)
  })

  it('plop-landing: 게이지 링은 말랑이 둘레, 별 섬 보너스는 엔진 값, 맞춰야 할 게이지는 섬마다 다르다', () => {
    const ui = src('../../components/games/GamePlopLanding.tsx')
    const text = all('plop-landing')
    codeIs(/const gx = sx\(cur\.cx\)/.test(ui) && /ctx\.arc\(gx, gy, RING_R/.test(ui), 'plop-landing 게이지 링 위치') // 카드 759: 반지름 58 → RING_R(56, plopFeel) — 여전히 말랑이 중심의 링(글과 다시 대조함)
    expect(text).not.toMatch(/ring at the bottom/)
    expect(text).toMatch(/a ring around Mallang fills up/)
    expect(text).toMatch(/landing on a star island/)
    expect(text).toContain(`adds ${STAR_BONUS} bonus points`)
    const engine = src('plop/engine.ts')
    codeIs(/return p \* rangeMax\(wind\)/.test(engine) && /lo \+ rnd\(\) \* \(Math\.max\(dHi, lo\) - lo\)/.test(engine), 'plop-landing 사거리·섬 거리')
    const g = JSON.stringify(plopGuide)
    expect(g).not.toMatch(/same point on the ring/)
    expect(g).toMatch(/the point on the ring that matches the gap/)
    expect(g).toMatch(/let go while the ring is filling on the way up/)
  })

  it('slime-slide: 날마다 같은 6단계, Practice는 오늘 Daily가 연 단계 중 무작위, 3단계는 오를 필요 없음, 실패 문구·스크롤 띠', () => {
    const text = all('slime-slide')
    const g = JSON.stringify(slimeGuide)
    const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 14 + i)).toISOString().slice(0, 10))
    expect(new Set(days.map((d) => planIds(d).join())).size, '날마다 판이 바뀌면 metaDescription을 다시 쓴다').toBe(1)
    expect(text).not.toMatch(/new daily stage every day/i)
    expect(text).toContain(`${['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][planIds(days[0]).length]} daily stages with ${words[DAILY_ATTEMPTS]} tries each`)
    const game = src('../../components/games/GameSlimeSlide.tsx')
    codeIs(
      /setPracticeIdx\(Math\.floor\(Math\.random\(\) \* open\)\)/.test(game) &&
        /progress\.filter\(\(_, i\) => stageState\(progress, i\) !== 'locked'\)/.test(game) &&
        /hidden=\{fixedStage !== undefined\}/.test(src('../../components/SlimeProto.tsx')),
      'slime-slide Practice 단계 고르기',
    )
    expect(text + g).not.toMatch(/Practice lets you replay|ones you have (already )?unlocked/)
    expect(page('slime-slide').faq.map((f) => f.a).join()).toMatch(/random stage from the ones today’s Daily has opened so far/)
    expect(GAME_INTROS['slime-slide']).toMatch(/random stage from the ones today's Daily has already opened/)
    expect(g).toMatch(/stage 6 once today's Daily has opened them: it deals a random stage/)
    const post = GATE_STAGES[1]
    const hint = STAGE_HINTS[post.id]
    expect(post.spawn.y, '3단계 출발이 기둥 꼭대기보다 위').toBeLessThan(post.terrain[0].a.y)
    expect(hint.every((p, i) => i === 0 || p.y > hint[i - 1].y), '3단계 추천 길이 내내 내리막').toBe(true)
    expect(g).not.toMatch(/curve upward just in front|has to lift Mallang/)
    expect(g).toMatch(/the line does not need to climb/)
    const proto = src('../../components/SlimeProto.tsx')
    codeIs(/tx\.failBubble\[why\]/.test(proto), 'slime-slide 실패 말풍선')
    expect(g).not.toMatch(/usually tells you which of the three/)
    expect(g).toMatch(/a short message names what went wrong/)
    codeIs(/<PlayZone top=\{0\.08\} bottom=\{0\.08\} left=\{0\.05\} right=\{0\.05\}/.test(proto), 'slime-slide 스크롤 띠')
    expect(slimeEN.scrollNote).not.toMatch(/outside the board/)
    expect(slimeEN.scrollNote).toMatch(/edges of the board/)
    // 카드 760: 잉크 막대는 판 위 별도 줄이 아니라 판 윗변 안쪽 띠(hud.INK_STRIP), 남은 양 %는 단계 막대 줄(GameSlimeSlide hudSlot)
    codeIs(/drawInkStrip\(g, 1 - /.test(proto) && /createPortal\(inkAndMute, hudSlot\)/.test(proto) && INK_STRIP.y0 >= 0 && INK_STRIP.y1 < BOARD_H * 0.08, 'slime-slide 잉크 띠·잉크 %')
    expect(text + g).not.toMatch(/bar above the board/i)
    expect(text).toMatch(/thin bar along the top edge of the board drains as you draw/)
  })

  it('unblock: 추천 경로 앞 3판·빠진 판·경로 끝·벌 이동 수는 엔진에서 계산, 한 수 비용·엔딩 문구', () => {
    const text = all('unblock')
    const g = JSON.stringify(unblockGuide)
    const warm = RECOMMENDED_PATH.slice(0, 3)
    const rates = warm.map((i) => shakeSolveRate(LEVELS[i]))
    for (const r of rates) expect(r).toBeGreaterThanOrEqual(25)
    expect(text).not.toMatch(/expert that skips the boards random shuffling or greedy play can solve/)
    expect(text).toMatch(/after its first three warm-ups it skips/)
    expect(g).not.toMatch(/Nine of the original levels fell/)
    expect(g).toContain(`the warm-ups ${warm[0] + 1}, ${warm[1] + 1} and ${warm[2] + 1} (${rates[0]}%, ${rates[1]}% and ${rates[2]}%)`)
    const december = Array.from({ length: 8 }, (_, k) => 27 + k) // 28~35번
    const off = december.filter((i) => !RECOMMENDED_PATH.includes(i)).map((i) => i + 1)
    expect(off).toHaveLength(2)
    expect(g).not.toMatch(/each placed on the recommended path/)
    expect(g).toContain(`${words[december.length - off.length]} of them sit on the recommended path`)
    expect(g).toContain(`levels ${off[0]} and ${off[1]} were later taken off it`)
    const lastStand = LEVELS.findIndex((l) => l.name === 'Last Stand')
    expect(isPathEnd(lastStand)).toBe(true)
    expect(g).not.toMatch(/Last Stand, the final level/)
    expect(g).toMatch(/Last Stand, the last stop on the recommended path/)
    const beeMoves = (from: number, to: number) => {
      const n = Array.from({ length: to - from + 1 }, (_, k) => solvePath(LEVELS[from + k - 1])!.filter((st) => st.id === 'X').length)
      return [Math.min(...n), Math.max(...n)]
    }
    const [lo1, hi1] = beeMoves(18, 27)
    const [lo2, hi2] = beeMoves(28, LEVELS.length)
    expect(g).not.toMatch(/From level 18 onward/)
    expect(g).toContain(`From level 18 through level 27 it moved ${words[lo1]} to ${words[hi1]} times`)
    expect(g).toContain(`on the levels added later it moved anywhere from ${words[lo2]} to ${words[hi2]} times`)
    codeIs(/moves: state\.moves \+ 1/.test(src('unblock/engine.ts')), 'unblock 한 수 = 이동 수 +1')
    expect(g).not.toMatch(/costs at least two moves/)
    expect(g).toMatch(/it costs at least one extra move/)
    const ui = src('../../components/games/GameUnblock.tsx')
    codeIs(/const ending = !isDaily && won && isPathEnd\(idx\)/.test(ui), 'unblock 엔딩 조건')
    expect(ui).not.toMatch(/delivered every letter on the path/)
    expect(ui).toMatch(/Bomi reached the end of the garden path!/)
  })

  it('duplex: Echo는 대각선으로 가지 않고, Echo 골 없는 판 수·얼음 판·화살표 문은 레벨 데이터에서 세고, 끝 판·팩 잠금 문구', () => {
    const intro = GAME_INTROS.duplex
    expect(Object.values(DELTAS).every((d) => d.row === 0 || d.col === 0)).toBe(true)
    expect(MIRROR.horizontal.up).toBe('up')
    expect(intro).not.toMatch(/or diagonally/)
    expect(intro).toMatch(/or the same way you do/)
    const noEchoGoal = DUPLEX_LEVELS.filter((l) => !l.grid.join('').includes('H')).length
    expect(intro).not.toMatch(/land both tokens on their goals to clear each of the/)
    expect(intro).toContain(`(${words[noEchoGoal]} levels give only You a goal)`)
    const ice = DUPLEX_LEVELS.map((l, i) => (l.grid.join('').includes('~') ? i : -1)).filter((i) => i >= 0)
    expect(ice, '얼음 판이 바뀌면 소개의 얼음 문장을 다시 쓴다').toEqual([PACKS[1].end])
    expect(DUPLEX_LEVELS.filter((l) => l.grid.some((r) => /[\^v<>]/.test(r))), '화살표 문 판이 생기면 소개에 다시 쓴다').toHaveLength(0)
    expect(intro).not.toMatch(/one-way gates|Some levels add ice/)
    expect(intro).toMatch(/One level, the last in the vertical pack, adds ice/)
    codeIs(/if \(!state\.ice\[cur\.row\]\[cur\.col\]\) break/.test(src('duplex/engine.ts')), 'duplex 얼음 미끄러짐')
    expect(intro).toMatch(/or runs into a wall, in which case it stops on the ice itself/)
    const ui = src('../../components/games/GameDuplex.tsx')
    codeIs(/isLastLevel = !isDaily && s\.levelIndex === levelCount - 1/.test(ui), 'duplex 마지막 판 판정')
    expect(ui).not.toMatch(/All levels cleared!/)
    expect(ui).toMatch(/Final level cleared!/)
    codeIs(/return solved\.has\(PACKS\[packIdx - 1\]\.end\)/.test(ui), 'duplex 팩 잠금 조건')
    expect(ui).not.toContain('`Clear ${PACKS[i - 1]?.name} to unlock`')
    expect(ui).toContain('`Clear the last ${PACKS[i - 1]?.name} level to unlock`')
  })

  it('sliding-puzzle: 위 화살표는 빈칸 아래 타일을 올린다(누른 방향 쪽 타일이 아님)', () => {
    const empty = 5 // 둘째 줄 둘째 칸
    expect(neighborForDirection(empty, 'up')).toBe(empty + 4)
    expect(GAME_INTROS['sliding-puzzle']).not.toMatch(/on the matching side of the gap/)
    expect(GAME_INTROS['sliding-puzzle']).toMatch(/each arrow key moves the adjacent tile that can travel in that direction into the gap/)
  })

  it('gridlock: 신호를 바꾸는 것만으로는 충돌하지 않고, 칸당 틱·호박색·빨강·시간 초과 초는 엔진·틱 간격에서 계산', () => {
    const engine = src('gridlock/engine.ts')
    const ui = src('../../components/games/GameGridlock.tsx')
    const text = all('gridlock')
    codeIs(
      /return \{ \.\.\.state, activeLane: action\.lane, lastEvent: 'switch' \}/.test(engine) && /if \(occupant !== null && occupant\.lane !== lane\)/.test(engine),
      'gridlock 신호 전환·충돌 조건',
    )
    expect(text).not.toMatch(/Switching to a lane while another car is still crossing causes a crash|switching lanes while a car is still crossing/)
    expect(page('gridlock').howToPlay.join()).toMatch(/tries to enter while another car is still crossing/)
    expect(page('gridlock').faq.map((f) => f.a).join()).toMatch(/tries to enter while another car is still crossing/)
    codeIs(/if \(v\.cooldown > 0\)/.test(engine) && /cooldown: v\.speed, waitTicks: 0/.test(engine), 'gridlock 칸당 speed+1틱')
    expect(text).toContain(`from ${words[GRIDLOCK.minSpeed + 1]} to ${words[GRIDLOCK.maxSpeed + 1]} ticks per cell`)
    const tickMs = Number(/const TICK_INTERVAL_MS = (\d+)/.exec(ui)?.[1])
    const red = Math.floor(GRIDLOCK.maxWaitTicks * 0.7)
    const sec = (ticks: number) => Math.round((ticks * tickMs) / 1000)
    // 정지선에 선 뒤 cooldown(speed틱)을 마치고 대기 틱을 센다. 시간 초과 = maxWaitTicks + 1번째 대기 틱
    const timeoutMs = [GRIDLOCK.minSpeed, GRIDLOCK.maxSpeed].map((sp) => (sp + GRIDLOCK.maxWaitTicks + 1) * tickMs)
    const timeout = timeoutMs.map((ms) => Math.floor(ms / 1000))
    const redAt = [GRIDLOCK.minSpeed, GRIDLOCK.maxSpeed].map((sp) => sec(sp + red))
    expect(new Set(timeout).size).toBe(1)
    expect(Math.min(...timeoutMs)).toBeGreaterThan(timeout[0] * 1000)
    expect(new Set(redAt).size).toBe(1)
    expect(text).not.toMatch(/six and a half seconds|4\.7 seconds|most common way runs end/)
    expect(text).toContain(`a little over ${words[timeout[0]]} seconds after it stops there`)
    expect(text).toContain(`roughly ${words[redAt[0]]} seconds after it stopped`)
    expect(text).toContain(`about ${words[sec(GRIDLOCK.maxWaitTicks + 1 - red)]} seconds later`)
    codeIs(/if \(v\.distance === 1 && lane !== activeLane\) return 'waiting'/.test(ui), 'gridlock 호박색 조건')
    expect(text).not.toMatch(/The amber warning appears once/)
    expect(text).toMatch(/turns amber straight away, and the red warning appears once/)
  })

  it('morse-relay: 단어 간격 경계는 엔진 값, 끝난 글자 뒤 간격 실수는 보너스도 잃고, 글자 안 긴 쉼은 목숨, 도전 판 버튼은 Rematch', () => {
    const engine = src('morse-relay/engine.ts')
    const text = all('morse-relay')
    const g = JSON.stringify(morseGuide)
    expect(text).not.toMatch(/long gaps both take roughly three times/)
    expect(text).toContain(`while a word gap must run past ${words[GAP_WORD_BOUNDARY_UNITS]} units`)
    expect(g).not.toMatch(/most common way to wreck a phrase/)
    expect(g).toMatch(/a word gap you key at your normal pace can be read as a mere letter gap/)
    codeIs(/if \(!delimiterOk\) \{\s*wordMistakes \+= 1/.test(engine) && /next\.wordMistakes === 0 \? CLEAN_WORD_BONUS/.test(engine), 'morse-relay 간격 실수 처리')
    expect(text).not.toMatch(/only breaks your combo/)
    expect(text).toMatch(/costs no life, but it breaks your combo and forfeits the clean-word bonus/)
    codeIs(/if \(!symbolsDone\) \{[\s\S]*?lives -= 1/.test(engine), 'morse-relay 글자 안 긴 쉼')
    expect(GAME_INTROS['morse-relay']).not.toMatch(/drift on a gap and you forfeit/)
    expect(GAME_INTROS['morse-relay']).toMatch(/pause so long inside a letter that it ends early, and you lose one of five lives/)
    const ui = src('../../components/games/GameMorseRelay.tsx')
    codeIs(ui.includes('scaleX(${holdRatio})'), 'morse-relay 키 안 채움 막대')
    expect(g).not.toMatch(/hold bar under the key/)
    expect(g).toMatch(/The key itself fills from left to right as a hold bar/)
    codeIs(/\{challenge \? 'Rematch' : 'Try again'\}/.test(ui), 'morse-relay 결과 버튼 이름')
    expect(ui).toMatch(/press Try again \(Rematch in a challenge\)/)
  })

  it('bisect: 끝 신호를 보고 누르면 늦다, 음수 miss 경계·양수 miss 구간은 엔진 상수로 계산, 판은 목숨이 다해야 끝난다', () => {
    const text = all('bisect')
    const g = JSON.stringify(bisectGuide)
    expect(OK_MAX).toBeLessThan(1)
    expect(page('bisect').metaDescription).not.toMatch(/an end signal, then tap/)
    expect(page('bisect').metaDescription).toMatch(/before the end signal arrives/)
    // 고정 지연 D(틱)로 누를 때 음수 miss = D < (1 - OK_MAX)/2·L, 가장 긴 L에서 경계가 가장 늦다
    const negEdgeTicks = ((1 - OK_MAX) / 2) * MAX_INTERVAL
    const posEdgeSec = negEdgeTicks / ((1 + OK_MAX) / 2) / 60
    expect(g).not.toMatch(/positive means late, negative means early/)
    expect(g).toContain(`a negative miss appears only once your delay slips under ${negEdgeTicks / 60} s`)
    expect(g).toContain(`misses late (a positive error) on every interval shorter than about ${posEdgeSec.toFixed(2)} s`)
    codeIs(/const crossedEnd = prevTick < round\.endTick && tick >= round\.endTick/.test(src('bisect/engine.ts')), 'bisect 끝 신호는 탭 전에만')
    expect(measuredText('bisect')).not.toMatch(/hard to read/)
    expect(measuredText('bisect')).toMatch(/No round shows its length before your tap is due/)
    const ui = src('../../components/games/GameBisect.tsx')
    codeIs(/const over = lives <= 0/.test(src('bisect/engine.ts')), 'bisect 끝나는 조건')
    expect(ui).not.toMatch(/Time's up/)
    expect(ui).toMatch(/'Out of lives'/)
    codeIs(/phase === 'live' && \(\s*<span aria-hidden="true" className="[^"]*bg-fg-muted\/20/.test(ui), 'bisect live 단계 점')
    expect(text).not.toMatch(/stays completely blank between flashes/)
    expect(text).toMatch(/the length of the gap is never revealed before you tap/)
  })
})

// 12-17 기존 게임 공개 글 사실 대조 2차분: 1차분과 같은 방식. 옛 문장이 돌아오면 빨강.
// 숫자는 엔진 값에서 계산하고, 코드 모양에 기대는 주장은 codeIs가 먼저 확인한다 — 코드가 바뀌면 건너뛰지 않고 빨강.
describe('공개 글 ↔ 코드 대조 2차분(12-17)', () => {
  const src = (rel: string) => readFileSync(path.join(__dirname, rel), 'utf8')
  const ui = (name: string) => src(`../../components/games/Game${name}.tsx`)
  const all = (slug: string) => JSON.stringify(page(slug)) + '\n' + (GAME_INTROS[slug] ?? '')
  const codeIs = (cond: boolean, what: string) => expect(cond, `코드가 바뀌었다(${what}) — 이 주장을 쓴 공개 글을 코드와 다시 대조하고 이 테스트를 고치세요`).toBe(true)
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
  const ordinals = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth']

  it('hangman: 단어 목록에 -ED·-TION 끝 단어는 없고, 글이 드는 어미는 목록에 실제로 여럿 있다', () => {
    const ends = (x: string) => HANGMAN_WORDS.filter((e) => e.word.endsWith(x)).length
    expect(ends('ed') + ends('tion')).toBe(0)
    const text = all('hangman')
    expect(text).not.toMatch(/-ED\b|-TION\b/)
    expect(page('hangman').strategy.join()).toMatch(/endings that recur in this word list, like -ER, -LE, -ET and -ING/)
    expect(GAME_INTROS.hangman).toMatch(/tails that recur in this word list, like -ER, -LE, -ET and -ING/)
    for (const x of ['er', 'le', 'et', 'ing']) expect(ends(x), `-${x.toUpperCase()}`).toBeGreaterThanOrEqual(5)
  })

  it('hangman(카드 757): FAQ·측정 블록이 말하는 단어 수는 목록의 서로 다른 단어 수다(olive 중복 — 항목 수가 아니다)', () => {
    const distinct = new Set(HANGMAN_WORDS.map((e) => e.word)).size
    codeIs(HANGMAN_WORDS.length === distinct + 1, 'hangman 목록 항목 수와 서로 다른 단어 수의 차이')
    const faq = page('hangman').faq.find((f) => /How many words/.test(f.q))
    expect(faq?.a).toMatch(new RegExp(`^${distinct} common English words`))
    const m = MEASURED.hangman
    expect(m.title).toMatch(new RegExp(`: ${distinct} words, `))
    expect(m.body.join('\n')).toMatch(new RegExp(`every one of the ${distinct} words`))
    expect(snap.hangman.values.words).toBe(distinct)
    const text = all('hangman') + '\n' + JSON.stringify(m)
    expect(text).not.toMatch(new RegExp(`\\b${HANGMAN_WORDS.length} (common English )?words\\b`))
  })

  it('overdub: 두 배는 그 음표 점수만, 속도는 상한에서 멈춘다, 고스트를 쳐도 끝난다', () => {
    const text = all('overdub')
    codeIs(/const gain = NOTE_BASE \* count \* mult \+ CHAIN_BONUS \* chain/.test(src('overdub/engine.ts')), 'overdub 한 음표 점수 식')
    expect(overdub.multFor(1)).toBe(2)
    expect(page('overdub').metaDescription).not.toMatch(/double your (score|points)/)
    expect(page('overdub').metaDescription).toMatch(/double the points for that note/)
    const lapStart = (lap: number) => overdub.speedFor(overdub.ghostsFor(lap), lap)
    const capLap = Array.from({ length: 60 }, (_, l) => l).find((l) => lapStart(l) === overdub.MAX_SPEED)
    expect(capLap, '어느 바퀴에서 속도 상한에 닿는다').toBeDefined()
    expect(lapStart(capLap! + 10)).toBe(lapStart(capLap!))
    expect(text).not.toMatch(/comes back faster, forever|speeds the loop up permanently, so|gets permanently faster\./)
    expect(text).toMatch(/comes back faster each time, until it reaches its top speed/)
    expect(text).toMatch(/speeds the loop up permanently until it reaches its top speed/)
    expect(text).toMatch(/gets permanently faster, up to its top speed/)
    const s0 = overdub.createGame(12345)
    const gi = s0.ghosts.findIndex(Boolean)
    expect(gi).toBeGreaterThanOrEqual(0)
    const out = overdub.reduce({ ...s0, headMicro: gi * overdub.STEP_MICRO }, { type: 'tap' })
    expect(out.over && out.placed === 0, '직접 놓지 않은 고스트 칸을 쳐도 끝난다').toBe(true)
    expect(ui('Overdub')).not.toMatch(/stamped on your own note/)
    expect(ui('Overdub')).toMatch(/You stamped on a step that already held a note/)
  })

  it('stackpot: 배수는 락마다 +1이고 bust만 되돌린다, 버리기는 처음 하나 + 락 N번마다, 칩은 버리기로 놓지 않을 수 있다', () => {
    const rng = () => 0 // drawChip → 1
    const base = stackpot.newGame(rng)
    const s = { ...base, tray: 1, lanes: [{ total: 14, target: 15 }, { total: 0, target: 20 }, { total: 0, target: 25 }, { total: 0, target: 30 }] }
    const locked = stackpot.placeChip(s, 0, rng)
    expect(locked.event.type).toBe('lock')
    const placed = stackpot.placeChip(locked, 1, rng)
    expect(placed.event.type).toBe('place')
    expect(placed.combo, '락 사이에 일반 배치가 끼어도 배수 유지').toBe(locked.combo)
    codeIs((src('stackpot/engine.ts').match(/combo = START_COMBO/g) ?? []).length === 1, 'stackpot 배수 초기화는 bust 한 곳')
    const text = all('stackpot')
    expect(text).not.toMatch(/Consecutive locks/)
    expect(page('stackpot').strategy.join()).toMatch(/Every lock adds one to your multiplier and only a bust resets it/)
    expect(GAME_INTROS.stackpot).toMatch(/Each lock lifts your multiplier by one and only a bust resets it/)
    codeIs(/if \(locksTotal % TOSS_GRANT_EVERY === 0\) tossesLeft \+= 1/.test(src('stackpot/engine.ts')), 'stackpot 버리기 추가 조건')
    expect(text).not.toMatch(/your one discard/)
    expect(text).toContain(`you start with ${words[stackpot.START_TOSSES]} and earn another every ${ordinals[stackpot.TOSS_GRANT_EVERY]} lock`)
    expect(stackpot.canToss(base)).toBe(true)
    const tossed = stackpot.toss(base, rng)
    expect(tossed.event.type).toBe('toss')
    expect(tossed.lanes).toEqual(base.lanes)
    expect(page('stackpot').howToPlay.join()).toMatch(/that pot’s total, unless you spend a toss to discard it/)
    expect(page('stackpot').faq[0].a).toMatch(/you must place it unless you spend a toss to discard it/)
    expect(GAME_INTROS.stackpot).toMatch(/drop into one of them unless you spend a toss to discard it/)
    const game = ui('Stackpot')
    codeIs(/data-testid="tray-chip"/.test(game) && !/data-testid="tray-chip"[^>]*onClick/.test(game) && /onClick=\{doToss\}/.test(game), 'stackpot 버리기는 Toss 버튼')
    expect(game).not.toMatch(/the tray tosses it/)
    expect(game).toMatch(/D or the Toss button tosses it/)
  })

  it('backspace: 게이지가 한 틱(1/60초) 되감기 값보다 적으면 충돌이 끝, 줄 생성은 레인과 무관', () => {
    const engine = src('backspace/engine.ts')
    codeIs(/if \(hit && meter < REWIND_COST\)/.test(engine) && /const MS_PER_TICK = 1000 \/ 60/.test(ui('Backspace')), 'backspace 치명 충돌 조건·60Hz')
    expect(backspace.MAX_HISTORY * backspace.REWIND_COST).toBe(backspace.METER_MAX)
    // 엔진의 '게이지 빔'(meterEmpty)도 한 칸 값 미만이다 — 그래서 FAQ·how-to의 "when it is empty"는 그대로 맞다.
    codeIs(/if \(meter >= REWIND_COST && cursor > 0\) \{[\s\S]*?\} else \{\s*\/\/ Meter empty[^\n]*\n\s*events\.meterEmpty = true/.test(engine), 'backspace 게이지 빔 = 한 칸 값 미만')
    expect(GAME_INTROS.backspace).not.toMatch(/while the meter has anything in it/)
    expect(GAME_INTROS.backspace).toMatch(/while the meter holds at least a sixtieth of a second of rewind/)
    const spawn = engine.slice(engine.indexOf('export function spawnRow'), engine.indexOf('export function', engine.indexOf('export function spawnRow') + 1))
    codeIs(spawn.length > 0 && !spawn.includes('markerLane'), 'backspace 줄 생성은 레인을 보지 않음')
    expect(all('backspace')).not.toMatch(/are what fill the block wall/)
    expect(page('backspace').strategy.join()).toMatch(/Rows are dealt the same way whichever lane you hold/)
  })

  it('beatline: 반 박자·Good 창 ms, 단계별 마지막 노트 시각·초당 노트 수는 엔진으로 계산, 단계는 빨라지고 노트가 늘지만 밀도가 늘 오르진 않는다, 끝 안내 문구', () => {
    const half = beatline.DEFAULT_STAGES.map((st) => (beatline.ticksPerBeat(st.bpm) * beatline.TICK_MS) / 2)
    const good = beatline.GOOD_WINDOW_TICKS * beatline.TICK_MS
    const [lo, hi] = [Math.min(...half), Math.max(...half)]
    expect(lo).toBeGreaterThan(good)
    expect(lo).toBeLessThan(2 * good)
    const text = all('beatline')
    const g = JSON.stringify(beatlineGuide)
    expect(text + g).not.toMatch(/whole Good window/)
    expect(text).toContain(`at ${lo} to ${hi} ms here is larger than the ${good} ms a Good allows on either side of the note`)
    expect(g).toContain(`between ${lo} and ${hi} ms here, well beyond the ${good} ms that a Good allows on either side of the note`)
    const N = 1000
    const sums = beatline.DEFAULT_STAGES.map(() => 0)
    for (let seed = 1; seed <= N; seed++) {
      const charts = beatline.createGame(beatline.DEFAULT_CONFIG, seed).stageCharts
      charts.forEach((c, i) => {
        expect(c.length).toBe(beatline.DEFAULT_STAGES[i].noteCount)
        sums[i] += c[c.length - 1].tick * beatline.TICK_MS
      })
    }
    const lastS = sums.map((ms) => (ms / N / 1000).toFixed(1))
    const nps = sums.map((ms, i) => ((beatline.DEFAULT_STAGES[i].noteCount / (ms / N)) * 1000).toFixed(2))
    expect(g).not.toMatch(/18\.4 s|1\.09 notes|1\.81|3\.00|3\.56/)
    expect(g).toContain(`last note ${lastS[0]} s after the stage starts on average, ${nps[0]} notes per second over that time`)
    for (let i = 1; i < 5; i++) expect(g).toContain(`${beatline.DEFAULT_STAGES[i].noteCount} notes, ${lastS[i]} s, ${nps[i]} notes per second`)
    expect(g).toContain(`note density jumps from ${nps[2]} to ${nps[3]} per second`)
    const st = beatline.DEFAULT_STAGES
    expect(st.every((x, i) => i === 0 || (x.bpm > st[i - 1].bpm && x.noteCount > st[i - 1].noteCount))).toBe(true)
    const density = (seed: number) => beatline.createGame(beatline.DEFAULT_CONFIG, seed).stageCharts.map((c) => c.length / c[c.length - 1].tick)
    const thinner = Array.from({ length: 200 }, (_, k) => density(k + 1)).some((d) => d.some((x, i) => i > 0 && x < d[i - 1]))
    expect(thinner, '어떤 판에서는 다음 단계의 초당 노트 수가 더 낮다').toBe(true)
    expect(text).not.toMatch(/denser note chart than the last/)
    expect(text).toMatch(/each with a faster tempo and more notes than the last/)
    const game = ui('Beatline')
    codeIs(/createGame\(DEFAULT_CONFIG, freshSeed\(\)\)/.test(game), 'beatline 연습은 무작위 판')
    expect(game).not.toMatch(/Today's chart complete/)
    expect(game).toMatch(/'Cleared! Every stage of this run is complete\.'/)
    codeIs(/<GameButton onClick=\{onNewGame\}>Try again<\/GameButton>/.test(game) && /if \(key === 'r'\) \{\s*e\.preventDefault\(\)\s*onNewGame\(\)/.test(game), 'beatline 진 뒤 버튼·R 키')
    expect(game).not.toMatch(/hit New Game to try again/)
    expect(game).toMatch(/'Run over — hit Try again \(or press R\) to go again\.'/)
  })

  it('cleave: 봉인된 물건도 cyan 값은 보이고 magenta만 범위, 컴퓨터는 봉인된 실제 값으로 고른다', () => {
    const game = ui('Cleave')
    codeIs(/const showTrue = revealed \|\| !it\.sealed/.test(game) && /\{it\.myValue\}/.test(game), 'cleave 봉인 칩 표시')
    const text = all('cleave')
    expect(text).not.toMatch(/never the number|shows only a range instead of its value\.|range its value falls in/)
    expect(page('cleave').howToPlay.join()).toMatch(/you see its cyan value, but only the range its magenta value falls in until you cleave/)
    expect(page('cleave').faq[2].a).toMatch(/instead of its magenta value, while its cyan value stays visible/)
    expect(GAME_INTROS.cleave).toMatch(/shows only the range its magenta value falls in/)
    codeIs(/const ev = evaluate\(items, state\.assign\)\n/.test(src('cleave/engine.ts')), 'cleave 커밋은 봉인 대체값 없이 판정')
    const item = (id: number, myValue: number, theirValue: number, sealed = false): cleave.Item => ({ id, myValue, theirValue, sealed, bandLo: sealed ? 4 : theirValue, bandHi: sealed ? 6 : theirValue })
    const items = [item(0, 1, 6, true), item(1, 1, 4), item(2, 1, 1)]
    const assign: cleave.Pile[] = ['A', 'B', 'B']
    expect(cleave.rivalPick(items, assign), '실제 값 6이면 A').toBe('A')
    expect(cleave.rivalPick(items, assign, 4), '범위 하한 4였다면 B').toBe('B')
    expect(text).not.toMatch(/never sees the sealed value/)
    expect(page('cleave').faq[0].a).toMatch(/It does count the true magenta value of the sealed item/)
  })

  it('deepdive: 수면은 공짜, 익사는 다음 걸음을 감당 못 할 때, 공기는 판 전체에 하나, 머리글은 최대 깊이', () => {
    const shaft = deepdive.generateShaft(deepdive.DAILY_CONFIG, deepdive.mulberry32(1))
    expect(shaft.grid[0].every((c) => c.cost === 0)).toBe(true)
    expect(deepdive.costBase(1)).toBeGreaterThanOrEqual(1)
    const engine = src('deepdive/engine.ts')
    codeIs(/if \(affordableNeighbors\(probe\)\.length === 0\)/.test(engine), 'deepdive 익사 조건')
    const bank = engine.slice(engine.indexOf('if (t.row === 0) {'), engine.indexOf('let over = false'))
    codeIs(bank.includes('banked += haul') && !bank.includes('air'), 'deepdive 수면 예치는 공기를 채우지 않음')
    const text = all('deepdive')
    expect(text).not.toMatch(/you lose it all|Each step costs air\.|Run out of air below the surface and you drown|whole dive|Each cell costs breath/)
    expect(page('deepdive').metaDescription).toMatch(/without the air for another step and you lose everything you are carrying/)
    expect(text).toMatch(/Each step into the water costs air; moving onto or along the surface is free/)
    expect(text).toMatch(/Step into a cell from which you cannot afford any next step and you drown/)
    expect(text).toMatch(/Air is one tank for the whole game and only decreases — surfacing banks your treasure but returns no air/)
    expect(GAME_INTROS.deepdive).toMatch(/Each water cell costs breath to enter/)
    const game = ui('Deepdive')
    codeIs(/const deepest = Math\.max\(state\.deepest, t\.row\)/.test(engine), 'deepdive 최대 깊이')
    expect(game).not.toMatch(/label: 'Depth'/)
    expect(game).toMatch(/\{ label: 'Deepest', value: state\.deepest \}/)
  })

  it('dots-and-boxes: Hard도 안전한 선이 없으면 박스를 내준다, 사슬을 연 쪽은 상대에게 전부 내줄 수 있다', () => {
    let s = dots.newGame(2)
    s = dots.drawEdge(s, { type: 'h', r: 0, c: 0 })
    s = dots.drawEdge(s, { type: 'h', r: 1, c: 0 })
    const e = dots.aiMove(s, 'hard', () => 0)!
    expect(dots.boxSides(dots.drawEdge(s, e), 0, 0), '안전한 선이 없으면 셋째 변을 긋는다').toBe(3)
    const text = all('dots-and-boxes')
    expect(text).not.toMatch(/never gives away a free box, so/)
    expect(page('dots-and-boxes').strategy.join()).toMatch(/never gives away a free box while a safe line is still left/)
    expect(GAME_INTROS['dots-and-boxes']).toMatch(/never gives away a free box while a safe line is still left/)
    codeIs(/if \(completed === 0\) next\.current = otherPlayer\(me\)/.test(src('dotsandboxes/engine.ts')), 'dots-and-boxes 박스를 채우면 한 번 더')
    expect(text).not.toMatch(/chain usually loses it/)
    expect(page('dots-and-boxes').strategy.join()).toMatch(/a chain lets the other side take every box in it/)
    expect(GAME_INTROS['dots-and-boxes']).toMatch(/open a chain lets the other side take every box in it/)
  })

  it('equate: 날마다 71개 목록에서 뽑아 이틀 연속 같을 수 있다, 회색·유효식 예외, 공유는 등급 카드 + 글자 격자', () => {
    expect(equate.BANK.length).toBe(71)
    // 카드 755: 날짜 시드 판을 바로 커밋하지 않고 fresh에 담아, 같은 판(같은 답)에 그날 낸 식만 이어 받는다 — 판 생성은 그대로.
    codeIs(
      /dailySeed\(todayUTC\(\)\)/.test(ui('Equate')) &&
        /const fresh = newGame\(mulberry32\(seed\)\)/.test(ui('Equate')) &&
        /restoreGame\(fresh, rec\.guesses\)/.test(ui('Equate')) &&
        /commitState\(restored \?\? fresh\)/.test(ui('Equate')),
      'equate 날짜 시드',
    )
    const day = (i: number) => {
      const d = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)
      return equate.newGame(equate.mulberry32(equate.dailySeed(d))).answer
    }
    expect(Array.from({ length: 730 }, (_, i) => day(i)).some((a, i, arr) => i > 0 && a === arr[i - 1]), '이틀 연속 같은 식이 나온다').toBe(true)
    const text = all('equate')
    expect(text).not.toMatch(/New puzzle every day/)
    expect(page('equate').metaDescription).toContain(`A fresh draw from ${equate.BANK.length} equations every day`)
    expect(page('equate').faq[2].a).toContain(`from a fixed list of ${equate.BANK.length} with no server needed, so now and then it matches the day before`)
    expect(equate.scoreRow('11+29=40', '13+27=40')[1]).toBe('grey')
    expect(text).not.toMatch(/grey means not in the equation\.|not in there at all\./)
    expect(page('equate').howToPlay.join()).toMatch(/grey means not in the equation, or every copy of it is already matched/)
    expect(GAME_INTROS.equate).toMatch(/grey means it is not in there, or every copy of it is already matched by another tile/)
    expect(equate.isValidEquation('2*6=10+2')).toBe(false)
    expect(equate.isValidEquation('05+03=08')).toBe(false)
    expect(page('equate').faq[0].a).toMatch(/exactly one =, with just a plain whole number after the = and no leading zeros/)
    expect(equate.isValidEquation('15-3*5=0')).toBe(true)
    expect(GAME_INTROS.equate).not.toMatch(/no number may start with a zero/)
    expect(GAME_INTROS.equate).toMatch(/no number longer than one digit may start with a zero/)
    const game = ui('Equate')
    const payload = game.slice(game.indexOf('<DailyShareButton'), game.indexOf('/>', game.indexOf('<DailyShareButton')))
    codeIs(!payload.includes('glyph:') && /scoreLine: `\$\{scoreVal\} PTS`/.test(payload) && /textSnippet: `Equate \$\{todayUTC\(\)\}  \$\{resultLine\}\\n\$\{grid\}/.test(payload), 'equate 공유 카드·글자')
    expect(text).not.toMatch(/The share card is a grid of colored squares/)
    expect(page('equate').faq[3].a).toMatch(/Sharing sends a rank card with your points plus a text grid of colored squares/)
    expect(GAME_INTROS.equate).not.toMatch(/The catch that trips newcomers/)
  })

  it('flow: 맞닿은 쌍도 파이프로 이어야 하고 두 칸 연결이 답에 없는 판이 있다, 빠른 드래그는 칸마다 축을 다시 고른다', () => {
    codeIs(/path\.length < 2\) return false/.test(src('flow/engine.ts')), 'flow 연결 조건')
    // 가이드 예시 9번 판: 모든 해를 세며 맞닿은 쌍이 두 칸으로 이어지는 해가 있는지 본다.
    const directSomewhere = (level: FlowLevel) => {
      const N = level.size
      const owner = new Array<number>(N * N).fill(-1)
      const at = (r: number, c: number) => r * N + c
      const pairs = level.pairs.map((p, k) => ({ k, a: at(p.a[0], p.a[1]), b: at(p.b[0], p.b[1]) }))
      for (const p of pairs) owner[p.a] = owner[p.b] = p.k
      const len = new Array<number>(pairs.length).fill(0)
      const direct = new Array<boolean>(pairs.length).fill(false)
      const extend = (cur: number, k: number, steps: number) => {
        const r = Math.floor(cur / N)
        const c = cur % N
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r + dr
          const nc = c + dc
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue
          const ni = at(nr, nc)
          if (ni === pairs[k].b) {
            len[k] = steps
            dfs(k + 1)
          } else if (owner[ni] === -1) {
            owner[ni] = k
            extend(ni, k, steps + 1)
            owner[ni] = -1
          }
        }
      }
      const dfs = (k: number) => {
        if (k === pairs.length) {
          if (owner.every((o) => o !== -1)) len.forEach((l, i) => (direct[i] ||= l === 0))
          return
        }
        extend(pairs[k].a, k, 0)
      }
      dfs(0)
      return level.pairs.map((p, i) => ({ touching: Math.abs(p.a[0] - p.b[0]) + Math.abs(p.a[1] - p.b[1]) === 1, direct: direct[i] }))
    }
    const l9 = directSomewhere(FLOW_LEVELS[8])
    expect(l9.some((p) => p.touching && !p.direct), '9번 판에 두 칸 연결이 어떤 답에도 없는 맞닿은 쌍이 있다').toBe(true)
    const m = [...MEASURED.flow.body, ...(MEASURED.flow.detail ?? [])].join('\n')
    expect(m).not.toMatch(/needs no path at all|linking it first takes two squares|Start there/)
    expect(m).toMatch(/still has to be linked with a pipe of its own, and the two-square link is not always part of an answer/)
    expect(m).toMatch(/leave touching pairs and the open middle for last/)
    const game = ui('Flow')
    const walk = game.slice(game.indexOf('for (;;) {'), game.indexOf('if (!stepped) break'))
    codeIs(walk.includes('Math.abs(target[0] - head[0]) >= Math.abs(target[1] - head[1])'), 'flow 드래그 보간은 칸마다 축 선택')
    const g = JSON.stringify(flowGuide)
    expect(g).not.toMatch(/longer direction first and then the shorter one|automatic L-turn/)
    expect(g).toMatch(/whichever direction still has farther to go/)
    expect(g).not.toMatch(/usually built so that exactly one|most common way to wreck|first committed guess is often fine/)
    expect(snap.flow.values.uniqueSolutionLevels).toBe(0)
    expect(g).toMatch(/does not have to match anyone else’s route to be right/)
  })

  it('flywheel: 저장 점수는 최고 RPM, 퍼펙트만 속도를 올린다, 플러터 간격은 엔진으로 시뮬레이션', () => {
    const game = ui('Flywheel')
    codeIs(/const peak = Math\.round\(g\.peakRpm\)/.test(game) && /localStorage\.setItem\(storageKey, String\(Math\.max\(bestRef\.current, peak\)\)\)/.test(game), 'flywheel 저장 점수 = 최고 RPM')
    const text = all('flywheel')
    expect(text).not.toMatch(/how fast \(and how long\)|how long you managed/)
    expect(text).toMatch(/Your score is the peak RPM you reached/)
    expect(GAME_INTROS.flywheel).toMatch(/it remembers your best peak RPM/)
    expect([flywheel.PERFECT_RPM_DELTA > 0, flywheel.GOOD_RPM_DELTA, flywheel.MISTIME_RPM_DELTA]).toEqual([true, 0, -1])
    codeIs(/const pHalf = PERFECT_FRAC \* g\.arcWidth/.test(game), 'flywheel 퍼펙트 띠 그리기')
    expect(text).not.toMatch(/adds the most momentum and speeds the wheel up the most/)
    expect(text).toContain(`within ${flywheel.PERFECT_FRAC * 100} percent of the zone’s full width either side of centre. A perfect tap adds ${flywheel.PERFECT_RPM_DELTA} RPM and is the only tap that speeds the wheel up`)
    let s: flywheel.FlywheelState = { ...flywheel.newGame(), lives: 1e6 }
    let beat = 1
    const flutters: number[] = []
    for (let i = 0; i < 20000 && flutters.length < 2; i++) {
      const lives = s.lives
      s = flywheel.step(s, 0.016, () => 0)
      if (s.lives < lives) beat++
      if (s.events.flutterStarted) flutters.push(beat)
    }
    expect(flutters).toHaveLength(2)
    // 플러터 사이 간격 = FLUTTER_MIN_GAP박, 첫 플러터는 그다음 박(엔진 시뮬레이션으로 확인)
    expect(flutters[1] - flutters[0]).toBe(20)
    expect(flutters[0]).toBe(21)
    expect(GAME_INTROS.flywheel).not.toMatch(/After twenty beats without one/)
    expect(GAME_INTROS.flywheel).toContain('Flutters come at least twenty beats apart, and the first cannot arrive before the twenty-first beat')
  })

  it('bearing(12-21 R4 1·8항 + 5항): 순수 방위(N/S/E/W)가 대각선보다 후보를 더 많이 줄이고, 데일리 스트릭은 승리 시에만 오른다', () => {
    const full = { xMin: 0, xMax: 8, yMin: 0, yMax: 8 }
    const area = (r: bearing.Region) => (r.xMax - r.xMin + 1) * (r.yMax - r.yMin + 1)
    const cardinal = area(bearing.narrowRegion(full, { x: 4, y: 4 }, 'N'))
    const diagonal = area(bearing.narrowRegion(full, { x: 4, y: 4 }, 'NE'))
    expect(cardinal).toBeLessThan(diagonal)
    const strat = page('bearing').strategy.join('\n')
    expect(strat).not.toMatch(/diagonal direction.*more informative than a pure cardinal/i)
    expect(strat).toMatch(/cardinal direction.*pins the exact column or row/i)

    const game = src('../../components/games/GameBearing.tsx')
    codeIs(/if \(next\.status === 'won' && modeRef\.current === 'daily'\)/.test(game), 'bearing 데일리 스트릭 승리 조건')
    const faq = page('bearing').faq.map((f) => f.a).join('\n')
    expect(faq).not.toMatch(/streak counter for playing on consecutive days/i)
    expect(faq).toMatch(/grows only when you win on consecutive days/i)
    expect(GAME_INTROS.bearing).toMatch(/consecutive daily wins/i)
  })

  it('sprout-sums(12-21 R4 9항): 공개 경로는 데일리 전용(allowDayOverride 없음)이므로 연습 화단 6개 제공 안내를 쓰지 않는다', () => {
    const renderer = src('../../components/GameRenderer.tsx')
    codeIs(/case 'sprout-sums':\s*\n\s*return <GameSproutSums \/>/.test(renderer), 'sprout-sums 공개 경로 기본 props')
    const play = src('sproutsums/play.ts')
    codeIs(/if \(!allow\) return \{ date: today, override: false, trial: false \}/.test(play), 'sprout-sums 공개 경로 trial 차단')
    const intro = GAME_INTROS['sprout-sums']
    const guideText = JSON.stringify(sproutSumsGuide)
    expect(intro).not.toMatch(/six practice gardens/i)
    expect(guideText).not.toMatch(/six practice gardens/i)
    expect(intro).toMatch(/first-visit walkthrough/i)
    expect(guideText).toMatch(/no separate practice mode/i)
  })

  it('fizzbeat(12-21 R4 9항): LEFT·RIGHT 나눗수는 숫자 아래 패드 위에 표시되므로 숫자 위 칩이라고 쓰지 않는다', () => {
    const game = src('../../components/games/GameFizzBeat.tsx')
    const livesPos = game.indexOf('data-testid="lives"')
    const beatPos = game.indexOf('data-testid="beat-number"')
    const padPos = game.indexOf('data-testid={ruleId}')
    codeIs(livesPos > 0 && beatPos > livesPos && padPos > beatPos, 'fizzbeat HUD 위·숫자 가운데·나눗수 패드 아래 순서')
    const howto = page('fizzbeat').howToPlay.join('\n')
    expect(howto).not.toMatch(/chips above the number show the current LEFT and RIGHT divisors/i)
    expect(howto).toMatch(/LEFT and RIGHT pads below the number show the current divisors/i)
  })
})
